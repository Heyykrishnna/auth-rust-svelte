import { Button } from './Button';

interface AccessRequestProps {
  application: string;
  account?: string;
  scopes: { title: string; description: string }[];
  pending?: boolean;
  onDecision: (approved: boolean) => void;
}

export function AccessRequest({
  application,
  account,
  scopes,
  pending = false,
  onDecision
}: AccessRequestProps) {
  return (
    <section
      aria-label="Access request"
      aria-busy={pending}
      className="grid min-w-0 gap-5 task-surface rounded-2xl border border-brand-border bg-brand-surface-card p-5 shadow-xl sm:p-6"
    >
      <div className="flex min-w-0 items-center justify-between gap-4 border-b border-brand-border/60 pb-5">
        <div className="flex min-w-0 items-center gap-3.5">
          <span
            className="grid size-12 shrink-0 place-items-center rounded-xl border border-[#296FF0]/40 bg-[#296FF0]/15 text-[#296FF0]"
            aria-hidden="true"
          >
            <svg
              className="size-6"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="5" y="11" width="14" height="10" rx="2" />
              <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            </svg>
          </span>
          <div className="min-w-0">
            <h2 className="font-heading text-lg font-bold wrap-break-word text-white">
              {application}
            </h2>
            {account ? (
              <p className="mt-0.5 truncate text-xs text-brand-text-secondary">
                Signed in as <strong className="text-white">{account}</strong>
              </p>
            ) : null}
          </div>
        </div>
        <span className="hidden items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-400 sm:inline-flex">
          <span className="size-1.5 rounded-full bg-emerald-400" />
          OAuth 2.0
        </span>
      </div>

      <div className="grid min-w-0 gap-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold tracking-wider text-brand-text-muted uppercase">
            Requested Permissions
          </span>
          <span className="text-xs text-brand-text-secondary">
            {scopes.length} {scopes.length === 1 ? 'scope' : 'scopes'}
          </span>
        </div>

        {scopes.length > 0 ? (
          <ul className="m-0 grid list-none gap-2 p-0">
            {scopes.map((scope) => (
              <li
                key={scope.title}
                className="flex items-start gap-3 rounded-xl border border-brand-border bg-brand-surface-input/60 p-3.5 transition-colors"
              >
                <span
                  className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-[#296FF0]/15 text-[#296FF0]"
                  aria-hidden="true"
                >
                  <svg
                    className="size-3"
                    viewBox="0 0 12 12"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M2.5 6.5L4.5 8.5L9.5 3.5" />
                  </svg>
                </span>
                <div className="grid min-w-0 gap-0.5">
                  <strong className="text-sm font-semibold text-white">{scope.title}</strong>
                  <span className="text-xs leading-relaxed text-brand-text-secondary">
                    {scope.description}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-brand-border bg-brand-surface-input/60 p-3.5 text-xs text-brand-text-secondary">
            No additional permissions requested.
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-brand-border/60 pt-4">
        <button
          type="button"
          className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-lg border border-brand-border bg-transparent px-4 py-2 text-sm font-semibold text-brand-text-secondary transition-colors hover:border-brand-border-strong hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
          disabled={pending}
          onClick={() => onDecision(false)}
        >
          Decline
        </button>
        <Button disabled={pending} onClick={() => onDecision(true)}>
          Approve Access
        </Button>
      </div>
      {pending ? (
        <p role="status" className="text-right text-xs text-brand-text-secondary">
          Saving your decision…
        </p>
      ) : null}
    </section>
  );
}
