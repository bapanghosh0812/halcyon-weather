import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';
import { cleanText } from '@shared/schema.ts';
import { useWeather } from '@/app/WeatherProvider.tsx';
import { CloudAiError, fetchAiStatus, streamCloudAnswer, trimHistory } from '@/core/assistant/cloud.ts';
import { STATUS_QUERY } from '@/core/lib/serverStatus.ts';
import { buildWeatherContext } from '@/core/assistant/context.ts';
import { findElsewhere } from '@/core/assistant/elsewhere.ts';
import { cardFor } from '@/core/assistant/cards.ts';
import { answerAboutApp, answerLocally } from '@/core/assistant/local.ts';
import type { Analysis } from '@/core/insights/analyze.ts';
import { searchPlaces } from '@/core/weather/api.ts';
import type { Place } from '@/core/weather/model.ts';
import { nowSeconds } from '@/core/weather/time.ts';
import { newId, useChat } from '@/state/chat.ts';
import { usePlaces } from '@/state/places.ts';
import { replyLanguage, usePrefs } from '@/state/prefs.ts';
import { activeLang, fill, t } from '@/i18n/active.ts';
import { analyzeSafely } from './useAnalysis.ts';
import { useOnline, useReducedMotion } from './useDevice.ts';
import { airQuery, forecastQuery, stationQuery } from './useWeather.ts';

export type AssistantMode = 'cloud' | 'device';

export function useAiStatus() {
  return useQuery({
    queryKey: ['ai-status'],
    queryFn: ({ signal }) => fetchAiStatus(signal),
    ...STATUS_QUERY,
  });
}

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(resolve, ms);
    signal.addEventListener(
      'abort',
      () => {
        window.clearTimeout(timer);
        reject(new DOMException('Aborted', 'AbortError'));
      },
      { once: true },
    );
  });

/** "And tomorrow?" after a question about Delhi is still about Delhi. */
const FOLLOWS_ON = /^(and|what about|how about|aur|ar|ebong|और|আর)\b|^(और|আর)/i;

/** What to say under an answer that came from the device instead of the cloud. A busy service needs no words. */
export function fallbackNote(error: unknown): string | undefined {
  const w = t().assistant;
  if (error instanceof CloudAiError && error.code === 'rate_limited') return undefined;
  if (error instanceof CloudAiError && error.code === 'not_configured') return w.cloudMissing;
  return w.cloudDown;
}

