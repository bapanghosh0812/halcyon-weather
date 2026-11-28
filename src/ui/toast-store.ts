import { create } from 'zustand';

export interface Toast {
  id: number;
  message: string;
  tone: 'neutral' | 'success' | 'warning';
}

interface ToastState {
  toasts: Toast[];
  push: (message: string, tone?: Toast['tone']) => void;
  dismiss: (id: number) => void;
}

let counter = 0;

export const useToasts = create<ToastState>()((set, get) => ({
  toasts: [],
  push: (message, tone = 'neutral') => {
    const id = ++counter;
    set((s) => ({ toasts: [...s.toasts.filter((t) => t.message !== message), { id, message, tone }].slice(-3) }));
    window.setTimeout(() => get().dismiss(id), 3400);
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

/** Fire-and-forget notification, callable from anywhere (including non-React code). */
export const toast = (message: string, tone?: Toast['tone']) => useToasts.getState().push(message, tone);
