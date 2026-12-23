'use client';

import { useLayoutEffect, useRef, type ReactNode } from 'react';

interface SidebarNavProps {
  active: string;
  label: string;
  children: ReactNode;
  className: string;
}

export function SidebarNav({ active, label, children, className }: SidebarNavProps) {
  const nav = useRef<HTMLElement>(null);
  const marker = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const container = nav.current;
    const highlight = marker.current;
    const item = container?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!container || !highlight || !item) return;

    const align = () => {
      highlight.style.width = item.offsetWidth + 'px';
      highlight.style.height = item.offsetHeight + 'px';
      highlight.style.transform = `translate3d(${item.offsetLeft}px,${item.offsetTop}px,0)`;
    };
    align();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(align);
    observer.observe(container);
    observer.observe(item);
    return () => observer.disconnect();
  }, [active]);

  return (
    <nav ref={nav} aria-label={label} className={`group/nav relative isolate ${className}`}>
      <span
        ref={marker}
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 -z-10 rounded-[10px] bg-brand-lime-soft shadow-[inset_0_0_0_1px_rgb(48_93_237/0.09),0_1px_2px_rgb(16_24_40/0.04)] group-has-focus-visible/nav:transition-none motion-safe:transition-transform motion-safe:duration-[280ms] motion-safe:ease-disclosure"
      />
      {children}
    </nav>
  );
}
