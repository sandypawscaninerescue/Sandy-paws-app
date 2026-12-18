import type { Metadata } from "next";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Dogs" };

export default function DogsPage() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="text-4xl">Dogs looking for a home</h1>
      <p className="mt-4 max-w-xl text-lg leading-8 text-muted-foreground">
        Adoptable dogs are listed on the Sandy Paws website.
      </p>
      <Button className="mt-6" size="lg" render={<a href="https://spcrfl.org" />}>
        See adoptable dogs
      </Button>
    </div>
  );
}
