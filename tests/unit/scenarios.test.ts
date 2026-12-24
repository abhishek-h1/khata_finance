import { expect, it } from "vitest";
import { addChange, copyScenario, createScenario, listScenarios, updateChange } from "@/lib/data/scenarios";
import { affordability, changeForm, compare, signedAmount } from "@/lib/domain/scenario";
import { testDb } from "../db";

const form = changeForm(["2027-01", "2027-04", "2027-06"]);
const trip = form.parse({ name: "Trip", direction: "spend_more", amount: "80,000", kind: "one_time", startMonth: "2027-04" });
const rent = form.parse({ name: "Rent", direction: "spend_more", amount: "5000", kind: "recurring", startMonth: "2027-06", growth: "5" });
const base = {
  startBalance: 200_000_00, firstMonth: "2027-01", recurring: [], usualFromBank: 30_000_00, usualOnCards: 0, cardDuesFirstMonth: 0, changes: [],
};

it("puts the sign on and checks the months", () => {
  expect((["spend_more", "spend_less", "earn_more", "earn_less"] as const).map((direction) => signedAmount(direction, 500000))).toEqual([-500000, 500000, 500000, -500000]);
  expect([trip.amount, rent.yearlyGrowthBps]).toEqual([-80_000_00, 500]);
  expect(form.safeParse({ name: "x", direction: "earn_more", amount: "1", kind: "recurring", startMonth: "2027-04", endMonth: "2027-01" }).success).toBe(false);
  expect(form.safeParse({ name: "x", direction: "earn_more", amount: "1", kind: "one_time", startMonth: "2030-01" }).success).toBe(false);
});

it("adds up only the switched-on scenarios", () => {
  const result = compare(base, [
    { id: "a", name: "Trip", enabled: true, changes: [trip] },
    { id: "b", name: "Rent", enabled: true, changes: [rent] },
    { id: "c", name: "Off", enabled: false, changes: [trip] },
  ]);
  expect([result.current.end, ...result.alone.map((row) => row.result.end), result.together.end]).toEqual([560_000_00, 480_000_00, 525_000_00, 480_000_00, 445_000_00]);
});

it("finds the first month a purchase fits", () => {
  // Balances run 2,30,000, 2,60,000, 2,90,000 and so on, so 3,00,000 with 50,000 spare fits from May.
  const car = { kind: "one_time" as const, amount: -300_000_00, startMonth: "2027-01" };
  expect(affordability(base, car, 50_000_00)).toEqual({ fits: false, later: "2027-05" });
  expect(affordability(base, { ...car, startMonth: "2027-05" }, 50_000_00)).toEqual({ fits: true, later: null });
});

it("leaves the original alone when a copy is edited", async () => {
  const db = await testDb();
  const id = await createScenario(db, "Goa");
  await addChange(db, id, trip);
  const copy = await copyScenario(db, id);
  const copied = (await listScenarios(db)).find((one) => one.id === copy)!;
  await updateChange(db, copied.changes[0].id, { ...trip, amount: -1 });
  const all = await listScenarios(db);
  expect(all.find((one) => one.id === id)!.changes[0].amount).toBe(-80_000_00);
  expect(all.find((one) => one.id === copy)!.enabled).toBe(false);
});
