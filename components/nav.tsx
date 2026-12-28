"use client";

import { CalendarClock, House, LayoutGrid, Plus, ReceiptIndianRupee } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ADD = "/spending/new";

/** Screens reached from the More tab, so the tab lights up on them too. */
const MORE_PATHS = ["/more", "/accounts", "/forecast", "/net-worth", "/budgets", "/goals", "/import", "/categories", "/settings", "/transfers"];

const TABS = [
  { href: "/", label: "Home", icon: House, match: (path: string) => path === "/" },
  { href: "/spending", label: "Spending", icon: ReceiptIndianRupee, match: (path: string) => path.startsWith("/spending") && path !== ADD },
  { href: ADD, label: "Add", icon: Plus, match: (path: string) => path === ADD, add: true },
  { href: "/bills", label: "Bills", icon: CalendarClock, match: (path: string) => path.startsWith("/bills") },
  { href: "/more", label: "More", icon: LayoutGrid, match: (path: string) => MORE_PATHS.some((start) => path.startsWith(start)) },
];

/** A floating glass tab bar. The raised middle button adds an entry from any screen. */
export function Nav() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-10 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <ul className="glass mx-auto grid max-w-md grid-cols-5 items-center rounded-[1.75rem] px-1">
        {TABS.map(({ href, label, icon: Icon, match, add }) => {
          const current = match(path);
          if (add) {
            return (
              <li key={href} className="grid place-items-center">
                <Link
                  href={href}
                  aria-label="Add an entry"
                  aria-current={current ? "page" : undefined}
                  className="cover-bg grid size-14 -translate-y-3 place-items-center rounded-full text-on-cover shadow-lg shadow-accent/30 ring-4 ring-page transition active:scale-95"
                >
                  <Icon aria-hidden size={26} strokeWidth={2.4} />
                </Link>
              </li>
            );
          }
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={current ? "page" : undefined}
                className="group flex min-h-16 flex-col items-center justify-center gap-1 text-[0.75rem] font-semibold text-ink-soft transition-colors aria-[current=page]:text-link"
              >
                <span className="grid h-7 w-11 place-items-center rounded-full transition-colors group-aria-[current=page]:bg-shade">
                  <Icon aria-hidden size={21} strokeWidth={current ? 2.3 : 1.9} />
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
