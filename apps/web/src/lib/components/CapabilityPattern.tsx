'use client';

import { useEffect, useRef } from 'react';

const palette = ['#8280eb', '#5bb8ef', '#9d89f5', '#72d0ee'];
const periods = [4800, 6200, 5400];

function edgeFade(distance: number, length: number) {
  const t = Math.min(1, Math.max(0, distance / length));
  return t * t * (3 - 2 * t);
}

function paint(layers: HTMLCanvasElement[], width: number, height: number) {
  const contexts = layers.map((layer) => {
    layer.width = Math.round(width);
    layer.height = Math.round(height);
    return layer.getContext('2d');
  });
  const spacing = 10;
  const columns = Math.floor(width / spacing);
  const rows = Math.floor(height / spacing);
  const sideFade = Math.min(38, width * 0.08);
  for (let row = 0; row < rows; row++) {
    const y = ((row + 0.5) * height) / rows;
    const vertical = edgeFade(Math.min(y, height - y), 26);
    for (let column = 0; column < columns; column++) {
      const x = ((column + 0.5) * width) / columns;
      const distance = Math.min(x, width - x);
      const horizontal = edgeFade(distance - 2, sideFade);
      const sample = distance < sideFade + 2 ? Math.min(column, columns - 1 - column) : column;
      const noise = Math.abs(Math.sin(sample * 12.99 + row * 78.23) * 43758.5453) % 1;
      const ctx = contexts[Math.floor(noise * contexts.length)];
      if (!ctx) continue;
      ctx.globalAlpha = (0.1 + ((noise * 19) % 1) * 0.34) * vertical * horizontal;
      ctx.fillStyle = palette[Math.floor(((noise * 7) % 1) * palette.length)];
      ctx.fillRect(Math.round(x - 1.5), Math.round(y - 1.5), 3, 3);
    }
  }
}

export function CapabilityPattern() {
  const field = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = field.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const layers = Array.from(element.querySelectorAll('canvas'));
    const resize = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      paint(layers, width, height);
    });
    resize.observe(element);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let visible = false;
    const animations = layers.map((layer, index) =>
      layer.animate([{ opacity: 0.12 }, { opacity: 1 }], {
        duration: periods[index] / 2,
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
  }, []);
  return (
    <div
      ref={field}
      aria-hidden="true"
      className="pointer-events-none absolute -inset-4 -z-10 motion-reduce:opacity-60 sm:-inset-6"
    >
      {periods.map((period) => (
        <canvas key={period} className="absolute inset-0 size-full" />
      ))}
    </div>
  );
}
