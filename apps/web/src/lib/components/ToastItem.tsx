'use client';

import { useEffect, useRef, useState } from 'react';
import { clsx } from 'clsx';
import type { ToastType } from '$lib/stores/toast';

interface ToastItemProps {
  message: string;
  type: ToastType;
  duration: number;
  monochrome?: boolean;
  onDismiss: () => void;
}

const STYLES: Record<ToastType, { label: string; color: string; border: string; iconBg: string }> =
  {
    success: {
      label: 'Success',
      color: 'text-emerald-400',
      border: 'border-emerald-500/25',
      iconBg: 'bg-emerald-500/15'
    },
    error: {
      label: 'Error',
      color: 'text-red-400',
      border: 'border-red-500/25',
      iconBg: 'bg-red-500/15'
    },
    warning: {
      label: 'Warning',
      color: 'text-amber-400',
      border: 'border-amber-500/25',
      iconBg: 'bg-amber-500/15'
    },
    info: {
      label: 'Information',
      color: 'text-blue-400',
      border: 'border-blue-500/25',
      iconBg: 'bg-blue-500/15'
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
        color: 'text-zinc-100',
        border: 'border-zinc-800',
        iconBg: 'bg-zinc-800/90'
      }
    : STYLES[type];

  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const remainingRef = useRef(duration);
  const startedAtRef = useRef(0);
  const onDismissRef = useRef(onDismiss);

  useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => {
    remainingRef.current = duration;
  }, [duration]);

  useEffect(() => {
    if (duration <= 0 || hovered || focused) return;
    if (remainingRef.current <= 0) {
      onDismissRef.current();
      return;
    }

    startedAtRef.current = performance.now();
    const timer = window.setTimeout(() => {
      remainingRef.current = 0;
      onDismissRef.current();
    }, remainingRef.current);

    return () => {
      window.clearTimeout(timer);
      const elapsed = performance.now() - startedAtRef.current;
      remainingRef.current = Math.max(0, remainingRef.current - elapsed);
    };
  }, [duration, hovered, focused]);

  return (
    <li
      className={clsx(
        'pointer-events-auto relative isolate min-w-0 overflow-hidden rounded-xl border bg-zinc-900/95 text-white shadow-[0_14px_32px_-10px_rgba(0,0,0,0.65)] backdrop-blur-md transition-[opacity,transform,border-color] duration-200 ease-out motion-safe:starting:translate-y-2 motion-safe:starting:opacity-0',
        style.border
      )}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) =>
        setFocused(
          event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)
        )
      }
    >
      <div className="flex min-w-0 items-start gap-3 px-4 py-3.5">
        <span
          className={clsx(
            'grid size-8 shrink-0 place-items-center rounded-lg border border-white/6',
            style.iconBg,
            style.color
          )}
          aria-hidden="true"
        >
          {type === 'success' ? (
            <svg
              className="size-4"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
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
              strokeWidth="1.9"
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
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M8 3.5V9M8 12.25V12.75" />
            </svg>
          ) : (
            <svg
              className="size-4"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M8 7.5V12M8 4V4.5" />
            </svg>
          )}
        </span>

        <div className="min-w-0 flex-1" role={type === 'error' ? 'alert' : 'status'}>
          <p className={clsx('text-[13px] leading-5 font-medium', style.color)}>{style.label}</p>
          <p className="mt-0.5 text-[13px] leading-5 wrap-break-word text-zinc-300">{message}</p>
        </div>

        <button
          type="button"
          className="-mr-1.5 inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent p-0 text-zinc-400 transition-colors hover:bg-zinc-800/70 hover:text-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-400"
          onClick={onDismiss}
          aria-label="Dismiss notification"
        >
          <svg
            className="size-3.5"
            viewBox="0 0 14 14"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          >
            <path d="M2.5 2.5L11.5 11.5M11.5 2.5L2.5 11.5" />
          </svg>
        </button>
      </div>
    </li>
  );
}
