import { useEffect, useRef, useState, type PointerEvent } from 'react';

interface Point {
  x: number;
  y: number;
}

const layout: Point[] = [
  { x: 0, y: 0 },
  { x: 0, y: -1 },
  { x: 1, y: 0.24 },
  { x: 1, y: -0.76 },
  { x: -1, y: -1.2 },
  { x: -1, y: -0.2 }
];

function translate(offset: number) {
  return `calc(${offset * 100}% + ${offset * 16}px)`;
}

export function placement(slot: number, camera = layout[0]) {
  const x = layout[slot].x - camera.x;
  const y = layout[slot].y - camera.y;
  const focus = Math.max(0, 1 - Math.hypot(x, y));
  return {
    transform: `translate3d(${translate(x)}, ${translate(y)}, 0)`,
    opacity: 0.24 + 0.76 * focus * focus
  };
}

export function verticalNeighbor(index: number) {
  return index % 2 === 0 ? index + 1 : index - 1;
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
  const curves = useRef(new Map<string, number>());
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  function paint(next: Point) {
    position.current = next;
    canvas.current?.querySelectorAll<HTMLElement>('[data-column]').forEach((column, i) => {
      Object.assign(column.style, placement(i, next));
    });
  }

  function select(next: number, instant = false, velocity = 0) {
    cancelAnimationFrame(frame.current);
    const slot = (next + layout.length) % layout.length;
    setIndex(slot);
    const start = position.current;
    const target = layout[slot];
    const dx = target.x - start.x,
      dy = target.y - start.y;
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
    const speed = 10.5 / Math.max(1, Math.sqrt(length));
    const initial = Math.min(speed, Math.max(0, velocity / length));
    const pair = [Math.min(index, slot), Math.max(index, slot)].join('-');
    const curve =
      curves.current.get(pair) ?? (Math.random() < 0.5 ? -1 : 1) * (0.06 + Math.random() * 0.1);
    curves.current.set(pair, curve);
    const arc = Math.sign(slot - index) * curve * Math.min(1, length);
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
    const value = d.origin[axis] + offset;
    const edge =
      axis === 'x' ? Math.max(-1, Math.min(1, value)) : Math.max(-1.2, Math.min(0.24, value));
    paint({ ...d.origin, [axis]: edge + (value - edge) * 0.18 });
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
    const direction = Math.sign(offset);
    const destination = layout.findIndex((p) =>
      axis === 'y'
        ? p.x === current.x && Math.sign(p.y - current.y) === direction
        : p.x === current.x + direction && Math.abs(p.y - current.y) < 0.5
    );
    const slot =
      destination < 0 && axis === 'x'
        ? layout.findIndex((p) => p.x === -direction && Math.abs(p.y - current.y) < 0.5)
        : destination;
    select(slot < 0 ? index : slot, false, (v * direction * 1000) / d.pitch[axis]);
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
