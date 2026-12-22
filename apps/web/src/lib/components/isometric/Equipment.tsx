import type { CSSProperties, ReactNode } from 'react';
import { clsx } from 'clsx';
import { createIso, depthSort, fit, type Box } from './projection';

const base = { x: 32, y: 28, z: 0, w: 96, d: 82, h: 6 };
const screen = { x: 32, y: 28, z: 6, w: 96, d: 5, h: 62 };
const servers = [0, 1, 2].map((i) => ({ x: 34, y: 33, z: i * 17, w: 92, d: 71, h: 16 }));
const endpoints = [
  { x: 16, y: 76, z: 0, w: 32, d: 30, h: 22 },
  { x: 112, y: 76, z: 0, w: 32, d: 30, h: 22 },
  { x: 64, y: 10, z: 0, w: 32, d: 30, h: 22 },
  { x: 64, y: 76, z: 0, w: 32, d: 30, h: 22 }
];
const hub = { x: 59, y: 45, z: 0, w: 42, d: 22, h: 10 };
const frame = fit(
  [
    { x: 0, y: 0, z: 0, w: 160, d: 160, h: 0 },
    base,
    screen,
    ...endpoints,
    hub,
    ...servers,
    ...servers.map((box, i) => ({ ...box, z: box.z + i * 7 })),
    { x: 59, y: 47, z: 65, w: 42, d: 42, h: 6 }
  ],
  { width: 352, pad: 18 }
);
const { iso, seg, face, quad, slab, shift } = createIso(frame);
const range = (length: number) => Array.from({ length }, (_, i) => i);

function Solid({ box, children, lit = false }: { box: Box; children?: ReactNode; lit?: boolean }) {
  const paths = slab(box);
  return (
    <g
      className={clsx(
        'stroke-(--iso-edge) transition-colors duration-[280ms] [&>path]:transition-colors [&>path]:duration-[280ms]',
        lit && 'group-data-[active=true]:stroke-(--iso-accent)'
      )}
    >
      <path
        d={paths.left}
        className={clsx('fill-(--iso-left)', lit && 'group-data-[active=true]:fill-blue-100')}
      />
      <path
        d={paths.right}
        className={clsx('fill-(--iso-right)', lit && 'group-data-[active=true]:fill-blue-200')}
      />
      <path
        d={paths.top}
        className={clsx('fill-(--iso-surface)', lit && 'group-data-[active=true]:fill-blue-50')}
      />
      {children}
    </g>
  );
}

function move(x: number, y: number, z: number): CSSProperties & { '--travel': string } {
  return { '--travel': shift(x, y, z) };
}

const travel =
  'motion-safe:transform-(--travel) motion-safe:transition-[transform,opacity] motion-safe:duration-[420ms] motion-safe:ease-out motion-safe:group-data-[active=true]:transform-none';
const light =
  'fill-blue-300 stroke-none transition-colors duration-[280ms] group-data-[active=true]:fill-(--iso-accent)';
const reveal =
  'opacity-0 transition-opacity duration-[280ms] group-data-[active=true]:opacity-100 motion-safe:group-data-[active=true]:delay-200';

function Terminal() {
  return (
    <>
      <Solid box={base}>
        <path
          d={range(4)
            .map((row) =>
              range(10)
                .map((i) => quad(41 + i * 8, 40 + row * 9, 6, 6, 6))
                .join('')
            )
            .join('')}
          className="fill-blue-50 stroke-(--iso-etch)"
        />
        <path d={quad(64, 80, 32, 21, 6)} className="fill-slate-50 stroke-(--iso-etch)" />
        <path
          d={face([
            [108, 110, 2],
            [120, 110, 2],
            [120, 110, 4],
            [108, 110, 4]
          ])}
          className={light}
        />
      </Solid>
      <Solid box={screen} lit>
        <path
          d={face([
            [37, 33, 11],
            [123, 33, 11],
            [123, 33, 63],
            [37, 33, 63]
          ])}
          className="fill-white"
        />
        <path d={seg(iso(37, 33, 55), iso(123, 33, 55))} className="stroke-(--iso-etch)" />
        <path
          d={range(3)
            .map((i) => seg(iso(41 + i * 5, 33, 59), iso(43 + i * 5, 33, 59)))
            .join('')}
        />
        <path
          d={face([
            [54, 33, 27],
            [106, 33, 27],
            [106, 33, 43],
            [54, 33, 43]
          ])}
          className="fill-blue-50 stroke-(--iso-etch)"
        />
        {range(6).map((i) => (
          <path
            key={i}
            d={face([
              [58 + i * 8, 33, 33],
              [62 + i * 8, 33, 33],
              [62 + i * 8, 33, 37],
              [58 + i * 8, 33, 37]
            ])}
            className={clsx(
              'fill-(--iso-accent) stroke-none opacity-0 transition-opacity duration-200 group-data-[active=true]:opacity-100 motion-safe:group-data-[active=true]:delay-(--lag)'
            )}
            style={{ '--lag': i * 85 + 'ms' } as CSSProperties}
          />
        ))}
        <path d={seg(iso(68, 33, 20), iso(92, 33, 20))} className="stroke-(--iso-etch)" />
      </Solid>
    </>
  );
}

