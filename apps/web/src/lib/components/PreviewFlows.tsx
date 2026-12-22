import { Sessions, Verification, Keys, Environment, Events } from './FlowScreens';
import { useState } from 'react';
import { clsx } from 'clsx';
import { Frame, Steps, Timeline, usePlayback } from './PreviewPlayback';

const sessions = {
  action: 'Verify code',
  labels: ['Authenticator', 'Session', 'Refresh token'],
  stages: [
    [
      'Second factor required',
      'Enter the authenticator code to start a session.',
      '••• •••',
      'Pending',
      'None'
    ],
    ['Code verified', 'The app receives a new session and refresh token.'],
    ['Token rotated', 'Refreshing the session replaces the first token.'],
    ['Reuse detected', 'The original token was used again. Signet revokes the entire token family.']
  ]
};
const verification = {
  action: 'Verify password',
  labels: ['Password', 'Argon2id', 'Workspace'],
  stages: [
    [
      'Sign-in request',
      'The user submits a password to the identity API.',
      '••••••••',
      'Waiting',
      'Locked'
    ],
    ['Checking credentials', 'Axum sends the password to a bounded Argon2id worker.'],
    ['Password matched', 'The submitted password matches the stored hash.'],
    ['Access granted', 'Row-level security limits access to this workspace.']
  ]
};
const keys = {
  action: 'Rotate key',
  labels: ['key_01', 'key_02', 'key_03'],
  stages: [
    [
      'Signing with key_02',
      'Rotate the signing key while existing tokens remain valid.',
      'Revoked',
      'Active',
      'Pending'
    ],
    ['Publish the public key', 'Add key_03 to JWKS so apps can verify new signatures.'],
    ['Switch signing keys', 'New tokens use key_03. Apps can still verify older tokens.'],
    ['Rotation complete', 'After the old tokens expire, remove key_02 from JWKS.']
  ]
};
const events = {
  action: 'Send event',
  labels: ['user.created', 'Signature', 'Delivery'],
  stages: [
    [
      'User created',
      'The new account and its event are saved together.',
      'Outbox',
      'Pending',
      'Waiting'
    ],
    ['Sign the payload', 'Signet signs the event with the endpoint secret.'],
    ['Endpoint unavailable', 'Retries failed. The event moves to the dead-letter queue.'],
    ['Replay successful', 'After the endpoint recovers, replay delivers the event.']
  ]
};
function environment(production: boolean) {
  const name = production ? 'Production' : 'Development';
  const prefix = production ? 'Live' : 'Test';
  return {
    action: 'Trace request',
    labels: ['/v1/client', '/v1/backend', '/v1/control'],
    stages: [
      [
        name + ' request',
        'Follow one request through the selected environment.',
        prefix + ' key',
        'Waiting',
        'Waiting'
      ],
      ['Key recognized', 'The client key selects the ' + name.toLowerCase() + ' environment.'],
      ['Users isolated', 'The backend only reads users in this environment.'],
      ['Access scoped', 'Keys, users and roles stay within ' + name.toLowerCase() + '.']
    ]
  };
}
const screens = {
  sessions: Sessions,
  verification: Verification,
  keys: Keys,
  environment: Environment,
  events: Events
};
export const examples = { sessions, verification, keys, environment: environment(false), events };

export function PreviewFlows({ name, active }: { name: keyof typeof examples; active: boolean }) {
  const [production, setProduction] = useState(false);
  const Flow = screens[name];
  const { action, stages } = name === 'environment' ? environment(production) : examples[name];
  const playback = usePlayback(active, stages.length - 1);
  const current = playback.step + 1;
  return (
    <div className="flex flex-1 flex-col">
      {name === 'environment' && (
        <div className="relative isolate mb-3 grid grid-cols-2 rounded-xl bg-zinc-100 p-1">
          <span
            aria-hidden="true"
            className={clsx(
              'absolute inset-y-1 left-1 -z-10 w-[calc(50%-4px)] rounded-lg bg-white shadow-sm motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-out',
              production && 'translate-x-full'
            )}
          />
          {['Development', 'Production'].map((label, i) => (
            <button
              key={label}
              type="button"
              aria-pressed={production === (i === 1)}
              className="min-h-11 cursor-pointer rounded-lg text-[11px] font-medium text-zinc-600 focus-visible:outline-blue-600 aria-pressed:text-zinc-950"
              onClick={() => {
                setProduction(i === 1);
                playback.start();
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <Flow
        step={current}
        production={production}
        running={active && playback.running && current === 1}
        advance={() => (current === 0 ? playback.start() : playback.seek(current))}
      />
      <div className="mt-4">
        <Steps playback={playback} />
      </div>
      <div className="mt-3 grid" aria-live="polite" aria-atomic="true">
        {stages.map(([title, detail], n) => (
          <Frame key={title} visible={n === current}>
            <p className="text-sm font-semibold text-zinc-950">{title}</p>
            <p className="mt-1 text-xs leading-5 text-zinc-600">{detail}</p>
          </Frame>
        ))}
      </div>
      <Timeline playback={playback} label={action} />
    </div>
  );
}
