'use client';

import React, { forwardRef, useEffect, useId, useImperativeHandle, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

export interface DottedAccordionItem {
  title: string;
  description: string;
}

export interface DottedAccordionProps extends Omit<
  React.HTMLAttributes<HTMLDivElement>,
  'onToggle'
> {
  items: DottedAccordionItem[];
  defaultIndex?: number | null;
  collapsible?: boolean;
  closeOnClickOutside?: boolean;
  onToggle?: (index: number | null) => void;
}

function DottedRule({
  id,
  orientation,
  className
}: {
  id: string;
  orientation: 'horizontal' | 'vertical';
  className: string;
}) {
  const isHorizontal = orientation === 'horizontal';
  const gradId = `${id}-grad`;
  const maskId = `${id}-mask`;

  return (
    <svg
      aria-hidden="true"
      className={cn('pointer-events-none absolute z-20 text-zinc-900/45', className)}
    >
      <defs>
        <linearGradient
          id={gradId}
          x1="0%"
          y1="0%"
          x2={isHorizontal ? '100%' : '0%'}
          y2={isHorizontal ? '0%' : '100%'}
        >
          <stop offset="0%" stopColor="white" stopOpacity="0" />
          <stop offset="10%" stopColor="white" stopOpacity="1" />
          <stop offset="90%" stopColor="white" stopOpacity="1" />
          <stop offset="100%" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <mask id={maskId}>
          <rect width="100%" height="100%" fill={`url(#${gradId})`} />
        </mask>
      </defs>
      {isHorizontal ? (
        <line
          x1="0"
          y1="1"
          x2="100%"
          y2="1"
          stroke="currentColor"
          strokeWidth="1"
          strokeDasharray="1 3"
          mask={`url(#${maskId})`}
        />
      ) : (
        <line
          x1="1"
          y1="0"
          x2="1"
          y2="100%"
          stroke="currentColor"
          strokeWidth="1"
          strokeDasharray="1 3"
          mask={`url(#${maskId})`}
        />
      )}
    </svg>
  );
}

export const DottedAccordion = forwardRef<HTMLDivElement, DottedAccordionProps>(
  (
    {
      items,
      className,
      defaultIndex = 0,
      collapsible = true,
      closeOnClickOutside = true,
      onToggle,
      ...props
    },
    ref
  ) => {
    const [activeIndex, setActiveIndex] = useState<number | null>(defaultIndex);
    const [animate, setAnimate] = useState(false);
    const innerRef = useRef<HTMLDivElement>(null);
    const baseId = useId();

    useImperativeHandle(ref, () => innerRef.current as HTMLDivElement);

    useEffect(() => {
      if (!closeOnClickOutside) return;

      const handleClickOutside = (event: MouseEvent) => {
        if (
          innerRef.current &&
          event.target instanceof Node &&
          !innerRef.current.contains(event.target)
        ) {
          setAnimate(true);
          setActiveIndex(null);
          onToggle?.(null);
        }
      };

      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [closeOnClickOutside, onToggle]);

    const toggleAccordion = (index: number, pointer: boolean) => {
      setAnimate(pointer);
      const nextIndex = activeIndex === index ? (collapsible ? null : index) : index;
      setActiveIndex(nextIndex);
      onToggle?.(nextIndex);
    };

    const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
      if (event.key === 'Escape' && collapsible && activeIndex !== null) {
        setAnimate(false);
        setActiveIndex(null);
        onToggle?.(null);
      }
    };

    return (
      <div className="relative -mx-5 -my-5 min-w-0 overflow-x-clip px-5 py-5 sm:-mx-8 sm:px-8">
        <div
          ref={innerRef}
          className={cn(
            'relative w-full rounded-none border-y border-zinc-200 bg-white',
            className
          )}
          {...props}
        >
          <div className="relative z-10 flex flex-col gap-0 divide-y divide-zinc-200 rounded-none">
            {items.map((item, index) => {
              const isOpen = activeIndex === index;
              const triggerId = `${baseId}-trigger-${index}`;
              const panelId = `${baseId}-panel-${index}`;
              const ruleBaseId = `${baseId}-rule-${index}`;

              return (
                <div
                  key={item.title}
                  className={cn(
                    'relative grid grid-cols-[1.25rem_minmax(0,1fr)_1.25rem] gap-x-3 px-3 transition-colors duration-200 sm:gap-x-4 sm:px-4',
                    isOpen ? 'bg-zinc-50/75' : 'bg-white hover:bg-zinc-50/60'
                  )}
                >
                  <div
                    aria-hidden="true"
                    className={cn(
                      'pointer-events-none absolute inset-0 z-20 transition-opacity duration-200 ease-out motion-reduce:transition-none',
                      isOpen ? 'opacity-100' : 'opacity-0'
                    )}
                  >
                    <DottedRule
                      id={`${ruleBaseId}-top`}
                      orientation="horizontal"
                      className="-top-px -right-8 -left-8 h-0.5 w-[calc(100%+4rem)]"
                    />
                    <DottedRule
                      id={`${ruleBaseId}-bottom`}
                      orientation="horizontal"
                      className="-right-8 -bottom-px -left-8 h-0.5 w-[calc(100%+4rem)]"
                    />
                    <DottedRule
                      id={`${ruleBaseId}-left`}
                      orientation="vertical"
                      className="-top-5 -bottom-5 -left-px h-[calc(100%+2.5rem)] w-0.5"
                    />
                    <DottedRule
                      id={`${ruleBaseId}-right`}
                      orientation="vertical"
                      className="-top-5 -right-px -bottom-5 h-[calc(100%+2.5rem)] w-0.5"
                    />
                  </div>

                  <button
                    type="button"
                    id={triggerId}
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={(event) => toggleAccordion(index, event.detail > 0)}
                    onKeyDown={handleKeyDown}
                    className="group col-span-full grid cursor-pointer grid-cols-subgrid items-center py-4.5 text-left outline-none select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-control-button sm:py-5"
                  >
                    <span className="font-mono text-xs text-zinc-600 tabular-nums transition-colors duration-200 group-aria-expanded:text-blue-700">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span className="min-w-0 text-[15px] leading-6 font-medium tracking-tight wrap-anywhere text-zinc-800 transition-colors duration-200 group-hover:text-zinc-950 group-aria-expanded:text-zinc-950 sm:text-base">
                      {item.title}
                    </span>
                    <span
                      aria-hidden="true"
                      className="grid size-5 place-items-center text-zinc-600 transition-colors duration-200 group-hover:text-zinc-900 group-aria-expanded:text-blue-700"
                    >
                      <span className="col-start-1 row-start-1 h-0.5 w-3.5 rounded-full bg-current" />
                      <span
                        className={cn(
                          'col-start-1 row-start-1 h-0.5 w-3.5 rounded-full bg-current',
                          animate &&
                            'motion-safe:transition-transform motion-safe:duration-400 motion-safe:ease-disclosure',
                          !isOpen && 'rotate-90'
                        )}
                      />
                    </span>
                  </button>

                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={triggerId}
                    aria-hidden={!isOpen}
                    inert={!isOpen}
                    className={cn(
                      'col-start-2 grid min-w-0',
                      animate &&
                        'motion-safe:transition-[grid-template-rows] motion-safe:duration-400 motion-safe:ease-disclosure',
                      isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
                    )}
                  >
                    <div className="min-h-0 overflow-hidden">
                      <p
                        className={cn(
                          'pb-5 text-sm leading-6 wrap-anywhere text-zinc-600',
                          animate && 'transition-[opacity,translate] duration-200 ease-out',
                          isOpen ? 'opacity-100' : 'opacity-0 motion-safe:-translate-y-1'
                        )}
                      >
                        {item.description}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }
);

DottedAccordion.displayName = 'DottedAccordion';

export default DottedAccordion;