function Rack({ box }: { box: Box }) {
  const { x, y, z, w, d, h } = box;
  return (
    <Solid box={box}>
      <path
        d={range(Math.floor(w / 6))
          .map((i) => seg(iso(x + 5 + i * 4, y + d, z + 4), iso(x + 5 + i * 4, y + d, z + h - 4)))
          .join('')}
        className="stroke-(--iso-etch)"
      />
      <path
        d={range(Math.floor(d / 5))
          .map((i) => seg(iso(x + w, y + 4 + i * 4, z + 4), iso(x + w, y + 4 + i * 4, z + h - 4)))
          .join('')}
        className="stroke-(--iso-etch)"
      />
      <path
        d={face([
          [x + w - 11, y + d, z + 6],
          [x + w - 5, y + d, z + 6],
          [x + w - 5, y + d, z + 10],
          [x + w - 11, y + d, z + 10]
        ])}
        className={light}
      />
    </Solid>
  );
}

function Signer() {
  return (
    <>
      {depthSort(servers).map((box, i) => (
        <g
          key={box.z}
          style={move(0, 0, i * 7)}
          className={clsx(travel, i === 2 && 'motion-safe:group-data-[active=true]:delay-150')}
        >
          <Rack box={box} />
          <path d={quad(40, 39, 80, 59, box.z + box.h)} className="stroke-(--iso-etch)" />
          {i === 2 && (
            <path
              d={range(6)
                .map(
                  (n) =>
                    seg(iso(47, 53 + 6 * n, 50), iso(113, 53 + 6 * n, 50)) +
                    seg(iso(65 + 6 * n, 40, 50), iso(65 + 6 * n, 97, 50))
                )
                .join('')}
              className="stroke-(--iso-etch)"
            />
          )}
        </g>
      ))}
      <g
        style={move(0, 0, 15)}
        className={clsx(travel, 'motion-safe:group-data-[active=true]:delay-[250ms]')}
      >
        <Solid box={{ x: 59, y: 47, z: 50, w: 42, d: 42, h: 6 }} lit>
          <path d={quad(64, 52, 32, 32, 56)} className="stroke-(--iso-etch)" />
          <path
            d={face([
              [68, 63, 56],
              [77, 63, 56],
              [77, 66, 56],
              [92, 66, 56],
              [92, 73, 56],
              [89, 73, 56],
              [89, 70, 56],
              [86, 70, 56],
              [86, 73, 56],
              [83, 73, 56],
              [83, 70, 56],
              [77, 70, 56],
              [77, 73, 56],
              [68, 73, 56]
            ])}
            className="fill-blue-200 group-data-[active=true]:fill-(--iso-accent)"
          />
        </Solid>
      </g>
    </>
  );
}

function Relay() {
  return (
    <>
      <path
        d={
          seg(iso(32, 56), iso(128, 56)) +
          seg(iso(80, 21), iso(80, 95)) +
          seg(iso(32, 56), iso(32, 95)) +
          seg(iso(128, 56), iso(128, 95))
        }
        className="stroke-(--iso-edge) group-data-[active=true]:stroke-(--iso-accent)"
      />
      {[-1, 1].map((side) => (
        <g key={side} className={reveal}>
          <path
            d={quad(77 + 48 * side, 53, 6, 6)}
            style={move(-48 * side, 0, 0)}
            className={clsx(
              travel,
              'fill-(--iso-accent) motion-safe:group-data-[active=true]:delay-150'
            )}
          />
        </g>
      ))}
      {depthSort([...endpoints, hub]).map((box) =>
        box === hub ? (
          <Solid key="hub" box={box} lit>
            <path d={quad(66, 50, 28, 12, 10)} className={light} />
          </Solid>
        ) : (
          <g key={box.x + '-' + box.y}>
            <Rack box={box} />
            <path
              d={quad(box.x + 6, box.y + 5, 20, 20, box.h)}
              className="fill-blue-50 stroke-(--iso-etch)"
            />
            <path
              d={
                seg(iso(box.x + 10, box.y + 15, box.h), iso(box.x + 15, box.y + 20, box.h)) +
                seg(iso(box.x + 15, box.y + 20, box.h), iso(box.x + 22, box.y + 10, box.h))
              }
              className={clsx(
                reveal,
                'stroke-(--iso-accent) motion-safe:group-data-[active=true]:delay-[560ms]'
              )}
            />
          </g>
        )
      )}
    </>
  );
}

