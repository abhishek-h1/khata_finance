import { ArrowLeftRight, FileUp, Gauge, History, Landmark, Scale, PiggyBank, Repeat, Settings, Tag, TrendingUp, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import { IconTile, Ledger, LedgerRow, PageBody, PageCover, type Tone } from "@/components/ui";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "More" };

type Item = { href: string; title: string; detail: string; tone: Tone; icon: typeof Landmark };

const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: "Your money",
    items: [
      { href: "/accounts", title: "Accounts", detail: "Banks, cards, investments and loans", tone: "aqua", icon: Landmark },
      { href: "/net-worth", title: "Net worth", detail: "What you own less what you owe", tone: "violet", icon: Scale },
      { href: "/transfers/new", title: "Move money", detail: "Between accounts, or to pay a card", tone: "aqua", icon: ArrowLeftRight },
    ],
  },
  {
    title: "Plan ahead",
    items: [
      { href: "/forecast", title: "Forecast", detail: "Balance month by month, with what-ifs", tone: "violet", icon: TrendingUp },
      { href: "/budgets", title: "Budgets", detail: "Limits for each category", tone: "amber", icon: Gauge },
      { href: "/goals", title: "Goals", detail: "Save towards something", tone: "aqua", icon: PiggyBank },
      { href: "/bills/repeating", title: "Repeating payments", detail: "Salary, rent and subscriptions", tone: "amber", icon: Repeat },
    ],
  },
  {
    title: "Your data",
    items: [
      { href: "/import", title: "Import a statement", detail: "From a bank or card file", tone: "aqua", icon: FileUp },
      { href: "/import/history", title: "Import history", detail: "See or undo past imports", tone: "aqua", icon: History },
      { href: "/categories", title: "Categories", detail: "Main and sub categories", tone: "violet", icon: Tag },
      { href: "/categories/rules", title: "Category rules", detail: "Sort entries by merchant name", tone: "violet", icon: Sparkles },
    ],
  },
];

export default async function MorePage() {
  await requireUser();
  return (
    <>
      <PageCover title="More" />
      <PageBody>
        {GROUPS.map((group) => (
          <Ledger key={group.title} title={group.title}>
            {group.items.map(({ href, title, detail, tone, icon: Icon }) => (
              <LedgerRow key={href} href={href} icon={<IconTile tone={tone}><Icon /></IconTile>} title={title} detail={detail} />
            ))}
          </Ledger>
        ))}
        <Ledger title="App">
          <LedgerRow href="/settings" icon={<IconTile tone="aqua"><Settings /></IconTile>} title="Settings" detail="Month start, safety amount, sign out" />
        </Ledger>
      </PageBody>
    </>
  );
}
