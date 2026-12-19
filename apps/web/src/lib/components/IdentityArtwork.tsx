import { useId } from 'react';

export function IdentityArtwork() {
  const id = useId();
  return (
    <svg viewBox="0 0 478 298" aria-hidden="true" className="block w-full max-w-lg text-chart">
      <defs>
        <pattern id={id} width="10" height="10" patternUnits="userSpaceOnUse">
          <rect width="8" height="8" rx="1.75" fill="white" />
        </pattern>
        <mask id={id + '-dots'}>
          <rect width="480" height="300" fill={`url(#${id})`} />
        </mask>
      </defs>
      <g mask={`url(#${id}-dots)`}>
        <rect width="480" height="300" className="fill-brand-surface-raised" />
        <path
          d="M180 140V100a60 60 0 0 1 120 0v40"
          fill="none"
          stroke="currentColor"
          strokeWidth="20"
        />
        <path
          fillRule="evenodd"
          fill="currentColor"
          d="M150 130h180v130H150z M220 180h40v30h-10v20h-20v-20h-10z"
        />
        <path
          className="fill-blue-300"
          d="M150 130h180v10H150zM170 100h20v10h-20zM290 100h20v10h-20z"
        />
      </g>
    </svg>
  );
}
