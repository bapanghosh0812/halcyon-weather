import { useQuery } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';
import { cleanText } from '@shared/schema.ts';
import { useWeather } from '@/app/WeatherProvider.tsx';
import { CloudAiError, fetchAiStatus, streamCloudAnswer, trimHistory } from '@/core/assistant/cloud.ts';
import { STATUS_QUERY } from '@/core/lib/serverStatus.ts';
import { buildWeatherContext } from '@/core/assistant/context.ts';
import { answerLocally } from '@/core/assistant/local.ts';
import { newId, useChat } from '@/state/chat.ts';
import { usePrefs } from '@/state/prefs.ts';
import { useOnline, useReducedMotion } from './useDevice.ts';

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

function fallbackNote(error: unknown): string {
  if (error instanceof CloudAiError && error.code === 'rate_limited') return 'Cloud AI is busy, so on-device intelligence answered.';
  if (error instanceof CloudAiError && error.code === 'not_configured') return 'Cloud AI is not set up here, so on-device intelligence answered.';
  return 'Cloud AI was unreachable, so on-device intelligence answered.';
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

  const cloudConfigured = status.data?.enabled === true;
  const mode: AssistantMode = ai.cloud && cloudConfigured && online ? 'cloud' : 'device';

  const send = useCallback(
    async (raw: string) => {
      const question = cleanText(raw, { multiline: true }).slice(0, 800);
      if (!question || controllerRef.current) return;

      const history = useChat.getState().messages;
      append({ id: newId(), role: 'user', content: question, status: 'done', createdAt: Date.now() });
      const replyId = newId();

      if (!analysis) {
        append({
          id: replyId,
          role: 'assistant',
          content: 'Choose a location first, from Places or with your current location, and I will read the sky for you.',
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
      const local = answerLocally(question, analysis);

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
          note: note ?? (ai.language !== 'en' ? 'On-device answers are in English. Cloud AI replies in your chosen language.' : undefined),
        });
      };

      try {
        if (mode === 'cloud') {
          const conversation = trimHistory([
            ...history.filter((m) => m.status === 'done' && m.content).map((m) => ({ role: m.role, content: m.content })),
            { role: 'user' as const, content: question },
          ]);
          const final = await streamCloudAnswer(
            { messages: conversation, context: buildWeatherContext(analysis), prefs: { tone: ai.tone, language: ai.language } },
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
          update(replyId, { status: 'done', content: current?.content || 'Stopped.', note: 'Stopped.' });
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
    [ai.language, ai.tone, analysis, append, mode, reduced, update],
  );

  const stop = useCallback(() => controllerRef.current?.abort(), []);

  return { messages, send, stop, busy, mode, cloudConfigured, statusLoading: status.isLoading, hasWeather: analysis !== null };
}
