import type { Metadata } from "next";
import { saveDog } from "@/actions/dogs";
import { ActionForm } from "@/components/action-form";
import { DogFields } from "@/components/dog-fields";
import { SubmitButton } from "@/components/submit-button";

export const metadata: Metadata = { title: "Add a dog" };

export default function NewDogPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-4xl">Add a dog</h1>
      <p className="mt-2 text-muted-foreground">Start with what you know. Photos and records can come after.</p>
      <ActionForm action={saveDog} className="mt-6 grid gap-4">
        <DogFields />
        <SubmitButton size="lg">Save dog</SubmitButton>
      </ActionForm>
    </div>
  );
}
