import { ChevronDown, ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { formatPaise, type Paise } from "@/lib/domain/money";

const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(" ");

/** The teal block at the top of every screen. Put the one figure that matters most in `children`. */
export function PageCover({ title, back, action, children }: { title: string; back?: string; action?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mx-auto max-w-3xl px-4 pt-[max(1rem,env(safe-area-inset-top))]">
      <div className="rounded-3xl bg-cover px-4 py-4 text-on-cover">
        <div className="flex min-h-11 items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-1">
            {back && (
              <Link href={back} aria-label="Back" className="-ml-2 grid size-11 shrink-0 place-items-center rounded-full hover:bg-white/10">
                <ChevronLeft aria-hidden size={24} />
              </Link>
            )}
            <h1 className="truncate text-xl font-extrabold tracking-tight">{title}</h1>
          </div>
          {action}
        </div>
        {children}
      </div>
    </header>
  );
}

export function PageBody({ children }: { children: ReactNode }) {
  return <div className="mx-auto grid max-w-3xl grid-cols-1 gap-6 px-4 py-5">{children}</div>;
}

export function Amount({ value, plus, colour, className }: { value: Paise; plus?: boolean; colour?: boolean; className?: string }) {
  return (
    <span className={cx("figure", colour && value > 0 && "text-credit", colour && value < 0 && "text-debit", className)}>
      {formatPaise(value, { plus })}
    </span>
  );
}

/** A passbook page: a heading with its total, then ruled rows. */
export function Ledger({ title, total, action, children }: { title: string; total?: Paise; action?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <div className="flex items-baseline justify-between gap-4 px-4 pb-2">
        <h2 className="font-extrabold">{title}</h2>
        {total !== undefined && <Amount value={total} className="font-semibold" />}
        {action}
      </div>
      <ul className="divide-y divide-rule overflow-hidden rounded-2xl bg-surface px-4">{children}</ul>
    </section>
  );
}

export function LedgerRow({ href, icon, title, detail, value }: { href?: string; icon?: ReactNode; title: ReactNode; detail?: ReactNode; value?: ReactNode }) {
  const row = (
    <>
      {icon}
      <span className="min-w-0 flex-1">
        <span className="block truncate">{title}</span>
        {detail && <span className="block truncate text-[0.9375rem] text-ink-soft">{detail}</span>}
      </span>
      <span className="shrink-0 text-right">{value}</span>
    </>
  );
  const layout = "flex min-h-14 items-center justify-between gap-3 py-2.5";
  return <li>{href ? <Link href={href} className={cx(layout, "-mx-4 px-4 hover:bg-shade focus-visible:-outline-offset-2")}>{row}</Link> : <div className={layout}>{row}</div>}</li>;
}

export function EmptyState({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="grid justify-items-start gap-3 rounded-2xl bg-surface px-5 py-7">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="max-w-prose text-ink-soft">{children}</p>
      {action}
    </div>
  );
}

const button = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 font-semibold disabled:opacity-60";
const buttonStyles = {
  primary: "bg-cover text-on-cover hover:opacity-90",
  plain: "border border-rule bg-surface text-ink hover:bg-shade",
  onCover: "rounded-full! bg-white/15 text-on-cover hover:bg-white/25",
  danger: "border border-rule bg-surface text-debit hover:bg-shade",
} as const;
type ButtonStyle = { look?: keyof typeof buttonStyles };

export function Button({ look = "primary", className, ...props }: ComponentProps<"button"> & ButtonStyle) {
  return <button type="button" {...props} className={cx(button, buttonStyles[look], className)} />;
}

export function ButtonLink({ look = "primary", className, ...props }: ComponentProps<typeof Link> & ButtonStyle) {
  return <Link {...props} className={cx(button, buttonStyles[look], className)} />;
}

const control = "min-h-12 w-full rounded-xl border border-line bg-surface px-3 text-base text-ink aria-invalid:border-debit";

function Field({ label, name, id, hint, error, children }: { label: string; name: string; id?: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div className="grid gap-1">
      <label htmlFor={id ?? name} className="font-medium">{label}</label>
      {children}
      {hint && <p id={`${id ?? name}-hint`} className="text-[0.9375rem] text-ink-soft">{hint}</p>}
      {error && <p id={`${id ?? name}-error`} className="text-[0.9375rem] text-debit">{error}</p>}
    </div>
  );
}

type FieldProps = { label: string; name: string; hint?: string; error?: string };
const describedBy = (id: string, hint?: string, error?: string) =>
  cx(hint && `${id}-hint`, error && `${id}-error`) || undefined;

export function TextField({ label, name, id = name, hint, error, ...props }: FieldProps & ComponentProps<"input">) {
  return (
    <Field label={label} name={name} id={id} hint={hint} error={error}>
      <input id={id} name={name} aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, hint, error)} {...props} className={cx(control, props.className)} />
    </Field>
  );
}

export function SelectField({ label, name, hint, error, children, ...props }: FieldProps & ComponentProps<"select">) {
  return (
    <Field label={label} name={name} hint={hint} error={error}>
      <div className="relative">
        <select id={name} name={name} aria-invalid={error ? true : undefined} aria-describedby={describedBy(name, hint, error)} {...props} className={cx(control, "appearance-none pr-10")}>
          {children}
        </select>
        <ChevronDown aria-hidden size={18} className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink-soft" />
      </div>
    </Field>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return <p role="alert" className="rounded-xl bg-notice px-4 py-3">{children}</p>;
}

const tones = {
  aqua: "bg-tint-aqua text-on-tint-aqua",
  coral: "bg-tint-coral text-on-tint-coral",
  amber: "bg-tint-amber text-on-tint-amber",
  violet: "bg-tint-violet text-on-tint-violet",
} as const;
export type Tone = keyof typeof tones;

/** A small coloured square that says what kind of row this is. The words beside it carry the meaning. */
export function IconTile({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span aria-hidden className={cx("grid size-9 shrink-0 place-items-center rounded-xl [&>svg]:size-5", tones[tone])}>{children}</span>;
}
