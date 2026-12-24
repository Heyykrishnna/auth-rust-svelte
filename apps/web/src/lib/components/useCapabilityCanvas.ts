import { useEffect, useRef, useState, type PointerEvent } from 'react';

interface Point {
  x: number;
  y: number;
}

const PERIOD_X = 3;
const PERIOD_Y = 2;

const layout: Point[] = [
  { x: 0, y: 0 },
  { x: 0, y: -1 },
  { x: 1, y: 0.24 },
  { x: 1, y: -0.76 },
  { x: -1, y: -1.2 },
  { x: -1, y: -0.2 }
];

const partners = [1, 0, 3, 2, 5, 4] as const;

export function wrapDelta(delta: number, period: number) {
  return ((((delta + period / 2) % period) + period) % period) - period / 2;
}

function translate(offset: number) {
  return `calc(${offset * 100}% + ${offset * 16}px)`;
}

export function placement(slot: number, camera = layout[0]) {
  const x = wrapDelta(layout[slot].x - camera.x, PERIOD_X);
  const y = wrapDelta(layout[slot].y - camera.y, PERIOD_Y);
  const distance = Math.hypot(x, y);
  const focus = Math.max(0, 1 - distance);
  const scale = 0.935 + 0.065 * focus;
  const edgeFadeX = Math.max(0, Math.min(1, (1.48 - Math.abs(x)) / 0.22));
  return {
    transform: `translate3d(${translate(x)}, ${translate(y)}, 0) scale(${scale.toFixed(4)})`,
    opacity: (0.22 + 0.78 * Math.pow(focus, 1.8)) * edgeFadeX
  };
}

export function columnTopology(slot: number, camera = layout[0]) {
  const dx = wrapDelta(layout[slot].x - camera.x, PERIOD_X);
  const dy = wrapDelta(layout[slot].y - camera.y, PERIOD_Y);
  const partnerDy = wrapDelta(layout[partners[slot]].y - camera.y, PERIOD_Y);
  return {
    ghost: partnerDy < dy ? ('below' as const) : ('above' as const),
    flank: dx < -0.5 ? ('left' as const) : dx > 0.5 ? ('right' as const) : ('none' as const)
  };
}

export function verticalNeighbor(index: number) {
  return partners[index] ?? (index % 2 === 0 ? index + 1 : index - 1);
}

interface Drag {
  id: number;
  start: Point;
  last: Point;
  origin: Point;
  pitch: Point;
  axis?: keyof Point;
  velocity: number;
  time: number;
}

