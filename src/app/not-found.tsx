import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-lg px-4 py-20">
      <h1 className="text-4xl">That page is not here</h1>
      <p className="mt-3 text-muted-foreground">The dog or record may have been moved. The rest of the rescue is still where you left it.</p>
      <Link href="/" className="mt-6 inline-block font-medium text-lagoon underline underline-offset-4">
        Back to Sandy Paws
      </Link>
    </div>
  );
}
