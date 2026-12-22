import { clsx } from 'clsx';
import {
  Art,
  Block,
  Ground,
  Motion,
  Status,
  appear,
  disappear,
  drawing,
  signal
} from './isometric/SecurityArt';

export { Authenticator, Recovery, TrustedBrowser } from './isometric/AccountAccess';

const laptop = { x: 0, y: 0, z: 0, w: 104, d: 78, h: 5 };
const screen = { x: 0, y: 0, z: 5, w: 104, d: 4, h: 65 };
const phone = { x: 111, y: 34, z: 0, w: 30, d: 4, h: 55 };
const devices = drawing({ ...laptop, x: -7, y: -7, w: 121, d: 92 }, screen, phone, {
  ...phone,
  z: 9
});

export function Sessions() {
  return (
    <div className="grid w-full justify-items-center gap-3">
      <Art drawing={devices} tall>
        <Ground drawing={devices} box={laptop} />
        <Block drawing={devices} box={laptop}>
          <g transform={devices.onPlane('top', [0, 0, 5])}>
            {[0, 1, 2, 3].map((row) => (
              <path
                key={row}
                className="fill-slate-50 stroke-slate-300"
                d={Array.from(
                  { length: 10 },
                  (_, i) => `M${8 + i * 9} ${11 + row * 9}h7v6h-7Z`
                ).join('')}
              />
            ))}
            <rect x="35" y="51" width="34" height="20" rx="2" className="stroke-slate-300" />
          </g>
        </Block>
        <Block drawing={devices} box={screen}>
          <g transform={devices.onPlane('left', [0, 4, 70])}>
            <rect
              x="4"
              y="4"
              width="96"
              height="56"
              rx="2"
              className="fill-blue-50 stroke-slate-300"
            />
            <circle cx="52" cy="2" r="0.8" className="fill-slate-500 stroke-none" />
            <g className={disappear}>
              <circle cx="52" cy="25" r="8" className="fill-blue-200 stroke-blue-600" />
              <path d="M36 45C36 31 68 31 68 45Z" className="fill-blue-200 stroke-blue-600" />
            </g>
            <g className={clsx(appear, 'stroke-blue-600')}>
              <path d="M44 28V22A8 8 0 0 1 60 22V28" />
              <rect x="39" y="28" rx="3" width="26" height="20" className="fill-blue-100" />
              <path d="M52 36V41" />
            </g>
            <path d="M40 53H64" className="stroke-slate-300" />
          </g>
        </Block>
        <Motion drawing={devices} offset={[0, 0, 9]}>
          <Block drawing={devices} box={phone}>
            <g transform={devices.onPlane('left', [111, 38, 55])}>
              <rect
                x="3"
                y="5"
                width="24"
                height="44"
                rx="2"
                className="fill-slate-50 stroke-slate-300"
              />
              <path d="M12 2H18M11 52H19" />
              <circle cx="15" cy="27" r="8" className={signal} />
              <path d="M11 27H19M15 23V31" className={clsx(disappear, 'stroke-blue-600')} />
              <path d="M11 27H19" className={clsx(appear, 'stroke-white')} />
            </g>
          </Block>
        </Motion>
      </Art>
      <Status before="Chrome · MacBook Pro" after="Device signed out" />
    </div>
  );
}

const dock = { x: 0, y: 0, z: 0, w: 96, d: 52, h: 8 };
const shield = { x: 10, y: 18, z: 8, w: 76, d: 9, h: 85 };
const guard = drawing({ ...dock, x: -7, y: -7, w: 110, d: 66 }, shield, { ...shield, z: 18 });
const outline = 'M0 10Q20 10 38 0Q56 10 76 10V35Q76 63 38 85Q0 63 0 35Z';

