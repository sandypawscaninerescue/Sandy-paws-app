import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-border bg-[#efe4d4]">
      <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-10 sm:px-6 md:grid-cols-3">
        <div>
          <p className="font-heading text-xl">Sandy Paws Canine Rescue</p>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            A small foster rescue for dogs in Fort Lauderdale and Davie. The dogs in this preview are fictional.
          </p>
        </div>
        <div className="text-sm leading-6">
          <p>4180 SW 64th Avenue</p>
          <p>Davie, FL 33314</p>
          <p>(954) 555-0198</p>
          <p>hello@sandypaws.example</p>
        </div>
        <div className="text-sm leading-6">
          <p>Visits are by appointment. Dogs live in volunteer homes, not a kennel.</p>
          <p className="mt-2">
            <Link href="/dogs" className="underline decoration-border underline-offset-4">
              Dogs looking for homes
            </Link>
          </p>
          <p>
            <Link href="/homecheck" className="underline decoration-border underline-offset-4">
              Home check
            </Link>
          </p>
        </div>
      </div>
    </footer>
  );
}
