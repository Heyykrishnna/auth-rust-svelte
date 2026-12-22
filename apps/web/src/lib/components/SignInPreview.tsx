'use client';

import { useEffect, useState } from 'react';
import { clsx } from 'clsx';

import { usePreviewStep } from './PreviewSequence';

const flows = [
  [
    'PKCE',
    'Code challenge',
    'Send the challenge with the request.',
    'Code exchange',
    'Check the verifier and issue tokens.'
  ],
  [
    'Google',
    'Google sign-in',
    'Choose a Google account.',
    'Identity linked',
    'Return to the app with a verified identity.'
  ],
  [
    'GitHub',
    'GitHub sign-in',
    'Authorize access on GitHub.',
    'Identity linked',
    'Match the GitHub account to a user.'
  ],
  [
    'TOTP',
    'Second factor',
    'Enter an authenticator code.',
    'Code verified',
    'Continue the sign-in flow.'
  ],
  [
    'Consent',
    'Review scopes',
    'Check what the app requests.',
    'Access granted',
    'Share only the approved scopes.'
  ]
] as const;

export function SignInPreview() {
  const [selection, setSelection] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const { active, pressed, paused } = usePreviewStep(0);
  const [sample, setSample] = useState(0);
  const playing = active && !paused && !pressed && hover === null;
  useEffect(() => {
    if (!playing || typeof window.matchMedia !== 'function') return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let timer: number | undefined;
    function sync() {
      window.clearInterval(timer);
      if (!reduced.matches && !document.hidden)
        timer = window.setInterval(() => setSample((i) => (i + 1) % flows.length), 1000);
    }
    sync();
    document.addEventListener('visibilitychange', sync);
    reduced.addEventListener('change', sync);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', sync);
      reduced.removeEventListener('change', sync);
    };
  }, [playing]);
  const current = hover ?? (playing ? sample : selection);
  return (
    <div
      className="group mx-auto flex w-full max-w-75 flex-1 flex-col gap-6"
      onPointerLeave={() => setHover(null)}
    >
      <div
        className="mx-auto grid w-full max-w-68 flex-1 grid-cols-2 items-center px-1 py-3"
        aria-live={playing ? 'off' : 'polite'}
      >
        {[0, 1].map((side) => (
          <div
            key={side}
            className={clsx(
              'relative grid rounded-2xl border p-3 shadow-sm motion-safe:transition-transform motion-safe:duration-[280ms] motion-safe:ease-out motion-safe:group-focus-within:rotate-0 motion-safe:group-hover:rotate-0 motion-safe:group-data-[active=true]:rotate-0 lg:py-5',
              side === 0
                ? 'mr-1 -rotate-3 border-zinc-200 bg-white text-zinc-900'
                : 'ml-1 translate-y-2 rotate-3 border-[#0055c9] bg-[#0070f3] text-white'
            )}
          >
            {flows.map(([label, request, detail, result, outcome], i) => (
              <div
                key={label}
                aria-hidden={current !== i}
                className={clsx(
                  'col-start-1 row-start-1 transition-opacity duration-200',
                  current === i ? 'opacity-100' : 'opacity-0'
                )}
              >
                <span className="font-mono text-[10px] opacity-75">
                  {side === 0 ? '01 / Request' : '02 / Result'}
                </span>
                <p className="mt-3 font-heading text-sm leading-tight font-semibold text-inherit">
                  {side === 0 ? request : result}
                </p>
                <p className="mt-1 text-[11px] leading-4 text-inherit opacity-80">
                  {side === 0 ? detail : outcome}
                </p>
              </div>
            ))}
          </div>
        ))}
      </div>
      <div
        role="group"
        aria-label="Sign-in flows"
        className="grid grid-cols-5 rounded-2xl border border-zinc-200 bg-white p-1 shadow-sm"
      >
        {flows.map(([label], i) => (
          <button
            type="button"
            key={label}
            aria-pressed={selection === i}
            onPointerEnter={(event) => {
              if (
                event.pointerType === 'mouse' &&
                window.matchMedia('(hover: hover) and (pointer: fine)').matches
              )
                setHover(i);
            }}
            onClick={() => {
              setSelection(i);
              setHover(null);
            }}
            onFocus={() => setHover(null)}
            className={clsx(
              'flex min-h-11 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-medium transition-colors duration-150 focus-visible:outline-blue-600',
              current === i ? 'bg-blue-50 text-blue-700' : 'text-zinc-600'
            )}
          >
            <span
              className={clsx(
                'size-1.5 rounded-full transition-colors',
                current === i ? 'bg-[#0070f3]' : 'bg-zinc-300'
              )}
            />
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
