'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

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
  const [active, setActive] = useState(-1);

  const selection = options.findIndex((option) => option.value === value);
  const unavailable = disabled || options.length === 0;
  const isOpen = open && !unavailable;

  useEffect(() => {
    if (!isOpen) return;

    function handlePointerDown(event: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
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
        className="peer inline-flex h-9 w-full min-w-0 cursor-pointer items-center justify-between gap-3 rounded-lg border border-brand-border-hover bg-brand-surface-input px-3 text-left text-sm text-brand-text-primary transition-colors hover:border-brand-border-strong hover:bg-brand-surface-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action-focus disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span className="min-w-0 truncate">{options[selection]?.label ?? placeholder}</span>
        <svg
          className="size-4 shrink-0 text-brand-text-secondary"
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

      {isOpen ? (
        <div
          ref={listRef}
          id={id}
          role="listbox"
          aria-label={label}
          className="absolute start-0 top-full z-50 mt-1 max-h-60 w-full min-w-40 overflow-y-auto overscroll-contain rounded-lg border border-brand-border-hover bg-brand-surface-raised p-1 text-brand-text-primary shadow-xl duration-150 ease-out peer-focus-visible:transition-none motion-safe:transition-[opacity,transform] motion-safe:starting:-translate-y-1 motion-safe:starting:opacity-0"
        >
          {options.map((option, index) => (
            <button
              key={option.value}
              type="button"
              role="option"
              id={`${id}-${index}`}
              tabIndex={-1}
              aria-selected={option.value === value}
              onClick={() => choose(index)}
              className={`flex min-h-9 w-full cursor-pointer items-center justify-between gap-3 rounded-md border-0 bg-transparent px-2.5 py-1.5 text-left text-sm wrap-anywhere text-brand-text-primary hover:bg-brand-surface-alt ${
                active === index ? 'bg-brand-surface-alt' : ''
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
