import type { Metadata } from "next";
import { MemberShell } from "@/components/MemberShell";

// Rooms and profiles are for logged-in people, so search engines must skip them.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <MemberShell>{children}</MemberShell>;
}
