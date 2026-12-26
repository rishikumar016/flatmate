"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { Controller, useForm, useWatch } from "react-hook-form";
import type { z } from "zod";
import { ChipGroup } from "@/components/ChipGroup";
import { ConfirmDelete } from "@/components/ConfirmDelete";
import { Footer } from "@/components/MemberShell";
import { Photo } from "@/components/Photo";
import { PlaceSearch } from "@/components/PlaceSearch";
import { roomInfo, roomTitle } from "@/components/RoomCard";
import { TextField } from "@/components/TextField";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { logout, words } from "@/lib/api";
import { blockMutation, deleteAccountMutation, fillMutation, saveRoomMutation, updateUserMutation } from "@/lib/queries";
import { rupees, share } from "@/lib/rooms";
import { profileSchema, profileValues, type ProfileValues } from "@/lib/schemas";
import type { Room } from "@/lib/types";
import { useMember, useRooms } from "@/lib/use-account";
import { useRecheck } from "@/lib/use-recheck";

const tags = ["Vegetarian", "Eats everything", "Non-smoker", "No alcohol", "Early sleeper", "Night shift", "Has a pet"];

/** Someone can't be vegetarian and eat everything, so the newer choice wins. */
function sensible(next: string[], before: string[]) {
  const added = next.find((t) => !before.includes(t));
  const opposite = added === "Vegetarian" ? "Eats everything" : added === "Eats everything" ? "Vegetarian" : null;
  return next.filter((t) => t !== opposite);
}

