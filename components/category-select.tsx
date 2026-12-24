import type { ComponentProps } from "react";
import { SelectField } from "@/components/ui";
import type { CategoryKind, MainCategory } from "@/lib/data/categories";

type Props = Omit<ComponentProps<typeof SelectField>, "children"> & { kind: CategoryKind; categories: MainCategory[] };

/** Picks a subcategory. Main categories are only headings, so they can never be chosen. */
export function CategorySelect({ kind, categories, ...props }: Props) {
  const groups = categories
    .filter((main) => main.kind === kind && !main.archived)
    .map((main) => ({ ...main, children: main.children.filter((child) => !child.archived) }))
    .filter((main) => main.children.length > 0);
  return (
    <SelectField {...props}>
      <option value="">Choose later</option>
      {groups.map((main) => (
        <optgroup key={main.id} label={main.name}>
          {main.children.map((child) => <option key={child.id} value={child.id}>{child.name}</option>)}
        </optgroup>
      ))}
    </SelectField>
  );
}
