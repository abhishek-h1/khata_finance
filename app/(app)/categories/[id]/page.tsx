import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Button, PageBody, PageCover } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getCategory, listCategories } from "@/lib/data/categories";
import { getDb } from "@/lib/db";
import { archiveCategory, saveCategory } from "../actions";
import { CategoryForm } from "../category-form";

export const metadata: Metadata = { title: "Edit category" };

export default async function CategoryPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const { id } = await params;
  const db = await getDb();
  const category = z.uuid().safeParse(id).success ? await getCategory(db, id) : null;
  if (!category) notFound();

  // A subcategory can move between main categories of the same kind. Its current parent is always listed.
  const parents = category.parentId
    ? (await listCategories(db, { archived: true }))
        .filter((main) => main.id === category.parentId || (!main.archived && main.kind === category.kind))
        .map(({ id, name }) => ({ id, name }))
    : undefined;
  const archivedText = category.parentId
    ? "This category is archived. Restoring it also restores its main category."
    : "This category is archived. Restoring it does not restore its subcategories.";
  const activeText = category.parentId
    ? "Archiving hides the category from lists but keeps its history."
    : "Archiving hides the category and its subcategories but keeps their history.";

  return (
    <>
      <PageCover title={category.name} />
      <PageBody>
        <CategoryForm action={saveCategory.bind(null, category.id)} initial={{ name: category.name, parentId: category.parentId ?? "" }} parents={parents} />
        <form action={archiveCategory.bind(null, category.id, !category.archived)} className="grid justify-items-start gap-2 border-t border-rule pt-6">
          <p className="text-ink-soft">{category.archived ? archivedText : activeText}</p>
          <Button type="submit" look={category.archived ? "plain" : "danger"}>{category.archived ? "Restore category" : "Archive category"}</Button>
        </form>
      </PageBody>
    </>
  );
}