export function useCapabilityCanvas() {
  const [index, setIndex] = useState(0);
  const canvas = useRef<HTMLDivElement>(null);
  const position = useRef(layout[0]);
  const frame = useRef(0);
  const drag = useRef<Drag | null>(null);
  const suppressClick = useRef(false);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  function paint(next: Point) {
    position.current = next;
    canvas.current?.querySelectorAll<HTMLElement>('[data-column]').forEach((column, i) => {
      Object.assign(column.style, placement(i, next));
      const { ghost, flank } = columnTopology(i, next);
      column.dataset.ghost = ghost;
      column.dataset.flank = flank;
    });
  }

  function select(
    next: number,
    instant = false,
    velocity = 0,
    preferredAxis?: keyof Point,
    preferredDir = 0
  ) {
    cancelAnimationFrame(frame.current);
    const slot = ((next % layout.length) + layout.length) % layout.length;
    setIndex(slot);
    const start = position.current;
    let dx = wrapDelta(layout[slot].x - start.x, PERIOD_X);
    let dy = wrapDelta(layout[slot].y - start.y, PERIOD_Y);
    if (preferredAxis === 'x' && preferredDir !== 0 && Math.sign(dx) === -preferredDir) {
      dx += preferredDir * PERIOD_X;
    }
    if (preferredAxis === 'y' && preferredDir !== 0 && Math.sign(dy) === -preferredDir) {
      dy += preferredDir * PERIOD_Y;
    }
    const target = { x: start.x + dx, y: start.y + dy };
    const length = Math.hypot(dx, dy);
    if (
      instant ||
      length < 0.0001 ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      paint(target);
      return;
    }
    const began = performance.now();
    const speed = 9.4 / Math.max(1, Math.sqrt(length));
    const initial = Math.min(speed, Math.max(0, velocity / length));
    const direction = slot >= index ? 1 : -1;
    const curve = ((index + slot) % 2 === 0 ? 1 : -1) * 0.07;
    const arc = direction * curve * Math.min(1, length);
    function settle(now: number) {
      const t = Math.max(0, now - began) / 1000;
      const remaining = (1 + (speed - initial) * t) * Math.exp(-speed * t);
      if (remaining * length < 0.0004) {
        paint(target);
        return;
      }
      const bend = (4 * remaining * (1 - remaining) * arc) / length;
      paint({ x: target.x - dx * remaining - dy * bend, y: target.y - dy * remaining + dx * bend });
      frame.current = requestAnimationFrame(settle);
    }
    frame.current = requestAnimationFrame(settle);
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || e.button !== 0) return;
    suppressClick.current = false;
    const column = e.currentTarget.querySelector<HTMLElement>('[data-column]');
    if (!column) return;
    const start = { x: e.clientX, y: e.clientY };
    drag.current = {
      id: e.pointerId,
      start,
      last: start,
      time: e.timeStamp,
      origin: position.current,
      pitch: { x: column.offsetWidth + 16, y: column.offsetHeight + 16 },
      velocity: 0
    };
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const pointer = { x: e.clientX, y: e.clientY };
    if (!d.axis) {
      const dx = Math.abs(d.start.x - pointer.x),
        dy = Math.abs(d.start.y - pointer.y);
      if (Math.max(dx, dy) < 6 || (dy > dx && e.pointerType === 'touch')) return;
      d.axis = dy > dx ? 'y' : 'x';
      e.currentTarget.setPointerCapture(e.pointerId);
      cancelAnimationFrame(frame.current);
      d.origin = position.current;
      suppressClick.current = true;
    }
    const axis = d.axis;
    d.velocity = (d.last[axis] - pointer[axis]) / Math.max(1, e.timeStamp - d.time);
    d.last = pointer;
    d.time = e.timeStamp;
    const offset = (d.start[axis] - pointer[axis]) / d.pitch[axis];
    paint({ ...d.origin, [axis]: d.origin[axis] + offset });
  }

  function finish(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (!d.axis) return;
    const axis = d.axis;
    const v = e.timeStamp - d.time < 90 ? d.velocity : 0;
    const offset = (d.start[axis] - d.last[axis]) / d.pitch[axis];
    if (e.type !== 'pointerup' || (Math.abs(offset) < 0.22 && Math.abs(v) < 0.5)) {
      select(index);
      return;
    }
    const current = layout[index];
    const direction = Math.sign(offset || v);
    if (axis === 'y') {
      select(partners[index], false, (v * direction * 1000) / d.pitch.y, 'y', direction);
      return;
    }
    const destination = layout.findIndex((p) => {
      const relX = wrapDelta(p.x - current.x, PERIOD_X);
      const relY = wrapDelta(p.y - current.y, PERIOD_Y);
      return relX === direction && Math.abs(relY) < 0.5;
    });
    select(
      destination < 0 ? index : destination,
      false,
      (v * direction * 1000) / d.pitch[axis],
      'x',
      direction
    );
  }
  return {
    index,
    select,
    bindings: {
      ref: canvas,
      onPointerDown,
      onPointerMove,
      onPointerUp: finish,
      onPointerCancel: finish,
      onLostPointerCapture(e: PointerEvent<HTMLDivElement>) {
        if (e.target === e.currentTarget) finish(e);
      },
      onPointerLeave(e: PointerEvent<HTMLDivElement>) {
        if (!drag.current?.axis) finish(e);
      },
      onClickCapture(e: React.MouseEvent) {
        if (suppressClick.current && e.detail) {
          e.stopPropagation();
          e.preventDefault();
          suppressClick.current = false;
        }
      }
    }
  };
}
