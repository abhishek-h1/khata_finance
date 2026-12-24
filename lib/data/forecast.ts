import { eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { transactions, transactionSplits } from "@/lib/db/schema";
import { addMonths, dayInMonth, monthOf, type Day, type Month } from "@/lib/domain/dates";
import { usualSpending, type CategorySpend, type forecast } from "@/lib/domain/forecast";
import { sum, type Paise } from "@/lib/domain/money";
import { dueDates } from "@/lib/domain/recurring";
import { listAccounts, type Account } from "./accounts";
import { budgetsFor } from "./budgets";
import { listCategories } from "./categories";
import { listRecurring, upcoming, type RecurringItem } from "./recurring";
import { getSettings } from "./settings";

export type RecurringLine = { id: string; name: string; amount: Paise; frequency: RecurringItem["frequency"]; group: "income" | "fixed" | "investment" };
export type UsualLine = { id: string | null; name: string; amount: Paise };
export type ForecastData = {
  input: Parameters<typeof forecast>[0];
  hasMoneyAccounts: boolean;
  safetyAmount: Paise;
  /** Everything "How this is worked out" shows. Signed like transactions. */
  details: {
    balanceNow: Paise;
    stillDueThisMonth: Paise;
    usualRestOfMonth: Paise;
    cardsOwed: Paise;
    lines: RecurringLine[];
    usual: UsualLine[];
    usualFromBudgets: boolean;
    /** First day of the month whose spending the usual lines link to. */
    sampleStart: Day;
  };
};

const NONE = "none";
const isMoney = (account: Account) => ["bank", "cash", "wallet"].includes(account.kind);
const perMonth = { monthly: 1, quarterly: 3, yearly: 12 } as const;

/** How an item moves the money in bank and cash. Null when it does not: spending on it is counted elsewhere. */
function effect(item: RecurringItem, accounts: Map<string, Account>): { amount: Paise; group: RecurringLine["group"] } | null {
  const from = accounts.get(item.accountId)!;
  if (item.kind !== "transfer") {
    // Spending charged to a card still leaves the bank in the end.
    return { amount: item.amount, group: item.amount > 0 ? "income" : "fixed" };
  }
  const to = accounts.get(item.toAccountId!)!;
  // Card bill payments are left out, because card spending is already covered.
  if (from.kind === "card" || to.kind === "card" || isMoney(from) === isMoney(to)) return null;
  if (isMoney(from)) return { amount: -Math.abs(item.amount), group: to.kind === "investment" ? "investment" : "fixed" };
  return { amount: Math.abs(item.amount), group: "income" };
}

/** Gathers what `forecast` needs, looking forward from the end of the month containing `on`. */
export async function forecastInput(db: Db, on: Day): Promise<ForecastData> {
  const month = monthOf(on);
  const [all, items, categories, settings] = await Promise.all([listAccounts(db, on, { archived: true }), listRecurring(db), listCategories(db, { archived: true }), getSettings(db)]);
  const accounts = new Map<string, Account>(all.map((account) => [account.id, account]));
  const active = items.filter((item) => item.active);

  const counted = active.flatMap((item) => {
    // `forecast` counts by month, so end the item on its last real due date.
    const last = item.endDate ? dueDates(item, item.startDate, item.endDate).at(-1) : null;
    const found = effect(item, accounts);
    return found && last !== undefined ? [{ item, ...found, endDate: last }] : [];
  });

  // Usual spending: splits of the last three full calendar months, without anything a repeating item covers.
  const covered = new Set(active.filter((item) => item.kind === "expense").flatMap((item) => item.categoryId ?? []));
  const [rows, dates] = await Promise.all([
    db
      .select({
        categoryId: transactionSplits.categoryId,
        amount: transactionSplits.amount,
        date: transactions.date,
        oneTime: transactions.oneTime,
        accountId: transactions.accountId,
        recurringItemId: transactions.recurringItemId,
      })
      .from(transactionSplits)
      .innerJoin(transactions, eq(transactionSplits.transactionId, transactions.id))
      .where(eq(transactions.kind, "expense")),
    db.select({ date: transactions.date }).from(transactions),
  ]);
  const firstMonths = [-3, -2, -1].map((offset) => addMonths(month, offset));
  const usable = rows.filter((row) => !row.recurringItemId && !(row.categoryId && covered.has(row.categoryId)));
  const spends: CategorySpend[] = usable.map((row) => ({ categoryId: row.categoryId ?? NONE, month: monthOf(row.date), amount: row.amount, oneTime: row.oneTime }));

  const earliest = dates.map((row) => row.date).sort()[0];
  const firstFullMonth: Month = !earliest ? month : earliest.endsWith("-01") ? monthOf(earliest) : addMonths(monthOf(earliest), 1);

  // Budgets stand in while there is little history, at one level for each category.
  const limits = await budgetsFor(db, month);
  const budgets: Record<string, Paise> = {};
  for (const main of categories.filter((one) => one.kind === "expense")) {
    const own = limits.get(main.id);
    if (own !== undefined) {
      // A main limit also includes what its repeating items cost, which is counted separately.
      const fixed = sum(
        active
          .filter((item) => item.kind === "expense" && main.children.some((child) => child.id === item.categoryId))
          .map((item) => Math.round(Math.abs(item.amount) / perMonth[item.frequency])),
      );
      budgets[main.id] = Math.max(0, own - fixed);
    } else {
      for (const child of main.children) if (limits.has(child.id) && !covered.has(child.id)) budgets[child.id] = limits.get(child.id)!;
    }
  }
  const usualFromBudgets = firstFullMonth > firstMonths[0];
  const usualByCategory = usualSpending({ spends, currentMonth: month, firstFullMonth, budgets });
  const usualTotal = sum(Object.values(usualByCategory));

  const sample = usable.filter((row) => !row.oneTime && firstMonths.includes(monthOf(row.date)));
  const sampleTotal = sum(sample.map((row) => row.amount));
  const sampleOnCards = sum(sample.filter((row) => accounts.get(row.accountId)?.kind === "card").map((row) => row.amount));
  const cardShare = sampleTotal < 0 ? Math.min(1, Math.max(0, sampleOnCards / sampleTotal)) : 0;
  const usualOnCards = Math.round(usualTotal * cardShare);
  const usualFromBank = usualTotal - usualOnCards;

  // The rest of this month.
  const monthEnd = dayInMonth(month, 31);
  const daysInMonth = Number(monthEnd.slice(8));
  const shareLeft = (daysInMonth - Number(on.slice(8))) / daysInMonth;
  const balanceNow = sum(all.filter((account) => !account.archived && isMoney(account)).map((account) => account.value));
  const cardsOwed = sum(all.filter((account) => !account.archived && account.kind === "card").map((account) => Math.min(0, account.value)));
  const unrecorded = (await upcoming(db, `${month}-01`, monthEnd)).filter((row) => !row.recorded);
  let stillDue = 0;
  let stillDueOnCards = 0;
  for (const { item } of unrecorded) {
    const found = effect(item, accounts);
    if (!found) continue;
    if (item.kind !== "transfer" && accounts.get(item.accountId)!.kind === "card") stillDueOnCards += found.amount;
    else stillDue += found.amount;
  }
  const usualRestOfMonth = Math.round(usualFromBank * shareLeft);

  const names = new Map(categories.flatMap((main) => [main, ...main.children]).map((category) => [category.id, category.name]));
  return {
    input: {
      startBalance: balanceNow + stillDue + usualRestOfMonth,
      firstMonth: addMonths(month, 1),
      recurring: counted.map(({ item, amount, endDate }) => ({ amount, frequency: item.frequency, startDate: item.startDate, endDate })),
      usualFromBank,
      usualOnCards,
      cardDuesFirstMonth: cardsOwed + stillDueOnCards + Math.round(usualOnCards * shareLeft),
      changes: [],
    },
    hasMoneyAccounts: all.some((account) => !account.archived && isMoney(account)),
    safetyAmount: settings.safetyAmount,
    details: {
      balanceNow,
      stillDueThisMonth: stillDue,
      usualRestOfMonth,
      cardsOwed: cardsOwed + stillDueOnCards,
      // Items that have already ended are not part of the year ahead.
      lines: counted
        .filter(({ endDate }) => !endDate || endDate > monthEnd)
        .map(({ item, amount, group }) => ({ id: item.id, name: item.name, amount, frequency: item.frequency, group })),
      usual: Object.entries(usualByCategory)
        .filter(([, amount]) => amount !== 0)
        .map(([id, amount]) => ({ id: id === NONE ? null : id, name: names.get(id) ?? "Needs a category", amount }))
        .sort((a, b) => a.amount - b.amount),
      usualFromBudgets,
      sampleStart: `${addMonths(month, -1)}-01`,
    },
  };
}
