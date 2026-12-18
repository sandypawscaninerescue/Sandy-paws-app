"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu } from "lucide-react";
import { signOut } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

type HeaderUser = { name: string; role: string } | null;

function PawMark() {
  return (
    <svg viewBox="0 0 32 32" className="size-9" aria-hidden>
      <rect width="32" height="32" rx="10" fill="#8f4030" />
      <circle cx="10" cy="12" r="2.3" fill="#fff8f4" />
      <circle cx="16" cy="9.5" r="2.3" fill="#fff8f4" />
      <circle cx="22" cy="12" r="2.3" fill="#fff8f4" />
      <ellipse cx="16" cy="20" rx="5.2" ry="4.2" fill="#fff8f4" />
    </svg>
  );
}

function NavLinks({ user, onNavigate }: { user: HeaderUser; onNavigate?: () => void }) {
  const item = "rounded-full px-3 py-2 text-sm font-medium hover:bg-white/70";
  return (
    <>
      <Link href="/dogs" className={item} onClick={onNavigate}>
        Dogs
      </Link>
      <Link href="/homecheck" className={item} onClick={onNavigate}>
        Home check
      </Link>
      {user?.role === "ADMIN" ? (
        <Link href="/staff" className={item} onClick={onNavigate}>
          Staff desk
        </Link>
      ) : null}
      {user?.role === "ADOPTER" ? (
        <Link href="/account" className={item} onClick={onNavigate}>
          Your dogs
        </Link>
      ) : null}
      {user ? (
        <form action={signOut}>
          <button type="submit" className={item}>
            Sign out
          </button>
        </form>
      ) : (
        <>
          <Link href="/login" className={item} onClick={onNavigate}>
            Sign in
          </Link>
          <Link href="/register" className={item} onClick={onNavigate}>
            Create account
          </Link>
        </>
      )}
    </>
  );
}

function MobileMenu({ user }: { user: HeaderUser }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        className="md:hidden"
        render={<Button variant="outline" size="icon" aria-label="Open menu" />}
      >
        <Menu />
      </SheetTrigger>
      <SheetContent side="right" className="bg-[#fffbf6]">
        <SheetHeader>
          <SheetTitle>Sandy Paws</SheetTitle>
        </SheetHeader>
        <nav className="flex flex-col gap-1 px-3">
          <NavLinks user={user} onNavigate={() => setOpen(false)} />
        </nav>
      </SheetContent>
    </Sheet>
  );
}

export function SiteHeader({ user }: { user: HeaderUser }) {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-[#f3ebdf]/90 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <PawMark />
          <span className="leading-tight">
            <span className="block font-heading text-lg">Sandy Paws</span>
            <span className="block text-xs text-muted-foreground">Canine Rescue</span>
          </span>
        </Link>
        <nav className="hidden items-center gap-1 md:flex">
          <NavLinks user={user} />
          {user ? <span className="pl-2 text-sm text-muted-foreground">{user.name.split(" ")[0]}</span> : null}
        </nav>
        <MobileMenu key={pathname} user={user} />
      </div>
    </header>
  );
}
