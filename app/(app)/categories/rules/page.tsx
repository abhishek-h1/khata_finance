import type { Metadata } from "next";
import { EmptyState, Ledger, PageBody, PageCover } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listCategories } from "@/lib/data/categories";
import { listRules } from "@/lib/data/rules";
import { getDb } from "@/lib/db";
import { removeRule, runRule, saveRule } from "./actions";
import { RuleRow } from "./rule-row";

export const metadata: Metadata = { title: "Category rules" };

export default async function RulesPage() {
  await requireUser();
  const db = await getDb();
  const [rules, categories] = await Promise.all([listRules(db), listCategories(db)]);
  return (
    <>
      <PageCover title="Category rules" back="/categories" />
      <PageBody>
        {rules.length === 0 ? (
          <EmptyState title="No rules yet">When you pick a category while importing or editing, choose “Always use this” to make a rule.</EmptyState>
        ) : (
          <Ledger title="Rules">
            {rules.map((rule) => (
              <RuleRow key={rule.id} rule={rule} categories={categories} save={saveRule.bind(null, rule.id)} apply={runRule.bind(null, rule.id)} remove={removeRule.bind(null, rule.id)} />
            ))}
          </Ledger>
        )}
      </PageBody>
    </>
  );
}
