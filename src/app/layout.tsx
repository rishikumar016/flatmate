import type { Metadata } from "next";
import { Figtree } from "next/font/google";
import { Providers } from "@/components/Providers";
import "./globals.css";

const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree" });

export const metadata: Metadata = {
  title: { default: "Nazdeek: rooms and roommates in Delhi NCR", template: "%s | Nazdeek" },
  description: "Find a room or a roommate near your office or metro station in Delhi NCR.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={figtree.variable}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
