'use client';

import {
  useImperativeHandle,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
  type Ref
} from 'react';
import { CopyButton } from '$lib/components/CopyButton';
import { DeleteButton } from '$lib/components/DeleteButton';

export interface UriListManagerHandle {
  flushPending: () => string[];
}

interface UriListManagerProps {
  title: string;
  placeholder?: string;
  items: string[];
  disabled?: boolean;
  kind?: 'origin' | 'redirect' | 'logout';
  onChange?: (items: string[]) => void;
  ref?: Ref<UriListManagerHandle>;
}

export function UriListManager({
  title,
  placeholder,
  items,
  disabled = false,
  kind = 'origin',
  onChange,
  ref
}: UriListManagerProps) {
  const [inputValue, setInputValue] = useState('');

  function mergeRaw(raw: string): string[] {
    const parts = raw
      .split(/[\n,]/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    if (parts.length === 0) return items;
    const next = [...items];
    for (const p of parts) {
      if (!next.includes(p)) {
        next.push(p);
      }
    }
    onChange?.(next);
    return next;
  }

  useImperativeHandle(ref, () => ({
    flushPending: () => {
      if (inputValue.trim()) {
        const merged = mergeRaw(inputValue);
        setInputValue('');
        return merged;
      }
      return items;
    }
  }));

  function handleAddClick() {
    if (disabled || !inputValue.trim()) return;
    mergeRaw(inputValue);
    setInputValue('');
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault();
      handleAddClick();
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    const pasted = event.clipboardData?.getData('text');
    if (pasted && (pasted.includes('\n') || pasted.includes(','))) {
      event.preventDefault();
      mergeRaw(pasted);
    }
  }

  function removeItem(index: number) {
    if (disabled) return;
    const next = items.filter((_, i) => i !== index);
    onChange?.(next);
  }

  return (
    <div className="flex flex-col gap-2.5 task-surface p-3.5 sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          {kind === 'origin' ? (
            <svg
              className="size-3.5 shrink-0 text-[#296FF0]"
              viewBox="0 0 256 256"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M128 24a104 104 0 1 0 104 104A104.11 104.11 0 0 0 128 24Zm-16 191.63A88.39 88.39 0 0 1 40.37 144H80a142.39 142.39 0 0 0 32 71.63Zm-40-87.63H40a88 88 0 0 1 72-87.63A142.39 142.39 0 0 0 72 128Zm56 88a126.44 126.44 0 0 1-23.76-72h47.52A126.44 126.44 0 0 1 128 216Zm-23.76-88a126.44 126.44 0 0 1 23.76-72 126.44 126.44 0 0 1 23.76 72Zm39.76-72A88 88 0 0 1 216 128h-32a142.39 142.39 0 0 0-40-72Zm0 88h32a88.39 88.39 0 0 1-71.63 71.63A142.39 142.39 0 0 0 144 144Z" />
            </svg>
          ) : kind === 'redirect' ? (
            <svg
              className="size-3.5 shrink-0 text-[#296FF0]"
              viewBox="0 0 256 256"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M224 104a8 8 0 0 1-16 0V59.31l-66.34 66.35a8 8 0 0 1-11.32-11.32L196.69 48H152a8 8 0 0 1 0-16h72a8 8 0 0 1 8 8Zm-40 40a8 8 0 0 0-8 8v56H48V80h56a8 8 0 0 0 0-16H48a16 16 0 0 0-16 16v128a16 16 0 0 0 16 16h128a16 16 0 0 0 16-16v-56a8 8 0 0 0-8-8Z" />
            </svg>
          ) : (
            <svg
              className="size-3.5 shrink-0 text-[#296FF0]"
              viewBox="0 0 256 256"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M120 128a8 8 0 0 1-8 8H40a8 8 0 0 1 0-16h72a8 8 0 0 1 8 8Zm-69.66-42.34a8 8 0 0 0 11.32-11.32l-32-32a8 8 0 0 0-11.32 0l-32 32a8 8 0 0 0 11.32 11.32L24 59.31V96a8 8 0 0 0 16 0V59.31Zm173.66-45.66h-88a16 16 0 0 0-16 16v32a8 8 0 0 0 16 0V56h88v144h-88v-32a8 8 0 0 0-16 0v32a16 16 0 0 0 16 16h88a16 16 0 0 0 16-16V56a16 16 0 0 0-16-16Z" />
            </svg>
          )}
          <span className="truncate text-xs font-semibold tracking-tight text-white">{title}</span>
        </div>
      </div>

      <div className="flex w-full items-center">
        <input
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.currentTarget.value)}
          placeholder={placeholder}
          disabled={disabled}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          className="h-8 min-w-0 flex-1 rounded-l-md border border-r-0 border-brand-border-hover bg-brand-surface-input px-2.5 font-mono text-xs text-brand-text-primary outline-none placeholder:text-brand-text-muted focus:border-[#296FF0] focus:ring-1 focus:ring-[#296FF0]"
        />
        <button
          type="button"
          className="inline-flex h-8 shrink-0 action-button items-center gap-1 rounded-r-md px-2.5 text-xs font-semibold"
          disabled={disabled}
          onClick={handleAddClick}
        >
          <svg
            width="12"
            height="12"
            viewBox="0 0 12 12"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <path
              d="M6 2V10M2 6H10"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
          <span>Add</span>
        </button>
      </div>

      <div className="flex max-h-38 min-h-24 flex-col gap-1.5 overflow-y-auto overscroll-contain rounded-md border border-brand-border bg-brand-surface/70 p-1.5">
        {items.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center py-4 text-center">
            <span className="text-xs font-normal text-brand-text-muted">No URIs added</span>
            <span className="mt-0.5 text-[10px] text-brand-text-subtle">
              Type above and click Add or press Enter
            </span>
          </div>
        ) : (
          items.map((item, index) => (
            <div
              key={`${item}-${index}`}
              className="flex items-center justify-between gap-1.5 rounded border border-brand-border bg-brand-surface-card px-2 py-1 text-xs transition-colors hover:border-brand-border-hover"
            >
              <span className="min-w-0 flex-1 truncate font-mono text-xs text-white" title={item}>
                {item}
              </span>
              <div className="flex shrink-0 items-center gap-0.5">
                <CopyButton value={item} label={`Copy ${item}`} />
                <DeleteButton
                  label={`Remove ${item}`}
                  disabled={disabled}
                  onClick={() => removeItem(index)}
                />
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
