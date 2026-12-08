"use client";

import { useEffect, useId, useRef } from "react";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
export { cx };

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  busy?: boolean;
};
const VARIANT: Record<NonNullable<ButtonProps["variant"]>, string> = {
  primary: "bg-brand text-white hover:bg-brand-dark",
  secondary: "bg-surface text-ink border border-line hover:bg-surface-alt",
  ghost: "text-brand-dark hover:bg-brand-soft",
  danger: "bg-danger text-white hover:opacity-90",
};
const SIZE = { sm: "h-8 px-3 text-sm", md: "h-10 px-4 text-sm", lg: "h-12 px-5 text-base" };

export function Button({ variant = "primary", size = "md", busy, className, children, disabled, type = "button", ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || busy}
      className={cx("inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition disabled:opacity-50", VARIANT[variant], SIZE[size], className)}
      {...rest}
    >
      {busy ? "Guardando…" : children}
    </button>
  );
}

export function Card({ className, children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx("rounded-2xl border border-line bg-surface", className)} {...rest}>
      {children}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-muted">{subtitle}</p> : null}
      </div>
      {actions ? <div className="no-print flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

const TONE = {
  neutral: "bg-surface-alt text-muted",
  brand: "bg-brand-soft text-brand-dark",
  success: "bg-success-soft text-success",
  danger: "bg-danger-soft text-danger",
  warning: "bg-warning-soft text-warning",
  info: "bg-info-soft text-info",
};
export type Tone = keyof typeof TONE;
export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: React.ReactNode; className?: string }) {
  return <span className={cx("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold", TONE[tone], className)}>{children}</span>;
}

const inputBase = "w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink placeholder:text-muted/70 disabled:bg-surface-alt";

export function Field({ label, hint, error, children, className }: { label: string; hint?: string; error?: string | null; children: (id: string) => React.ReactNode; className?: string }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      {children(id)}
      {error ? <p className="mt-1 text-xs text-danger">{error}</p> : hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

type InputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange"> & { label: string; hint?: string; error?: string | null; onChange?: (v: string) => void; wrapClass?: string };
export function Input({ label, hint, error, onChange, wrapClass, className, ...rest }: InputProps) {
  return (
    <Field label={label} hint={hint} error={error} className={wrapClass}>
      {(id) => <input id={id} className={cx(inputBase, "h-10", className)} onChange={(e) => onChange?.(e.target.value)} {...rest} />}
    </Field>
  );
}

type TextAreaProps = Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "onChange"> & { label: string; hint?: string; onChange?: (v: string) => void; wrapClass?: string };
export function TextArea({ label, hint, onChange, wrapClass, className, rows = 3, ...rest }: TextAreaProps) {
  return (
    <Field label={label} hint={hint} className={wrapClass}>
      {(id) => <textarea id={id} rows={rows} className={cx(inputBase, "py-2", className)} onChange={(e) => onChange?.(e.target.value)} {...rest} />}
    </Field>
  );
}

type SelectProps = Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "onChange"> & { label: string; hint?: string; onChange?: (v: string) => void; options: readonly (string | { value: string; label: string })[]; placeholder?: string; wrapClass?: string };
export function Select({ label, hint, onChange, options, placeholder, wrapClass, className, ...rest }: SelectProps) {
  return (
    <Field label={label} hint={hint} className={wrapClass}>
      {(id) => (
        <select id={id} className={cx(inputBase, "h-10", className)} onChange={(e) => onChange?.(e.target.value)} {...rest}>
          {placeholder != null ? <option value="">{placeholder}</option> : null}
          {options.map((o) => {
            const opt = typeof o === "string" ? { value: o, label: o } : o;
            return (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            );
          })}
        </select>
      )}
    </Field>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const silent = useRef(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
    // Next conserva oculta la pantalla anterior al navegar: un diálogo modal que siguiera abierto
    // dejaría bloqueada la pantalla nueva. Se cierra sin avisar al padre.
    return () => {
      if (el.open) {
        // eslint-disable-next-line react-hooks/exhaustive-deps -- es un contador, no un nodo
        silent.current++;
        el.close();
      }
    };
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={() => (silent.current > 0 ? silent.current-- : onClose())}
      onClick={(e) => e.target === ref.current && onClose()}
      className={cx("m-auto w-[calc(100%-2rem)] rounded-2xl border border-line bg-surface p-0 text-ink backdrop:bg-ink/40", wide ? "max-w-3xl" : "max-w-lg")}
    >
      {open ? (
        <div className="p-6">
          <div className="mb-4 flex items-start justify-between gap-4">
            <h2 className="text-lg font-bold">{title}</h2>
            <button onClick={onClose} aria-label="Cerrar" className="rounded-md px-2 text-xl leading-none text-muted hover:bg-surface-alt">
              ×
            </button>
          </div>
          {children}
        </div>
      ) : null}
    </dialog>
  );
}

export function ErrorNote({ children }: { children?: React.ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm font-medium text-danger">
      {children}
    </p>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line px-6 py-10 text-center">
      <p className="font-semibold">{title}</p>
      {children ? <p className="mx-auto mt-1 max-w-md text-sm text-muted">{children}</p> : null}
    </div>
  );
}

export function Loading({ label = "Cargando…" }: { label?: string }) {
  return <p className="py-10 text-center text-sm text-muted">{label}</p>;
}

export function Table({ head, children }: { head: React.ReactNode[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-line bg-surface-alt text-xs uppercase tracking-wide text-muted">
          <tr>
            {head.map((h, i) => (
              <th key={i} className="px-4 py-2.5 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line [&_td]:px-4 [&_td]:py-2.5">{children}</tbody>
      </table>
    </div>
  );
}
