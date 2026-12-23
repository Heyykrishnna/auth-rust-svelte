'use client';

import { removeToast, useToasts } from '$lib/stores/toast';
import { ToastItem } from './ToastItem';

export { addToast, removeToast } from '$lib/stores/toast';

export function Toast({ monochrome = false }: { monochrome?: boolean }) {
  const toasts = useToasts();

  return (
    <section
      aria-label="Notifications"
      className="pointer-events-none fixed inset-x-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-50 sm:right-5 sm:bottom-[calc(1.25rem+env(safe-area-inset-bottom))] sm:left-auto sm:w-92"
    >
      <ol className="m-0 grid list-none gap-2.5 p-0">
        {toasts.map((toast) => (
          <ToastItem
            key={toast.id}
            message={toast.message}
            type={toast.type}
            duration={toast.duration}
            monochrome={monochrome}
            onDismiss={() => removeToast(toast.id)}
          />
        ))}
      </ol>
    </section>
  );
}
