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
        alt="Signet"
        className={`block w-auto object-contain select-none ${className}`}
        style={{ height: `${height}px` }}
      />
    );
  }

  return (
    <span className={`inline-flex items-center gap-2 text-brand-text-primary ${className}`}>
      <SignetMark size={Math.round(height * 0.9)} />
      <span className="font-heading text-base leading-none font-bold tracking-tight">{label}</span>
    </span>
  );
}
