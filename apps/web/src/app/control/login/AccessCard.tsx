'use client';

import { useLayoutEffect, useRef, type ReactNode } from 'react';

export function AccessCard({ children }: { children: ReactNode }) {
  const frame = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const viewport = frame.current;
    const body = content.current;
    if (!viewport || !body || typeof ResizeObserver === 'undefined') return;

    const measure = () => {
      viewport.style.height = `${body.getBoundingClientRect().height}px`;
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(body);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      aria-label="Workspace access"
      className="mx-auto w-full max-w-100 translate-y-[max(0px,50cqh-50%)] overflow-clip rounded-2xl border border-zinc-800 bg-brand-surface shadow-xl shadow-black/15"
    >
      <div
        ref={frame}
        className="motion-safe:transition-[height] motion-safe:duration-400 motion-safe:ease-out"
      >
        <div ref={content} className="px-5 py-7 sm:p-8 [@media(max-height:740px)]:py-4">
          {children}
        </div>
      </div>
    </section>
  );
}
