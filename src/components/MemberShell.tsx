"use client";

import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { HouseIcon, MessageSquareIcon, PlusIcon, UserIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { chatsQuery, followMessages, profileQuery, unread } from "@/lib/queries";
import { useFollowLogin } from "@/lib/session";
import type { User } from "@/lib/types";
import { MemberContext, useMember } from "@/lib/use-account";

const links = [
  { href: "/rooms", label: "Rooms", Icon: HouseIcon },
  { href: "/chats", label: "Chats", Icon: MessageSquareIcon },
  { href: "/profile", label: "Profile", Icon: UserIcon },
  { href: "/post", label: "Post a room", Icon: PlusIcon },
] as const;

function Links({ path, roomsLink = "/rooms", count = 0 }: { path?: string; roomsLink?: string; count?: number }) {
  return (
    <nav className="menu" aria-label="Main">
      {links.map(({ href, label, Icon }) => (
        <Link key={href} href={href === "/rooms" ? roomsLink : href} className={href === "/post" ? "new" : undefined} aria-current={path === href ? "page" : undefined}>
          <Icon aria-hidden="true" />
          {label}
          {href === "/chats" && count > 0 && (
            <Badge variant="mark" className="max-[760px]:absolute max-[760px]:top-0.5 max-[760px]:left-[calc(50%+6px)] max-[760px]:h-5 max-[760px]:min-w-5 max-[760px]:px-1">
              {count}
              <span className="sr-only"> unread</span>
            </Badge>
          )}
        </Link>
      ))}
    </nav>
  );
}

function Menu() {
  const { me, roomsLink } = useMember();
  const { data: count } = useQuery({ ...chatsQuery(me), select: (chats) => chats.reduce((n, c) => n + unread(c), 0) });
  return <Links path={usePathname()} roomsLink={roomsLink} count={count} />;
}

function Frame({ section, menu, children }: { section?: User["section"]; menu: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="shell">
      <header className="head">
        <div className="wrap">
          <Link href="/rooms" className="brand"><strong>Nazdeek</strong> <span>{section && (section === "women" ? "Women’s section" : "Men’s section")}</span></Link>
          {menu}
        </div>
      </header>
      {children}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="wrap py-7" role="status" aria-label="Loading">
      <Skeleton className="h-10 w-3/5 max-w-md" />
      <div className="cards mt-8">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="flex flex-col gap-3">
            <Skeleton className="aspect-10/9 w-full rounded-xl" />
            <Skeleton className="h-5 w-4/5" />
            <Skeleton className="h-5 w-1/2" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** The page frame, ready before the server knows who is asking. */
export const ShellSkeleton = () => <Frame menu={<Links />}><PageSkeleton /></Frame>;

export function MemberShell({ me, children }: { me: string; children: React.ReactNode }) {
  const client = useQueryClient();
  const { data: user } = useSuspenseQuery(profileQuery(me));
  // Remembers the last search, so going back to the rooms keeps its filters.
  const query = useSearchParams().toString();
  const here = usePathname() === "/rooms" ? `/rooms${query && `?${query}`}` : null;
  const [roomsLink, setRoomsLink] = useState("/rooms");
  if (here && here !== roomsLink) setRoomsLink(here);

  useFollowLogin(me);
  useEffect(() => followMessages(client, me), [client, me]);
  // The account was deleted on another device.
  useEffect(() => {
    if (!user) location.replace("/welcome");
  }, [user]);

  if (!user) return <ShellSkeleton />;
  return (
    <MemberContext value={{ me, user, roomsLink }}>
      <Frame section={user.section} menu={<Menu />}>
        <Suspense fallback={<PageSkeleton />}>{children}</Suspense>
      </Frame>
    </MemberContext>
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
