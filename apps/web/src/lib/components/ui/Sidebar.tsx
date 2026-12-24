'use client';

import Link from 'next/link';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
  type TransitionEvent
} from 'react';
import { cn } from '$lib/utils';

interface SidebarContextValue {
  open: boolean;
  openMobile: boolean;
  setOpen: (value: boolean) => void;
  setOpenMobile: (value: boolean) => void;
  toggleSidebar: () => void;
}

const SidebarContext = createContext<SidebarContextValue | null>(null);

export function useSidebar() {
  const ctx = useContext(SidebarContext);
  if (!ctx) throw new Error('useSidebar must be used within SidebarProvider');
  return ctx;
}

export function SidebarProvider({
  defaultOpen = true,
  className,
  children
}: {
  defaultOpen?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [openMobile, setOpenMobile] = useState(false);

  const toggleSidebar = useCallback(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(max-width: 767px)').matches) {
      setOpenMobile((prev) => !prev);
      return;
    }
    setOpen((prev) => !prev);
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key.toLowerCase() === 'b' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        toggleSidebar();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleSidebar]);

  useEffect(() => {
    if (!openMobile) return;
    const desktop = window.matchMedia?.('(min-width: 768px)');
    const onDesktop = () => {
      if (desktop?.matches) setOpenMobile(false);
    };
    desktop?.addEventListener('change', onDesktop);
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        setOpenMobile(false);
      }
    };
    window.addEventListener('keydown', onEscape);
    return () => {
      desktop?.removeEventListener('change', onDesktop);
      window.removeEventListener('keydown', onEscape);
    };
  }, [openMobile]);

  return (
    <SidebarContext.Provider value={{ open, openMobile, setOpen, setOpenMobile, toggleSidebar }}>
      <div
        data-state={open ? 'expanded' : 'collapsed'}
        className={cn(
          'group/sidebar-wrapper flex h-dvh min-h-0 w-full overflow-hidden bg-brand-surface text-brand-text-primary',
          className
        )}
      >
        {children}
      </div>
    </SidebarContext.Provider>
  );
}

export function Sidebar({
  label = 'Sidebar',
  className,
  children
}: {
  label?: string;
  className?: string;
  children: ReactNode;
}) {
  const { open, openMobile, setOpenMobile } = useSidebar();

  return (
    <>
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        aria-label="Close sidebar overlay"
        onClick={() => setOpenMobile(false)}
        className={cn(
          'fixed inset-0 z-40 bg-slate-950/35 transition-opacity duration-220 ease-out md:hidden',
          openMobile ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        )}
      />
      <aside
        aria-label={label}
        data-state={open ? 'expanded' : 'collapsed'}
        className={cn(
          'flex flex-col bg-brand-surface text-brand-text-primary motion-reduce:transition-none',
          'max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-50 max-md:w-72 max-md:max-w-[88vw] max-md:p-2 max-md:transition-[translate,visibility] max-md:duration-260 max-md:ease-drawer',
          openMobile
            ? 'max-md:visible max-md:translate-x-0 max-md:shadow-2xl'
            : 'max-md:invisible max-md:-translate-x-full',
          'md:sticky md:top-0 md:z-30 md:h-dvh md:shrink-0 md:transition-[width,padding] md:duration-260 md:ease-drawer',
          open ? 'md:w-64 md:p-2' : 'md:pointer-events-none md:w-0 md:overflow-hidden md:p-0',
          className
        )}
      >
        <div
          className={cn(
            'flex h-full min-h-0 w-full flex-col gap-2 motion-reduce:transition-none md:w-60 md:shrink-0 md:transition-[translate,opacity] md:duration-220 md:ease-drawer',
            open ? 'md:translate-x-0 md:opacity-100' : 'md:-translate-x-4 md:opacity-0'
          )}
        >
          {children}
        </div>
      </aside>
    </>
  );
}

export function SidebarHeader({
  className,
  children
}: {
  className?: string;
  children: ReactNode;
}) {
  return <div className={cn('flex flex-col gap-2 px-2 pt-1.5 pb-1', className)}>{children}</div>;
}

