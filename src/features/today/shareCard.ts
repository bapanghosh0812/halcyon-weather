import type { Analysis } from '@/core/insights/analyze.ts';
import { conditionLabel } from '@/core/weather/codes.ts';
import { fill, shortList, t } from '@/i18n/active.ts';

/** Portrait 4:5, the size WhatsApp, Instagram and most chats show in full. */
const WIDTH = 1080;
const HEIGHT = 1350;
const PAD = 96;

/** The sky the person is looking at, read from the live theme, with a fallback for the night. */
function skyColours(): [string, string, string] {
  const style = getComputedStyle(document.documentElement);
  const read = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
  return [read('--sky-top', '#0b1638'), read('--sky-mid', '#142352'), read('--sky-horizon', '#25325f')];
}

/** Font stacks from the app, so every script draws with the same faces the screen uses. */
function fonts(): { ui: string; display: string } {
  const style = getComputedStyle(document.documentElement);
  return {
    ui: style.getPropertyValue('--font-ui').trim() || 'system-ui, sans-serif',
    display: style.getPropertyValue('--font-display').trim() || 'Georgia, serif',
  };
}

/**
 * Splits text into lines that fit `width`. Words come from Intl.Segmenter where
 * the browser has it, which also finds word edges in Thai, Chinese and Japanese.
 */
export function wrapText(measure: (text: string) => number, text: string, width: number, maxLines: number): string[] {
  const words: string[] =
    typeof Intl !== 'undefined' && 'Segmenter' in Intl
      ? Array.from(new Intl.Segmenter(undefined, { granularity: 'word' }).segment(text), (s) => s.segment)
      : text.split(/(\s+)/);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line + word;
    if (measure(next.trim()) <= width || line.trim() === '') {
      line = next;
      continue;
    }
    lines.push(line.trim());
    line = word.trimStart();
    if (lines.length === maxLines) break;
  }
  if (lines.length < maxLines && line.trim()) lines.push(line.trim());
  if (lines.length === maxLines && words.join('').trim() !== lines.join(' ').trim()) {
    const last = lines[maxLines - 1] ?? '';
    let cut = last;
    while (cut && measure(`${cut}…`) > width) cut = cut.slice(0, -1);
    lines[maxLines - 1] = `${cut.trimEnd()}…`;
  }
  return lines;
}

/** Draws today's weather as a picture. Returns null where the browser can't draw one. */
export async function drawShareCard(a: Analysis): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Every word is taken now, in the language the person tapped share in.
  const w = t();
  const c = a.forecast.current;
  const rtl = document.documentElement.dir === 'rtl';
  const { ui, display } = fonts();
  const when = shortList([a.clock.weekday(a.now), a.fmt.time(a.now)]);
  const temperature = a.fmt.temp(c.temperature);
  const condition = conditionLabel(c.weatherCode, c.isDay);
  const facts = [
    fill(w.shareCard.feels, { temp: a.fmt.temp(c.feelsLike) }),
    !a.todayWhole ? null : fill(w.shareCard.highLow, { high: a.fmt.temp(a.today.tempMax), low: a.fmt.temp(a.today.tempMin) }),
    a.today.precipProbMax < 0 ? null : fill(w.shareCard.rain, { percent: Math.round(a.today.precipProbMax) }),
    a.aqi ? fill(w.shareCard.air, { scale: w.aqi.scaleShort[a.aqi.scale], value: a.aqi.value, label: a.aqi.label }) : null,
  ].filter((f): f is string => Boolean(f));
  await document.fonts?.ready;
  const x = rtl ? WIDTH - PAD : PAD;
  const textWidth = WIDTH - PAD * 2;
  ctx.direction = rtl ? 'rtl' : 'ltr';
  ctx.textAlign = 'start';
  ctx.textBaseline = 'alphabetic';

  // Sky, then a scrim so white type stays readable on a bright day.
  const [top, mid, horizon] = skyColours();
  const sky = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  sky.addColorStop(0, top);
  sky.addColorStop(0.55, mid);
  sky.addColorStop(1, horizon);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const scrim = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  scrim.addColorStop(0, 'rgb(4 8 22 / 0.3)');
  scrim.addColorStop(0.5, 'rgb(4 8 22 / 0.2)');
  scrim.addColorStop(1, 'rgb(4 8 22 / 0.62)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const text = (value: string, y: number, font: string, colour = '#ffffff') => {
    ctx.font = font;
    ctx.fillStyle = colour;
    ctx.fillText(value, x, y, textWidth);
  };

  // Place and time.
  text(a.place.name, PAD + 56, `700 64px ${ui}`);
  text(when, PAD + 112, `400 36px ${ui}`, 'rgb(255 255 255 / 0.72)');

  // The reading.
  text(temperature, 520, `300 300px ${display}`);
  text(condition, 600, `600 58px ${ui}`);

  // The facts, one per line.
  facts.forEach((fact, i) => text(fact, 690 + i * 54, `500 40px ${ui}`, 'rgb(255 255 255 / 0.9)'));

  // The day in a sentence.
  ctx.font = `400 42px ${ui}`;
  const headline = wrapText((s) => ctx.measureText(s).width, a.briefing.headline, textWidth, 3);
  const headlineTop = 690 + facts.length * 54 + 50;
  headline.forEach((line, i) => text(line, headlineTop + i * 56, `400 42px ${ui}`));

  // Signature.
  ctx.fillStyle = 'rgb(255 255 255 / 0.24)';
  ctx.fillRect(PAD, HEIGHT - PAD - 112, textWidth, 2);
  text('Halcyon', HEIGHT - PAD - 52, `600 46px ${display}`);
  text(w.shareCard.footer, HEIGHT - PAD, `400 30px ${ui}`, 'rgb(255 255 255 / 0.78)');

  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
}

/** The picture as a file the share sheet accepts, or null when the device can't share files. */
export async function shareCardFile(a: Analysis): Promise<File | null> {
  if (typeof navigator === 'undefined' || typeof navigator.canShare !== 'function' || typeof File === 'undefined') return null;
  const probe = new File([new Uint8Array(1)], 'probe.png', { type: 'image/png' });
  if (!navigator.canShare({ files: [probe] })) return null;
  const blob = await drawShareCard(a);
  return blob ? new File([blob], `${t().shareCard.fileName}.png`, { type: 'image/png' }) : null;
}
