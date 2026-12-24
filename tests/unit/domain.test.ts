import { describe, expect, it } from "vitest";
import { billStatus, cycleFor } from "@/lib/domain/cards";
import { addMonths, dayInMonth, isDay, periodFor, today } from "@/lib/domain/dates";
import { changeInMonth, forecast, recurringInMonth, usualSpending, type PlannedChange } from "@/lib/domain/forecast";
import { formatPaise, parseRupees } from "@/lib/domain/money";
import { accountValue, netWorth } from "@/lib/domain/net-worth";
import {
  categoryFor, fingerprints, maskNumbers, matchRows, parseStatementAmount, parseStatementDate, reconcile,
  type StatementRow,
} from "@/lib/domain/statement";

const rs = (rupees: number) => rupees * 100;

describe("money", () => {
  it.each([
    ["1,25,000.50", 12500050], ["₹99", 9900], ["-20.5", -2050], [".75", 75], ["Rs. 10", 1000], ["0", 0],
  ])("reads %s", (text, paise) => expect(parseRupees(text)).toBe(paise));
  it.each(["", "abc", "1.234", "-", "1.2.3"])("rejects %s", (text) => expect(parseRupees(text)).toBeNull());
  it("formats in lakhs", () => {
    expect(formatPaise(12500050)).toBe("₹1,25,000.50");
    expect(formatPaise(-10000)).toBe("−₹100");
    expect(formatPaise(10000, { plus: true })).toBe("+₹100");
  });
});

describe("dates", () => {
  it("rejects impossible days", () => expect([isDay("2027-02-29"), isDay("2028-02-29")]).toEqual([false, true]));
  it("uses India time", () => expect(today(new Date("2026-12-31T19:00:00Z"))).toBe("2027-01-01"));
  it("crosses years", () => expect([addMonths("2026-12", 1), addMonths("2027-01", -1)]).toEqual(["2027-01", "2026-12"]));
  it("shortens to the month end", () => expect(dayInMonth("2027-02", 31)).toBe("2027-02-28"));
  it("runs months from salary day", () => {
    expect(periodFor("2027-01-05", 28)).toEqual({ start: "2026-12-28", end: "2027-01-27" });
    expect(periodFor("2027-01-28", 28).start).toBe("2027-01-28");
    expect(periodFor("2027-02-10", 1)).toEqual({ start: "2027-02-01", end: "2027-02-28" });
    expect(periodFor("2027-02-28", 31)).toEqual({ start: "2027-02-28", end: "2027-03-30" });
  });
});

describe("cards", () => {
  it("puts a swipe on the right bill", () => {
    expect(cycleFor("2027-01-15", 15, 5)).toEqual({ start: "2026-12-16", end: "2027-01-15", due: "2027-02-05" });
    expect(cycleFor("2027-01-16", 15, 5)).toEqual({ start: "2027-01-16", end: "2027-02-15", due: "2027-03-05" });
    expect(cycleFor("2027-01-03", 5, 25).due).toBe("2027-01-25");
  });
  it("reports bill status", () => {
    const bill = { totalDue: 1000, paid: 0, due: "2027-02-05" };
    expect(billStatus(bill, "2027-02-05")).toBe("due");
    expect(billStatus(bill, "2027-02-06")).toBe("overdue");
    expect(billStatus({ ...bill, paid: 400 }, "2027-02-01")).toBe("part-paid");
    expect(billStatus({ ...bill, paid: 1000 }, "2027-03-01")).toBe("paid");
  });
});

describe("net worth", () => {
  const account = {
    openingBalance: rs(100), openingDate: "2027-01-01",
    movements: [{ date: "2027-01-05", amount: rs(-30) }, { date: "2027-01-20", amount: rs(50) }],
  };
  it("adds movements to the opening balance", () => {
    expect(accountValue(account, "2027-01-10")).toBe(rs(70));
    expect(accountValue(account, "2026-12-31")).toBe(0);
  });
  it("restarts from the latest valuation", () => {
    const valued = { ...account, valuations: [{ date: "2027-01-10", value: rs(500) }] };
    expect(accountValue(valued, "2027-01-31")).toBe(rs(550));
  });
  it("separates owned and owed", () =>
    expect(netWorth([rs(500), rs(-120)])).toEqual({ assets: rs(500), liabilities: rs(120), net: rs(380) }));
});