export function SidebarContent({
  className,
  label,
  children
}: {
  className?: string;
  label?: string;
  children: ReactNode;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const mountedRef = useRef(false);

  useLayoutEffect(() => {
    const track = trackRef.current;
    const pill = pillRef.current;
    if (!track || !pill) return;

    const align = () => {
      const item = track.querySelector<HTMLElement>('[data-active="true"]');
      if (!item) {
        pill.style.opacity = '0';
        delete track.dataset.gliding;
        return;
      }

      const trackRect = track.getBoundingClientRect();
      const itemRect = item.getBoundingClientRect();
      if (itemRect.width <= 0 || itemRect.height <= 0) {
        pill.style.opacity = '0';
        delete track.dataset.gliding;
        return;
      }

      const left = itemRect.left - trackRect.left;
      const top = itemRect.top - trackRect.top;

      if (!mountedRef.current) {
        mountedRef.current = true;
        pill.style.transition = 'none';
        pill.style.width = `${itemRect.width}px`;
        pill.style.height = `${itemRect.height}px`;
        pill.style.transform = `translate3d(${left}px, ${top}px, 0)`;
        pill.style.opacity = '1';
        void pill.offsetWidth;
        pill.style.transition = '';
      } else {
        pill.style.width = `${itemRect.width}px`;
        pill.style.height = `${itemRect.height}px`;
        pill.style.transform = `translate3d(${left}px, ${top}px, 0)`;
        pill.style.opacity = '1';
      }
      track.dataset.gliding = 'true';
    };

    align();

    const mutationObserver =
      typeof MutationObserver !== 'undefined' ? new MutationObserver(() => align()) : null;
    mutationObserver?.observe(track, {
      attributes: true,
      attributeFilter: ['data-active'],
      childList: true,
      subtree: true
    });

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => align()) : null;
    resizeObserver?.observe(track);

    return () => {
      mutationObserver?.disconnect();
      resizeObserver?.disconnect();
    };
  }, []);

  return (
    <div
      role={label ? 'navigation' : undefined}
      aria-label={label}
      className={cn('flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto', className)}
    >
      <div ref={trackRef} className="group/nav relative isolate flex flex-col gap-0.5">
        <span
          ref={pillRef}
          aria-hidden="true"
          style={{ opacity: 0 }}
          className="pointer-events-none absolute top-0 left-0 -z-10 rounded-lg bg-brand-surface-alt/90 group-has-focus-visible/nav:transition-none motion-safe:transition-[transform,width,height,opacity] motion-safe:duration-320 motion-safe:ease-modal-enter motion-reduce:hidden"
        >
          <span className="absolute inset-y-1.5 -left-1.5 w-[3px] rounded-full bg-control-button" />
        </span>
        {children}
      </div>
    </div>
  );
}

export function SidebarFooter({
  className,
  children
}: {
  className?: string;
  children: ReactNode;
}) {
  return <div className={cn('mt-auto flex flex-col gap-2 px-2 py-1.5', className)}>{children}</div>;
}

export function SidebarSeparator({
  variant = 'line',
  className
}: {
  variant?: 'line' | 'dotted';
  className?: string;
}) {
  if (variant === 'dotted') {
    return (
      <div role="separator" className={cn('px-4.5 py-1.5', className)}>
        <svg
          aria-hidden="true"
          className="block h-0.5 w-full text-brand-border-strong/65"
          preserveAspectRatio="none"
        >
          <line
            x1="1"
            y1="1"
            x2="100%"
            y2="1"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeDasharray="0.1 7.5"
          />
        </svg>
      </div>
    );
  }
  return <div role="separator" className={cn('mx-0 h-px w-full bg-brand-border', className)} />;
}

export function SidebarGroup({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn('relative flex w-full min-w-0 flex-col px-2 py-1', className)}>
      {children}
    </div>
  );
}

export function SidebarGroupLabel({
  className,
  children
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'flex h-7 shrink-0 items-center rounded-md px-2.5 text-xs font-medium text-brand-text-muted select-none',
        className
      )}
    >
      {children}
    </div>
  );
}

