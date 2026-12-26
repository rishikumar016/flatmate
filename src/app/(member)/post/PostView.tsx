"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { TrainFrontIcon, XIcon } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Controller, useForm, useWatch, type FieldErrors } from "react-hook-form";
import type { z } from "zod";
import { ChipGroup } from "@/components/ChipGroup";
import { DatePicker } from "@/components/DatePicker";
import { Photo } from "@/components/Photo";
import { PlaceSearch } from "@/components/PlaceSearch";
import { RoomFacts, roomTitle } from "@/components/RoomCard";
import { TextField } from "@/components/TextField";
import { SubmitButton } from "@/components/SubmitButton";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { words } from "@/lib/api";
import { shrinkPhoto } from "@/lib/photo";
import { placeLabel, type Area } from "@/lib/places";
import { savePostMutation } from "@/lib/queries";
import { homeTotal, nearestMetro, rupees } from "@/lib/rooms";
import { MAX_PHOTOS, newPost, postFromRoom, postSchema, toPost, type PostValues } from "@/lib/schemas";
import type { Room } from "@/lib/types";
import { useMember, useRooms } from "@/lib/use-account";
import { useRecheck } from "@/lib/use-recheck";

/** Each step and the answers it checks. */
const steps: { name: string; fields: (keyof PostValues)[] }[] = [
  { name: "Place", fields: ["area"] },
  { name: "Room", fields: ["kind", "roomKind", "people"] },
  { name: "Cost", fields: ["rent", "electricity", "help", "wifi", "other", "deposit"] },
  { name: "Photos", fields: ["photos", "freeFrom", "urgent"] },
  { name: "Roommate", fields: ["prefs", "about"] },
];
const costs = [
  ["rent", "Rent (₹)"], ["electricity", "Electricity (₹)"], ["help", "Maid or cook (₹)"],
  ["wifi", "Wi-Fi (₹)"], ["other", "Water and other bills (₹)"], ["deposit", "Deposit for one person (₹)"],
] as const;
const wishes = ["Vegetarian", "No smoking", "No alcohol", "No pets", "Early sleeper", "Works in an office", "Student"];

const digits = (typed: string) => typed.replace(/\D/g, "").slice(0, 7);

export function PostView() {
  const params = useSearchParams();
  const { me, user } = useMember();
  const { rooms } = useRooms();
  const [round, setRound] = useState(0);
  const existing = rooms.find((r) => r.id === params.get("edit") && r.ownerId === me);
  // Someone who joined to share a room already told us its area.
  const area = user.need === "roommate" && user.place.kind === "area" ? user.place : null;
  // A new key starts a fresh form: after posting, or when editing a different post.
  return <PostForm key={`${existing?.id ?? "new"}-${round}`} existing={existing} area={area} onDone={() => setRound(round + 1)} />;
}

