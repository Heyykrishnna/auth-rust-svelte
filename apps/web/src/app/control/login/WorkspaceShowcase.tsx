'use client';

import { useEffect, useState } from 'react';
import { clsx } from 'clsx';
import { CapabilityPattern } from '$lib/components/CapabilityPattern';
import { feedbackRowOne } from '$lib/feedback';

export function WorkspaceShowcase() {
  const [index, setIndex] = useState(0);
  const [manualPaused, setManualPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const playing = enabled && !manualPaused && !hovered;

  useEffect(() => {
    const desktop = window.matchMedia(
      '(min-width: 64rem) and (prefers-reduced-motion: no-preference)'
    );
    const sync = () => setEnabled(desktop.matches && !document.hidden);
    sync();
    desktop.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      desktop.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => setIndex((index + 1) % feedbackRowOne.length), 4000);
    return () => window.clearTimeout(timer);
  }, [index, playing]);

  return (
    <aside
      aria-label="Customer feedback"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="relative isolate hidden min-h-0 min-w-0 place-items-center overflow-visible bg-brand-surface lg:grid"
    >
      <CapabilityPattern tone="dark" className="inset-y-0 right-0 -left-10 -z-10" />
      <div className="relative z-10 w-[68%] max-w-108">
        <svg aria-hidden="true" className="mb-6 h-4 w-5 fill-blue-500/80" viewBox="0 0 32 24">
          <path d="M0 24v-9C0 7 4 2 12 0v4c-4 2-6 5-6 9h7v11Zm18 0v-9c0-8 4-13 12-15v4c-4 2-6 5-6 9h7v11Z" />
        </svg>
        <div className="grid">
          {feedbackRowOne.map(({ quote, author, role, avatar }, i) => (
            <figure
              key={author}
              aria-hidden={index !== i}
              className={clsx(
                'col-start-1 row-start-1 flex min-w-0 flex-col justify-between gap-7 transition-opacity duration-300 ease-out motion-reduce:transition-none',
                index === i
                  ? 'opacity-100 delay-75 motion-reduce:delay-0'
                  : 'pointer-events-none opacity-0 select-none'
              )}
            >
              <blockquote className="font-heading text-[clamp(1.3rem,1.8vw,1.75rem)] leading-[1.34] font-medium tracking-[-0.02em] text-pretty text-zinc-100">
                {quote}
              </blockquote>
              <figcaption className="flex items-center gap-3.5">
                <img
                  src={avatar}
                  alt={author}
                  width={44}
                  height={44}
                  className="size-11 shrink-0 rounded-lg border border-zinc-800 bg-zinc-900 object-cover object-top"
                />
                <span className="grid gap-0.5 text-sm font-medium text-zinc-100">
                  {author}
                  <span className="text-xs font-normal text-zinc-400">{role}</span>
                </span>
              </figcaption>
            </figure>
          ))}
        </div>
        <div className="mt-5 flex items-center gap-2">
          {feedbackRowOne.map(({ author }, i) => (
            <button
              key={author}
              type="button"
              aria-label={'Show feedback from ' + author}
              aria-pressed={i === index}
              onClick={() => setIndex(i)}
              className="group flex h-11 w-8 cursor-pointer items-center justify-start rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
            >
              <span className="h-0.5 w-8 rounded-full bg-zinc-800 transition-colors duration-200 group-hover:bg-zinc-500 group-aria-pressed:bg-blue-500" />
            </button>
          ))}
          <button
            type="button"
            aria-label={manualPaused ? 'Play feedback' : 'Pause feedback'}
            aria-pressed={manualPaused}
            onClick={() => setManualPaused((prev) => !prev)}
            className="ml-1 flex size-8 cursor-pointer items-center justify-center rounded-sm text-zinc-500 transition-colors duration-200 hover:text-zinc-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
          >
            {manualPaused ? (
              <svg aria-hidden="true" viewBox="0 0 12 12" className="size-3 fill-current">
                <path d="M3 2.25v7.5l6.5-3.75L3 2.25Z" />
              </svg>
            ) : (
              <svg aria-hidden="true" viewBox="0 0 12 12" className="size-3 fill-current">
                <path d="M3 2.25h2v7.5H3v-7.5Zm4 0h2v7.5H7v-7.5Z" />
              </svg>
            )}
          </button>
        </div>
      </div>
      <div className="pointer-events-none absolute bottom-6 text-xs text-zinc-400 [@media(max-height:500px)]:hidden">
        © {new Date().getFullYear()} Signet
      </div>
    </aside>
  );
}
