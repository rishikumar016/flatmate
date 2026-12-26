"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { CheckIcon } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { ConfirmDelete } from "@/components/ConfirmDelete";
import { Footer } from "@/components/MemberShell";
import { Photo } from "@/components/Photo";
import { TextField } from "@/components/TextField";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { SubmitButton } from "@/components/SubmitButton";
import { Button, buttonVariants } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { FieldError } from "@/components/ui/field";
import { words } from "@/lib/api";
import { areaLabel, placeLabel, samePlace } from "@/lib/places";
import { blockMutation, deletePostMutation, fillMutation, reportMutation, saveRoomMutation, startChatMutation } from "@/lib/queries";
import { dayInDelhi, freeText, nearestMetro, roomKm, rupees, share } from "@/lib/rooms";
import { messageSchema } from "@/lib/schemas";
import type { Room } from "@/lib/types";
import { useChats, useMember, useRooms } from "@/lib/use-account";

const billNames = { electricity: "Electricity", help: "Maid or cook", wifi: "Wi-Fi", other: "Water and other bills" } as const;

export function RoomView() {
  const { id } = useParams<{ id: string }>();
  const { rooms } = useRooms();
  const room = rooms.find((r) => r.id === id);

  if (!room) {
    return (
      <>
        <main className="wrap py-12">
          <Empty>
            <EmptyHeader>
              <EmptyTitle><h1>This room isn’t available</h1></EmptyTitle>
              <EmptyDescription>It may have been filled or removed.</EmptyDescription>
            </EmptyHeader>
            <EmptyContent><Link href="/rooms" className={buttonVariants()}>See other rooms</Link></EmptyContent>
          </Empty>
        </main>
        <Footer />
      </>
    );
  }
  return <Details key={room.id} room={room} />;
}

