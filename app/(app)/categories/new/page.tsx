import type { Metadata } from "next";
import { PageBody, PageCover } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listCategories } from "@/lib/data/categories";
import { getDb } from "@/lib/db";
import { saveCategory } from "../actions";
import { CategoryForm } from "../category-form";

export const metadata: Metadata = { title: "Add category" };

export default async function NewCategoryPage() {
  await requireUser();
  const mains = await listCategories(await getDb());
  return (
    <>
      <PageCover title="Add category" />
      <PageBody>
        <CategoryForm
          isNew
          action={saveCategory.bind(null, null)}
          initial={{ parentId: "", kind: "expense" }}
          parents={mains.map(({ id, name }) => ({ id, name }))}
        />
      </PageBody>
    </>
  );
}
