import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink, Ledger, LedgerRow, PageBody, PageCover } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listCategories } from "@/lib/data/categories";
import { getDb } from "@/lib/db";

export const metadata: Metadata = { title: "Categories" };

export default async function CategoriesPage() {
  await requireUser();
  const all = await listCategories(await getDb(), { archived: true });
  const active = all.filter((main) => !main.archived);
  const archived = all.flatMap((main) => [
    ...(main.archived ? [{ ...main, detail: "Main category" }] : []),
    ...main.children.filter((child) => child.archived).map((child) => ({ ...child, detail: `Under ${main.name}` })),
  ]);

  return (
    <>
      <PageCover title="Categories" action={<ButtonLink look="onCover" href="/categories/new">Add category</ButtonLink>} />
      <PageBody>
        <ButtonLink look="plain" href="/categories/rules" className="justify-self-start">Category rules</ButtonLink>
        {active.map((main) => (
          <Ledger
            key={main.id}
            title={main.name}
            action={
              <Link href={`/categories/${main.id}`} aria-label={`Edit ${main.name}`} className="-my-1.5 flex min-h-11 min-w-11 items-center justify-end text-link">
                Edit
              </Link>
            }
          >
            {main.children.filter((child) => !child.archived).map((child) => (
              <LedgerRow key={child.id} href={`/categories/${child.id}`} title={child.name} />
            ))}
          </Ledger>
        ))}
        {archived.length > 0 && (
          <details>
            <summary className="disclosure min-h-11 py-2 text-link">Archived categories ({archived.length})</summary>
            <Ledger title="Archived">
              {archived.map((category) => (
                <LedgerRow key={category.id} href={`/categories/${category.id}`} title={category.name} detail={category.detail} />
              ))}
            </Ledger>
          </details>
        )}
      </PageBody>
    </>
  );
}
