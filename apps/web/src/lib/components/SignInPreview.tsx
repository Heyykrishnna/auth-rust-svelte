import { useState } from 'react';
import { SignInScreens } from './SignInScreens';
import { BrandFill } from './StackTile';

import { Frame, Steps, Timeline, usePlayback } from './PreviewPlayback';

const flows = [
  [
    'PKCE',
    ['Create challenge', 'The app sends a challenge and keeps the verifier.'],
    ['Return code', 'Signet redirects back with a single-use code.'],
    ['Issue tokens', 'The verifier matches the challenge. Tokens are issued.']
  ],
  [
    'Google',
    ['Choose an account', 'Select a Google identity for this app.'],
    ['Review access', 'Share your name and email with the app.'],
    ['Signed in with Google', 'Signet verifies the identity and starts a session.']
  ],
  [
    'GitHub',
    ['Connect GitHub', 'Select a GitHub account for this app.'],
    ['Authorize the app', 'Grant access to the requested profile details.'],
    ['Signed in with GitHub', 'The verified account is linked to a session.']
  ],
  [
    'TOTP',
    ['Open authenticator', 'Read the six-digit code on your device.'],
    ['Verify code', 'Signet checks the code for this time window.'],
    ['Second factor verified', 'The app can now open a verified session.']
  ],
  [
    'Consent',
    ['Review permissions', 'The app requests profile and email access.'],
    ['Approve scopes', 'Allow the app to read your profile and email.'],
    ['Access granted', 'The token includes only the approved scopes.']
  ]
] as const;

const secondaryTabs = [0, 3, 4] as const;
const secondaryPositions = ['translate-x-0', 'translate-x-full', 'translate-x-[200%]'];

export function SignInPreview({ active }: { active: boolean }) {
  const [selected, setSelected] = useState(0);
  const playback = usePlayback(active, 3);
  const secondaryIndex = secondaryTabs.indexOf(selected as (typeof secondaryTabs)[number]);

  function choose(i: number) {
    setSelected(i);
    playback.start();
  }

  return (
    <div role="group" aria-label="Sign-in flows" className="flex flex-1 flex-col">
      <div className="flex flex-1 flex-col justify-between gap-3 px-4 pb-4 sm:px-6">
        <div className="grid gap-2">
          <div className="grid grid-cols-2 gap-2">
            {(['google', 'github'] as const).map((provider, i) => (
              <button
                key={provider}
                type="button"
                aria-label={flows[i + 1][0]}
                aria-pressed={selected === i + 1}
                onClick={() => choose(i + 1)}
                className="flex min-h-10.5 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white text-xs font-medium text-zinc-900 shadow-2xs transition-[background-color,border-color,box-shadow,scale] duration-200 ease-out hover:border-zinc-300 hover:bg-zinc-50 focus-visible:outline-blue-600 aria-pressed:border-blue-300 aria-pressed:bg-blue-50/80 aria-pressed:text-blue-950 aria-pressed:shadow-none motion-safe:active:scale-[0.98] sm:text-sm"
              >
                <svg aria-hidden="true" className="size-4 shrink-0" viewBox="0 0 24 24">
                  <BrandFill icon={provider} />
                </svg>
                <span>{flows[i + 1][0]}</span>
              </button>
            ))}
          </div>
          <div className="relative isolate grid grid-cols-3 rounded-xl border border-zinc-200/70 bg-zinc-100 p-1">
            {secondaryIndex >= 0 && (
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute inset-y-1 left-1 -z-10 w-[calc(33.333%-2.67px)] rounded-lg bg-white shadow-xs ring-1 ring-black/5 motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-modal-enter ${secondaryPositions[secondaryIndex]}`}
              />
            )}
            {secondaryTabs.map((i) => (
              <button
                key={i}
                type="button"
                onClick={() => choose(i)}
                aria-pressed={selected === i}
                className="min-h-9.5 cursor-pointer rounded-lg text-xs font-medium text-zinc-600 transition-colors duration-150 hover:text-zinc-950 focus-visible:outline-blue-600 aria-pressed:text-zinc-950"
              >
                {flows[i][0]}
              </button>
            ))}
          </div>
        </div>
        <SignInScreens
          selected={flows[selected][0]}
          step={playback.step}
          advance={() => (playback.step < 0 ? playback.start() : playback.seek(playback.step + 1))}
        />
        <Steps playback={playback} />
        <div className="grid min-h-14 items-start" aria-live="polite" aria-atomic="true">
          <Frame visible={playback.step === -1}>
            <p className="text-sm font-semibold text-zinc-950">Preview a sign-in</p>
            <p className="mt-1 text-xs leading-5 text-zinc-600">
              Choose a flow to see how it works inside your app.
            </p>
          </Frame>
          {flows.map(([label, ...stages], i) =>
            stages.map(([title, detail], n) => (
              <Frame key={label + n} visible={selected === i && playback.step === n}>
                <p className="text-sm font-semibold text-zinc-950">{title}</p>
                <p className="mt-1 text-xs leading-5 text-zinc-600">{detail}</p>
              </Frame>
            ))
          )}
        </div>
      </div>
      <Timeline playback={playback} label={'Play ' + flows[selected][0]} />
    </div>
  );
}
