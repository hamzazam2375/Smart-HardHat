"use client";

// Popup card (native <dialog>: focus trap, Esc to close, inert background). Used instead of
// extra pages for forms and details. Content is mounted only while open, so a form starts
// fresh each time it is opened.
import { useEffect, useRef, useState } from "react";

const SIZE = { md: "max-w-lg", lg: "max-w-2xl", xl: "max-w-4xl" } as const;

export function Modal({
  open,
  onClose,
  title,
  size = "md",
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  size?: keyof typeof SIZE;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      // A click on the backdrop lands on the <dialog> itself (the card fills its box).
      onClick={(e) => e.target === ref.current && onClose()}
      // overflow-hidden: only the body below scrolls (no second scrollbar on the dialog itself).
      className={`m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-hidden ${SIZE[size]} rounded-xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-900/40`}
    >
      {open && (
        <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
          <header className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-3">
            <h2 className="min-w-0 pt-0.5 font-semibold">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="-mr-1 rounded-md px-2 py-0.5 text-lg leading-none text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              ×
            </button>
          </header>
          <div className="overflow-y-auto px-5 py-4">{children}</div>
        </div>
      )}
    </dialog>
  );
}

const BTN = {
  brand: "bg-brand text-slate-900 hover:bg-amber-400",
  primary: "bg-slate-900 text-white hover:bg-slate-800",
  secondary: "border border-slate-300 bg-white text-slate-800 hover:bg-slate-50",
  small: "border border-slate-300 bg-white px-2.5! py-1! text-xs! font-medium! text-slate-800 hover:bg-slate-50",
} as const;

/** A button that opens a popup card holding `children`. */
export function ModalButton({
  label,
  title,
  size,
  variant = "secondary",
  children,
}: {
  label: React.ReactNode;
  title: React.ReactNode;
  size?: keyof typeof SIZE;
  variant?: keyof typeof BTN;
  children: React.ReactNode | ((close: () => void) => React.ReactNode);
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`rounded-lg px-4 py-2 text-sm font-semibold ${BTN[variant]}`}>
        {label}
      </button>
      <Modal open={open} onClose={close} title={title} size={size}>
        {typeof children === "function" ? children(close) : children}
      </Modal>
    </>
  );
}

/** Page header shared by every dashboard page: title, subtitle and top-right actions. */
export function PageHeader({ title, sub, children }: { title: string; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold">{title}</h1>
        {sub && <p className="text-sm text-slate-500">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}
