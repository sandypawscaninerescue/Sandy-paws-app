import type { Metadata } from "next";
import { HomeCheckFlow } from "@/components/home-check-flow";
import { createChallenge } from "@/lib/homecheck/token";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Home check",
  description: "Record a live home walkthrough for Sandy Paws Canine Rescue.",
};

export default function HomeCheckPage() {
  const { code, dateLabel, token } = createChallenge();
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6">
      <HomeCheckFlow code={code} dateLabel={dateLabel} challenge={token} />
    </div>
  );
}
