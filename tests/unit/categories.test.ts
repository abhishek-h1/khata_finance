import { beforeEach, describe, expect, it } from "vitest";
import { createCategory, getCategory, listCategories, moveCategory, renameCategory, setCategoryArchived } from "@/lib/data/categories";
import type { Db } from "@/lib/db";
import { categoryForm } from "@/lib/domain/category-form";
import { testDb } from "../db";

let db: Db;
beforeEach(async () => { db = await testDb(); });

const main = async (name: string) => (await listCategories(db, { archived: true })).find((category) => category.name === name)!;
const child = async (parent: string, name: string) => (await main(parent)).children.find((category) => category.name === name)!;
const add = async (name: string, parent: string) => createCategory(db, { name, parentId: (await main(parent)).id, kind: "expense" });

describe("categories", () => {
  it("lists the seeded categories in order", async () => {
    const all = await listCategories(db);
    expect(all.map((category) => category.name).slice(0, 3)).toEqual(["Housing", "Household", "Food and lifestyle"]);
    expect(all).toHaveLength(11);
    expect(all[0].children.map((category) => category.name)).toEqual(["Rent", "Maintenance", "Repairs", "Deposit"]);
  });

  it("gives a child its parent's kind and puts it last", async () => {
    const id = await add("Sale of goods", "Income");
    expect(await getCategory(db, id)).toMatchObject({ kind: "income" });
    expect((await main("Income")).children.at(-1)?.id).toBe(id);
  });

  it("puts a new main category last", async () => {
    await createCategory(db, { name: "Pets", parentId: null, kind: "expense" });
    expect((await listCategories(db)).at(-1)?.name).toBe("Pets");
  });

  it("moves a child to the end of another parent of the same kind only", async () => {
    const id = await add("Pet care", "Household");
    await moveCategory(db, id, (await main("Shopping")).id);
    expect((await main("Shopping")).children.at(-1)?.id).toBe(id);
    await expect(moveCategory(db, id, (await main("Income")).id)).rejects.toThrow("same type");
    await expect(moveCategory(db, (await main("Housing")).id, (await main("Shopping")).id)).rejects.toThrow("Only a subcategory");
  });

  it("refuses a third level", async () => {
    const rent = await child("Housing", "Rent");
    await expect(createCategory(db, { name: "Deeper", parentId: rent.id, kind: "expense" })).rejects.toThrow("not a subcategory");
    await expect(moveCategory(db, (await child("Housing", "Repairs")).id, rent.id)).rejects.toThrow("not a subcategory");
  });

  it("refuses a duplicate name under one parent, ignoring capitals", async () => {
    await expect(add("rENT", "Housing")).rejects.toThrow("already there");
    await expect(renameCategory(db, (await child("Housing", "Repairs")).id, "rent")).rejects.toThrow("already there");
    await add("Rent", "Shopping");
    await expect(moveCategory(db, (await child("Shopping", "Rent")).id, (await main("Housing")).id)).rejects.toThrow("already there");
    await renameCategory(db, (await child("Housing", "Rent")).id, "RENT");
    expect(await child("Housing", "RENT")).toBeDefined();
  });

  it("hides a parent's children when the parent is archived", async () => {
    const shopping = await main("Shopping");
    await setCategoryArchived(db, shopping.id, true);
    expect((await listCategories(db)).map((category) => category.name)).not.toContain("Shopping");
    expect((await main("Shopping")).children.every((category) => category.archived)).toBe(true);
    await expect(add("Toys", "Shopping")).rejects.toThrow("Restore Shopping first");
  });

  it("restores the parent along with a restored child", async () => {
    const shopping = await main("Shopping");
    await setCategoryArchived(db, shopping.id, true);
    await setCategoryArchived(db, (await child("Shopping", "Gifts")).id, false);
    const restored = (await listCategories(db)).find((category) => category.id === shopping.id);
    expect(restored?.children.map((category) => category.name)).toEqual(["Gifts"]);
  });
});

it("checks the category form", () => {
  expect(categoryForm.parse({ name: " Pets ", parentId: "" })).toEqual({ name: "Pets", parentId: null, kind: "expense" });
  expect(categoryForm.safeParse({ name: " " }).success).toBe(false);
  expect(categoryForm.safeParse({ name: "Pets", parentId: "nope" }).success).toBe(false);
});
