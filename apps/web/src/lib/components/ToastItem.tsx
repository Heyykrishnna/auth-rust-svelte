'use client';

import { useEffect, useState } from 'react';
import type { ToastType } from '$lib/stores/toast';

interface ToastItemProps {
  message: string;
  type: ToastType;
  duration: number;
  monochrome?: boolean;
  onDismiss: () => void;
}

const STYLES: Record<
  ToastType,
  { label: string; color: string; border: string; iconBg: string; bar: string }
> = {
  success: {
    label: 'Success',
    color: 'text-emerald-400',
    border: 'border-emerald-500/30',
    iconBg: 'bg-emerald-500/15',
    bar: 'bg-emerald-500'
  },
  error: {
    label: 'Error',
    color: 'text-red-400',
    border: 'border-red-500/30',
    iconBg: 'bg-red-500/15',
    bar: 'bg-red-500'
  },
  warning: {
    label: 'Warning',
    color: 'text-amber-400',
    border: 'border-amber-500/30',
    iconBg: 'bg-amber-500/15',
    bar: 'bg-amber-500'
  },
  info: {
    label: 'Information',
    color: 'text-[#296FF0]',
    border: 'border-[#296FF0]/30',
    iconBg: 'bg-[#296FF0]/15',
    bar: 'bg-[#296FF0]'
  }
};

export function ToastItem({
  message,
  type,
  duration,
  monochrome = false,
  onDismiss
}: ToastItemProps) {
  const style = monochrome
    ? {
        label: STYLES[type].label,
        color: 'text-white',
        border: 'border-neutral-600',
        iconBg: 'bg-neutral-800',
        bar: 'bg-neutral-400'
      }
    : STYLES[type];

  const [remaining, setRemaining] = useState(duration);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (duration <= 0) return;

    let previous = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      if (!hovered && !focused) {
        setRemaining((prev) => {
          const next = Math.max(0, prev - (now - previous));
          if (next === 0) {
            clearInterval(timer);
            setTimeout(onDismiss, 0);
          }
          return next;
        });
      }
      previous = now;
    }, 80);

    return () => clearInterval(timer);
  }, [duration, hovered, focused, onDismiss]);

  return (
    <li
      className="pointer-events-auto relative isolate min-w-0 overflow-hidden rounded-xl border border-brand-border bg-[#181818] text-white shadow-2xl transition-[opacity,transform] transition-colors duration-200 ease-out motion-safe:starting:translate-y-2 motion-safe:starting:opacity-0"
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) =>
        setFocused(
          event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)
        )
      }
    >
      <div className="flex min-w-0 items-start gap-3 p-4">
        <span
          className={`grid size-8 shrink-0 place-items-center rounded-lg ${style.iconBg} ${style.color}`}
          aria-hidden="true"
        >
          {type === 'success' ? (
            <svg
              className="size-4"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3.5 8.5L6.5 11.5L12.5 4.5" />
            </svg>
          ) : type === 'error' ? (
            <svg
              className="size-4"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 4L12 12M12 4L4 12" />
            </svg>
          ) : type === 'warning' ? (
            <svg
              className="size-4"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M8 3V9M8 12.5V13" />
            </svg>
          ) : (
            <svg
              className="size-4"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M8 7.5V12M8 4V4.5" />
            </svg>
          )}
        </span>

        <div className="min-w-0 flex-1 pt-0.5" role={type === 'error' ? 'alert' : 'status'}>
          <p className={`text-xs font-semibold ${style.color}`}>{style.label}</p>
          <p className="mt-0.5 text-sm leading-snug wrap-break-word text-brand-text-primary">
            {message}
          </p>
        </div>

        <button
          type="button"
          className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded border-0 bg-transparent p-0 text-zinc-400 transition-colors hover:text-white"
          onClick={onDismiss}
          aria-label="Dismiss notification"
        >
          <svg
            className="size-3.5"
            viewBox="0 0 14 14"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          >
            <path d="M2 2L12 12M12 2L2 12" />
          </svg>
        </button>
      </div>

      {duration > 0 ? (
        <div className="absolute inset-x-0 bottom-0 h-0.5 w-full bg-zinc-800">
          <div
            className={`h-full ${style.bar} origin-left transition-transform duration-100 ease-linear`}
            style={{ transform: `scaleX(${remaining / duration})` }}
          />
        </div>
      ) : null}
    </li>
  );
}
