import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { array, literal, number, object, optional, safeParse, string, type Schema } from '@shared/schema.ts';
import type { AnswerCard } from '@/core/assistant/cards.ts';
import { validatedStorage } from './storage.ts';

export type MessageSource = 'cloud' | 'device';
export type MessageStatus = 'streaming' | 'done' | 'error';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  source?: MessageSource | undefined;
  status: MessageStatus;
  createdAt: number;
  placeName?: string | undefined;
  followUps?: string[] | undefined;
  note?: string | undefined;
  /** The real numbers behind the answer, drawn small above its words. */
  card?: AnswerCard | undefined;
}

interface ChatState {
  messages: ChatMessage[];
  append: (message: ChatMessage) => void;
  update: (id: string, patch: Partial<ChatMessage>) => void;
  clear: () => void;
}

const MAX_KEPT = 40;

const ICONS = ['sun', 'moon', 'sun-cloud', 'moon-cloud', 'cloud', 'fog', 'drizzle', 'rain', 'heavy-rain', 'sleet', 'snow', 'storm'] as const;
/** A colour of the app (`var(--rain)`) or a plain hex value, nothing else. */
const color: Schema<string | undefined> = (input) => (typeof input === 'string' && /^(var\(--[a-z0-9-]+\)|#[0-9a-f]{3,8})$/i.test(input) ? input : undefined);
const share = number({ min: 0, max: 1 });

const cardSchema = object({
  kind: literal('strip', 'bars', 'days', 'air'),
  title: string({ max: 80 }),
  scale: optional(literal('in', 'eu', 'us')),
  items: array(
    object({ label: string({ max: 60 }), value: string({ max: 24 }), icon: optional(literal(...ICONS)), level: optional(share), from: optional(share), low: optional(string({ max: 24 })), color }),
    { max: 8 },
  ),
});
/** A card that cannot be read is left out; its words stay. */
const card: Schema<AnswerCard | undefined> = (input) => {
  const result = safeParse(cardSchema, input);
  return result.ok ? result.value : undefined;
};

const messageSchema = object({
  id: string({ min: 1, max: 40 }),
  role: literal('user', 'assistant'),
  content: string({ max: 6000, multiline: true }),
  source: optional(literal('cloud', 'device')),
  status: literal('streaming', 'done', 'error'),
  createdAt: number({ min: 0 }),
  placeName: optional(string({ max: 120 })),
  followUps: optional(array(string({ max: 80 }), { max: 4 })),
  note: optional(string({ max: 200 })),
  card,
});

const chatSchema = object({ messages: array(messageSchema, { max: MAX_KEPT }) });

const disk = validatedStorage(chatSchema);

export const useChat = create<ChatState>()(
  persist(
    (set) => ({
      messages: [],
      append: (message) => set((s) => ({ messages: [...s.messages, message].slice(-MAX_KEPT) })),
      update: (id, patch) => set((s) => ({ messages: s.messages.map((m) => (m.id === id ? { ...m, ...patch } : m)) })),
      clear: () => set({ messages: [] }),
    }),
    {
      name: 'halcyon.chat',
      version: 1,
      storage: {
        ...disk,
        // An answer changes many times a second while it is written: it is saved once, when it is complete.
        setItem: (name, value) => {
          if (!value.state.messages.some((m) => m.status === 'streaming')) return disk.setItem(name, value);
        },
      },
      partialize: (s) => ({ messages: s.messages }),
    },
  ),
);

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID().slice(0, 18);
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}
