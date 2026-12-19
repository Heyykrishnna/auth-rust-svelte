import { SignetMark } from './SignetMark';

interface SignetLogoProps {
  variant?: 'light' | 'dark';
  height?: number;
  label?: string;
  className?: string;
}

export function SignetLogo({
  variant = 'light',
  height = 24,
  label = 'Signet',
  className = ''
}: SignetLogoProps) {
  const isDefaultBrand = label.trim().toLowerCase() === 'signet';
  const src = variant === 'dark' ? '/brand/signet-logo-dark.png' : '/brand/signet-logo-light.png';

  if (isDefaultBrand) {
    return (
      <img
        src={src}
        width={640}
        height={149}
        alt="Signet"
        className={`block w-auto max-w-full object-contain select-none ${className}`}
        style={{ height: `${height}px` }}
      />
    );
  }

  return (
    <span className={`inline-flex items-center gap-2 text-brand-text-primary ${className}`}>
      <SignetMark size={Math.round(height * 0.9)} />
      <span className="min-w-0 font-heading text-base leading-none font-bold tracking-tight wrap-anywhere">
        {label}
      </span>
    </span>
  );
}
