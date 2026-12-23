import { Button } from '$lib/components/Button';

export function PanelError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="flex min-h-24 flex-wrap items-center justify-between gap-3 task-surface p-5"
    >
      <p className="text-sm wrap-anywhere text-brand-danger-text">{message}</p>
      <Button size="sm" onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}

export function PanelLoading({ label }: { label: string }) {
  return (
    <div
      role="status"
      className="flex min-h-24 min-w-0 items-center justify-center gap-3 px-4 py-6 text-sm text-brand-text-secondary"
    >
      <span aria-hidden="true" className="spinner shrink-0" />
      {label}…
    </div>
  );
}
