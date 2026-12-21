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
