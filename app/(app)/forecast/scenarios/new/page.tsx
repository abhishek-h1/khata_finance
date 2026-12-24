import type { Metadata } from "next";
import { ButtonLink, PageBody, PageCover } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { addScenario } from "../actions";
import { NameForm } from "../name-form";

export const metadata: Metadata = { title: "New scenario" };

export default async function NewScenarioPage() {
  await requireUser();
  return (
    <>
      <PageCover title="New scenario" />
      <PageBody>
        <NameForm action={addScenario} name="" label="Create scenario" />
        <ButtonLink look="plain" href="/forecast" className="justify-self-start">Cancel</ButtonLink>
      </PageBody>
    </>
  );
}
