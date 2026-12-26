import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoadFailed } from "@/components/Failed";
import { getProfile, words } from "@/lib/api";
import { currentPerson, serverDb } from "@/lib/server";
import { WelcomeView } from "./WelcomeView";

export const metadata: Metadata = { title: "Welcome", robots: { index: false } };

export default function Page() {
  return (
    <div className="split">
      <div className="scene">
        <Image unoptimized loading="eager" src="/art/hero.svg" alt="Evening in the city: a metro train passes in front of an apartment building and an office tower" width={900} height={1100} />
      </div>
      <Suspense fallback={<main role="status" aria-label="Loading"><strong className="name">Nazdeek</strong></main>}>
        <Welcome />
      </Suspense>
    </div>
  );
}

async function Welcome() {
  const account = await load().catch((e: Error) => e);
  if (account instanceof Error) return <LoadFailed title="We couldn’t load your account" message={words(account)} />;
  if (!account) redirect("/");
  if (account.user) redirect("/rooms");
  return <WelcomeView me={account.me} />;
}

async function load() {
  const me = await currentPerson();
  return me && { me, user: await getProfile(await serverDb(), me) };
}