/** The room and the places near it on one line, drawn to scale. */
function HowFar({ stops }: { stops: { label: string; km: number }[] }) {
  // A short line for close places, so half a kilometre never looks far.
  const end = Math.max(3, ...stops.map((s) => s.km));
  return (
    <div className="far">
      <span aria-hidden="true">Room</span>
      <ul>
        {stops.map(({ label, km }) => (
          <li key={label} className={km / end > 0.5 ? "past" : undefined} style={{ "--at": (km / end) * 100 } as React.CSSProperties}>
            <div><b>About {km} km</b>{label}</div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Details({ room }: { room: Room }) {
  const { me, user, roomsLink } = useMember();
  const save = useMutation(saveRoomMutation(me));
  const saved = useRooms().saved.includes(room.id);
  const mine = room.ownerId === me;
  const mark = nearestMetro(room.area);
  const stops = [
    ...(samePlace(user.place, room.area) ? [] : [{ label: placeLabel(user.place), km: roomKm(room.area, user.place) }]),
    ...(samePlace(mark.metro, user.place) ? [] : [{ label: `Nearest metro: ${mark.metro.name}`, km: mark.km }]),
  ];

  return (
    <>
      <main className="wrap flex flex-col gap-6 pt-2 pb-16">
        <Link href={roomsLink} className="self-start py-2 font-medium">Back to rooms</Link>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-2">
            <h1>{room.roomKind} room in {areaLabel(room.area)}</h1>
            <p className="text-muted-foreground">{room.kind} for {room.people} people, {freeText(room.freeFrom, dayInDelhi())}</p>
          </div>
          {!mine && <Button variant="outline" size="sm" aria-pressed={saved} onClick={() => save.mutate({ id: room.id, on: !saved })}>{saved ? "Saved" : "Save room"}</Button>}
        </div>
        <div className={room.photos.length > 1 ? "gallery" : room.photos.length ? "gallery single" : "gallery single empty"}>
          {room.photos.length ? room.photos.map((src, i) => <Photo key={i} first={i < 3} src={src} alt={`Photo ${i + 1} of the home`} />) : <Photo alt="" />}
        </div>
        <div className="room">
          <div className="flex min-w-0 flex-col gap-12">
            <section className="flex flex-col gap-4">
              <h2>How far is it?</h2>
              {stops.length > 0 && <HowFar stops={stops} />}
              <p className="text-sm text-muted-foreground">Straight-line distance from the middle of the area. The road may be longer.</p>
              <p className="note">Nazdeek shows only the area. The full address and phone number are never on this page.</p>
            </section>
            <section className="flex flex-col gap-4">
              <h2>About the room</h2>
              <p className="max-w-[62ch] whitespace-pre-line wrap-anywhere">{room.about || "Nothing added yet. Ask in the chat."}</p>
              <div className="flex items-center gap-3">
                <Avatar aria-hidden="true"><AvatarFallback>{room.owner[0]?.toUpperCase()}</AvatarFallback></Avatar>
                <div>
                  <strong className="wrap-anywhere">{room.owner}</strong>
                  <div className="text-sm text-muted-foreground">Lives here now</div>
                </div>
              </div>
            </section>
            <section className="flex flex-col gap-4">
              <h2>Looking for a roommate</h2>
              {room.prefs.length ? (
                <ul className="ticks">
                  {room.prefs.map((p) => (
                    <li key={p}><CheckIcon aria-hidden="true" className="size-5 flex-none" />{p}</li>
                  ))}
                </ul>
              ) : <p>Open to anyone.</p>}
            </section>
          </div>
          <aside className="panel" aria-label="Cost and contact">
            <div>
              <b className="block text-4xl leading-none">{rupees(share(room))}</b>
              <div className="mt-2 text-muted-foreground">one person’s share every month, bills included</div>
            </div>
            <dl className="costs">
              <div><dt>Rent ({rupees(room.rent)} split by {room.people})</dt><dd>{rupees(room.rent / room.people)}</dd></div>
              {(Object.keys(billNames) as (keyof typeof billNames)[]).filter((k) => room.bills[k] > 0).map((k) => (
                <div key={k}><dt>{billNames[k]}</dt><dd>{rupees(room.bills[k] / room.people)}</dd></div>
              ))}
              <div className="total"><dt>Deposit, paid once</dt><dd>{room.deposit ? rupees(room.deposit) : "None"}</dd></div>
            </dl>
            {mine ? <OwnerTools room={room} /> : <Contact room={room} />}
          </aside>
        </div>
      </main>
      <Footer />
    </>
  );
}

function OwnerTools({ room }: { room: Room }) {
  const { me } = useMember();
  const router = useRouter();
  const fill = useMutation(fillMutation(me));
  const remove = useMutation(deletePostMutation(me));
  return (
    <div className="flex flex-col gap-3">
      <p className="note">{room.filled ? "This post is filled and hidden from everyone." : "This is your post. People searching can see it."}</p>
      <Link href={`/post?edit=${room.id}`} className={buttonVariants()}>Edit post</Link>
      <Button variant="outline" size="sm" onClick={() => fill.mutate({ id: room.id, filled: !room.filled })}>{room.filled ? "Show post again" : "Mark as filled"}</Button>
      <ConfirmDelete
        link="Delete post" title="Delete this post?" text="It disappears for everyone, with its photos. This can’t be undone." confirm="Delete post" keep="Keep it"
        // mutateAsync, because this page is gone by the time the deletion has finished.
        pending={remove.isPending} error={remove.error ? words(remove.error) : undefined}
        onConfirm={() => void remove.mutateAsync(room).then(() => router.push("/profile"), () => {})}
      />
    </div>
  );
}

function Contact({ room }: { room: Room }) {
  const { me } = useMember();
  const router = useRouter();
  const { blocked, reported } = useRooms();
  const chat = useChats().find((c) => c.roomId === room.id);
  const block = useMutation(blockMutation(me));
  const report = useMutation(reportMutation(me));
  const start = useMutation(startChatMutation(me));
  const { control, handleSubmit } = useForm({ resolver: zodResolver(messageSchema), defaultValues: { text: "Hi, is the room still available?" } });
  const isReported = reported.includes(room.id);

  if (blocked.some((b) => b.id === room.ownerId)) {
    return (
      <div className="flex flex-col gap-3">
        <p className="note wrap-anywhere">You blocked {room.owner}.</p>
        <Button variant="outline" size="sm" onClick={() => block.mutate({ person: { id: room.ownerId, name: room.owner }, on: false })}>Unblock</Button>
      </div>
    );
  }
  return (
    <>
      {chat ? (
        <Link href={`/chats?chat=${chat.id}`} className={buttonVariants({ className: "wrap-anywhere" })}>Open chat with {room.owner}</Link>
      ) : (
        <form
          className="flex min-w-0 flex-col gap-3"
          noValidate
          // mutateAsync, because "Open chat" replaces this form as soon as the chat exists.
          onSubmit={handleSubmit(({ text }) => start.mutateAsync({ roomId: room.id, text }).then((id) => router.push(`/chats?chat=${id}`), () => {}))}
        >
          <TextField control={control} name="text" label={`Message ${room.owner}`} rows={3} maxLength={1000} />
          {start.error && <FieldError>{words(start.error)}</FieldError>}
          <SubmitButton disabled={start.isPending}>Start chat</SubmitButton>
        </form>
      )}
      <p className="text-sm text-muted-foreground">Visit the room before you pay anyone.</p>
      <Button variant="link" size="text" className="text-sm font-normal text-muted-foreground" aria-pressed={isReported} onClick={() => report.mutate({ kind: "room_id", id: room.id, on: !isReported })}>
        {isReported ? "Reported. Undo" : "Report this post"}
      </Button>
    </>
  );
}
