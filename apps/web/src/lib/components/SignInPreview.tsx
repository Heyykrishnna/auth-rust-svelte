import { useState } from 'react';
import { clsx } from 'clsx';
import { BrandFill } from './StackTile';

const flows = [
  ['PKCE', 'Code challenge', 'Verify the challenge before exchanging the code.'],
  ['Google', 'Google sign-in', 'Choose a Google account to continue.'],
  ['GitHub', 'GitHub sign-in', 'Authorize access to your GitHub identity.'],
  ['TOTP', 'Second factor', 'Verify a six-digit authenticator code.'],
  ['Consent', 'Review scopes', 'Share only the approved information.']
];

export function SignInPreview() {
  const [selected, setSelected] = useState(0);
  return (
    <div role="group" aria-label="Sign-in flows" className="space-y-3">
      {(['google', 'github'] as const).map((provider, i) => (
        <button
          key={provider}
          type="button"
          aria-label={flows[i + 1][0]}
          aria-pressed={selected === i + 1}
          onClick={() => setSelected(i + 1)}
          className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white text-xs font-medium text-zinc-900 shadow-xs transition-colors duration-200 hover:bg-zinc-50 focus-visible:outline-blue-600 aria-pressed:border-blue-300 aria-pressed:bg-blue-50 motion-safe:active:scale-[0.98] sm:text-sm"
        >
          <svg aria-hidden="true" className="size-4 shrink-0" viewBox="0 0 24 24">
            <BrandFill icon={provider} />
          </svg>
          Continue with {flows[i + 1][0]}
        </button>
      ))}
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-zinc-100 p-1">
        {[0, 3, 4].map((i) => (
          <button
            key={i}
            type="button"
            onClick={() => setSelected(i)}
            aria-pressed={selected === i}
            className="min-h-10 cursor-pointer rounded-lg text-xs font-medium text-zinc-600 transition-colors duration-150 hover:text-zinc-950 focus-visible:outline-blue-600 aria-pressed:bg-white aria-pressed:text-zinc-950 aria-pressed:shadow-xs"
          >
            {flows[i][0]}
          </button>
        ))}
      </div>
      <div className="grid pt-1 text-center" aria-live="polite">
        {flows.map(([label, title, detail], i) => (
          <div
            key={label}
            aria-hidden={selected !== i}
            className={clsx(
              'col-start-1 row-start-1 transition-opacity duration-200',
              selected === i ? 'opacity-100' : 'opacity-0'
            )}
          >
            <p className="text-xs font-semibold text-zinc-900">{title}</p>
            <p className="mt-1 text-xs text-zinc-500">{detail}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
