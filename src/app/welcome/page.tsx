import type { Metadata } from "next";
import { WelcomeView } from "./WelcomeView";

export const metadata: Metadata = { title: "Welcome", robots: { index: false } };

export default function Page() {
  return <WelcomeView />;
}
