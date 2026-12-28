import { ChevronDown, ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { formatPaise, type Paise } from "@/lib/domain/money";

const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(" ");

/** The glowing teal block at the top of every screen. Put the one figure that matters most in `children`, with the `hero-figure` class. */
export function PageCover({ title, back, action, children }: { title: string; back?: string; action?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mx-auto max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
      <div className="cover-bg relative overflow-hidden rounded-[1.75rem] px-5 pt-3 pb-5 text-on-cover">
        <div className="flex min-h-12 items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-1">
            {back && (
              <Link href={back} aria-label="Back" className="-ml-2 grid size-11 shrink-0 place-items-center rounded-full bg-white/10 ring-1 ring-white/15 hover:bg-white/20">
                <ChevronLeft aria-hidden size={22} />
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
  return <div className="mx-auto grid max-w-3xl grid-cols-1 gap-7 px-4 py-6">{children}</div>;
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
      <div className="flex items-baseline justify-between gap-4 px-1 pb-2.5">
        <h2 className="text-[1.0625rem] font-extrabold">{title}</h2>
        {total !== undefined && <Amount value={total} className="font-semibold text-ink-soft" />}
        {action}
      </div>
      <ul className="card divide-y divide-rule overflow-hidden px-4">{children}</ul>
    </section>
  );
}

export function LedgerRow({ href, icon, title, detail, value }: { href?: string; icon?: ReactNode; title: ReactNode; detail?: ReactNode; value?: ReactNode }) {
  const row = (
    <>
      {icon}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{title}</span>
        {detail && <span className="block truncate text-[0.875rem] text-ink-soft">{detail}</span>}
      </span>
      <span className="shrink-0 text-right font-semibold">{value}</span>
    </>
  );
  const layout = "flex min-h-16 items-center justify-between gap-3 py-3";
  return <li>{href ? <Link href={href} className={cx(layout, "-mx-4 px-4 transition-colors hover:bg-shade active:bg-shade focus-visible:-outline-offset-2")}>{row}</Link> : <div className={layout}>{row}</div>}</li>;
}

export function EmptyState({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="card grid justify-items-start gap-3 px-5 py-7">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="max-w-prose text-ink-soft">{children}</p>
      {action}
    </div>
  );
}

const button = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 font-bold transition active:scale-[0.98] disabled:opacity-60";
const buttonStyles = {
  primary: "bg-accent text-on-accent shadow-sm shadow-accent/30 hover:brightness-110",
  plain: "bg-surface text-ink ring-1 ring-edge shadow-sm shadow-black/5 hover:bg-shade",
  onCover: "bg-white/15 text-on-cover ring-1 ring-white/20 backdrop-blur-sm hover:bg-white/25",
  danger: "bg-surface text-debit ring-1 ring-edge hover:bg-shade",
} as const;
type ButtonStyle = { look?: keyof typeof buttonStyles };

export function Button({ look = "primary", className, ...props }: ComponentProps<"button"> & ButtonStyle) {
  return <button type="button" {...props} className={cx(button, buttonStyles[look], className)} />;
}

export function ButtonLink({ look = "primary", className, ...props }: ComponentProps<typeof Link> & ButtonStyle) {
  return <Link {...props} className={cx(button, buttonStyles[look], className)} />;
}

const control = "min-h-12 w-full rounded-2xl border border-line/60 bg-surface px-4 text-base text-ink transition-colors focus:border-accent aria-invalid:border-debit";

function Field({ label, name, id, hint, error, children }: { label: string; name: string; id?: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id ?? name} className="text-[0.9375rem] font-semibold">{label}</label>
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

export function SelectField({ label, name, id = name, hint, error, children, ...props }: FieldProps & ComponentProps<"select">) {
  return (
    <Field label={label} name={name} id={id} hint={hint} error={error}>
      <div className="relative">
        <select id={id} name={name} aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, hint, error)} {...props} className={cx(control, "appearance-none pr-10")}>
          {children}
        </select>
        <ChevronDown aria-hidden size={18} className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink-soft" />
      </div>
    </Field>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return <p role="alert" className="rounded-2xl bg-notice px-4 py-3">{children}</p>;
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
  return <span aria-hidden className={cx("grid size-10 shrink-0 place-items-center rounded-[0.9rem] [&>svg]:size-5", tones[tone])}>{children}</span>;
}

/** A square shortcut with an icon and a short label, for the row of quick actions under a cover. */
export function QuickAction({ href, label, tone, children }: { href: string; label: string; tone: Tone; children: ReactNode }) {
  return (
    <Link href={href} className="card grid min-h-20 justify-items-center gap-1.5 px-1 py-3 text-center text-[0.8125rem] font-semibold transition active:scale-[0.97]">
      <IconTile tone={tone}>{children}</IconTile>
      {label}
    </Link>
  );
}
