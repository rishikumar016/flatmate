"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { logout } from "@/lib/api";

/** Shown when something can't be loaded, for example without internet. */
export function Failed({ title, message, retry, busy }: { title: string; message: string; retry: () => void; busy?: boolean }) {
  return (
    <main className="wrap py-12">
      <Empty role="alert">
        <EmptyHeader>
          <EmptyTitle><h1>{title}</h1></EmptyTitle>
          <EmptyDescription>{message}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button onClick={retry} disabled={busy}>{busy ? "Trying…" : "Try again"}</Button>
          <Button variant="link" size="text" onClick={() => void logout().then(() => location.replace("/"))}>Log out</Button>
        </EmptyContent>
      </Empty>
    </main>
  );
}

/** For something the server couldn't load. Trying again asks the server once more. */
export function LoadFailed(props: { title: string; message: string }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  return <Failed {...props} busy={busy} retry={() => start(() => router.refresh())} />;
}
