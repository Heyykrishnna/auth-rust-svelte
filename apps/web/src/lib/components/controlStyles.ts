export const controlSurface =
  'min-w-0 max-w-full rounded-[10px] border border-brand-border-hover bg-brand-surface-input text-brand-text-primary shadow-[inset_0_1px_0_rgb(255_255_255/0.6),0_1px_2px_rgb(16_24_40/0.06)] transition-[border-color,background-color,box-shadow] duration-150 ease-out hover:border-brand-border-strong focus-within:border-action focus-within:ring-3 focus-within:ring-action/12 disabled:cursor-not-allowed disabled:opacity-55';

export const controlField = `${controlSurface} min-h-10 px-3 py-2 text-base leading-5 font-normal outline-none placeholder:text-brand-text-muted aria-invalid:border-brand-danger aria-invalid:ring-brand-danger/15 sm:text-sm`;

export const iconButton =
  'inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent p-0 text-brand-text-secondary transition-colors duration-150 hover:bg-brand-surface-alt hover:text-brand-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action-focus disabled:cursor-not-allowed disabled:opacity-50 motion-safe:active:scale-97';

export const controlTable =
  'w-full border-collapse text-left text-sm wrap-anywhere @max-3xl:block @max-3xl:[&_thead]:sr-only @max-3xl:[&_tbody]:block @max-3xl:[&_tr]:grid @max-3xl:[&_tr]:grid-cols-1 @max-3xl:[&_tr]:gap-2 @max-3xl:[&_tr]:border-brand-border @max-3xl:[&_tr:not(:last-child)]:border-b @max-3xl:[&_tr]:p-4 @max-3xl:[&_td]:min-w-0 @max-3xl:[&_td]:border-0 @max-3xl:[&_td]:p-0 @max-3xl:[&_td[data-label]]:grid @max-3xl:[&_td[data-label]]:grid-cols-[5rem_minmax(0,1fr)] @max-3xl:[&_td[data-label]]:items-center @max-3xl:[&_td[data-label]]:justify-items-start @max-3xl:[&_td[data-label]]:gap-2 @max-3xl:[&_td[data-label]]:before:font-sans @max-3xl:[&_td[data-label]]:before:text-xs @max-3xl:[&_td[data-label]]:before:text-brand-text-secondary @max-3xl:[&_td[data-label]]:before:content-[attr(data-label)]';
