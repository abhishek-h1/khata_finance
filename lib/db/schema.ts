import {
  bigint, boolean, char, date, index, integer, jsonb, pgEnum, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

export * from "./auth-schema";

// Money columns hold paise. Money into an account is positive, money out is negative.
const paise = (name: string) => bigint(name, { mode: "number" });
const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const accountKind = pgEnum("account_kind", ["bank", "card", "cash", "wallet", "investment", "loan"]);
export const categoryKind = pgEnum("category_kind", ["expense", "income", "investment"]);
export const transactionKind = pgEnum("transaction_kind", ["expense", "income", "transfer", "adjustment"]);
export const transactionSource = pgEnum("transaction_source", ["manual", "import", "recurring"]);
export const transferKind = pgEnum("transfer_kind", ["card_payment", "investment", "account"]);
export const frequency = pgEnum("frequency", ["monthly", "quarterly", "yearly"]);
export const changeKind = pgEnum("change_kind", ["one_time", "recurring"]);

/** One row only (id = 1). */
export const settings = pgTable("settings", {
  id: integer("id").primaryKey().default(1),
  /** Day the month starts on: salary day, or 1 for calendar months. */
  monthStartDay: integer("month_start_day").notNull().default(1),
  /** The forecast warns when a balance drops below this. */
  safetyAmount: paise("safety_amount").notNull().default(0),
});

export const accounts = pgTable("accounts", {
  id: id(),
  name: text("name").notNull(),
  kind: accountKind("kind").notNull(),
  institution: text("institution"),
  /** Only the last four digits are ever stored. */
  last4: char("last4", { length: 4 }),
  /** Signed: money owed on a card or loan is negative. */
  openingBalance: paise("opening_balance").notNull().default(0),
  openingDate: date("opening_date").notNull(),
  /** Cards only. */
  billingDay: integer("billing_day"),
  dueDay: integer("due_day"),
  creditLimit: paise("credit_limit"),
  archived: boolean("archived").notNull().default(false),
  createdAt: createdAt(),
});

/** Main categories have no parent. Transactions only ever use subcategories. */
export const categories = pgTable("categories", {
  id: id(),
  parentId: uuid("parent_id").references((): AnyPgColumn => categories.id),
  name: text("name").notNull(),
  kind: categoryKind("kind").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  archived: boolean("archived").notNull().default(false),
});

export const importBatches = pgTable("import_batches", {
  id: id(),
  accountId: uuid("account_id").notNull().references(() => accounts.id),
  fileName: text("file_name").notNull(),
  openingBalance: paise("opening_balance"),
  closingBalance: paise("closing_balance"),
  addedCount: integer("added_count").notNull().default(0),
  matchedCount: integer("matched_count").notNull().default(0),
  duplicateCount: integer("duplicate_count").notNull().default(0),
  undoneAt: timestamp("undone_at", { withTimezone: true }),
  createdAt: createdAt(),
});

/** Links the two sides of a card payment, an investment, or a move between accounts. */
export const transfers = pgTable("transfers", {
  id: id(),
  kind: transferKind("kind").notNull(),
  /** An investment subcategory, for investment transfers. */
  categoryId: uuid("category_id").references(() => categories.id),
  createdAt: createdAt(),
});

export const recurringItems = pgTable("recurring_items", {
  id: id(),
  name: text("name").notNull(),
  kind: transactionKind("kind").notNull(),
  amount: paise("amount").notNull(),
  accountId: uuid("account_id").notNull().references(() => accounts.id),
  /** Transfers only. */
  toAccountId: uuid("to_account_id").references(() => accounts.id),
  categoryId: uuid("category_id").references(() => categories.id),
  frequency: frequency("frequency").notNull().default("monthly"),
  /** The first due date; its day of the month repeats. */
  startDate: date("start_date").notNull(),
  endDate: date("end_date"),
  remindDaysBefore: integer("remind_days_before").notNull().default(3),
  active: boolean("active").notNull().default(true),
});

export const transactions = pgTable(
  "transactions",
  {
    id: id(),
    accountId: uuid("account_id").notNull().references(() => accounts.id),
    date: date("date").notNull(),
    /** Signed. A refund is an expense with a positive amount. */
    amount: paise("amount").notNull(),
    kind: transactionKind("kind").notNull(),
    merchant: text("merchant").notNull().default(""),
    note: text("note").notNull().default(""),
    /** Big one-off purchases are left out of "usual spending" in the forecast. */
    oneTime: boolean("one_time").notNull().default(false),
    source: transactionSource("source").notNull().default("manual"),
    reference: text("reference"),
    fingerprint: text("fingerprint"),
    importBatchId: uuid("import_batch_id").references(() => importBatches.id),
    transferId: uuid("transfer_id").references(() => transfers.id),
    recurringItemId: uuid("recurring_item_id").references(() => recurringItems.id),
    createdAt: createdAt(),
  },
  (table) => [
    index("transactions_account_date").on(table.accountId, table.date),
    index("transactions_date").on(table.date),
    index("transactions_transfer").on(table.transferId),
    uniqueIndex("transactions_fingerprint").on(table.fingerprint),
  ],
);

/** Every expense and income has at least one split, and splits add up to the transaction amount. */
export const transactionSplits = pgTable(
  "transaction_splits",
  {
    id: id(),
    transactionId: uuid("transaction_id").notNull().references(() => transactions.id, { onDelete: "cascade" }),
    /** Null means "needs a category". */
    categoryId: uuid("category_id").references(() => categories.id),
    amount: paise("amount").notNull(),
  },
  (table) => [index("splits_transaction").on(table.transactionId), index("splits_category").on(table.categoryId)],
);

/** What a matched transaction looked like before an import changed it, so the import can be undone. */
export const importChanges = pgTable("import_changes", {
  id: id(),
  batchId: uuid("batch_id").notNull().references(() => importBatches.id),
  transactionId: uuid("transaction_id").notNull().references(() => transactions.id, { onDelete: "cascade" }),
  previous: jsonb("previous").notNull(),
});

/** Remembers which columns mean what for each account's statement layout. */
export const importLayouts = pgTable(
  "import_layouts",
  {
    accountId: uuid("account_id").notNull().references(() => accounts.id),
    /** The header row, lower-cased and joined with "|". */
    signature: text("signature").notNull(),
    mapping: jsonb("mapping").notNull(),
  },
  (table) => [primaryKey({ columns: [table.accountId, table.signature] })],
);

export const categoryRules = pgTable("category_rules", {
  id: id(),
  pattern: text("pattern").notNull().unique(),
  categoryId: uuid("category_id").notNull().references(() => categories.id),
  createdAt: createdAt(),
});

/** Amounts here are what is owed, as positive numbers. */
export const cardStatements = pgTable(
  "card_statements",
  {
    id: id(),
    accountId: uuid("account_id").notNull().references(() => accounts.id),
    periodStart: date("period_start").notNull(),
    periodEnd: date("period_end").notNull(),
    dueDate: date("due_date").notNull(),
    totalDue: paise("total_due").notNull(),
    minimumDue: paise("minimum_due").notNull().default(0),
  },
  (table) => [uniqueIndex("card_statements_period").on(table.accountId, table.periodEnd)],
);

/** Monthly limit as a positive amount. The latest row on or before a month applies. */
export const budgets = pgTable(
  "budgets",
  {
    id: id(),
    categoryId: uuid("category_id").notNull().references(() => categories.id),
    amount: paise("amount").notNull(),
    fromMonth: char("from_month", { length: 7 }).notNull(),
  },
  (table) => [uniqueIndex("budgets_category_month").on(table.categoryId, table.fromMonth)],
);

export const scenarios = pgTable("scenarios", {
  id: id(),
  name: text("name").notNull(),
  enabled: boolean("enabled").notNull().default(true),
  createdAt: createdAt(),
});

export const scenarioChanges = pgTable("scenario_changes", {
  id: id(),
  scenarioId: uuid("scenario_id").notNull().references(() => scenarios.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  kind: changeKind("kind").notNull(),
  amount: paise("amount").notNull(),
  categoryId: uuid("category_id").references(() => categories.id),
  startMonth: char("start_month", { length: 7 }).notNull(),
  endMonth: char("end_month", { length: 7 }),
  yearlyGrowthBps: integer("yearly_growth_bps").notNull().default(0),
});

/** Typed-in values for investments and loans. Signed: a loan is negative. */
export const valuations = pgTable(
  "valuations",
  {
    id: id(),
    accountId: uuid("account_id").notNull().references(() => accounts.id),
    date: date("date").notNull(),
    value: paise("value").notNull(),
  },
  (table) => [uniqueIndex("valuations_account_date").on(table.accountId, table.date)],
);

export const netWorthSnapshots = pgTable("net_worth_snapshots", {
  date: date("date").primaryKey(),
  assets: paise("assets").notNull(),
  liabilities: paise("liabilities").notNull(),
});

export const pushSubscriptions = pgTable("push_subscriptions", {
  endpoint: text("endpoint").primaryKey(),
  keys: jsonb("keys").notNull(),
  createdAt: createdAt(),
});

/** Stops the same reminder going out twice. */
export const remindersSent = pgTable("reminders_sent", {
  key: text("key").primaryKey(),
  sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Something to save up for. It only tracks money set aside: no account balance changes. */
export const goals = pgTable("goals", {
  id: id(),
  name: text("name").notNull(),
  target: paise("target").notNull(),
  targetMonth: char("target_month", { length: 7 }),
  archived: boolean("archived").notNull().default(false),
  createdAt: createdAt(),
});

/** Money set aside is positive, money taken back is negative. What is saved is their sum. */
export const goalEntries = pgTable(
  "goal_entries",
  {
    id: id(),
    goalId: uuid("goal_id").notNull().references(() => goals.id),
    date: date("date").notNull(),
    amount: paise("amount").notNull(),
  },
  (table) => [index("goal_entries_goal").on(table.goalId)],
);
