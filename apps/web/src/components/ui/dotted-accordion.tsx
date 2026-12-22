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
    const innerRef = useRef<HTMLDivElement>(null);
    const baseId = useId();

    useImperativeHandle(ref, () => innerRef.current as HTMLDivElement);

    useEffect(() => {
      if (!closeOnClickOutside) return;

      const handleClickOutside = (event: MouseEvent) => {
        if (innerRef.current && !innerRef.current.contains(event.target as Node)) {
          setActiveIndex(null);
          onToggle?.(null);
        }
      };

      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [closeOnClickOutside, onToggle]);

    const toggleAccordion = (index: number) => {
      const nextIndex = activeIndex === index ? (collapsible ? null : index) : index;
      setActiveIndex(nextIndex);
      onToggle?.(nextIndex);
    };

    const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
      if (event.key === 'Escape' && collapsible && activeIndex !== null) {
        setActiveIndex(null);
        onToggle?.(null);
      }
    };

    return (
      <div className="@container/accordion relative -mx-6 -my-5 overflow-x-clip px-6 py-5 select-none sm:-mx-8 sm:px-8">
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
                    'relative rounded-none transition-colors duration-200',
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
                    aria-controls={isOpen ? panelId : undefined}
                    onClick={() => toggleAccordion(index)}
                    onKeyDown={handleKeyDown}
                    className="group flex w-full cursor-pointer items-center justify-between gap-4 rounded-none px-3 py-4.5 text-left transition-colors outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#0070f3] sm:px-4 sm:py-5"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
                      <span className="w-5 shrink-0 font-mono text-xs text-zinc-400 tabular-nums transition-colors group-hover:text-zinc-600">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span
                        className={cn(
                          'text-[15px] font-medium tracking-tight break-words whitespace-normal transition-colors duration-200 sm:text-base',
                          isOpen ? 'text-zinc-950' : 'text-zinc-800 group-hover:text-zinc-950'
                        )}
                      >
                        {item.title}
                      </span>
                    </div>

                    <div
                      aria-hidden="true"
                      className="relative ml-3 flex size-5 shrink-0 items-center justify-center text-zinc-400 transition-colors group-hover:text-zinc-700"
                    >
                      <span
                        className={cn(
                          'absolute h-[1.5px] w-3 rounded-none bg-current transition-transform duration-200 ease-out motion-reduce:transition-none',
                          isOpen ? 'rotate-180' : 'rotate-0'
                        )}
                      />
                      <span
                        className={cn(
                          'absolute h-3 w-[1.5px] rounded-none bg-current transition-[transform,opacity] duration-200 ease-out motion-reduce:transition-none',
                          isOpen
                            ? 'scale-y-0 rotate-90 opacity-0'
                            : 'scale-y-100 rotate-0 opacity-100'
                        )}
                      />
                    </div>
                  </button>

                  {isOpen && (
                    <div
                      id={panelId}
                      role="region"
                      aria-labelledby={triggerId}
                      className="overflow-hidden rounded-none transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none starting:opacity-0 motion-safe:starting:-translate-y-1"
                    >
                      <p className="pt-0.5 pr-4 pb-5 pl-11 text-sm leading-6 text-zinc-600 select-text sm:pr-5 sm:pl-13">
                        {item.description}
                      </p>
                    </div>
                  )}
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
