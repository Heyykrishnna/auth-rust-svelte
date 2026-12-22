import type { CSSProperties, ReactNode } from 'react';
import { clsx } from 'clsx';
import { createIso, fit, type Box } from './projection';

export function drawing(...boxes: Box[]) {
  const frame = fit(boxes, { width: 260, pad: 9 });
  return { ...createIso(frame), frame };
}

type Drawing = ReturnType<typeof drawing>;

export function Art({
  drawing,
  children,
  tall = false
}: {
  drawing: Drawing;
  children: ReactNode;
  tall?: boolean;
}) {
  const { frame } = drawing;
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${frame.width} ${frame.height}`}
      width={frame.width}
      height={frame.height}
      fill="none"
      stroke="var(--iso-edge)"
      strokeWidth="1.15"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={clsx(
        'block w-full [--iso-accent:#0070f3] [--iso-edge:var(--color-slate-500)] [--iso-etch:var(--color-slate-300)] [--iso-ink:var(--color-slate-900)] [--iso-surface:var(--color-white)] [&_:is(path,rect,circle)]:[vector-effect:non-scaling-stroke]',
        tall ? 'h-52 max-w-65' : 'h-36 max-w-56'
      )}
    >
      {children}
    </svg>
  );
}

export function Block({
  drawing,
  box,
  children
}: {
  drawing: Drawing;
  box: Box;
  children?: ReactNode;
}) {
  const paths = drawing.slab(box);
  return (
    <g>
      <path d={paths.left} fill="var(--iso-surface)" />
      <path d={paths.right} className="fill-slate-200" />
      <path d={paths.top} fill="var(--iso-surface)" />
      {children}
    </g>
  );
}

export function Motion({
  drawing,
  offset,
  delay = 0,
  children
}: {
  drawing: Drawing;
  offset: [number, number, number];
  delay?: number;
  children: ReactNode;
}) {
  const style: CSSProperties & { '--offset': string; '--wait': string } = {
    '--offset': drawing.shift(...offset),
    '--wait': delay + 'ms'
  };
  return (
    <g
      style={style}
      className="motion-safe:transition-transform motion-safe:duration-[420ms] motion-safe:ease-out motion-safe:group-data-[active=true]:transform-(--offset) motion-safe:group-data-[active=true]:delay-(--wait)"
    >
      {children}
    </g>
  );
}

export function Ground({ drawing, box }: { drawing: Drawing; box: Box }) {
  const { x, y, w, d } = box;
  return (
    <g transform={drawing.onPlane('top', [x, y, 0])}>
      <rect
        x="-7"
        y="-7"
        width={w + 14}
        height={d + 14}
        rx="7"
        strokeDasharray="2 4"
        className="stroke-slate-300 transition-colors duration-[280ms] group-data-[active=true]:stroke-blue-300"
      />
      <rect
        x="-1"
        y="1"
        width={w + 3}
        height={d + 3}
        rx="4"
        className="fill-slate-200 stroke-none transition-colors duration-[280ms] group-data-[active=true]:fill-blue-100"
      />
    </g>
  );
}

export const appear =
  'opacity-0 transition-opacity duration-[260ms] group-data-[active=true]:opacity-100 motion-safe:group-data-[active=true]:delay-200';
export const disappear = 'transition-opacity duration-200 group-data-[active=true]:opacity-0';
export const signal =
  'fill-blue-100 stroke-blue-400 transition-colors duration-[280ms] group-data-[active=true]:fill-blue-500 group-data-[active=true]:stroke-blue-600';

export function Status({ before, after }: { before: string; after: string }) {
  return (
    <div className="grid text-center text-xs font-medium">
      <span className={clsx('col-start-1 row-start-1 text-zinc-600', disappear)}>{before}</span>
      <span className={clsx('col-start-1 row-start-1 text-blue-600', appear)}>{after}</span>
    </div>
  );
}
