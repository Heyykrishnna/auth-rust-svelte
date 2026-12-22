import { SecurityPreview } from './SecurityPreview';
import {
  Authenticator,
  Sessions,
  Recovery,
  Protection,
  Passkey,
  TrustedBrowser
} from './SecurityScenes';

const controls = [
  {
    title: 'Two-factor authentication',
    description: 'Require a six-digit authenticator code after entering your password.',
    Scene: Authenticator
  },
  {
    title: 'Session management',
    description:
      'Review signed-in devices and end a session remotely without signing out everywhere.',
    Scene: Sessions,
    tall: true
  },
  {
    title: 'Password recovery',
    description: 'Reset your password by email and sign out every active session.',
    Scene: Recovery
  },
  {
    title: 'Sign-in protection',
    description:
      'Signet limits repeated attempts and flags suspicious activity in your sign-in history.',
    Scene: Protection,
    tall: true
  },
  {
    title: 'Passkeys',
    description: 'Confirm sensitive changes with a passkey registered on your device.',
    Scene: Passkey,
    tall: true
  },
  {
    title: 'Trusted browsers',
    description: 'Recognize a browser for 30 days while keeping two-factor checks in place.',
    Scene: TrustedBrowser
  }
];

export function SecuritySection() {
  return (
    <section
      id="security"
      aria-labelledby="security-title"
      className="scroll-mt-16 bg-white py-10 text-zinc-900 sm:py-16"
    >
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <div className="mb-8 text-center sm:mb-10">
          <h2
            id="security-title"
            className="mx-auto max-w-md text-center font-heading text-[clamp(1.75rem,3.4vw,2.5rem)] leading-[1.12] font-medium tracking-[-0.03em] text-balance text-zinc-900"
          >
            Protect your workspace account
          </h2>
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:auto-rows-[minmax(8.75rem,1fr)] lg:grid-cols-3">
          {controls.map(({ title, description, Scene, tall }) => (
            <SecurityPreview key={title} title={title} description={description} tall={tall}>
              <Scene />
            </SecurityPreview>
          ))}
        </div>
      </div>
    </section>
  );
}