function PostForm({ existing, area, onDone }: { existing?: Room; area: Area | null; onDone: () => void }) {
  const router = useRouter();
  const { me } = useMember();
  const [step, setStep] = useState(0);
  const [adding, setAdding] = useState(false);
  const form = useForm<PostValues, unknown, z.output<typeof postSchema>>({
    resolver: zodResolver(postSchema),
    defaultValues: existing ? postFromRoom(existing) : newPost(area),
  });
  const { control, handleSubmit, trigger, getValues, setValue, setError, clearErrors } = form;
  useRecheck(form);
  const save = useMutation(savePostMutation(me));

  const send = handleSubmit(
    (values) => save.mutate({ post: toPost(values), old: existing }, {
      onSuccess: (room) => {
        router.push(`/rooms/${room.id}`);
        onDone();
      },
    }),
    // Someone skipped ahead: go back to the first step with something missing.
    (errors: FieldErrors<PostValues>) => setStep(steps.findIndex((s) => s.fields.some((f) => errors[f]))),
  );

  async function next(e: React.FormEvent) {
    e.preventDefault();
    if (step === steps.length - 1) return send(e);
    if (await trigger(steps[step].fields, { shouldFocus: true })) setStep(step + 1);
  }

  async function addPhotos(files: FileList | null) {
    const chosen = [...(files ?? [])].slice(0, MAX_PHOTOS - getValues("photos").length);
    if (!chosen.length) return;
    setAdding(true);
    clearErrors("photos");
    const results = await Promise.allSettled(chosen.map((f) => shrinkPhoto(f)));
    const added = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
    setValue("photos", [...getValues("photos"), ...added].slice(0, MAX_PHOTOS));
    if (added.length < chosen.length) setError("photos", { message: "One of those files isn’t a photo we can open. Try a JPG or PNG." });
    setAdding(false);
  }

  const busy = save.isPending || adding;
  return (
    <div className="post">
      <main>
        <form onSubmit={next} noValidate>
          <nav className="steps" aria-label="Steps">
            {steps.map(({ name }, i) => (
              <Button
                key={name} variant="ghost" size="text" aria-current={i === step ? "step" : undefined} onClick={() => setStep(i)}
                className="rounded-none border-x-0 border-y-3 font-medium text-muted-foreground hover:bg-transparent aria-[current]:border-b-mark aria-[current]:text-foreground"
              >
                {name}
              </Button>
            ))}
          </nav>
          {step === 0 && (
            <div className="flex flex-col gap-6">
              <h1>Where is your room?</h1>
              <Controller
                control={control}
                name="area"
                render={({ field, fieldState: { error } }) => (
                  <Field data-invalid={!!error}>
                    <FieldLabel htmlFor="area">Area or sector</FieldLabel>
                    <PlaceSearch
                      id="area" inputRef={field.ref} value={field.value} areasOnly invalid={!!error}
                      onPick={(p) => field.onChange(p && { name: p.name, city: p.city, lat: p.lat, lng: p.lng })}
                    />
                    <FieldError>{error?.message}</FieldError>
                    {field.value && <NearestMetro area={field.value} />}
                  </Field>
                )}
              />
              <p className="note">We work out the distances from your area. Don’t add your house number, we never ask for it.</p>
            </div>
          )}
          {step === 1 && (
            <div className="flex flex-col gap-6">
              <h1>What are you sharing?</h1>
              <Controller control={control} name="kind" render={({ field }) => <ChipGroup label="Home" options={["Flat", "PG"]} value={[field.value]} onChange={([v]) => field.onChange(v)} />} />
              <Controller control={control} name="roomKind" render={({ field }) => <ChipGroup label="Room" options={[["Private", "Private room"], ["Shared", "Shared room"]]} value={[field.value]} onChange={([v]) => field.onChange(v)} />} />
              <Controller control={control} name="people" render={({ field }) => <ChipGroup label="People sharing the cost, including the new roommate" options={["2", "3", "4", "5", "6"]} value={[String(field.value)]} onChange={([v]) => field.onChange(Number(v))} />} />
            </div>
          )}
          {step === 2 && (
            <div className="flex flex-col gap-6">
              <h1>How will you split the cost?</h1>
              <p className="text-muted-foreground">Enter the full monthly amount for the home. We work out each person’s share.</p>
              <div className="two">
                {costs.map(([name, label]) => <TextField key={name} control={control} name={name} label={label} inputMode="numeric" placeholder="0" clean={digits} />)}
              </div>
            </div>
          )}
          {step === 3 && (
            <div className="flex flex-col gap-6">
              <h1>Add photos and a date</h1>
              <Controller
                control={control}
                name="photos"
                render={({ field: { value: photos, onChange }, fieldState: { error } }) => (
                  <div className="flex flex-col gap-3">
                    {photos.length > 0 && (
                      <div className="thumbs">
                        {photos.map((src, i) => (
                          <div key={src.slice(-40) + i}>
                            <Photo src={src} alt={`Photo ${i + 1}`} />
                            <Button variant="ghost" size="icon" className="absolute top-0 right-0 items-start justify-end p-1 hover:bg-transparent" aria-label={`Remove photo ${i + 1}`} onClick={() => onChange(photos.filter((_, n) => n !== i))}>
                              <XIcon className="size-6.5 rounded-full bg-foreground p-1 text-background" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                    {photos.length < MAX_PHOTOS && (
                      <label className="drop">
                        <strong>{adding ? "Adding photos…" : "Choose photos"}</strong>
                        <span className="text-sm text-muted-foreground">Up to {MAX_PHOTOS}. The first one is the cover.</span>
                        <input id="photos" className="sr-only" type="file" accept="image/*" multiple disabled={busy} onChange={(e) => { void addPhotos(e.target.files); e.target.value = ""; }} />
                      </label>
                    )}
                    <FieldError>{error?.message}</FieldError>
                    <p className="text-sm text-muted-foreground">Avoid photos that show your gate, building name or house number.</p>
                  </div>
                )}
              />
              <Controller
                control={control}
                name="freeFrom"
                render={({ field, fieldState: { error } }) => (
                  <Field data-invalid={!!error}>
                    <FieldLabel htmlFor="freeFrom">Free from</FieldLabel>
                    <DatePicker {...field} id="freeFrom" aria-invalid={!!error} />
                    <FieldError>{error?.message}</FieldError>
                  </Field>
                )}
              />
              <Controller control={control} name="urgent" render={({ field }) => <ChipGroup label="How soon do you need someone?" options={["Urgent", "No rush"]} value={[field.value ? "Urgent" : "No rush"]} onChange={([v]) => field.onChange(v === "Urgent")} />} />
            </div>
          )}
          {step === 4 && (
            <div className="flex flex-col gap-6">
              <h1>Who would fit well?</h1>
              <Controller control={control} name="prefs" render={({ field }) => <ChipGroup multiple label="Choose what matters to you (optional)" options={wishes} value={field.value} onChange={field.onChange} />} />
              <TextField control={control} name="about" label="About the room (optional)" rows={4} maxLength={600} help="Everyone in your section can read this, so leave out your address and phone number." />
            </div>
          )}
          {save.error && <FieldError>{words(save.error)}</FieldError>}
          <div className="mt-auto flex items-center justify-between gap-3">
            {step > 0 ? <Button variant="outline" size="sm" onClick={() => setStep(step - 1)}>Back</Button> : <span />}
            <SubmitButton disabled={busy}>{busy ? "Please wait…" : step < steps.length - 1 ? "Continue" : existing ? "Save changes" : "Post my room"}</SubmitButton>
          </div>
        </form>
      </main>
      <Preview control={control} />
    </div>
  );
}

function NearestMetro({ area }: { area: Area }) {
  const { metro, km } = nearestMetro(area);
  return <p className="metro"><TrainFrontIcon aria-hidden="true" />Nearest: {placeLabel(metro)}, about {km} km</p>;
}

type PostControl = NonNullable<React.ComponentProps<typeof TextField<PostValues, z.output<typeof postSchema>>>["control"]>;

function Preview({ control }: { control: PostControl }) {
  const d = useWatch({ control, compute: (values: PostValues) => values });
  const cost = { rent: Number(d.rent), bills: { electricity: Number(d.electricity), help: Number(d.help), wifi: Number(d.wifi), other: Number(d.other) }, people: d.people };
  return (
    <aside className="preview" aria-label="Preview of your post">
      <h2>How others will see it</h2>
      <div className="card sheet wrap-anywhere">
        <div className="card-photo">
          <Photo src={d.photos[0]} alt="Cover photo" />
          {d.urgent && <span className="tag top">Urgent</span>}
        </div>
        <strong>{d.area ? roomTitle({ roomKind: d.roomKind, area: d.area }) : `${d.roomKind} room`}</strong>
        <RoomFacts room={{ ...cost, kind: d.kind, freeFrom: d.freeFrom, prefs: d.prefs, area: d.area }} />
      </div>
      <p>{rupees(homeTotal(cost))} a month for the home, split by {d.people}</p>
    </aside>
  );
}
