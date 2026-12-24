'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { clsx } from 'clsx';
import { SignetMark } from './SignetMark';
import { marks } from './stackMarks';

const groups = [
  {
    title: 'Product',
    links: [
      ['Capabilities', '#capabilities'],
      ['Integrations', '#integrations'],
      ['Security', '#security'],
      ['Feedback', '#feedback'],
      ['FAQ', '#faq']
    ]
  },
  {
    title: 'Workspace',
    links: [
      ['Control plane', '/control'],
      ['Team', '/control?view=team'],
      ['Settings', '/control?view=settings'],
      ['Account security', '/control?view=security']
    ]
  }
] as const;

const tiles = {
  signet: 'bg-control-button text-white',
  react: 'bg-zinc-900 text-[#61dafb]',
  svelte: 'bg-[#ff3e00] text-white',
  github: 'bg-zinc-950 text-white',
  typescript: 'bg-[#3178c6] text-white',
  nextdotjs: 'bg-black text-white'
};

type Tile = keyof typeof tiles;

const layouts = [
  { brand: [0, 5, 7], stack: [4, 6], end: [3] },
  { brand: [6, 3, 1], stack: [1, 3], end: [0] },
  { brand: [2, 4, 7], stack: [7, 5], end: [2] },
  { brand: [1, 6, 3], stack: [2, 0], end: [1] }
] as const;

const grids = {
  brand: { icons: ['signet', 'react', 'svelte'], count: 8 },
  stack: { icons: ['github', 'typescript'], count: 8 },
  end: { icons: ['nextdotjs'], count: 4 }
} as const;

function LogoGrid({
  name,
  phase,
  className
}: {
  name: keyof typeof grids;
  phase: number;
  className: string;
}) {
  const { count, icons } = grids[name];
  return (
    <div
      aria-hidden="true"
      data-logo-grid={name}
      className={clsx('grid gap-px bg-zinc-200', className)}
    >
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          className="group grid aspect-square place-items-center bg-zinc-50 transition-colors duration-200 hover:bg-blue-50"
        >
          {icons.map((icon: Tile, slot) => {
            if (!layouts.some((layout) => layout[name][slot] === index)) return null;
            const visible = layouts[phase][name][slot] === index;
            return (
              <div
                key={icon}
                data-logo={icon}
                className={clsx(
                  'col-start-1 row-start-1 grid aspect-square w-[56%] place-items-center motion-safe:transition-[opacity,scale,translate] motion-safe:duration-[650ms,240ms,240ms] motion-safe:ease-[ease-in-out,var(--ease-out),var(--ease-out)] motion-safe:group-hover:-translate-y-0.5 motion-safe:group-hover:scale-105',
                  visible ? 'opacity-100' : 'pointer-events-none opacity-0',
                  tiles[icon]
                )}
              >
                {icon === 'signet' ? (
                  <SignetMark size="60%" />
                ) : (
                  <svg viewBox="0 0 24 24" className="w-3/5 fill-current">
                    <path d={marks[icon]} />
                  </svg>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export function LandingFooter() {
  const footer = useRef<HTMLElement>(null);
  const [phase, setPhase] = useState(0);
  useEffect(() => {
    const element = footer.current;
    if (!element || typeof IntersectionObserver === 'undefined') return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const pointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    let visible = false;
    let timer: number | undefined;
    function sync() {
      window.clearInterval(timer);
      if (!visible || reduced.matches || document.hidden) return;
      timer = window.setInterval(() => {
        if (pointer.matches && element?.querySelector('[data-logo]:hover')) return;
        setPhase((current) => (current + 1) % layouts.length);
      }, 4000);
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    observer.observe(element);
    reduced.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      observer.disconnect();
      window.clearInterval(timer);
      reduced.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);
  return (
    <footer ref={footer} className="bg-zinc-50 py-5 sm:py-8">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <div className="grid border border-zinc-200 lg:grid-cols-3">
          <div className="flex flex-col justify-between border-b border-zinc-200 sm:max-lg:grid sm:max-lg:grid-cols-2 lg:border-r lg:border-b-0">
            <LogoGrid
              className="grid-cols-4 border-b border-zinc-200 sm:max-lg:border-r sm:max-lg:border-b-0"
              name="brand"
              phase={phase}
            />
            <p className="self-end p-5 font-heading text-3xl leading-[1.15] font-semibold tracking-[-0.04em] text-balance text-zinc-950 sm:p-7 lg:text-[clamp(2rem,3vw,2.25rem)]">
              Authentication for every application.
            </p>
          </div>
          <div className="lg:col-span-2">
            <nav
              aria-label="Footer"
              className="grid grid-cols-2 gap-3 p-5 text-right sm:ml-auto sm:max-w-lg sm:gap-8 sm:p-7 lg:min-h-80"
            >
              {groups.map(({ title, links }) => (
                <div key={title}>
                  <h2 className="mb-2 font-sans text-sm font-medium tracking-normal text-zinc-600">
                    {title}
                  </h2>
                  <ul className="grid justify-items-end">
                    {links.map(([label, href]) => (
                      <li key={href}>
                        <Link
                          href={href}
                          className="inline-flex min-h-9 items-center justify-end font-mono text-xs text-zinc-800 transition-[color,translate] duration-200 ease-out hover:text-control-button focus-visible:outline-control-button motion-safe:hover:-translate-x-0.5 min-[360px]:text-[13px]"
                        >
                          {label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </nav>
            <LogoGrid className="grid-cols-8 border-y border-zinc-200" name="stack" phase={phase} />
            <div className="grid sm:grid-cols-2">
              <div className="flex items-center justify-between gap-2 px-5 py-4 text-xs text-zinc-600 sm:px-7">
                <span>© {new Date().getFullYear()} Signet</span>
              </div>
              <LogoGrid
                className="hidden grid-cols-4 border-l border-zinc-200 sm:grid"
                name="end"
                phase={phase}
              />
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
