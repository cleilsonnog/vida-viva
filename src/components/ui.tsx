import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

// Componentes básicos. Botões e campos grandes: uso no celular, no pátio.

const buttonStyles = {
  primary: "bg-brand-700 text-white hover:bg-brand-800 disabled:bg-brand-700/50",
  secondary: "border border-stone-300 bg-white text-stone-800 hover:bg-stone-50",
  accent: "bg-sun-600 text-white hover:bg-sun-700 shadow-sm",
  danger: "bg-red-700 text-white hover:bg-red-800",
};

type Variant = keyof typeof buttonStyles;

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ComponentProps<"button"> & { variant?: Variant }) {
  return (
    <button
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-base font-medium transition-colors disabled:cursor-not-allowed ${buttonStyles[variant]} ${className}`}
      {...props}
    />
  );
}

export function ButtonLink({
  variant = "primary",
  className = "",
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant }) {
  return (
    <Link
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-base font-medium transition-colors ${buttonStyles[variant]} ${className}`}
      {...props}
    />
  );
}

const inputStyles =
  "block w-full min-h-11 rounded-lg border border-stone-300 bg-white px-3 text-base text-stone-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20 aria-invalid:border-red-600 aria-invalid:focus:ring-red-600/20";

export function Input({ className = "", ...props }: ComponentProps<"input">) {
  return <input className={`${inputStyles} ${className}`} {...props} />;
}

export function Textarea({ className = "", ...props }: ComponentProps<"textarea">) {
  return <textarea className={`${inputStyles} py-2 ${className}`} rows={3} {...props} />;
}

export function Select({
  options,
  placeholder,
  className = "",
  ...props
}: ComponentProps<"select"> & { options: Record<string, string>; placeholder?: string }) {
  return (
    <select className={`${inputStyles} ${className}`} {...props}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {Object.entries(options).map(([value, label]) => (
        <option key={value} value={value}>
          {label}
        </option>
      ))}
    </select>
  );
}

export function Field({
  label,
  htmlFor,
  errors,
  hint,
  children,
  className = "",
}: {
  label: string;
  htmlFor?: string;
  errors?: string[];
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  // data-invalid: o ActionForm marca o campo (aria-invalid) e leva o voluntário até ele.
  return (
    <div className={`space-y-1 ${className}`} data-invalid={errors?.length ? "" : undefined}>
      <label htmlFor={htmlFor} className="block text-sm font-medium text-stone-700">
        {label}
      </label>
      {children}
      {hint && !errors?.length && <p className="text-sm text-stone-500">{hint}</p>}
      {errors?.map((e) => (
        <p key={e} className="text-sm text-red-700">
          {e}
        </p>
      ))}
    </div>
  );
}

export function Card({ className = "", ...props }: ComponentProps<"section">) {
  return (
    <section
      className={`rounded-xl border border-stone-200 bg-white p-4 shadow-sm sm:p-6 ${className}`}
      {...props}
    />
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold text-stone-900">{title}</h1>
        {description && <p className="mt-1 text-stone-600">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Badge({
  tone = "stone",
  children,
}: {
  tone?: "stone" | "emerald" | "amber" | "red" | "sky";
  children: ReactNode;
}) {
  const tones = {
    stone: "bg-stone-100 text-stone-700",
    emerald: "bg-brand-100 text-brand-800",
    amber: "bg-amber-100 text-amber-800",
    red: "bg-red-100 text-red-800",
    sky: "bg-sky-100 text-sky-800",
  };
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${tones[tone]}`}>
      {children}
    </span>
  );
}

export function FormMessage({ state }: { state?: { message?: string; ok?: boolean } }) {
  if (!state?.message) return null;
  return (
    <p
      role="status"
      data-form-message=""
      className={`rounded-lg px-3 py-2 text-sm ${state.ok ? "bg-brand-50 text-brand-800" : "bg-red-50 text-red-800"}`}
    >
      {state.message}
    </p>
  );
}

export function Loading({ label = "Carregando…" }: { label?: string }) {
  return <p className="py-8 text-center text-stone-500">{label}</p>;
}
