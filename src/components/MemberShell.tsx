"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { HouseIcon, MessageSquareIcon, PlusIcon, UserIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { logout, words } from "@/lib/api";
import { chatsQuery, followMessages, unread } from "@/lib/queries";
import type { User } from "@/lib/types";
import { MemberContext, useAccount, useMember } from "@/lib/use-account";

const links = [
  { href: "/rooms", label: "Rooms", Icon: HouseIcon },
  { href: "/chats", label: "Chats", Icon: MessageSquareIcon },
  { href: "/profile", label: "Profile", Icon: UserIcon },
  { href: "/post", label: "Post a room", Icon: PlusIcon },
] as const;

function Menu() {
  const path = usePathname();
  const { me, roomsLink } = useMember();
  const { data: count = 0 } = useQuery({ ...chatsQuery(me), select: (chats) => chats.reduce((n, c) => n + unread(c), 0) });
  return (
    <nav className="menu" aria-label="Main">
      {links.map(({ href, label, Icon }) => (
        <Link key={href} href={href === "/rooms" ? roomsLink : href} className={href === "/post" ? "new" : undefined} aria-current={path === href ? "page" : undefined}>
          <Icon aria-hidden="true" />
          {label}
          {href === "/chats" && count > 0 && (
            <Badge className="max-[760px]:absolute max-[760px]:top-0.5 max-[760px]:left-[calc(50%+6px)] max-[760px]:h-5 max-[760px]:min-w-5 max-[760px]:px-1">
              {count}
              <span className="sr-only"> unread</span>
            </Badge>
          )}
        </Link>
      ))}
    </nav>
  );
}

/** Shown when something can't be loaded, for example without internet. */
export function Failed({ title, error, retry }: { title: string; error: Error; retry: () => void }) {
  return (
    <main className="wrap py-12">
      <Empty role="alert">
        <EmptyHeader>
          <EmptyTitle><h1>{title}</h1></EmptyTitle>
          <EmptyDescription>{words(error)}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button onClick={retry}>Try again</Button>
          <Button variant="link" size="text" onClick={logout}>Log out</Button>
        </EmptyContent>
      </Empty>
    </main>
  );
}

export function PageSkeleton() {
  return (
    <div className="wrap py-7" role="status" aria-label="Loading">
      <Skeleton className="h-10 w-3/5 max-w-md" />
      <div className="cards mt-8">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="flex flex-col gap-3">
            <Skeleton className="aspect-[1/0.92] w-full rounded-[20px]" />
            <Skeleton className="h-5 w-4/5" />
            <Skeleton className="h-5 w-1/2" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Remembers the last search, so going back to the rooms keeps its filters. */
function Member({ me, user, children }: { me: string; user: User; children: React.ReactNode }) {
  const query = useSearchParams().toString();
  const here = usePathname() === "/rooms" ? `/rooms${query && `?${query}`}` : null;
  const [roomsLink, setRoomsLink] = useState("/rooms");
  if (here && here !== roomsLink) setRoomsLink(here);
  return <MemberContext value={{ me, user, roomsLink }}>{children}</MemberContext>;
}

export function MemberShell({ children }: { children: React.ReactNode }) {
  const account = useAccount();
  const router = useRouter();
  const client = useQueryClient();
  const goTo = account.status === "out" ? "/" : account.status === "new" ? "/welcome" : null;
  const me = account.status === "member" ? account.me : null;

  useEffect(() => {
    if (goTo) router.replace(goTo);
  }, [goTo, router]);
  useEffect(() => (me ? followMessages(client, me) : undefined), [client, me]);

  if (account.status === "failed") return <Failed title="We couldn’t load your account" error={account.error} retry={account.retry} />;
  if (account.status !== "member") return <PageSkeleton />;

  return (
    <Member me={account.me} user={account.user}>
      <div className="shell">
        <header className="head">
          <div className="wrap">
            <Link href="/rooms" className="brand">Nazdeek</Link>
            <span className="text-[15px] text-muted-foreground">{account.user.section === "women" ? "Women’s section" : "Men’s section"}</span>
            <Suspense>
              <Menu />
            </Suspense>
          </div>
        </header>
        <Suspense fallback={<PageSkeleton />}>{children}</Suspense>
      </div>
    </Member>
  );
}

export function Footer() {
  return (
    <footer className="foot">
      <div className="wrap">
        <strong>Nazdeek, Delhi NCR</strong>
        <span>Visit the room before you pay anyone.</span>
        <span>Places © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a></span>
      </div>
    </footer>
  );
}