describe("forecast", () => {
  const base = {
    startBalance: rs(200000), firstMonth: "2027-01",
    recurring: [
      { amount: rs(100000), frequency: "monthly" as const, startDate: "2026-01-01" },
      { amount: rs(-45000), frequency: "monthly" as const, startDate: "2026-01-01" },
    ],
    usualFromBank: rs(-25000), usualOnCards: 0, cardDuesFirstMonth: 0,
  };
  const trip: PlannedChange = { kind: "one_time", amount: rs(-80000), startMonth: "2027-04" };
  const rent: PlannedChange = { kind: "recurring", amount: rs(-5000), startMonth: "2027-06" };
  // These four figures are the worked example in the plan.
  it.each([["current pace", [], 560000], ["trip", [trip], 480000], ["rent rise", [rent], 525000], ["both", [trip, rent], 445000]])(
    "%s", (_name, changes, end) => expect(forecast({ ...base, changes: changes as PlannedChange[] }).end).toBe(rs(end as number)));
  it("finds the lowest month", () => {
    const result = forecast({ ...base, changes: [{ ...trip, amount: rs(-300000) }] });
    expect(result.lowest).toEqual({ month: "2027-04", balance: rs(20000) });
  });
  it("pays card spending a month later", () => {
    const result = forecast({ ...base, recurring: [], usualFromBank: 0, usualOnCards: rs(-10), cardDuesFirstMonth: rs(-70), count: 3, changes: [] });
    expect(result.months.map((m) => m.change)).toEqual([rs(-70), rs(-10), rs(-10)]);
  });
  it("grows a recurring change yearly and stops at the end month", () => {
    const change = { ...rent, startMonth: "2027-01", endMonth: "2028-06", yearlyGrowthBps: 1000 };
    expect(["2026-12", "2027-12", "2028-01", "2028-07"].map((m) => changeInMonth(change, m))).toEqual([0, rs(-5000), rs(-5500), 0]);
  });
  it("handles quarterly items", () => {
    const item = { amount: 1, frequency: "quarterly" as const, startDate: "2026-11-10" };
    expect(["2026-11", "2026-12", "2027-02"].map((m) => recurringInMonth(item, m))).toEqual([1, 0, 1]);
  });
  it("averages three months without one-time items, or falls back to budgets", () => {
    const spend = (month: string, amount: number, oneTime = false) => ({ categoryId: "food", month, amount, oneTime });
    const spends = [spend("2026-10", -300), spend("2026-11", -600), spend("2026-12", -9000, true), spend("2027-01", -999)];
    const input = { spends, currentMonth: "2027-01", budgets: { food: 500 } };
    expect(usualSpending({ ...input, firstFullMonth: "2026-10" })).toEqual({ food: -300 });
    expect(usualSpending({ ...input, firstFullMonth: "2026-11" })).toEqual({ food: -500 });
  });
});

describe("statements", () => {
  const row = (date: string, amount: number, description = "UPI", balance: number | null = null): StatementRow =>
    ({ date, amount, description, reference: null, balance });
  it.each([["05/01/2027", "2027-01-05"], ["5 Jan 2027", "2027-01-05"], ["05-Jan-27", "2027-01-05"], ["05/01/27", "2027-01-05"], ["2027-01-05", "2027-01-05"], ["05/01/2027 14:33", "2027-01-05"], ["31/02/2027", null], ["Total", null]])(
    "reads date %s", (text, day) => expect(parseStatementDate(text as string)).toBe(day));
  it.each([["1,234.50", 123450], ["1,234.50 Dr", -123450], ["1,234.50 CR", 123450], ["(20)", -2000], ["", null], ["-", null]])(
    "reads amount %s", (text, paise) => expect(parseStatementAmount(text as string)).toBe(paise));
  it("hides long numbers but keeps dates and short ones", () =>
    expect(maskNumbers("NEFT 50100123456789 to  4111 1111 1111 1234 ref 998877")).toBe("NEFT XXXX6789 to XXXX1234 ref 998877"));
  it("checks totals", () => {
    expect(reconcile(1000, [row("2027-01-01", -300), row("2027-01-02", 50)], 750)).toBe(0);
    expect(reconcile(1000, [row("2027-01-01", -300)], 750)).toBe(50);
  });
  it("keeps identical rows apart and stable", () => {
    const rows = [row("2027-01-01", -2000), row("2027-01-01", -2000)];
    const prints = fingerprints("a", rows);
    expect(new Set(prints).size).toBe(2);
    expect(fingerprints("a", rows)).toEqual(prints);
  });
  it("updates manual entries instead of duplicating them", () => {
    const rows = [row("2027-01-05", -500, "A"), row("2027-01-06", -500, "B"), row("2027-01-20", -500, "C"), row("2027-01-07", -9, "D")];
    const prints = fingerprints("a", rows);
    const existing = [
      { id: "manual", date: "2027-01-06", amount: -500, fingerprint: null },
      { id: "old", date: "2027-01-07", amount: -9, fingerprint: prints[3] },
    ];
    expect(matchRows(prints, rows, existing)).toEqual([
      { status: "new" }, { status: "match", transactionId: "manual" }, { status: "new" }, { status: "duplicate", transactionId: "old" },
    ]);
    expect(matchRows(prints.slice(2, 3), rows.slice(2, 3), [{ ...existing[0], date: "2027-01-16" }])).toEqual([{ status: "new" }]);
  });
  it("prefers the longest rule", () => {
    const rules = [{ pattern: "swiggy", categoryId: "delivery" }, { pattern: "Swiggy Instamart", categoryId: "groceries" }];
    expect(categoryFor("UPI-SWIGGY INSTAMART-123", rules)).toBe("groceries");
    expect(categoryFor("UPI-UBER", rules)).toBeNull();
  });
});