export function useAssistant() {
  const { analysis } = useWeather();
  const ai = usePrefs((s) => s.ai);
  const online = useOnline();
  const reduced = useReducedMotion();
  const status = useAiStatus();
  const messages = useChat((s) => s.messages);
  const append = useChat((s) => s.append);
  const update = useChat((s) => s.update);
  const [busy, setBusy] = useState(false);
  const controllerRef = useRef<AbortController | null>(null);
  const client = useQueryClient();
  /** The other place the last answer was about, if any. */
  const elsewhereRef = useRef<Place | null>(null);

  const cloudConfigured = status.data?.enabled === true;
  const mode: AssistantMode = ai.cloud && cloudConfigured && online ? 'cloud' : 'device';

  /** The live weather of another place, through the same cache the screens use. */
  const analysisOf = useCallback(
    async (place: Place): Promise<Analysis | null> => {
      const { units, aqiScale } = usePrefs.getState();
      const optional = <T,>(work: Promise<T>) => work.catch(() => null);
      const [forecast, air, station] = await Promise.all([client.fetchQuery(forecastQuery(place)), optional(client.fetchQuery(airQuery(place))), optional(client.fetchQuery(stationQuery(place)))]);
      return analyzeSafely(place, forecast, air, units, nowSeconds(), station, aqiScale).analysis;
    },
    [client],
  );

  const send = useCallback(
    async (raw: string) => {
      const question = cleanText(raw, { multiline: true }).slice(0, 800);
      if (!question || controllerRef.current) return;

      const history = useChat.getState().messages;
      append({ id: newId(), role: 'user', content: question, status: 'done', createdAt: Date.now() });
      const replyId = newId();

      if (!analysis) {
        // Questions about using the app need no forecast.
        const about = answerAboutApp(question);
        append({
          id: replyId,
          role: 'assistant',
          content: about?.text ?? t().assistant.noPlace,
          ...(about ? { followUps: about.followUps } : {}),
          status: 'done',
          source: 'device',
          createdAt: Date.now(),
        });
        return;
      }

      append({ id: replyId, role: 'assistant', content: '', status: 'streaming', createdAt: Date.now(), placeName: analysis.place.name });
      const controller = new AbortController();
      controllerRef.current = controller;
      setBusy(true);
      let subject = analysis;
      let local = answerLocally(question, analysis);
      // How-to questions about the app get Halcyon's own exact steps, never a guess.
      const aboutApp = answerAboutApp(question) !== null;

      /** Answers for the place the question names, with that place's own live weather. */
      const lookElsewhere = async () => {
        const asked = await findElsewhere(question, analysis.place, usePlaces.getState().saved, (name) => searchPlaces(name, controller.signal, analysis.place.countryCode, usePlaces.getState().gps ?? analysis.place));
        const place = asked ? asked.place : FOLLOWS_ON.test(question.trim()) ? elsewhereRef.current : null;
        elsewhereRef.current = place;
        if (!asked && !place) return;
        const there = place ? await analysisOf(place).catch(() => null) : null;
        if (there) {
          subject = there;
          const answer = answerLocally(question, there);
          local = { ...answer, text: `${there.place.name}: ${answer.text}` };
          update(replyId, { placeName: there.place.name });
        } else {
          local = { ...local, text: `${fill(t().local.cityUnknown, { name: asked?.name ?? place?.name ?? '', place: analysis.place.name })}${local.text}` };
        }
      };

      const revealLocally = async (note?: string) => {
        if (reduced) {
          update(replyId, { content: local.text });
        } else {
          const words = local.text.split(' ');
          for (let i = 3; i < words.length + 3; i += 3) {
            update(replyId, { content: words.slice(0, i).join(' ') });
            await wait(28, controller.signal);
          }
        }
        update(replyId, {
          content: local.text,
          status: 'done',
          source: 'device',
          followUps: local.followUps,
          note: note ?? (mode === 'cloud' || replyLanguage(ai, activeLang()) === activeLang() ? undefined : t().assistant.deviceLanguage),
        });
      };

      try {
        if (!aboutApp && online) await lookElsewhere();
        controller.signal.throwIfAborted();
        // The numbers are known at once; the words join them.
        if (!aboutApp) update(replyId, { card: cardFor(question, subject) ?? undefined });
        if (mode === 'cloud' && !aboutApp) {
          const conversation = trimHistory([
            ...history.filter((m) => m.status === 'done' && m.content).map((m) => ({ role: m.role, content: m.content })),
            { role: 'user' as const, content: question },
          ]);
          const final = await streamCloudAnswer(
            { messages: conversation, context: buildWeatherContext(subject), prefs: { tone: ai.tone, language: replyLanguage(ai, activeLang()) } },
            (text) => update(replyId, { content: text }),
            controller.signal,
          );
          update(replyId, { content: final || local.text, status: 'done', source: final ? 'cloud' : 'device', followUps: local.followUps });
        } else {
          await wait(reduced ? 0 : 320, controller.signal);
          await revealLocally();
        }
      } catch (error) {
        if (controller.signal.aborted) {
          const current = useChat.getState().messages.find((m) => m.id === replyId);
          update(replyId, { status: 'done', content: current?.content || t().assistant.stopped, note: t().assistant.stopped });
        } else {
          try {
            await revealLocally(fallbackNote(error));
          } catch {
            update(replyId, { content: local.text, status: 'done', source: 'device' });
          }
        }
      } finally {
        controllerRef.current = null;
        setBusy(false);
      }
    },
    [ai, analysis, analysisOf, append, mode, online, reduced, update],
  );

  const stop = useCallback(() => controllerRef.current?.abort(), []);

  return { messages, send, stop, busy, mode, cloudConfigured, statusLoading: status.isLoading, hasWeather: analysis !== null };
}
