import { StackTile, type StackItem } from './StackTile';

const frameworks: StackItem[] = [
  {
    icon: 'nextdotjs',
    name: 'Next.js',
    color: 'text-white'
  },
  {
    icon: 'react',
    name: 'React',
    color: 'text-[#61dafb]'
  },
  {
    icon: 'svelte',
    name: 'SvelteKit',
    color: 'text-[#ff3e00]'
  },
  {
    icon: 'javascript',
    name: 'JavaScript',
    color: 'text-[#f7df1e]'
  },
  {
    icon: 'nodedotjs',
    name: 'Node.js',
    color: 'text-[#5fa04e]'
  },
  {
    icon: 'typescript',
    name: 'TypeScript',
    color: 'text-[#3178c6]'
  }
];
const integrations: StackItem[] = [
  {
    icon: 'google',
    name: 'Google',
    color: 'text-[#4285f4]'
  },
  {
    icon: 'github',
    name: 'GitHub',
    color: 'text-white'
  },
  {
    icon: 'openid',
    name: 'OpenID Connect',
    color: 'text-[#f78c40]'
  }
];

const groups = [
  {
    label: 'Frameworks',
    title: (
      <>
        Build with your
        <br /> preferred stack
      </>
    ),
    description:
      'Add sign-in and session management to your app with Signet’s framework and JavaScript SDKs.',
    items: frameworks
  },
  {
    label: 'Integrations',
    title: (
      <>
        Connect your
        <br /> sign-in providers
      </>
    ),
    description:
      'Offer Google and GitHub sign-in or connect your application through OpenID Connect.',
    items: integrations
  }
];

export function StackSection() {
  return (
    <section
      id="integrations"
      aria-label="Frameworks and integrations"
      className="scroll-mt-16 bg-brand-surface py-10 text-brand-text-primary sm:py-16"
    >
      <div className="mx-auto grid max-w-6xl gap-x-6 gap-y-10 px-5 sm:px-8 md:grid-cols-2 md:gap-y-10 lg:gap-x-12">
        {groups.map((group) => (
          <div
            key={group.label}
            className="mx-auto grid w-full max-w-xl gap-y-8 text-center md:row-span-2 md:grid-rows-subgrid md:gap-y-10"
          >
            <div className="flex flex-col items-center">
              <p className="text-[13px] font-medium text-blue-300">{group.label}</p>
              <h2 className="mt-3 font-heading text-[clamp(1.875rem,3.4vw,2.5rem)] leading-[1.12] font-medium tracking-[-0.035em]">
                {group.title}
              </h2>
              <p className="mt-4 max-w-md text-[15px] leading-6 text-brand-text-secondary">
                {group.description}
              </p>
            </div>
            <ul
              aria-label={group.label}
              className="grid auto-rows-fr grid-cols-3 gap-px overflow-hidden rounded-xl border border-brand-border bg-brand-border"
            >
              {group.items.map((item) => (
                <StackTile key={item.icon} item={item} />
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
