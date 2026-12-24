import { and, eq, inArray, isNull } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { transactions, transactionSplits } from "@/lib/db/schema";
import { budgetStatus, type BudgetState } from "@/lib/domain/budget";
import { addDays, daysBetween, monthOf, periodFor, type Day } from "@/lib/domain/dates";
import { sum, type Paise } from "@/lib/domain/money";
import { safeToSpend } from "@/lib/domain/net-worth";
import { RECORD_WINDOW_DAYS } from "@/lib/domain/recurring";
import { listAccounts, type AccountWithValue } from "./accounts";
import { budgetsFor, spentIn } from "./budgets";
import { listBills } from "./card-bills";
import { listCategories } from "./categories";
import { listRecurring, upcoming, type RecurringItem } from "./recurring";
import { spendingByCategory } from "./reports";
import { getSettings } from "./settings";

export type Payment = { key: string; name: string; date: Day; amount: Paise };
export type BudgetAlert = { id: string; name: string; state: BudgetState; spent: Paise; limit: Paise };

const isMoney = (kind: AccountWithValue["kind"]) => ["bank", "cash", "wallet"].includes(kind);

/** Money a repeating item sends out, leaving aside card bill payments and moves between bank accounts. */
function outgoing(item: RecurringItem, kinds: Map<string, AccountWithValue["kind"]>): boolean {
  if (item.kind !== "transfer") return item.amount < 0;
  const from = kinds.get(item.accountId)!;
  const to = kinds.get(item.toAccountId!)!;
  return isMoney(from) && !isMoney(to) && to !== "card";
}

export async function homeSummary(db: Db, on: Day) {
  const [all, items, { monthStartDay }] = await Promise.all([listAccounts(db, on, { archived: true }), listRecurring(db), getSettings(db)]);
  const accounts = all.filter((account) => !account.archived);
  const kinds = new Map(all.map((account) => [account.id, account.kind]));
  const period = periodFor(on, monthStartDay);
  /** The next month start after today, which on salary day itself is next month's. */
  const salaryDay = addDays(period.end, 1);

  const bankAndCash = sum(accounts.filter((account) => isMoney(account.kind)).map((account) => account.value));
  const cards = accounts.filter((account) => account.kind === "card" && account.value < 0).map((account) => ({ id: account.id, name: account.name, owed: -account.value }));
  const cardDues = sum(cards.map((card) => card.owed));

  const toPayment = ({ item, dueDate }: { item: RecurringItem; dueDate: Day }): Payment => ({
    key: `${item.id}-${dueDate}`, name: item.name, date: dueDate, amount: Math.abs(item.amount),
  });
  const unpaid = async (from: Day, to: Day) => (await upcoming(db, from, to)).filter((row) => !row.recorded && outgoing(row.item, kinds));

  // Card charges are left out here: what is owed on cards already covers them.
  const planned = (await unpaid(on, period.end)).filter((row) => kinds.get(row.item.accountId) !== "card").map(toPayment);
  const plannedBeforeSalary = sum(planned.map((payment) => payment.amount));

  // Bills to look at: recently missed ones first, then what comes next. Card subscriptions show here too.
  const repeating = (await unpaid(addDays(on, -RECORD_WINDOW_DAYS), addDays(on, 62))).map(toPayment);
  const cardBills = (await listBills(db, on)).flatMap(({ account, bills }) =>
    bills.filter((bill) => bill.left > 0).map((bill) => ({ key: bill.id, name: `${account.name} bill`, date: bill.dueDate, amount: bill.left })),
  );
  const bills = [...cardBills, ...repeating].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5);

  const [limits, report, mains] = await Promise.all([
    budgetsFor(db, monthOf(period.start)),
    spendingByCategory(db, { from: period.start, to: period.end }),
    listCategories(db),
  ]);
  const daysTotal = daysBetween(period.start, period.end) + 1;
  const daysPassed = daysBetween(period.start, on) + 1;
  const budgets: BudgetAlert[] = mains
    .flatMap((main) => [main, ...main.children])
    .filter((category) => limits.has(category.id))
    .map((category) => {
      const limit = limits.get(category.id)!;
      const spent = spentIn(report, category.id);
      return { id: category.id, name: category.name, limit, spent, state: budgetStatus({ limit, spent, daysPassed, daysTotal }).state };
    })
    .filter((row) => row.state !== "fine")
    .sort((a, b) => Number(b.state === "over") - Number(a.state === "over"));

  const uncategorised = await db
    .select({ id: transactions.id, date: transactions.date })
    .from(transactionSplits)
    .innerJoin(transactions, eq(transactionSplits.transactionId, transactions.id))
    .where(and(isNull(transactionSplits.categoryId), inArray(transactions.kind, ["expense", "income"])));

  return {
    bankAndCash,
    cardDues,
    plannedBeforeSalary,
    safe: safeToSpend({ bankAndCash, cardDues, plannedBeforeSalary }),
    salaryDay,
    planned,
    cards,
    bills,
    budgets,
    needsCategory: {
      count: new Set(uncategorised.map((row) => row.id)).size,
      latest: uncategorised.map((row) => row.date).sort().at(-1) ?? null,
    },
    hasRecurring: items.some((item) => item.active),
    accounts,
  };
}
