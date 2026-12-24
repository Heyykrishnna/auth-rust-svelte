'use client';

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type TransitionEvent
} from 'react';
import { controlSurface } from './controlStyles';

interface DropdownOption<Value extends string> {
  value: Value;
  label: string;
}

interface DropdownProps<Value extends string> {
  label: string;
  options: readonly DropdownOption<Value>[];
  value: Value;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  onChange?: (value: Value) => void;
}

export function Dropdown<Value extends string>({
  label,
  options,
  value,
  placeholder = 'Select an option',
  disabled = false,
  className = '',
  onChange
}: DropdownProps<Value>) {
  const id = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef('');
  const lastKeyAtRef = useRef(0);

  const [open, setOpen] = useState(false);
  const [prevIsOpen, setPrevIsOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [active, setActive] = useState(-1);

  const selection = options.findIndex((option) => option.value === value);
  const unavailable = disabled || options.length === 0;
  const isOpen = open && !unavailable;

  if (isOpen !== prevIsOpen) {
    setPrevIsOpen(isOpen);
    setClosing(!isOpen);
  }

  const visible = isOpen || closing;

  useLayoutEffect(() => {
    const trigger = triggerRef.current;
    const list = listRef.current;
    if (!trigger || !list) return;

    if (!isOpen) {
      if (typeof list.matches === 'function' && list.matches(':popover-open')) {
        list.hidePopover?.();
      }
      return;
    }

    if (!list.showPopover) return;

    const place = () => {
      const rect = trigger.getBoundingClientRect();
      const gutter = 12;
      const width = Math.min(
        Math.max(rect.width, 160),
        document.documentElement.clientWidth - 2 * gutter
      );
      const left = getComputedStyle(trigger).direction === 'rtl' ? rect.right - width : rect.left;
      const viewport = window.visualViewport;
      const top = viewport?.offsetTop ?? 0;
      const below = top + (viewport?.height ?? window.innerHeight) - rect.bottom - gutter;
      const above = rect.top - top - gutter;
      list.style.width = width + 'px';
      const up = below < Math.min(240, list.scrollHeight + 2) && above > below;
      list.style.left =
        Math.max(gutter, Math.min(left, document.documentElement.clientWidth - width - gutter)) +
        'px';
      list.style.maxHeight = Math.max(0, Math.min(240, up ? above : below)) + 'px';
      list.style.top = (up ? rect.top - list.offsetHeight - 6 : rect.bottom + 6) + 'px';
      list.style.setProperty('--transform-origin', up ? 'bottom center' : 'top center');
    };
    list.popover = 'manual';
    list.showPopover();
    place();
    const reposition = (event: Event) => {
      if (event.target !== list) place();
    };
    window.addEventListener('resize', place);
    window.visualViewport?.addEventListener('resize', place);
    window.addEventListener('scroll', reposition, true);
    return () => {
      window.removeEventListener('resize', place);
      window.visualViewport?.removeEventListener('resize', place);
      window.removeEventListener('scroll', reposition, true);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!closing) return;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(() => setClosing(false), reduced ? 0 : 220);
    return () => window.clearTimeout(timer);
  }, [closing]);

  function handleTransitionEnd(event: TransitionEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget && !isOpen && event.propertyName === 'transform') {
      setClosing(false);
    }
  }

  useEffect(() => {
    if (!isOpen) return;

    function handlePointerDown(event: PointerEvent) {
      if (
        containerRef.current &&
        event.target instanceof Node &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
        setActive(-1);
        searchRef.current = '';
      }
    }

    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [isOpen]);

  function activate(index: number) {
    setActive(index);
    requestAnimationFrame(() => {
      listRef.current
        ?.querySelectorAll('[role="option"]')
        .item(index)
        ?.scrollIntoView?.({ block: 'nearest' });
    });
  }

  function closeList(restoreFocus = false) {
    setOpen(false);
    setActive(-1);
    searchRef.current = '';
    if (restoreFocus) {
      triggerRef.current?.focus({ preventScroll: true });
    }
  }

  function choose(index: number) {
    const option = options[index];
    if (!option || unavailable) return;
    closeList(true);
    if (option.value !== value) {
      onChange?.(option.value);
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (unavailable) return;
    const key = event.key;

    if (key === 'Escape' && isOpen) {
      event.preventDefault();
      event.stopPropagation();
      closeList(true);
      return;
    }

    if (key === 'Tab') {
      if (isOpen) closeList(false);
      return;
    }

    if (isOpen && (key === 'Enter' || key === ' ')) {
      event.preventDefault();
      choose(active >= 0 ? active : Math.max(selection, 0));
      return;
    }

    const printable =
      key.length === 1 && key !== ' ' && !event.altKey && !event.ctrlKey && !event.metaKey;
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(key) && !printable) return;

    event.preventDefault();
    if (!isOpen) {
      setOpen(true);
    }

    const current = isOpen ? active : selection;
    const last = options.length - 1;

    if (key === 'Home') activate(0);
    else if (key === 'End') activate(last);
    else if (key === 'ArrowDown') {
      activate(isOpen ? Math.min(current + 1, last) : Math.max(current, 0));
    } else if (key === 'ArrowUp') {
      activate(isOpen ? Math.max(current - 1, 0) : current < 0 ? last : current);
    } else {
      const now = performance.now();
      const letter = key.toLocaleLowerCase();
      const repeated = now - lastKeyAtRef.current < 600 && searchRef.current === letter;
      searchRef.current =
        now - lastKeyAtRef.current < 600 && !repeated ? `${searchRef.current}${letter}` : letter;
      lastKeyAtRef.current = now;
      const start = repeated ? current + 1 : 0;
      for (let offset = 0; offset < options.length; offset++) {
        const index = (start + offset) % options.length;
        if (options[index].label.toLocaleLowerCase().startsWith(searchRef.current)) {
          activate(index);
          break;
        }
      }
    }
  }

  return (
    <div ref={containerRef} className={`relative inline-grid min-w-0 ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-label={label}
        aria-controls={id}
        aria-expanded={isOpen}
        aria-activedescendant={isOpen && active >= 0 ? `${id}-${active}` : undefined}
        disabled={unavailable}
        onClick={() => {
          if (unavailable) return;
          if (isOpen) {
            closeList(false);
          } else {
            setOpen(true);
            activate(Math.max(selection, 0));
          }
        }}
        onKeyDown={handleKeyDown}
        className={`${controlSurface} peer group inline-flex h-10 w-full cursor-pointer items-center justify-between gap-2 px-3 text-start text-sm font-medium outline-none aria-expanded:border-action aria-expanded:ring-3 aria-expanded:ring-action/12`}
      >
        <span className="min-w-0 truncate">{options[selection]?.label ?? placeholder}</span>
        <svg
          className="size-4 shrink-0 text-brand-text-secondary group-focus-visible:transition-none group-aria-expanded:rotate-180 motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-out"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="m4 6 4 4 4-4"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {visible ? (
        <div
          ref={listRef}
          id={id}
          role="listbox"
          aria-label={label}
          aria-hidden={!isOpen}
          inert={!isOpen}
          data-open={isOpen ? 'true' : 'false'}
          onTransitionEnd={handleTransitionEnd}
          className="absolute inset-s-0 top-full z-50 mt-1 max-h-60 w-full min-w-40 overflow-y-auto overscroll-contain rounded-xl border border-brand-border bg-brand-surface-card p-1 text-brand-text-primary shadow-[0_8px_24px_-6px_rgb(16_24_40/0.16),0_2px_5px_rgb(16_24_40/0.05)] peer-focus-visible:transition-none data-[open=false]:pointer-events-none motion-reduce:transition-none [[popover]]:fixed [[popover]]:inset-auto [[popover]]:m-0 [[popover]]:min-w-0"
        >
          {options.map((option, index) => (
            <button
              key={option.value}
              type="button"
              role="option"
              id={`${id}-${index}`}
              tabIndex={-1}
              aria-selected={option.value === value}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(index)}
              className={`flex min-h-9 w-full cursor-pointer items-center justify-between gap-3 rounded-lg border-0 px-2.5 py-2 text-start text-sm wrap-anywhere transition-colors duration-150 hover:bg-brand-surface-alt aria-selected:font-medium aria-selected:text-brand-lime ${
                active === index ? 'bg-brand-surface-alt' : 'bg-transparent'
              }`}
            >
              <span>{option.label}</span>
              {option.value === value ? (
                <svg
                  className="size-4 shrink-0 text-chart"
                  viewBox="0 0 16 16"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="m3 8 3 3 7-7"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              ) : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
