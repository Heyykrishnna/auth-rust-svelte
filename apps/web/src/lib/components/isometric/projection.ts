export interface Box {
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  h: number;
}

type Point = readonly [number, number];
type World = readonly [number, number, number];

export function fit(boxes: Box[], { width, pad }: { width: number; pad: number }) {
  const unit = createIso();
  const corners = boxes.flatMap(({ x, y, z, w, d, h }) =>
    [0, w].flatMap((dx) =>
      [0, d].flatMap((dy) => [0, h].map((dz) => unit.iso(x + dx, y + dy, z + dz)))
    )
  );
  const xs = corners.map(([x]) => x);
  const ys = corners.map(([, y]) => y);
  const scale = (width - 2 * pad) / (Math.max(...xs) - Math.min(...xs));
  return {
    width,
    height: Math.ceil((Math.max(...ys) - Math.min(...ys)) * scale + 2 * pad),
    scale,
    origin: [pad - Math.min(...xs) * scale, pad - Math.min(...ys) * scale] as const
  };
}

export function createIso({ scale = 1, origin = [0, 0] }: { scale?: number; origin?: Point } = {}) {
  const iso = (x: number, y: number, z = 0): Point => [
    origin[0] + (x - y) * Math.cos(Math.PI / 6) * scale,
    origin[1] + ((x + y) / 2 - z) * scale
  ];
  const project = (p: Point) => p.map((value) => Math.round(value * 100) / 100).join(' ');
  const seg = (a: Point, b: Point) => 'M' + project(a) + 'L' + project(b);
  const face = (corners: World[]) => 'M' + corners.map((p) => project(iso(...p))).join('L') + 'Z';
  const quad = (x: number, y: number, w: number, d: number, z = 0) =>
    face([
      [x, y, z],
      [x + w, y, z],
      [x + w, y + d, z],
      [x, y + d, z]
    ]);
  function slab({ x, y, z, w, d, h }: Box) {
    const X = x + w,
      Y = y + d,
      Z = z + h;
    return {
      left: face([
        [x, Y, z],
        [X, Y, z],
        [X, Y, Z],
        [x, Y, Z]
      ]),
      right: face([
        [X, Y, z],
        [X, y, z],
        [X, y, Z],
        [X, Y, Z]
      ]),
      top: quad(x, y, w, d, Z)
    };
  }
  function onPlane(plane: 'top' | 'left' | 'right', [x, y, z]: World) {
    const [ox, oy] = iso(x, y, z);
    const along = plane === 'right' ? iso(x, y - 1, z) : iso(x + 1, y, z);
    const down = plane === 'top' ? iso(x, y + 1, z) : iso(x, y, z - 1);
    const values = [along[0] - ox, along[1] - oy, down[0] - ox, down[1] - oy, ox, oy];
    return `matrix(${values.map((value) => Math.round(value * 10000) / 10000).join(' ')})`;
  }
  function shift(dx: number, dy: number, dz: number) {
    const [x, y] = iso(dx, dy, dz);
    return `translate(${x - origin[0]}px,${y - origin[1]}px)`;
  }
  return { iso, seg, face, quad, slab, onPlane, shift };
}

export function depthSort<T extends Box>(items: T[]) {
  const behind = (a: Box, b: Box) => a.x + a.w <= b.x || a.y + a.d <= b.y || a.z + a.h <= b.z;
  const centre = ({ x, y, z, w, d, h }: Box) => x + w / 2 + y + d / 2 + z + h / 2;
  const pending = [...items];
  const order: T[] = [];
  while (pending.length) {
    const free = pending.filter((a) =>
      pending.every((b) => a === b || !behind(b, a) || behind(a, b))
    );
    const next = (free.length ? free : pending).reduce((a, b) => (centre(a) < centre(b) ? a : b));
    order.push(next);
    pending.splice(pending.indexOf(next), 1);
  }
  return order;
}
