import { Equipment } from './isometric/Equipment';
import { PreviewCard } from './PreviewCard';
import { PreviewSequence } from './PreviewSequence';

const steps = [
  [
    'PKCE',
    'Verify the sign-in',
    'Your app sends a challenge, then proves it started the sign-in when it exchanges the code.'
  ],
  [
    'ES256',
    'Sign the tokens',
    'Signet signs the tokens with the active key. Your app can verify them with the public keys.'
  ],
  [
    'HMAC',
    'Deliver the event',
    'Signet signs each webhook so your server can check who sent it and whether it changed.'
  ]
] as const;

export function IdentityFlow() {
  return (
    <section
      id="identity-flow"
      aria-labelledby="flow-title"
      className="mx-auto max-w-6xl scroll-mt-16 px-5 py-10 sm:px-8 sm:py-16"
    >
      <h2
        id="flow-title"
        className="text-center font-heading text-[clamp(1.75rem,3.4vw,2.5rem)] leading-[1.12] font-medium tracking-[-0.03em] text-balance text-zinc-900"
      >
        From sign-in to webhook
      </h2>
      <PreviewSequence
        interval={2700}
        label="identity flow"
        className="mt-8 grid gap-4 sm:mt-10 md:grid-cols-3"
      >
        {steps.map(([protocol, title, description], i) => (
          <PreviewCard
            key={protocol}
            step={i}
            title={title.toLowerCase()}
            className="border-zinc-200 bg-white"
          >
            <div aria-hidden="true" className="-mx-5 -mt-5 sm:-mx-7 sm:-mt-7">
              <Equipment protocol={protocol} />
            </div>
            <h3 className="mt-2 font-heading text-xl font-semibold tracking-tight text-zinc-900 xl:text-2xl">
              {title}
            </h3>
            <p className="mt-2 text-sm leading-6 text-zinc-600">{description}</p>
          </PreviewCard>
        ))}
      </PreviewSequence>
    </section>
  );
}
