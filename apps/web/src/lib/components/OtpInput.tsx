'use client';

import { useImperativeHandle, useRef, useState, type ClipboardEvent, type Ref } from 'react';

export interface OtpInputHandle {
  focus: () => void;
}

interface OtpInputProps {
  value?: string;
  disabled?: boolean;
  invalid?: boolean;
  onChange?: (code: string) => void;
  onComplete?: (code: string) => void;
  ref?: Ref<OtpInputHandle>;
}

const DIGIT_COUNT = 6;
const FIRST_GROUP = [0, 1, 2];
const SECOND_GROUP = [3, 4, 5];

export function OtpInput({
  value = '',
  disabled = false,
  invalid = false,
  onChange,
  onComplete,
  ref
}: OtpInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);
  const [cursor, setCursor] = useState(0);

  useImperativeHandle(ref, () => ({
    focus: () => inputRef.current?.focus()
  }));

  function syncSelection(nextLen = value.length) {
    const pos = inputRef.current?.selectionStart ?? nextLen;
    setCursor(Math.min(pos, DIGIT_COUNT - 1));
  }

  function update(raw: string, position: number) {
    const next = raw.replace(/\D/g, '').slice(0, DIGIT_COUNT);
    const nextPosition = Math.min(raw.slice(0, position).replace(/\D/g, '').length, next.length);
    if (inputRef.current) {
      if (inputRef.current.value !== next) {
        inputRef.current.value = next;
      }
      inputRef.current.setSelectionRange(nextPosition, nextPosition);
    }
    const changed = next !== value;
    onChange?.(next);
    setCursor(Math.min(nextPosition, DIGIT_COUNT - 1));
    if (changed && next.length === DIGIT_COUNT) {
      onComplete?.(next);
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    const digits = event.clipboardData?.getData('text').replace(/\D/g, '').slice(0, DIGIT_COUNT);
    if (!digits) return;
    event.preventDefault();
    if (digits.length === DIGIT_COUNT) {
      update(digits, DIGIT_COUNT);
      return;
    }
    const start = inputRef.current?.selectionStart ?? value.length;
    const end = inputRef.current?.selectionEnd ?? start;
    update(value.slice(0, start) + digits + value.slice(end), start + digits.length);
  }

  function renderSlot(index: number) {
    const isCurrent = focused && cursor === index;
    return (
      <span
        key={index}
        aria-hidden="true"
        className={`grid h-13 min-w-0 flex-1 place-items-center rounded-xl border bg-brand-surface-card font-mono text-xl font-bold text-brand-text-primary transition-colors sm:h-15 sm:text-2xl ${
          invalid
            ? 'border-brand-danger ring-2 ring-brand-danger/30'
            : isCurrent
              ? 'border-action ring-2 ring-action/40'
              : 'border-brand-border-hover'
        } ${disabled ? 'opacity-50' : ''}`}
      >
        {value[index] ? (
          value[index]
        ) : isCurrent ? (
          <span className="h-5 w-0.5 rounded-full bg-action motion-safe:animate-pulse" />
        ) : null}
      </span>
    );
  }

  return (
    <div className="relative flex w-full max-w-sm items-center justify-center gap-2 sm:gap-3">
      <input
        ref={inputRef}
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        aria-label="Six-digit verification code"
        aria-invalid={invalid}
        disabled={disabled}
        value={value}
        pattern="[0-9]{6}"
        required
        onChange={(e) =>
          update(
            e.currentTarget.value,
            e.currentTarget.selectionStart ?? e.currentTarget.value.length
          )
        }
        onPaste={handlePaste}
        onSelect={() => syncSelection()}
        onKeyUp={() => syncSelection()}
        onClick={() => syncSelection()}
        onFocus={() => {
          setFocused(true);
          syncSelection();
        }}
        onBlur={() => setFocused(false)}
        className="absolute inset-0 z-10 size-full cursor-pointer rounded-xl text-transparent caret-transparent opacity-0 disabled:cursor-not-allowed"
      />
      <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
        {FIRST_GROUP.map((index) => renderSlot(index))}
      </div>
      <span className="h-0.5 w-2 rounded-full bg-zinc-600" aria-hidden="true" />
      <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
        {SECOND_GROUP.map((index) => renderSlot(index))}
      </div>
    </div>
  );
}
