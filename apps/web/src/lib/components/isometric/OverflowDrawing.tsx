import Image from 'next/image';
import { clsx } from 'clsx';

export function OverflowDrawing({
  name,
  className
}: {
  name: 'network-icon' | 'server-icon';
  className: string;
}) {
  return (
    <Image
      src={`/images/overflow/${name}.webp`}
      alt=""
      width={600}
      height={600}
      className={clsx('aspect-square object-contain mix-blend-multiply', className)}
    />
  );
}
