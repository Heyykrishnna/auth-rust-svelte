import type { ReactNode } from 'react';
import { clsx } from 'clsx';
import { PreviewCard } from './PreviewCard';

interface PreviewProps {
  title: string;
  description: string;
  tall?: boolean;
  children: ReactNode;
}

export function SecurityPreview({ title, description, tall, children }: PreviewProps) {
  return (
    <PreviewCard
      title={title.toLowerCase()}
      className={clsx(
        'flex border-zinc-200 bg-zinc-50 data-[active=true]:bg-blue-50/60',
        tall ? 'flex-col lg:row-span-3' : 'flex-col lg:row-span-2 lg:flex-col-reverse'
      )}
    >
      <div>
        <h3 className="font-heading text-xl font-semibold tracking-tight text-zinc-900">{title}</h3>
        <p className="mt-2 text-sm leading-relaxed text-zinc-600 lg:max-xl:min-h-[3lh]">
          {description}
        </p>
      </div>
      <div
        aria-hidden="true"
        className={clsx(
          'pointer-events-none relative flex flex-1 items-center justify-center select-none',
          tall ? 'mt-4 min-h-60' : 'mt-4 min-h-36 lg:mt-0 lg:mb-4'
        )}
      >
        {children}
      </div>
    </PreviewCard>
  );
}
