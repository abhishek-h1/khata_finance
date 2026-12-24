import type { Db } from "./index";
import { categories, settings } from "./schema";

const CATEGORIES: [name: string, kind: "expense" | "income" | "investment", children: string[]][] = [
  ["Housing", "expense", ["Rent", "Maintenance", "Repairs", "Deposit"]],
  ["Household", "expense", ["Groceries", "Electricity", "Water", "Gas", "Internet", "Mobile", "House help", "Supplies"]],
  ["Food and lifestyle", "expense", ["Eating out", "Food delivery", "Coffee and snacks", "Movies and events", "Subscriptions", "Fitness"]],
  ["Shopping", "expense", ["Clothes", "Electronics", "Home and furniture", "Personal care", "Gifts"]],
  ["Transport", "expense", ["Fuel", "Cabs", "Metro and bus", "Parking and tolls", "Servicing"]],
  ["Health", "expense", ["Doctor", "Medicines", "Tests", "Health insurance"]],
  ["Travel", "expense", ["Flights and trains", "Stays", "Activities", "Travel food"]],
  ["Money costs", "expense", ["Loan EMI", "Card fees and interest", "Bank charges", "Tax"]],
  ["Family and giving", "expense", ["Support to family", "Donations", "Festivals"]],
  ["Investment", "investment", ["Mutual fund SIP", "Stocks", "PPF", "NPS", "Fixed deposit", "Gold"]],
  ["Income", "income", ["Salary", "Bonus", "Interest", "Dividends", "Other income"]],
];

/** Adds the starter categories and the settings row. Does nothing when they already exist. */
export async function seedCategories(db: Db): Promise<void> {
  await db.insert(settings).values({ id: 1 }).onConflictDoNothing();
  if ((await db.select({ id: categories.id }).from(categories).limit(1)).length) return;
  await db.transaction(async (tx) => {
    for (const [order, [name, kind, children]] of CATEGORIES.entries()) {
      const [parent] = await tx.insert(categories).values({ name, kind, sortOrder: order }).returning();
      await tx.insert(categories).values(children.map((child, index) => ({ name: child, kind, parentId: parent.id, sortOrder: index })));
    }
  });
}
