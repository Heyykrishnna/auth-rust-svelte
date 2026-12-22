import { clsx } from 'clsx';
import { Art, Block, Ground, Motion, appear, disappear, drawing, signal } from './SecurityArt';
import { depthSort } from './projection';

const pad = { x: 0, y: 0, z: 0, w: 94, d: 69, h: 6 };
const buttons = [7, 2, 9, 4, 1, 6].map((digit, i) => ({
  digit,
  x: 6 + 28 * (i % 3),
  y: 14 + 26 * Math.floor(i / 3),
  z: 6,
  w: 25,
  d: 22,
  h: 7
}));
const keypad = drawing({ ...pad, x: -7, y: -7, w: 108, d: 83 }, ...buttons);

export function Authenticator() {
  return (
    <Art drawing={keypad}>
      <Ground drawing={keypad} box={pad} />
      <Block drawing={keypad} box={pad} />
      <g transform={keypad.onPlane('top', [7, 5, 6])}>
        {buttons.map(({ digit }, i) => (
          <rect
            key={digit}
            x={i * 14}
            width="10"
            height="3.5"
            rx="1.5"
            className={clsx(signal, 'motion-safe:group-data-[active=true]:delay-(--lag)')}
            style={{ '--lag': i * 86 + 110 + 'ms' } as React.CSSProperties}
          />
        ))}
      </g>
      {depthSort(buttons).map((box) => (
        <Motion
          key={box.digit}
          drawing={keypad}
          offset={[0, 0, -4]}
          delay={buttons.indexOf(box) * 86}
        >
          <Block drawing={keypad} box={box}>
            <g transform={keypad.onPlane('top', [box.x, box.y, 13])}>
              <rect
                x="1.5"
                y="1.5"
                rx="3"
                width="22"
                height="19"
                className="fill-blue-50 stroke-none transition-colors duration-[280ms] group-data-[active=true]:fill-blue-100"
              />
              <text
                x="12.5"
                y="16.5"
                textAnchor="middle"
                className="fill-slate-700 stroke-none font-mono text-base font-semibold transition-colors group-data-[active=true]:fill-blue-700"
              >
                {box.digit}
              </text>
            </g>
          </Block>
        </Motion>
      ))}
    </Art>
  );
}

const envelope = { x: 0, y: 0, z: 0, w: 88, d: 13, h: 45 };
const paper = { x: 7, y: 5, z: 0, w: 74, d: 2, h: 59 };
const mail = drawing({ ...envelope, x: -8, y: -12, w: 104, d: 39 }, { ...paper, z: 19 });

export function Recovery() {
  return (
    <Art drawing={mail}>
      <Ground drawing={mail} box={envelope} />
      <g transform={mail.onPlane('left', [0, 0, 45])}>
        <path d="M0 0 40-26Q44-29 48-26L88 0V45H0Z" className="fill-slate-100" />
      </g>
      <path d={mail.slab(envelope).right} className="fill-slate-200" />
      <Motion drawing={mail} offset={[0, 0, 19]}>
        <Block drawing={mail} box={paper}>
          <g transform={mail.onPlane('left', [7, 7, 59])}>
            <g className="stroke-blue-600">
              <circle cx="29" cy="15" r="6" className="fill-blue-100" />
              <circle cx="29" cy="15" r="2" />
              <path d="M35 15H51V19H48V15M43 15V18" />
            </g>
            <path d="M13 28H61M18 34H56M25 40H49" stroke="var(--iso-etch)" />
          </g>
        </Block>
      </Motion>
      <g transform={mail.onPlane('left', [0, 13, 45])}>
        <path d="M0 0 44 20 88 0V45H0Z" className="fill-white" />
        <path d="M0 45 37 18Q44 13 51 18L88 45Z" className="fill-slate-50" />
        <circle cx="44" cy="20" r="9" className={signal} />
        <path d="M40 20 43 23 49 16" className={clsx(appear, 'stroke-white')} />
        <path d="M40 20H48" className={clsx(disappear, 'stroke-blue-600')} />
      </g>
    </Art>
  );
}

const windowBox = { x: 0, y: 0, z: 0, w: 94, d: 4, h: 63 };
const browser = drawing(
  windowBox,
  { ...windowBox, y: 23, z: 9 },
  { x: 0, y: 0, z: 0, w: 114, d: 36, h: 0 }
);

export function TrustedBrowser() {
  return (
    <Art drawing={browser}>
      {[0, 1].map((i) => (
        <Motion key={i} drawing={browser} offset={[0, i ? 5 : 0, i ? 9 : 0]}>
          <Block drawing={browser} box={{ ...windowBox, y: 18 * i }}>
            <g transform={browser.onPlane('left', [0, 18 * i + 4, 63])}>
              <path d="M0 12H94" className="stroke-slate-400" />
              {[5, 11, 17].map((x) => (
                <circle key={x} cx={x} cy="6" r="1.7" className="fill-slate-400 stroke-none" />
              ))}
              <rect
                x="27"
                y="4"
                width="55"
                height="4"
                rx="2"
                className="fill-slate-100 stroke-none"
              />
              <rect
                x="8"
                y="20"
                width="26"
                height="34"
                rx="2"
                className="fill-blue-50 stroke-blue-200"
              />
              <path d="M42 22H83M42 29H70M42 36H79M42 43H60" stroke="var(--iso-etch)" />
              <path
                d="M20 31v-2a3 3 0 0 1 6 0v2M17 31H29V41H17Z"
                className="fill-blue-100 stroke-blue-600"
              />
            </g>
          </Block>
        </Motion>
      ))}
      <Motion drawing={browser} offset={[0, 0, 7]} delay={90}>
        <g transform={browser.onPlane('left', [84, 34, 20])}>
          <circle r="17" className={signal} />
          <path d="M0-9V0L6 4" className={clsx(disappear, 'stroke-blue-600')} />
          <path d="M-8 0-2 6 9-7" className={clsx(appear, 'stroke-white')} />
        </g>
      </Motion>
    </Art>
  );
}
