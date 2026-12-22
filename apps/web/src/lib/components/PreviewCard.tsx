'use client';

import { type ReactNode } from 'react';
import { clsx } from 'clsx';

import { usePreviewStep } from './PreviewSequence';

interface PreviewCardProps {
  step?: number;
  title: string;
  className: string;
  children: ReactNode;
}

export function PreviewCard({ title, className, children, step }: PreviewCardProps) {
  const { active, pressed, select, events } = usePreviewStep(step);
  return (
    <article
      data-active={active}
      data-step={step}
      {...events}
      className={clsx(
        'group relative min-w-0 overflow-hidden rounded-3xl border p-5 transition-colors duration-[280ms] data-[active=true]:border-blue-300 sm:p-7',
        className
      )}
    >
      {children}
      <button
        type="button"
        aria-label={`Preview ${title}`}
        aria-pressed={pressed}
        className="absolute inset-0 z-10 cursor-pointer rounded-3xl outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-inset"
        onClick={(event) => select(!pressed, event.detail > 0)}
        onBlur={() => select(false)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') select(false);
        }}
      />
    </article>
  );
}
