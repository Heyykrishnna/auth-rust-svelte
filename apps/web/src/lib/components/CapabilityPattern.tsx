'use client';

import { useEffect, useRef } from 'react';
import { clsx } from 'clsx';

const palettes = {
  light: ['#8280eb', '#5bb8ef', '#9d89f5', '#72d0ee'],
  dark: ['#52525b', '#3f3f46', '#3b82f6', '#60a5fa']
} as const;

const periods = {
  light: [4800, 6200, 5400],
  dark: [8200, 10400, 9100]
} as const;

function edgeFade(distance: number, length: number) {
  const t = Math.min(1, Math.max(0, distance / length));
  return t * t * (3 - 2 * t);
}

function paint(
  layers: HTMLCanvasElement[],
  width: number,
  height: number,
  tone: keyof typeof palettes
) {
  const palette = palettes[tone];
  const isDark = tone === 'dark';
  const baseAlpha = isDark ? 0.015 : 0.1;
  const alphaSpread = isDark ? 0.055 : 0.34;
  const spacing = isDark ? 14 : 10;
  const dotSize = isDark ? 2 : 3;

  const contexts = layers.map((layer) => {
    layer.width = Math.round(width);
    layer.height = Math.round(height);
    return layer.getContext('2d');
  });
  const columns = Math.floor(width / spacing);
  const rows = Math.floor(height / spacing);
  if (columns <= 0 || rows <= 0) return;

  const sideFade = isDark ? Math.min(64, width * 0.1) : Math.min(38, width * 0.08);

  for (let row = 0; row < rows; row++) {
    const y = ((row + 0.5) * height) / rows;
    const vertical = edgeFade(Math.min(y, height - y), isDark ? 88 : 26);
    for (let column = 0; column < columns; column++) {
      const x = ((column + 0.5) * width) / columns;
      const rightDistance = width - x;
      const distance = isDark ? rightDistance : Math.min(x, rightDistance);
      const horizontal = edgeFade(distance - 2, sideFade);
      const noise = isDark
        ? Math.abs(Math.sin(column * 127.1 + row * 311.7) * 43758.5453) % 1
        : (() => {
            const sample =
              distance < sideFade + 2 ? Math.min(column, columns - 1 - column) : column;
            return Math.abs(Math.sin(sample * 12.99 + row * 78.23) * 43758.5453) % 1;
          })();
      const ctx = contexts[Math.floor(noise * contexts.length)];
      if (!ctx) continue;
      ctx.globalAlpha = (baseAlpha + ((noise * 19) % 1) * alphaSpread) * vertical * horizontal;
      ctx.fillStyle = palette[Math.floor(((noise * 7) % 1) * palette.length)];
      ctx.fillRect(Math.round(x - dotSize / 2), Math.round(y - dotSize / 2), dotSize, dotSize);
    }
  }
}

export function CapabilityPattern({
  tone = 'light',
  className
}: {
  tone?: 'light' | 'dark';
  className?: string;
}) {
  const field = useRef<HTMLDivElement>(null);
  const tonePeriods = periods[tone];

  useEffect(() => {
    const element = field.current;
    if (
      !element ||
      typeof ResizeObserver === 'undefined' ||
      typeof IntersectionObserver === 'undefined'
    ) {
      return;
    }
    const layers = Array.from(element.querySelectorAll('canvas'));
    const resize = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      paint(layers, width, height, tone);
    });
    resize.observe(element);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let visible = false;
    const minOpacity = tone === 'dark' ? 0.35 : 0.12;
    const maxOpacity = tone === 'dark' ? 0.85 : 1;
    const animations = layers.map((layer, index) =>
      layer.animate([{ opacity: minOpacity }, { opacity: maxOpacity }], {
        duration: tonePeriods[index] / 2,
        direction: 'alternate',
        delay: -index * 1550,
        easing: 'ease-in-out',
        iterations: Infinity
      })
    );
    function sync() {
      for (const animation of animations) {
        if (reduced.matches) animation.cancel();
        else if (visible) animation.play();
        else animation.pause();
      }
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    observer.observe(element);
    reduced.addEventListener('change', sync);
    sync();
    return () => {
      reduced.removeEventListener('change', sync);
      observer.disconnect();
      resize.disconnect();
      animations.forEach((animation) => animation.cancel());
    };
  }, [tone, tonePeriods]);

  return (
    <div
      ref={field}
      aria-hidden="true"
      className={clsx(
        'pointer-events-none absolute motion-reduce:opacity-60',
        className ?? '-inset-4 -z-10 sm:-inset-6'
      )}
    >
      {tonePeriods.map((period) => (
        <canvas key={period} className="absolute inset-0 size-full" />
      ))}
    </div>
  );
}
