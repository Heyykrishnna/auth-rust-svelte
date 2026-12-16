import { useSyncExternalStore } from 'react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastMessage {
  id: string;
  type: ToastType;
  message: string;
  duration: number;
}

let toasts: ToastMessage[] = [];
const EMPTY_TOASTS: ToastMessage[] = [];
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) {
    listener();
  }
}

export function addToast(message: string, type: ToastType = 'info', duration = 4000): string {
  const id = crypto.randomUUID();
  toasts = [...toasts.slice(-4), { id, type, message, duration }];
  notify();
  return id;
}

export function removeToast(id: string): void {
  toasts = toasts.filter((toast) => toast.id !== id);
  notify();
}

export function clearToasts(): void {
  toasts = [];
  notify();
}

export function useToasts(): ToastMessage[] {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => toasts,
    () => EMPTY_TOASTS
  );
}
