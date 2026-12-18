export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-border bg-[#efe4d4]">
      <div className="mx-auto w-full max-w-6xl px-4 py-10 text-sm leading-6 sm:px-6">
        <p className="font-heading text-xl">Sandy Paws Canine Rescue</p>
        <p className="mt-2">
          <a href="tel:7546108684" className="underline decoration-border underline-offset-4">
            (754) 610-8684
          </a>
        </p>
        <p>
          <a href="mailto:sandypawscaninerescue@gmail.com" className="underline decoration-border underline-offset-4">
            sandypawscaninerescue@gmail.com
          </a>
        </p>
        <p>
          <a href="https://spcrfl.org" className="underline decoration-border underline-offset-4">
            spcrfl.org
          </a>
        </p>
      </div>
    </footer>
  );
}
