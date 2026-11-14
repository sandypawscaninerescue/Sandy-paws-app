import type { Metadata } from "next";
import { Fraunces, Outfit } from "next/font/google";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Toaster } from "@/components/ui/sonner";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import "./globals.css";

const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-outfit",
});

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
});

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    default: "Sandy Paws Canine Rescue",
    template: "%s · Sandy Paws",
  },
  description:
    "Foster rescue in Fort Lauderdale and Davie, Florida. Dog profiles, adoption records, and adopter accounts.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [user, sampleCount] = await Promise.all([
    getCurrentUser(),
    prisma.dog.count({ where: { isSample: true } }),
  ]);

  return (
    <html lang="en" className={`${outfit.variable} ${fraunces.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-card focus:px-3 focus:py-2"
        >
          Skip to content
        </a>
        <SiteHeader user={user ? { name: user.name, role: user.role } : null} />
        {sampleCount > 0 ? (
          <p className="bg-lagoon px-4 py-2 text-center text-sm text-white">
            Sample records are loaded so you can look around. These dogs, people, and documents are fictional.
          </p>
        ) : null}
        <div id="main" className="flex-1">
          {children}
        </div>
        <SiteFooter />
        <Toaster />
      </body>
    </html>
  );
}
