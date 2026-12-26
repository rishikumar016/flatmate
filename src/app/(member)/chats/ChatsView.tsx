"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { Photo } from "@/components/Photo";
import { roomTitle } from "@/components/RoomCard";
import { Badge } from "@/components/ui/badge";
import { SubmitButton } from "@/components/SubmitButton";
import { Button, buttonVariants } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { words } from "@/lib/api";
import { blockMutation, markReadMutation, reportMutation, sendMessageMutation, unread } from "@/lib/queries";
import { dayInDelhi, rupees, share } from "@/lib/rooms";
import { messageSchema } from "@/lib/schemas";
import type { Chat, Room } from "@/lib/types";
import { useChats, useMember, useRooms } from "@/lib/use-account";

const quick = ["Is it still available?", "When can I visit?", "What does the rent include?"];

const timeZone = "Asia/Kolkata";
const clock = new Intl.DateTimeFormat("en-IN", { timeZone, hour: "numeric", minute: "2-digit" });
const day = new Intl.DateTimeFormat("en-IN", { timeZone, day: "numeric", month: "short" });
const when = (at: number) => (dayInDelhi(at) === dayInDelhi() ? clock : day).format(at);

export function ChatsView() {
  const { me } = useMember();
  const { rooms, blocked } = useRooms();
  const { mutate: markRead } = useMutation(markReadMutation(me));
  const wanted = useSearchParams().get("chat");
  const chats = useChats()
    .flatMap((chat) => {
      const last = chat.messages.at(-1);
      return last ? [{ chat, last, room: rooms.find((r) => r.id === chat.roomId) }] : [];
    })
    .sort((a, b) => b.last.at - a.last.at);
  const chosen = chats.find((c) => c.chat.id === wanted);
  const active = chosen ?? chats[0];
  const unreadId = chosen && unread(chosen.chat) > 0 ? chosen.chat.id : null;

  useEffect(() => {
    if (unreadId) markRead(unreadId);
  }, [unreadId, markRead]);

  if (!active) {
    return (
      <main className="wrap py-10">
        <Empty>
          <EmptyHeader>
            <EmptyTitle><h1>No chats yet</h1></EmptyTitle>
            <EmptyDescription>Open a room you like and send the first message.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent><Link href="/rooms" className={buttonVariants()}>Find rooms</Link></EmptyContent>
        </Empty>
      </main>
    );
  }
  return (
    <div className="wrap chats" data-view={chosen ? "chat" : "list"}>
      <aside className="chat-list" aria-label="Your chats">
        <h1>Chats</h1>
        {chats.map(({ chat, room, last }) => (
          <Link key={chat.id} href={`/chats?chat=${chat.id}`} className="chat-item" aria-current={chat.id === active.chat.id ? "true" : undefined}>
            <Photo src={room?.photos[0]} alt="" />
            <div>
              <div className="between"><strong className="cut">{chat.other.name}</strong><span suppressHydrationWarning className="flex-none text-sm text-muted-foreground">{when(last.at)}</span></div>
              <div className="text-sm text-muted-foreground">{room ? roomTitle(room) : chat.title}</div>
              <div className="between text-sm">
                <span className="cut">{blocked.some((b) => b.id === chat.other.id) ? "Blocked" : `${last.from === "me" ? "You: " : ""}${last.text}`}</span>
                {unread(chat) > 0 && <Badge variant="mark">{unread(chat)}<span className="sr-only"> unread</span></Badge>}
              </div>
            </div>
          </Link>
        ))}
      </aside>
      <Thread key={active.chat.id} chat={active.chat} room={active.room} />
    </div>
  );
}

function Thread({ chat, room }: { chat: Chat; room?: Room }) {
  const { me } = useMember();
  const { blocked, reported } = useRooms();
  const block = useMutation(blockMutation(me));
  const report = useMutation(reportMutation(me));
  const send = useMutation(sendMessageMutation(me));
  const { register, handleSubmit, reset, formState } = useForm({ resolver: zodResolver(messageSchema), defaultValues: { text: "" } });
  const isBlocked = blocked.some((b) => b.id === chat.other.id);
  const isReported = reported.includes(chat.other.id);
  const problem = send.error ? words(send.error) : formState.errors.text?.message;

  return (
    <main className="thread">
      <div className="thread-head flex flex-wrap items-center">
        <Link href="/chats" className={buttonVariants({ variant: "link", size: "text", className: "min-[761px]:hidden" })}>All chats</Link>
        <div className="min-w-0">
          <h2 className="wrap-anywhere">{chat.other.name}</h2>
          {chat.otherTags.length > 0 && <p className="text-sm text-muted-foreground">{chat.otherTags.join(", ")}</p>}
        </div>
        <div className="ml-auto flex items-center gap-5">
          <Button variant="link" size="text" aria-pressed={isReported} onClick={() => report.mutate({ kind: "person", id: chat.other.id, on: !isReported })}>{isReported ? "Reported" : "Report"}</Button>
          <Button variant="link" size="text" onClick={() => block.mutate({ person: chat.other, on: !isBlocked })}>{isBlocked ? "Unblock" : "Block"}</Button>
        </div>
      </div>
      {room ? (
        <Link href={`/rooms/${room.id}`} className="thread-room">
          <Photo src={room.photos[0]} alt="" />
          <span><strong>{roomTitle(room)}</strong><br /><span className="text-sm">{rupees(share(room))} a month, bills included</span></span>
        </Link>
      ) : (
        <div className="thread-room"><span><strong>{chat.title}</strong><br /><span className="text-sm">This post was removed</span></span></div>
      )}
      <div className="log">
        <ol aria-live="polite">
          <li className="tip">Meet at the metro station first, and visit the room before you pay anyone.</li>
          {chat.messages.map((m) => (
            <li key={m.id} className={m.from === "me" ? "me" : undefined}>
              <span className="sr-only">{m.from === "me" ? "You: " : `${chat.other.name}: `}</span>
              {m.text}
              <time suppressHydrationWarning dateTime={new Date(m.at).toISOString()}>{when(m.at)}</time>
            </li>
          ))}
        </ol>
      </div>
      <div className="compose">
        {isBlocked ? (
          <p role="status" className="wrap-anywhere">You blocked {chat.other.name}. Unblock to send a message.</p>
        ) : (
          <>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Quick messages">
              {quick.map((text) => (
                <Button key={text} variant="outline" className="min-h-11 rounded-full px-4 py-1 text-sm font-normal" disabled={send.isPending} onClick={() => send.mutate({ chatId: chat.id, text })}>{text}</Button>
              ))}
            </div>
            <FieldError>{problem}</FieldError>
            <form noValidate className="flex gap-2" onSubmit={handleSubmit(({ text }) => send.mutate({ chatId: chat.id, text }, { onSuccess: () => reset() }))}>
              <Input id="draft" aria-label="Write a message" placeholder="Write a message" maxLength={1000} autoComplete="off" {...register("text", { onChange: () => send.reset() })} />
              <SubmitButton disabled={send.isPending}>Send</SubmitButton>
            </form>
          </>
        )}
      </div>
    </main>
  );
}