const glyphs: Record<string, number[]> = {
  P: [30, 17, 17, 30, 16, 16, 16],
  K: [17, 18, 20, 24, 20, 18, 17],
  C: [15, 16, 16, 16, 16, 16, 15],
  E: [31, 16, 16, 30, 16, 16, 31],
  S: [15, 16, 16, 14, 1, 1, 30],
  2: [30, 1, 1, 14, 16, 16, 31],
  5: [31, 16, 16, 30, 1, 1, 30],
  6: [14, 16, 16, 30, 17, 17, 14],
  H: [17, 17, 17, 31, 17, 17, 17],
  M: [17, 27, 21, 21, 17, 17, 17],
  A: [14, 17, 17, 31, 17, 17, 17]
};

function DottedLabel({ text }: { text: string }) {
  const paths = range(9).map(() => '');
  Array.from(text).forEach((letter, i) => {
    glyphs[letter].forEach((bits, row) => {
      for (let col = 0; col < 5; col++) {
        if (bits & (16 >> col))
          paths[(i + row * 5 + col * 7) % paths.length] += quad(
            98 - text.length * 10 + i * 20 + col * 3.3,
            122 + row * 3.3,
            2.7,
            2.7
          );
      }
    });
  });
  return (
    <g className="fill-(--iso-accent)">
      {paths.map((d, i) => (
        <path
          key={i}
          d={d}
          style={move(((i % 3) - 1) * 10, Math.floor(i / 3) * 3 - 3, (i % 4) * 4)}
          className={clsx(
            travel,
            'opacity-0 group-data-[active=true]:opacity-100 motion-reduce:opacity-100',
            i % 2 === 0
              ? 'motion-safe:group-data-[active=true]:delay-[250ms]'
              : 'motion-safe:group-data-[active=true]:delay-[420ms]'
          )}
        />
      ))}
    </g>
  );
}

const drawings = { PKCE: Terminal, ES256: Signer, HMAC: Relay };
const dotRow = range(19)
  .map((y) => quad(8, 8 + 8 * y, 1.1, 1.1))
  .join('');
const traces = range(3)
  .map((i) => {
    const a = 12 + i * 6;
    const b = 58 + i * 12;
    return (
      seg(iso(a, 0), iso(a, b)) +
      seg(iso(a, b), iso(44, b)) +
      seg(iso(160, a), iso(160 - b, a)) +
      seg(iso(160 - b, a), iso(160 - b, 46))
    );
  })
  .join('');

export function Equipment({ protocol }: { protocol: keyof typeof drawings }) {
  const Drawing = drawings[protocol];
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${frame.width} ${frame.height}`}
      width={frame.width}
      height={frame.height}
      className="h-auto w-full bg-slate-50 transition-colors duration-[280ms] [--iso-accent:#0070f3] [--iso-edge:color-mix(in_srgb,var(--iso-ink)_46%,var(--iso-surface))] [--iso-etch:color-mix(in_srgb,var(--iso-ink)_23%,var(--iso-surface))] [--iso-ink:var(--color-slate-950)] [--iso-left:color-mix(in_srgb,var(--iso-ink)_4%,var(--iso-surface))] [--iso-right:color-mix(in_srgb,var(--iso-ink)_10%,var(--iso-surface))] [--iso-surface:var(--color-white)] group-data-[active=true]:bg-blue-50/70"
      fill="none"
      strokeWidth="1.15"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <defs>
        <path id={`dots-${protocol}`} d={dotRow} />
      </defs>
      <g className="fill-(--iso-etch)">
        {range(19).map((i) => (
          <use key={i} href={`#dots-${protocol}`} style={{ transform: shift(i * 8, 0, 0) }} />
        ))}
      </g>
      <path
        d={traces}
        className="stroke-slate-200 transition-colors duration-[280ms] group-data-[active=true]:stroke-blue-200"
      />
      <path d={quad(30, 30, 101, 84)} className="fill-slate-200/60" />
      <Drawing />
      <DottedLabel text={protocol} />
    </svg>
  );
}
