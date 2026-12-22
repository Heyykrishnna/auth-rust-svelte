'use client';

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type PointerEvent
} from 'react';
import { clsx } from 'clsx';

interface Playback {
  active: number | null;
  manual: number | null;
  paused: boolean;
  select: (step: number | null, temporary?: boolean) => void;
  aim: (step: number | null) => void;
}

const PlaybackContext = createContext<Playback | null>(null);

export function PreviewSequence({
  label,
  interval = 3200,
  className,
  children
}: {
  label: string;
  interval?: number;
  className: string;
  children: ReactNode;
}) {
  const grid = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [manual, setManual] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [current, setCurrent] = useState<number | null>(null);
  const [steps, setSteps] = useState<number[]>([]);
  const [resting, setResting] = useState(false);
  const [temporary, setTemporary] = useState(false);
  const override = hover ?? manual;
  const automatic = current !== null && steps.includes(current) ? current : (steps[0] ?? null);

  function select(step: number | null, temporary = false) {
    setResting(false);
    setTemporary(temporary);
    setManual(step);
    if (step !== null) setCurrent(step);
  }
  function aim(step: number | null) {
    setHover(step);
    setResting(false);
    if (step !== null) setCurrent(step);
  }

  useEffect(() => {
    const element = grid.current;
    if (!element || typeof IntersectionObserver === 'undefined') return;
    const cards = Array.from(element.querySelectorAll<HTMLElement>('[data-step]'));
    const visible = new Set<Element>();
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    function sync() {
      setSteps(
        document.hidden || reduced.matches
          ? []
          : cards.filter((card) => visible.has(card)).map((card) => Number(card.dataset.step))
      );
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.intersectionRatio >= 0.2) visible.add(entry.target);
          else visible.delete(entry.target);
        }
        sync();
      },
      { threshold: 0.2 }
    );
    cards.forEach((card) => observer.observe(card));
    document.addEventListener('visibilitychange', sync);
    reduced.addEventListener('change', sync);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', sync);
      reduced.removeEventListener('change', sync);
    };
  }, []);

  useEffect(() => {
    if (paused || hover !== null || automatic === null || (manual !== null && !temporary)) return;
    const single = steps.length === 1;
    const timer = window.setTimeout(
      () => {
        setManual(null);
        if (single) setResting((value) => !value);
        else {
          setResting(false);
          setCurrent(steps[(steps.indexOf(automatic) + 1) % steps.length]);
        }
      },
      single && resting ? 650 : interval
    );
    return () => window.clearTimeout(timer);
  }, [paused, hover, manual, temporary, automatic, steps, resting, interval]);

  const active = override ?? (steps.length === 1 && resting ? null : automatic);

  return (
    <PlaybackContext.Provider value={{ active, manual, paused, select, aim }}>
      <div className="relative">
        <button
          type="button"
          className="sr-only z-20 rounded-md bg-white px-3 py-2 text-sm text-zinc-800 focus-visible:not-sr-only focus-visible:absolute focus-visible:top-2 focus-visible:right-2 focus-visible:outline-blue-600 motion-reduce:hidden"
          onClick={() => setPaused((value) => !value)}
        >
          {paused ? 'Play' : 'Pause'} {label}
        </button>
        <div ref={grid} className={className}>
          {children}
        </div>
      </div>
    </PlaybackContext.Provider>
  );
}

export function usePreviewStep(step?: number) {
  const playback = useContext(PlaybackContext);
  const [local, setLocal] = useState(false);
  if (step === undefined)
    return {
      active: local,
      pressed: local,
      paused: false,
      select: (value: boolean) => setLocal(value),
      events: {
        onPointerEnter(event: PointerEvent<HTMLElement>) {
          if (
            event.pointerType === 'mouse' &&
            window.matchMedia('(hover: hover) and (pointer: fine)').matches
          )
            setLocal(true);
        },
        onPointerLeave(event: PointerEvent<HTMLElement>) {
          if (event.pointerType === 'mouse') setLocal(false);
        }
      }
    };
  if (!playback) throw new Error('Preview cards require a preview sequence');
  const { active, manual, paused, select, aim } = playback;
  const pressed = manual === step;
  return {
    active: active === step,
    paused,
    pressed,
    select: (value: boolean, temporary = false) => select(value ? step : null, temporary),
    events: {
      onPointerEnter(event: PointerEvent<HTMLElement>) {
        if (
          event.pointerType === 'mouse' &&
          window.matchMedia('(hover: hover) and (pointer: fine)').matches
        )
          aim(step);
      },
      onPointerLeave(event: PointerEvent<HTMLElement>) {
        if (event.pointerType !== 'mouse') return;
        aim(null);
        if (pressed) select(null);
      }
    }
  };
}

export function SequenceCard({
  step,
  className,
  children
}: {
  step: number;
  className: string;
  children: ReactNode;
}) {
  const { active, events, select } = usePreviewStep(step);
  return (
    <article
      data-step={step}
      data-active={active}
      {...events}
      onFocus={() => select(true)}
      onClickCapture={(event) => {
        if (event.detail > 0) select(true, true);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) select(false);
      }}
      className={clsx('group', className)}
    >
      {children}
    </article>
  );
}
