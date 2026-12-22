'use client';

import { useEffect, useRef } from 'react';
import { marks } from './stackMarks';

export type StackItem = {
  icon: keyof typeof marks;
  name: string;
  color: string;
};

export function BrandFill({ icon }: { icon: StackItem['icon'] }) {
  if (icon === 'google')
    return (
      <g transform="scale(.5)">
        <path
          fill="#4285F4"
          d="M47 24.5c0-1.6-.14-3.14-.4-4.5H24v9h12.9a11 11 0 0 1-4.78 7.22v6h7.72C44.36 38.04 47 31.9 47 24.5Z"
        />
        <path
          fill="#34A853"
          d="M24 48c6.48 0 11.92-2.15 15.84-5.78l-7.72-6A14.7 14.7 0 0 1 24 38.5c-6.25 0-11.53-4.2-13.42-9.86H2.6v6.18A24 24 0 0 0 24 48Z"
        />
        <path
          fill="#FBBC05"
          d="M10.58 28.64a14.7 14.7 0 0 1 0-9.28v-6.18H2.6a24 24 0 0 0 0 21.64Z"
        />
        <path
          fill="#EA4335"
          d="M24 9.5a13.3 13.3 0 0 1 9.35 3.65l7-7A23.47 23.47 0 0 0 24 0 24 24 0 0 0 2.6 13.18l7.98 6.18A14.25 14.25 0 0 1 24 9.5Z"
        />
      </g>
    );
  return (
    <>
      {icon === 'javascript' && <rect width="24" height="24" fill="#171717" />}
      {icon === 'typescript' && <rect width="24" height="24" rx="1.125" fill="white" />}
      <path d={marks[icon]} fill={icon === 'openid' ? '#b2b2bb' : 'currentColor'} />
      {icon === 'openid' && <path d="M14.54.889 10.91 2.662v20.45l3.63-1.71Z" />}
    </>
  );
}

function drawDots(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { width, height } = canvas.getBoundingClientRect();
  const ratio = Math.min(2, window.devicePixelRatio);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  ctx.scale(ratio, ratio);
  ctx.fillStyle = getComputedStyle(canvas).color;
  const centerX = width / 2;
  const centerY = height / 2;
  const dots: { x: number; y: number; delay: number; opacity: number }[] = [];
  for (let x = centerX % 6; x < width; x += 6) {
    for (let y = centerY % 6; y < height; y += 6) {
      const dx = Math.abs(x - centerX);
      const dy = Math.abs(y - centerY);
      const radius = Math.hypot(dx / width, dy / height);
      const edge = Math.max(0, 1 - radius * radius * 1.9);
      const clearance = Math.min(1, Math.max(dx / 44, dy / 38) ** 3);
      const noise = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
      dots.push({
        x,
        y,
        delay: radius * 0.82 + noise * 0.075,
        opacity: (0.14 + noise * 0.37) * edge * (0.2 + clearance * 0.8)
      });
    }
  }
  let frame = 0;
  let progress = 0;
  let last = 0;
  function transition(enter: boolean) {
    cancelAnimationFrame(frame);
    last = performance.now();
    function draw(now: number) {
      if (!ctx) return;
      progress = Math.min(
        1,
        Math.max(0, progress + Math.max(0, now - last) / (enter ? 290 : -210))
      );
      last = now;
      ctx.clearRect(0, 0, width, height);
      for (const dot of dots) {
        const t = Math.min(1, Math.max(0, (progress - dot.delay) / 0.34));
        if (!t) continue;
        const reveal = t * t * (3 - 2 * t);
        const crest = 4 * reveal * (1 - reveal);
        const size = 1 + reveal + crest * 0.7;
        ctx.globalAlpha = dot.opacity * (reveal + crest * 0.5);
        ctx.fillRect(dot.x - size / 2, dot.y - size / 2, size, size);
      }
      if (progress !== (enter ? 1 : 0)) frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
  }
  return { transition, dispose: () => cancelAnimationFrame(frame), width, height };
}

export function StackTile({ item }: { item: StackItem }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const field = useRef<ReturnType<typeof drawDots>>(undefined);
  useEffect(() => () => field.current?.dispose(), []);
  function reveal() {
    const surface = canvas.current;
    if (
      !surface ||
      !matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)')
        .matches
    )
      return;
    const { width, height } = surface.getBoundingClientRect();
    if (width !== field.current?.width || height !== field.current.height) {
      field.current?.dispose();
      field.current = drawDots(surface);
    }
    field.current?.transition(true);
  }
  return (
    <li
      onPointerEnter={reveal}
      onPointerLeave={() => field.current?.transition(false)}
      onPointerCancel={() => field.current?.transition(false)}
      className="group relative isolate flex min-h-28 items-center justify-center overflow-hidden bg-brand-surface-card sm:min-h-32"
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 -z-10 bg-current opacity-0 transition-opacity duration-200 ease-out group-hover:opacity-[0.085] ${item.color}`}
      />
      <canvas
        aria-hidden="true"
        ref={canvas}
        className={`pointer-events-none absolute inset-0 -z-10 size-full motion-reduce:hidden ${item.color}`}
      />
      <span className="flex -translate-y-3 flex-col items-center motion-safe:transition-transform motion-safe:duration-250 motion-safe:ease-out motion-safe:group-hover:-translate-y-3 [@media(hover:hover)_and_(pointer:fine)]:translate-y-0">
        <svg aria-hidden="true" viewBox="-1 -1 26 26" className={`size-9 sm:size-10 ${item.color}`}>
          <g
            className="fill-none stroke-brand-text-muted transition-opacity duration-200 group-hover:opacity-0"
            strokeWidth=".65"
            strokeLinejoin="round"
          >
            {item.icon === 'react' ? (
              <>
                {[0, 60, 120].map((angle) => (
                  <ellipse
                    key={angle}
                    cx="12"
                    cy="12"
                    rx="11.5"
                    ry="4.5"
                    transform={`rotate(${angle} 12 12)`}
                  />
                ))}
                <circle cx="12" cy="12" r="2" />
              </>
            ) : (
              <path d={marks[item.icon]} />
            )}
          </g>
          <g className="fill-current opacity-0 transition-opacity duration-200 group-hover:opacity-100">
            <BrandFill icon={item.icon} />
          </g>
        </svg>
        <span className="absolute top-full mt-2 w-20 text-xs leading-4 font-medium text-brand-text-primary transition-opacity duration-200 group-hover:opacity-100 sm:w-32 [@media(hover:hover)_and_(pointer:fine)]:opacity-0">
          {item.name}
        </span>
      </span>
    </li>
  );
}
