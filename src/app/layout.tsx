import type { Metadata } from "next";
import { Radio_Canada, Radio_Canada_Big } from "next/font/google";
import { Providers } from "@/components/Providers";
import "./globals.css";

const radio = Radio_Canada({ subsets: ["latin"], variable: "--font-radio" });
const radioBig = Radio_Canada_Big({ subsets: ["latin"], variable: "--font-radio-big" });

export const metadata: Metadata = {
  title: { default: "Nazdeek: rooms and roommates in Delhi NCR", template: "%s | Nazdeek" },
  description: "Find a room or a roommate near your office or metro station in Delhi NCR.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${radio.variable} ${radioBig.variable}`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
