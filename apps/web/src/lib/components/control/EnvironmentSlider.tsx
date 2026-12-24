'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent
} from 'react';
import type { EnvironmentKind } from '$lib/api/types';
import { cn } from '$lib/utils';

interface EnvironmentSliderProps {
  value: EnvironmentKind;
  onChange: (value: EnvironmentKind) => void;
  className?: string;
}

const STIFFNESS = 520;
const DAMPING = 38;
const MASS = 1;
const SETTLE_POSITION_EPSILON = 0.0005;
const SETTLE_VELOCITY_EPSILON = 0.002;
const DRAG_THRESHOLD_PX = 4;

function clampUnit(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function EnvironmentSlider({ value, onChange, className }: EnvironmentSliderProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLSpanElement>(null);

  const posRef = useRef(value === 'production' ? 1 : 0);
  const velRef = useRef(0);
  const targetRef = useRef(value === 'production' ? 1 : 0);
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef(0);

  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startPos: number;
    lastX: number;
    lastTime: number;
    velocity: number;
    segmentWidth: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);

  const [dragging, setDragging] = useState(false);
  const [dragPreview, setDragPreview] = useState<EnvironmentKind | null>(null);

  const activeLabel = dragPreview ?? value;

  const applyThumbPosition = useCallback((pos: number) => {
    const thumb = thumbRef.current;
    if (!thumb) return;
    thumb.style.transform = `translate3d(${(pos * 100).toFixed(3)}%, 0, 0)`;
  }, []);

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    lastFrameRef.current = 0;
  }, []);

  const startSpringLoop = useCallback(() => {
    if (prefersReducedMotion()) {
      stopLoop();
      posRef.current = targetRef.current;
      velRef.current = 0;
      applyThumbPosition(posRef.current);
      return;
    }
    if (rafRef.current !== null) return;

    const tick = (now: number) => {
      if (dragRef.current?.moved) {
        stopLoop();
        return;
      }

      const rawDt = lastFrameRef.current ? (now - lastFrameRef.current) / 1000 : 1 / 60;
      lastFrameRef.current = now;
      const dtTotal = Math.min(Math.max(rawDt, 0.001), 0.032);
      const subSteps = Math.max(1, Math.ceil(dtTotal / 0.008));
      const dt = dtTotal / subSteps;

      let pos = posRef.current;
      let vel = velRef.current;
      const target = targetRef.current;

      for (let i = 0; i < subSteps; i++) {
        const force = -STIFFNESS * (pos - target);
        const damping = -DAMPING * vel;
        const accel = (force + damping) / MASS;
        vel += accel * dt;
        pos += vel * dt;
      }

      posRef.current = pos;
      velRef.current = vel;
      applyThumbPosition(pos);

      const settled =
        Math.abs(target - pos) < SETTLE_POSITION_EPSILON && Math.abs(vel) < SETTLE_VELOCITY_EPSILON;

      if (settled) {
        posRef.current = target;
        velRef.current = 0;
        applyThumbPosition(target);
        stopLoop();
        return;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    lastFrameRef.current = performance.now();
    rafRef.current = requestAnimationFrame(tick);
  }, [applyThumbPosition, stopLoop]);

  useLayoutEffect(() => {
    targetRef.current = value === 'production' ? 1 : 0;
    if (!dragRef.current?.moved) {
      startSpringLoop();
    }
  }, [value, startSpringLoop]);

  useEffect(() => stopLoop, [stopLoop]);

  function commitSelection(next: EnvironmentKind, initialVel?: number) {
    if (initialVel !== undefined) {
      velRef.current = initialVel;
    }
    targetRef.current = next === 'production' ? 1 : 0;
    setDragPreview(null);
    if (next !== value) {
      onChange(next);
    } else {
      startSpringLoop();
    }
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    const track = trackRef.current;
    if (!track) return;

    const rect = track.getBoundingClientRect();
    const segmentWidth = Math.max((rect.width - 4) / 2, 1);

    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startPos: posRef.current,
      lastX: event.clientX,
      lastTime: performance.now(),
      velocity: 0,
      segmentWidth,
      moved: false
    };
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const deltaFromStart = event.clientX - drag.startX;
    if (!drag.moved) {
      if (Math.abs(deltaFromStart) < DRAG_THRESHOLD_PX) return;
      drag.moved = true;
      stopLoop();
      setDragging(true);
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }

    const now = performance.now();
    const dt = Math.max((now - drag.lastTime) / 1000, 0.004);
    const instantVel = (event.clientX - drag.lastX) / drag.segmentWidth / dt;
    drag.velocity = drag.velocity * 0.5 + instantVel * 0.5;
    drag.lastX = event.clientX;
    drag.lastTime = now;

    const nextPos = clampUnit(drag.startPos + deltaFromStart / drag.segmentWidth);
    posRef.current = nextPos;
    velRef.current = 0;

    applyThumbPosition(nextPos);
    setDragPreview(nextPos >= 0.5 ? 'production' : 'development');
  }

  function finishDrag(event: PointerEvent<HTMLDivElement>, cancelled: boolean) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    dragRef.current = null;

    if (!drag.moved) {
      return;
    }

    setDragging(false);
    suppressClickRef.current = true;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 0);

    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    if (cancelled) {
      commitSelection(value, 0);
      return;
    }

    const pos = posRef.current;
    const vel = drag.velocity;
    let chosen: EnvironmentKind;
    if (Math.abs(vel) > 0.35) {
      chosen = vel > 0 ? 'production' : 'development';
    } else {
      chosen = pos >= 0.5 ? 'production' : 'development';
    }
    commitSelection(chosen, vel);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault();
      commitSelection('production');
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault();
      commitSelection('development');
    }
  }

  function handleButtonClick(next: EnvironmentKind) {
    if (suppressClickRef.current) return;
    commitSelection(next);
  }

  return (
    <div
      ref={trackRef}
      className={cn(
        'relative isolate grid touch-pan-y grid-cols-2 rounded-lg border border-brand-border bg-brand-surface-card p-0.5 shadow-2xs select-none',
        dragging && 'cursor-grabbing',
        className
      )}
      role="group"
      aria-label="Environment switcher"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(event) => finishDrag(event, false)}
      onPointerCancel={(event) => finishDrag(event, true)}
      onKeyDown={handleKeyDown}
    >
      <span
        ref={thumbRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0.5 left-0.5 -z-10 w-[calc(50%-2px)] rounded-md bg-brand-lime-soft shadow-2xs ring-1 ring-brand-lime/15 will-change-transform"
      />
      <button
        type="button"
        className={cn(
          'cursor-pointer rounded-md px-2 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-control-button',
          dragging && 'cursor-grabbing',
          activeLabel === 'development'
            ? 'text-brand-lime'
            : 'text-brand-text-secondary hover:text-brand-text-primary'
        )}
        aria-pressed={value === 'development'}
        onClick={() => handleButtonClick('development')}
      >
        Development
      </button>
      <button
        type="button"
        className={cn(
          'cursor-pointer rounded-md px-2 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-control-button',
          dragging && 'cursor-grabbing',
          activeLabel === 'production'
            ? 'text-brand-lime'
            : 'text-brand-text-secondary hover:text-brand-text-primary'
        )}
        aria-pressed={value === 'production'}
        onClick={() => handleButtonClick('production')}
      >
        Production
      </button>
    </div>
  );
}
