import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoadFailed } from "@/components/Failed";
import { MemberShell, ShellSkeleton } from "@/components/MemberShell";
import { words } from "@/lib/api";
import { blockedQuery, chatsQuery, newClient, profileQuery, reportedQuery, roomsQuery, savedQuery } from "@/lib/queries";
import { currentPerson, serverDb } from "@/lib/server";

// Rooms and profiles are for logged-in people, so search engines must skip them.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <Member>{children}</Member>
    </Suspense>
  );
}

/**
 * Loads everything the member pages share, once. This layout stays while people move between pages,
 * so after the first load every page opens straight away with the answers already in the browser.
 * Private answers are never kept on the server.
 */
async function Member({ children }: { children: React.ReactNode }) {
  const account = await load().catch((e: Error) => e);
  if (account instanceof Error) return <LoadFailed title="We couldn’t load your account" message={words(account)} />;
  if (!account) redirect("/");
  if (!account.user) redirect("/welcome");
  return (
    <HydrationBoundary state={dehydrate(account.client)}>
      <MemberShell me={account.me}>{children}</MemberShell>
    </HydrationBoundary>
  );
}

/** null when nobody is logged in. */
async function load() {
  const me = await currentPerson();
  if (!me) return null;
  const client = newClient(() => {}, await serverDb());
  // All asked at the same time. Only the profile is waited for: the rest is sent as it arrives.
  void client.prefetchQuery(roomsQuery(me));
  void client.prefetchQuery(savedQuery(me));
  void client.prefetchQuery(blockedQuery(me));
  void client.prefetchQuery(reportedQuery(me));
  void client.prefetchQuery(chatsQuery(me));
  return { me, client, user: await client.fetchQuery(profileQuery(me)) };
}