export function Protection() {
  return (
    <div className="grid w-full justify-items-center gap-3">
      <Art drawing={guard} tall>
        <Ground drawing={guard} box={dock} />
        <Block drawing={guard} box={dock}>
          <g transform={guard.onPlane('top', [0, 0, 8])}>
            <rect
              x="9"
              y="17"
              width="78"
              height="12"
              rx="3"
              className="fill-slate-200 stroke-slate-400"
            />
            {[0, 1, 2].map((i) => (
              <rect
                key={i}
                x={26 + 16 * i}
                y="38"
                width="11"
                height="5"
                rx="2"
                className={clsx(
                  signal,
                  [
                    '',
                    'motion-safe:group-data-[active=true]:delay-100',
                    'motion-safe:group-data-[active=true]:delay-200'
                  ][i]
                )}
              />
            ))}
          </g>
        </Block>
        <Motion drawing={guard} offset={[0, 0, 10]}>
          {[18, 21, 24, 27].map((y) => (
            <path
              key={y}
              transform={guard.onPlane('left', [10, y, 93])}
              d={outline}
              className={y === 27 ? 'fill-white' : 'fill-slate-200 stroke-slate-400'}
            />
          ))}
          <g transform={guard.onPlane('left', [10, 27, 93])}>
            <path
              d="M6 16Q22 15 38 7Q54 15 70 16V35Q70 58 38 77Q6 58 6 35Z"
              className="fill-blue-50 stroke-blue-300 transition-colors duration-[280ms] group-data-[active=true]:fill-blue-100"
            />
            <g className={clsx(disappear, 'stroke-blue-600')}>
              <circle cx="38" cy="37" r="14" />
              <path d="M38 28V40M38 44V46" />
            </g>
            <path
              d="M20 37 33 50 56 25 56 34 33 59 20 46Z"
              className={clsx(appear, 'fill-blue-500 stroke-blue-600')}
            />
          </g>
        </Motion>
      </Art>
      <Status before="Repeated sign-in attempts" after="Rate limit applied" />
    </div>
  );
}

const reader = { x: 0, y: 0, z: 0, w: 78, d: 65, h: 12 };
const key = { x: 11, y: 8, z: 14, w: 56, d: 49, h: 10 };
const chip = { x: 67, y: 18, z: 16, w: 33, d: 29, h: 6 };
const passkey = drawing(
  { ...reader, x: -7, y: -7, w: 92, d: 79 },
  key,
  { ...chip, x: 72 },
  { ...key, z: 25 }
);

export function Passkey() {
  return (
    <div className="grid w-full justify-items-center gap-3">
      <Art drawing={passkey} tall>
        <Ground drawing={passkey} box={reader} />
        <Block drawing={passkey} box={reader}>
          <path d={passkey.quad(6, 5, 66, 55, 12)} className="fill-slate-100 stroke-slate-300" />
          <g transform={passkey.onPlane('left', [0, 65, 12])}>
            <rect
              x="31"
              y="4"
              width="16"
              height="4"
              rx="2"
              className={clsx(signal, 'motion-safe:group-data-[active=true]:delay-300')}
            />
          </g>
        </Block>
        <Motion drawing={passkey} offset={[0, 0, -11]}>
          <Block drawing={passkey} box={{ ...chip, z: 27 }}>
            <g transform={passkey.onPlane('top', [67, 18, 33])}>
              <path d="M16 5h8v6h-8ZM16 18h8v6h-8Z" className="fill-slate-300" />
              <path d="M29 0V29" className="stroke-slate-300" />
            </g>
          </Block>
          <Block drawing={passkey} box={{ ...key, z: 25 }}>
            <g transform={passkey.onPlane('top', [39, 32.5, 35])}>
              <circle
                r="20"
                className="fill-blue-50 stroke-blue-300 transition-colors duration-[280ms] group-data-[active=true]:fill-blue-100"
              />
              <path
                d="M-9-11Q0-18 9-11M-14-3C-11-17 14-15 14-1V5M-13 2V6M-10 10Q-8 4-9-2A9 9 0 0 1 9-2Q9 6 7 11M-5 13Q-3 7-4-2A4 4 0 0 1 4-2Q5 5 2 14M0-2Q1 6-1 11"
                className={clsx(disappear, 'stroke-blue-600')}
              />
              <path
                d="M-11 0-3 8 11-8"
                className={clsx(
                  appear,
                  'stroke-blue-600 motion-safe:group-data-[active=true]:delay-300'
                )}
              />
            </g>
          </Block>
        </Motion>
      </Art>
      <Status before="Verify with passkey" after="Identity verified" />
    </div>
  );
}