export function SidebarGroupAction({
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={cn(
        'absolute top-1.5 right-3 flex size-6 cursor-pointer items-center justify-center rounded-md p-0 text-brand-text-secondary transition-[background-color,color,scale] duration-150 ease-out hover:bg-brand-surface-alt hover:text-brand-text-primary focus-visible:outline-2 focus-visible:outline-control-button motion-safe:active:scale-95 [&>svg]:size-3.5 [&>svg]:shrink-0',
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function SidebarGroupContent({
  className,
  children
}: {
  className?: string;
  children: ReactNode;
}) {
  return <div className={cn('w-full min-w-0 text-sm', className)}>{children}</div>;
}

export function SidebarMenu({ className, children }: { className?: string; children: ReactNode }) {
  return <ul className={cn('flex w-full min-w-0 flex-col gap-0.5', className)}>{children}</ul>;
}

export function SidebarMenuItem({
  className,
  children
}: {
  className?: string;
  children: ReactNode;
}) {
  return <li className={cn('group/menu-item relative list-none', className)}>{children}</li>;
}

const sidebarMenuButtonBase =
  'relative flex w-full min-w-0 cursor-pointer items-center gap-3 rounded-lg text-left text-brand-text-secondary no-underline transition-[background-color,color,scale] duration-160 ease-out hover:bg-brand-surface-alt/55 hover:text-brand-text-primary focus-visible:outline-2 focus-visible:outline-control-button aria-expanded:bg-brand-surface-alt aria-expanded:text-brand-text-primary data-[active=true]:font-medium data-[active=true]:text-brand-text-primary not-in-data-[gliding=true]:data-[active=true]:bg-brand-surface-alt/90 not-in-data-[gliding=true]:data-[active=true]:before:absolute not-in-data-[gliding=true]:data-[active=true]:before:inset-y-1.5 not-in-data-[gliding=true]:data-[active=true]:before:-left-1.5 not-in-data-[gliding=true]:data-[active=true]:before:w-[3px] not-in-data-[gliding=true]:data-[active=true]:before:rounded-full not-in-data-[gliding=true]:data-[active=true]:before:bg-control-button in-data-[gliding=true]:data-[active=true]:bg-transparent motion-safe:active:scale-[0.985] [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:transition-colors [&>svg]:duration-160 data-[active=true]:[&>svg]:text-brand-text-primary';

const sidebarMenuButtonSizes = {
  default: 'h-9 px-2.5 text-[13.5px]',
  lg: 'h-12 px-2.5 text-sm'
} as const;

export function SidebarMenuButton({
  href,
  isActive = false,
  size = 'default',
  className,
  children,
  onClick,
  ...props
}: {
  href?: string;
  isActive?: boolean;
  size?: 'default' | 'lg';
  className?: string;
  children: ReactNode;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'>) {
  const { setOpenMobile } = useSidebar();
  const classes = cn(
    sidebarMenuButtonBase,
    sidebarMenuButtonSizes[size],
    'group-has-data-badge/menu-item:pr-8 group-has-data-action/menu-item:pr-8',
    className
  );

  if (href) {
    return (
      <Link
        href={href}
        data-active={isActive ? 'true' : undefined}
        aria-current={isActive ? 'page' : undefined}
        className={classes}
        onClick={() => setOpenMobile(false)}
      >
        {children}
      </Link>
    );
  }

  return (
    <button
      type="button"
      data-active={isActive ? 'true' : undefined}
      aria-current={isActive ? 'page' : undefined}
      className={classes}
      onClick={(event) => {
        onClick?.(event);
      }}
      {...props}
    >
      {children}
    </button>
  );
}

export function SidebarMenuBadge({
  className,
  children
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      data-badge=""
      className={cn(
        'pointer-events-none absolute top-1/2 right-2 flex h-5 min-w-5 -translate-y-1/2 items-center justify-center rounded-md px-1 font-mono text-[11px] font-medium text-brand-text-secondary tabular-nums transition-colors duration-180 select-none group-has-data-[active=true]/menu-item:text-brand-text-primary',
        className
      )}
    >
      {children}
    </span>
  );
}

export function SidebarMenuAction({
  showOnHover = false,
  className,
  children,
  ...props
}: {
  showOnHover?: boolean;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      data-action=""
      className={cn(
        'absolute top-1/2 right-1.5 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md p-0 text-brand-text-secondary transition-[opacity,background-color,color,scale] duration-150 ease-out hover:bg-brand-surface-alt hover:text-brand-text-primary focus-visible:outline-2 focus-visible:outline-control-button aria-expanded:bg-brand-surface-alt aria-expanded:opacity-100 motion-safe:active:scale-95 [&>svg]:size-3.5',
        showOnHover &&
          'md:opacity-0 md:group-focus-within/menu-item:opacity-100 md:group-hover/menu-item:opacity-100',
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function SidebarInset({
  inert,
  className,
  children
}: {
  inert?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      inert={inert}
      className={cn(
        'relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-brand-surface-raised transition-[border-radius,margin] duration-260 ease-drawer md:m-2 md:ml-0 md:rounded-xl md:border md:border-brand-border md:shadow-xs group-data-[state=collapsed]/sidebar-wrapper:md:m-0 group-data-[state=collapsed]/sidebar-wrapper:md:rounded-none group-data-[state=collapsed]/sidebar-wrapper:md:border-0 group-data-[state=collapsed]/sidebar-wrapper:md:shadow-none',
        className
      )}
    >
      {children}
    </div>
  );
}

export function SidebarTrigger({ className, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  const { open, openMobile, toggleSidebar } = useSidebar();

  return (
    <button
      type="button"
      aria-label="Toggle sidebar"
      aria-expanded={open || openMobile}
      onClick={toggleSidebar}
      className={cn(
        'inline-grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg border border-transparent text-brand-text-secondary transition-[background-color,color,scale] duration-150 ease-out hover:bg-brand-surface-alt hover:text-brand-text-primary focus-visible:outline-2 focus-visible:outline-control-button motion-safe:active:scale-95',
        className
      )}
      {...props}
    >
      <svg
        aria-hidden="true"
        className="size-4"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect width="18" height="18" x="3" y="3" rx="2" />
        <path d="M9 3v18" />
      </svg>
    </button>
  );
}

export function Breadcrumb({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <nav aria-label="Breadcrumb" className={cn('min-w-0', className)}>
      {children}
    </nav>
  );
}

export function BreadcrumbList({
  className,
  children
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <ol
      className={cn(
        'flex flex-nowrap items-center gap-1.5 text-[13px] text-brand-text-secondary sm:gap-2',
        className
      )}
    >
      {children}
    </ol>
  );
}

export function BreadcrumbItem({
  className,
  children
}: {
  className?: string;
  children: ReactNode;
}) {
  return <li className={cn('inline-flex items-center gap-1.5', className)}>{children}</li>;
}

export function BreadcrumbLink({
  href,
  className,
  children
}: {
  href: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cn(
        'truncate rounded text-brand-text-secondary no-underline transition-colors duration-150 hover:text-brand-text-primary focus-visible:outline-2 focus-visible:outline-control-button',
        className
      )}
    >
      {children}
    </Link>
  );
}

export function BreadcrumbSeparator({ className }: { className?: string }) {
  return (
    <li
      role="presentation"
      aria-hidden="true"
      className={cn('shrink-0 text-brand-text-muted/70', className)}
    >
      <svg
        viewBox="0 0 24 24"
        className="size-3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="m9 18 6-6-6-6" />
      </svg>
    </li>
  );
}

export function BreadcrumbPage({
  className,
  children
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      aria-current="page"
      className={cn('truncate font-medium text-brand-text-primary', className)}
    >
      {children}
    </span>
  );
}

interface MenuContextValue {
  open: boolean;
  setOpen: (value: boolean) => void;
  menuId: string;
}

const MenuContext = createContext<MenuContextValue | null>(null);

export function SidebarDropdown({
  className,
  children
}: {
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
      }
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <MenuContext.Provider value={{ open, setOpen, menuId }}>
      <div ref={rootRef} className={cn('relative', className)}>
        {children}
      </div>
    </MenuContext.Provider>
  );
}

export function SidebarDropdownTrigger({
  variant = 'menu-lg',
  className,
  children,
  ...props
}: {
  variant?: 'menu-lg' | 'action';
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const ctx = useContext(MenuContext);
  if (!ctx) throw new Error('SidebarDropdownTrigger must be used inside SidebarDropdown');

  if (variant === 'action') {
    return (
      <SidebarMenuAction
        showOnHover
        aria-expanded={ctx.open}
        aria-haspopup="menu"
        aria-controls={ctx.menuId}
        onClick={() => ctx.setOpen(!ctx.open)}
        className={className}
        {...props}
      >
        {children}
      </SidebarMenuAction>
    );
  }

  return (
    <SidebarMenuButton
      size="lg"
      aria-expanded={ctx.open}
      aria-haspopup="menu"
      aria-controls={ctx.menuId}
      onClick={() => ctx.setOpen(!ctx.open)}
      className={cn(
        'aria-expanded:bg-brand-surface-alt aria-expanded:text-brand-text-primary',
        className
      )}
      {...props}
    >
      {children}
    </SidebarMenuButton>
  );
}

export function SidebarDropdownContent({
  side = 'bottom',
  align = 'start',
  className,
  children
}: {
  side?: 'bottom' | 'right';
  align?: 'start' | 'end';
  className?: string;
  children: ReactNode;
}) {
  const ctx = useContext(MenuContext);
  if (!ctx) throw new Error('SidebarDropdownContent must be used inside SidebarDropdown');

  const open = ctx.open;
  const [prevOpen, setPrevOpen] = useState(open);
  const [closing, setClosing] = useState(false);

  if (open !== prevOpen) {
    setPrevOpen(open);
    setClosing(!open);
  }

  useEffect(() => {
    if (!closing) return;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(() => setClosing(false), reduced ? 0 : 220);
    return () => window.clearTimeout(timer);
  }, [closing]);

  function handleTransitionEnd(event: TransitionEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget && !open && event.propertyName === 'scale') {
      setClosing(false);
    }
  }

  if (!open && !closing) return null;

  return (
    <div
      id={ctx.menuId}
      role="menu"
      aria-hidden={!open}
      data-open={open ? 'true' : 'false'}
      inert={!open}
      onTransitionEnd={handleTransitionEnd}
      className={cn(
        'absolute z-50 min-w-56 rounded-xl border border-brand-border bg-brand-surface-card p-1 text-brand-text-primary shadow-[0_8px_24px_-6px_rgb(16_24_40/0.16),0_2px_5px_rgb(16_24_40/0.05)] motion-reduce:transition-none',
        side === 'bottom' &&
          'top-full mt-1.5 origin-top starting:data-[open=true]:-translate-y-1.5 starting:data-[open=true]:scale-95 starting:data-[open=true]:opacity-0',
        side === 'bottom' && align === 'start' && 'right-0 left-0',
        side === 'bottom' && align === 'end' && 'right-0',
        side === 'right' &&
          'max-md:right-0 max-md:bottom-full max-md:left-0 max-md:mb-1.5 max-md:origin-bottom md:bottom-0 md:left-full md:ml-2 md:origin-bottom-left starting:data-[open=true]:scale-95 starting:data-[open=true]:opacity-0 starting:data-[open=true]:max-md:translate-y-1.5 starting:data-[open=true]:md:-translate-x-1.5',
        side === 'right' && align === 'start' && 'md:top-0 md:bottom-auto md:origin-top-left',
        open
          ? 'translate-0 scale-100 opacity-100 motion-safe:transition-[opacity,translate,scale] motion-safe:duration-260 motion-safe:ease-modal-enter'
          : cn(
              'pointer-events-none scale-95 opacity-0 motion-safe:transition-[opacity,translate,scale] motion-safe:duration-200 motion-safe:ease-drawer',
              side === 'bottom' ? '-translate-y-1.5' : 'max-md:translate-y-1.5 md:-translate-x-1.5'
            ),
        className
      )}
    >
      {children}
    </div>
  );
}

export function SidebarDropdownLabel({ children }: { children: ReactNode }) {
  return (
    <div className="px-2 py-1.5 text-xs font-medium text-brand-text-secondary select-none">
      {children}
    </div>
  );
}

export function SidebarDropdownSeparator() {
  return <div role="separator" className="my-1 h-px bg-brand-border" />;
}

export function SidebarDropdownItem({
  href,
  disabled,
  shortcut,
  tone = 'default',
  onSelect,
  children
}: {
  href?: string;
  disabled?: boolean;
  shortcut?: string;
  tone?: 'default' | 'danger';
  onSelect?: () => void;
  children: ReactNode;
}) {
  const ctx = useContext(MenuContext);
  const { setOpenMobile } = useSidebar();
  const baseClass = cn(
    'flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] no-underline transition-[background-color,color,scale] duration-140 ease-out focus-visible:outline-2 focus-visible:outline-control-button disabled:cursor-not-allowed disabled:opacity-50 motion-safe:active:scale-[0.985] [&>svg]:size-3.5 [&>svg]:shrink-0',
    tone === 'danger'
      ? 'text-brand-danger-text hover:bg-brand-danger-soft'
      : 'text-brand-text-primary hover:bg-brand-surface-alt'
  );

  if (href) {
    return (
      <Link
        role="menuitem"
        href={href}
        className={baseClass}
        onClick={() => {
          ctx?.setOpen(false);
          setOpenMobile(false);
        }}
      >
        {children}
      </Link>
    );
  }

  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      className={baseClass}
      onClick={() => {
        ctx?.setOpen(false);
        onSelect?.();
      }}
    >
      {children}
      {shortcut ? (
        <span className="ml-auto font-mono text-[11px] text-brand-text-muted">{shortcut}</span>
      ) : null}
    </button>
  );
}
