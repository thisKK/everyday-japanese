import "./globals.css";
import Link from "next/link";
import type { ReactNode } from "react";
import { Geist } from "next/font/google";
import { cn } from "@/lib/utils";

const geist = Geist({subsets:['latin'],variable:'--font-sans'});

export const metadata = { title: "Everyday Japanese" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={cn("font-sans", geist.variable)}>
      <body>
        <nav>
          <Link href="/">Today</Link>
          <Link href="/words">My Words</Link>
        </nav>
        <main>{children}</main>
      </body>
    </html>
  );
}
