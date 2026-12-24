"use client";

import { CalendarClock, House, Landmark, ReceiptIndianRupee, TrendingUp } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/", label: "Home", icon: House },
  { href: "/spending", label: "Spending", icon: ReceiptIndianRupee },
  { href: "/bills", label: "Bills", icon: CalendarClock },
  { href: "/forecast", label: "Forecast", icon: TrendingUp },
  { href: "/accounts", label: "Accounts", icon: Landmark },
];

export function Nav() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-10 border-t border-rule bg-surface pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto grid max-w-3xl grid-cols-5">
        {TABS.map(({ href, label, icon: Icon }) => {
          const current = href === "/" ? path === "/" : path.startsWith(href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={current ? "page" : undefined}
                className="group flex min-h-16 flex-col items-center justify-center gap-0.5 text-[0.8125rem] font-medium text-ink-soft aria-[current=page]:font-extrabold aria-[current=page]:text-link"
              >
                <span className="grid h-7 w-12 place-items-center rounded-full group-aria-[current=page]:bg-shade">
                  <Icon aria-hidden size={21} strokeWidth={1.9} />
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
