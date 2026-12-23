import { useEffect, useRef, type ReactNode } from 'react';

export function Inspector({
  title,
  onClose,
  children
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 m-0 flex h-dvh max-h-dvh w-full max-w-none justify-end overflow-hidden border-0 bg-transparent p-0 text-brand-text-primary [--dialog-enter:translateX(12px)] backdrop:bg-slate-950/40 [&>aside]:max-w-[40rem] [&>aside]:shadow-2xl"
    >
      {children}
    </dialog>
  );
}
