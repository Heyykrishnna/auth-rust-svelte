import { useEffect, useState, type ReactNode } from 'react';
import { clsx } from 'clsx';

const duration = 1900;

export function usePlayback(active: boolean, count: number) {
  const [step, setStep] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [run, setRun] = useState(0);
  const finished = step === count - 1;
  const running = playing && !finished;
  function start() {
    setStep(0);
    setPlaying(!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    setRun((n) => n + 1);
  }
  function seek(next: number) {
    setPlaying(false);
    setStep(next);
  }
  useEffect(() => {
    if (!active || !running) return;

    let timer: number | undefined;
    function sync() {
      window.clearTimeout(timer);
      if (!document.hidden) timer = window.setTimeout(() => setStep(step + 1), duration);
    }
    sync();

    document.addEventListener('visibilitychange', sync);
    return () => {
      window.clearTimeout(timer);

      document.removeEventListener('visibilitychange', sync);
    };
  }, [active, running, step, run]);
  return {
    step,
    finished,
    running,
    start,
    seek,
    count,
    toggle: () => setPlaying((value) => !value)
  };
}

type Playback = ReturnType<typeof usePlayback>;

export function Frame({ visible, children }: { visible: boolean; children: ReactNode }) {
  return (
    <div
      aria-hidden={!visible}
      className={clsx(
        'col-start-1 row-start-1 transition-opacity duration-200 motion-safe:transition-[opacity,translate] motion-safe:duration-300 motion-safe:ease-out',
        visible
          ? 'opacity-100 motion-safe:delay-75'
          : 'pointer-events-none opacity-0 motion-safe:translate-y-1.5'
      )}
    >
      {children}
    </div>
  );
}

const button =
  'grid size-10 shrink-0 cursor-pointer place-items-center rounded-[10px] border border-transparent text-zinc-500 transition-[color,background-color,border-color,scale] duration-150 ease-out enabled:hover:border-zinc-200 enabled:hover:bg-zinc-100/80 enabled:hover:text-zinc-950 focus-visible:outline-blue-600 disabled:cursor-default disabled:text-zinc-300 motion-safe:enabled:active:scale-95 sm:size-11';

export function Timeline({ playback, label }: { playback: Playback; label: string }) {
  const { step, finished, running, start, seek, count, toggle } = playback;
  return (
    <div
      role="group"
      aria-label="Playback controls"
      className="mt-auto grid grid-cols-[2.5rem_minmax(0,1fr)_2.5rem] items-center gap-2 border-t border-zinc-200/80 bg-zinc-50/60 px-4 py-2.5 sm:grid-cols-[2.75rem_minmax(0,11.5rem)_2.75rem] sm:justify-center sm:px-6"
    >
      <button
        type="button"
        aria-label="Previous step"
        className={button}
        disabled={step < 0}
        onClick={() => seek(step - 1)}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          className="size-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
        >
          <path d="m12 4-6 6 6 6" />
        </svg>
      </button>
      <button
        type="button"
        onClick={step < 0 || finished ? start : toggle}
        className="group/play grid h-10 min-w-0 cursor-pointer items-center rounded-[10px] focus-visible:outline-blue-600 sm:h-11"
      >
        <span
          className={clsx(
            'flex h-9 items-center justify-center gap-2 rounded-[10px] border px-3 text-[13px] font-medium whitespace-nowrap text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_1px_2px_rgba(0,0,0,0.12)] transition-[background-color,border-color,scale] duration-150 ease-out motion-safe:group-active/play:scale-97',
            running
              ? 'border-control-button-edge bg-control-button group-hover/play:bg-control-button-hover'
              : 'border-zinc-900 bg-zinc-900 group-hover/play:bg-zinc-800'
          )}
        >
          <svg aria-hidden="true" viewBox="0 0 16 16" className="size-3 shrink-0 fill-current">
            {finished ? (
              <path
                d="M3 6a5.3 5.3 0 1 1 .4 5M3 2v4h4"
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="1.7"
              />
            ) : (
              <path d={running ? 'M3 2h4v12H3zM9 2h4v12H9z' : 'M3 1 15 8 3 15Z'} />
            )}
          </svg>
          {step < 0 ? label : finished ? 'Replay' : running ? 'Pause' : 'Resume'}
        </span>
      </button>
      <button
        type="button"
        aria-label="Next step"
        className={button}
        disabled={finished}
        onClick={() => seek(step + 1)}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          className="size-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
        >
          <path d="m8 4 6 6-6 6" />
        </svg>
      </button>
      <span className="sr-only" role="status">
        {step < 0 ? 'Ready' : `Step ${step + 1} of ${count}`}
      </span>
    </div>
  );
}

export function Steps({ playback }: { playback: Playback }) {
  return (
    <div className="flex items-center gap-2">
      <div aria-hidden="true" className="flex flex-1 gap-1.5">
        {Array.from({ length: playback.count }, (_, i) => {
          const isCurrent = i === playback.step && !playback.finished;
          const isComplete = i < playback.step || playback.finished;
          return (
            <span key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-zinc-200/70">
              <span
                key={isCurrent ? `run-${i}` : `done-${i}`}
                style={
                  isCurrent
                    ? {
                        animation: 'capability-step-fill 1900ms linear forwards',
                        animationPlayState: playback.running ? 'running' : 'paused'
                      }
                    : undefined
                }
                className={clsx(
                  'block size-full origin-left rounded-full',
                  playback.finished
                    ? 'bg-emerald-500'
                    : isCurrent || isComplete
                      ? 'bg-blue-600'
                      : 'bg-transparent',
                  isComplete &&
                    'scale-x-100 motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-out',
                  !isCurrent && !isComplete && 'scale-x-0'
                )}
              />
            </span>
          );
        })}
      </div>
      <span
        aria-hidden="true"
        className={clsx(
          'shrink-0 font-mono text-[10px] font-medium tabular-nums transition-colors duration-200',
          playback.finished
            ? 'text-emerald-700'
            : playback.running
              ? 'text-blue-700'
              : 'text-zinc-500'
        )}
      >
        {playback.step < 0 ? 'Ready' : `${playback.step + 1}/${playback.count}`}
      </span>
    </div>
  );
}