export function ProfileView() {
  const { me, user } = useMember();
  const { rooms, saved: savedIds, blocked } = useRooms();
  const form = useForm<ProfileValues, unknown, z.output<typeof profileSchema>>({
    resolver: zodResolver(profileSchema),
    defaultValues: profileValues(user),
  });
  const { control, handleSubmit, reset, setError, formState } = form;
  useRecheck(form);
  const draft = useWatch({ control, compute: (values: ProfileValues) => values });
  const update = useMutation(updateUserMutation(me));
  const remove = useMutation(deleteAccountMutation(me));
  const fill = useMutation(fillMutation(me));
  const keep = useMutation(saveRoomMutation(me));
  const block = useMutation(blockMutation(me));

  const posts = rooms.filter((r) => r.ownerId === me);
  const saved = savedIds.flatMap((id) => rooms.find((r) => r.id === id) ?? []);
  const note = update.isPending ? "Saving…" : formState.isDirty ? "Not saved yet" : update.isSuccess ? "Saved" : "";

  return (
    <>
      <section className="me-band" aria-label="How others see you">
        <div className="wrap">
          <div className="flex flex-[1_1_320px] flex-col gap-2.5">
            <h1>Your profile</h1>
            <p className="max-w-[44ch]">This card is all that other people see. Your name, email, phone number and office stay hidden.</p>
          </div>
          <div className="me-card">
            <Avatar size="lg" aria-hidden="true"><AvatarFallback>{draft.username[0]?.toUpperCase() ?? "?"}</AvatarFallback></Avatar>
            <div className="min-w-0 wrap-anywhere">
              <strong className="text-[22px]">{draft.username}</strong>
              <div>{draft.need === "room" ? "Needs a room" : "Needs a roommate"}</div>
              <div className="text-[15px] text-muted-foreground">{draft.tags.length ? draft.tags.join(", ") : "No details added"}</div>
            </div>
          </div>
        </div>
      </section>
      <main className="wrap profile">
        <form
          className="flex min-w-0 flex-col gap-6.5"
          noValidate
          onSubmit={handleSubmit((values) => update.mutate(values, {
            onSuccess: () => reset(values),
            onError: (e) => setError("username", { message: words(e) }),
          }))}
        >
          <h2>Your details</h2>
          <TextField control={control} name="username" label="Username" maxLength={24} autoCapitalize="none" spellCheck={false} clean={(t) => t.replace(/\s/g, "_")} />
          <Controller control={control} name="need" render={({ field }) => <ChipGroup label="What you need" options={[["room", "I need a room"], ["roommate", "I need a roommate"]]} value={[field.value]} onChange={([v]) => field.onChange(v)} />} />
          <Controller
            control={control}
            name="place"
            render={({ field, fieldState: { error } }) => (
              <Field data-invalid={!!error}>
                <FieldLabel htmlFor="place">Office, metro station or area</FieldLabel>
                <PlaceSearch id="place" inputRef={field.ref} value={field.value} onPick={field.onChange} invalid={!!error} />
                <FieldError>{error?.message}</FieldError>
                <FieldDescription>Used only for your search. Other people don’t see it.</FieldDescription>
              </Field>
            )}
          />
          <Controller control={control} name="tags" render={({ field }) => <ChipGroup multiple label="About you (optional)" options={tags} value={field.value} onChange={(next) => field.onChange(sensible(next, field.value))} />} />
          <div className="flex flex-wrap items-center gap-x-4.5 gap-y-3">
            <Button type="submit" disabled={update.isPending}>Save changes</Button>
            <span role="status" className="text-muted-foreground">{note}</span>
          </div>
        </form>
        <div className="flex min-w-0 flex-col gap-11">
          {(posts.length > 0 || draft.need === "roommate") && (
            <section className="flex flex-col gap-4.5">
              <h2>Your room posts</h2>
              {posts.map((room) => (
                <MiniRoom key={room.id} room={room} note={room.filled ? "Filled, hidden from everyone" : "Visible to people searching"}>
                  <Button variant="link" size="text" onClick={() => fill.mutate({ id: room.id, filled: !room.filled })}>{room.filled ? "Show again" : "Mark as filled"}</Button>
                </MiniRoom>
              ))}
              {!posts.length && <Link href="/post" className={buttonVariants({ className: "self-start" })}>Post a room</Link>}
            </section>
          )}
          <section className="flex flex-col gap-4.5">
            <h2>Saved rooms</h2>
            {saved.map((room) => (
              <MiniRoom key={room.id} room={room} note={roomInfo(room)}>
                <Button variant="link" size="text" onClick={() => keep.mutate({ id: room.id, on: false })}>Remove</Button>
              </MiniRoom>
            ))}
            {!saved.length && <p className="text-muted-foreground">Tap the heart on a room to keep it here.</p>}
            <Link href="/rooms" className="self-start py-2 font-semibold">Find more rooms</Link>
          </section>
          <section className="flex flex-col gap-3.5">
            <h2>Account and privacy</h2>
            <div>
              <Setting title={`Section: ${user.section === "women" ? "Women" : "Men"}`} text="Chosen at sign-up and can’t be changed here" />
              <Setting title="Log out" text="You can log in again any time"><Button variant="link" size="text" onClick={logout}>Log out</Button></Setting>
              {blocked.map((person) => (
                <Setting key={person.id} title={`Blocked: ${person.name}`} text="Their rooms are hidden from you">
                  <Button variant="link" size="text" onClick={() => block.mutate({ person, on: false })}>Unblock</Button>
                </Setting>
              ))}
              <Setting title="Delete account" text="Removes your profile, posts, photos and chats">
                <ConfirmDelete
                  link="Delete" title="Delete your account?" confirm="Delete account" keep="Keep account"
                  text="This can’t be undone. The other person’s copy of each chat is removed too."
                  pending={remove.isPending} error={remove.error ? words(remove.error) : undefined} onConfirm={() => remove.mutate()}
                />
              </Setting>
            </div>
          </section>
        </div>
      </main>
      <Footer />
    </>
  );
}

function MiniRoom({ room, note, children }: { room: Room; note: string; children: React.ReactNode }) {
  return (
    <div className="mini">
      <Link href={`/rooms/${room.id}`}>
        <Photo src={room.photos[0]} alt="" />
        <span className="min-w-0">
          <strong className="block text-lg">{roomTitle(room)}</strong>
          <span className="block text-[15px] text-muted-foreground">{note}</span>
          <span><b>{rupees(share(room))}</b> a month each</span>
        </span>
      </Link>
      {children}
    </div>
  );
}

function Setting({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return (
    <div className="setting">
      <div className="wrap-anywhere">
        <strong>{title}</strong>
        <div className="text-[15px] text-muted-foreground">{text}</div>
      </div>
      {children}
    </div>
  );
}
