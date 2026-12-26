"use client";

import Link from "next/link";
import { useState } from "react";
import { ChipGroup } from "@/components/ChipGroup";
import { DatePicker } from "@/components/DatePicker";
import { Footer } from "@/components/MemberShell";
import { PlaceSearch } from "@/components/PlaceSearch";
import { RoomCard } from "@/components/RoomCard";
import { Button, buttonVariants } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { placeLabel } from "@/lib/places";
import { searchRooms } from "@/lib/rooms";
import { budgets, emptySearch, homes, KM, lifestyles, roomKinds } from "@/lib/search-url";
import { useMember, useRooms } from "@/lib/use-account";
import { useSearch } from "@/lib/use-search";

const amounts = [
  { value: null, label: "Any amount" },
  ...budgets.map((n) => ({ value: n, label: `Up to ₹${n.toLocaleString("en-IN")}` })),
];
/** Boxes inside the white search bar have no border of their own. The part in use turns grey instead. */
const plain = "h-10 w-full rounded-md border-transparent! bg-transparent px-0 ring-0!";

export function RoomsView() {
  const { user } = useMember();
  const { rooms, saved, blocked } = useRooms();
  const [search, change] = useSearch();
  // The distance while the slider is still being dragged.
  const [dragged, setDragged] = useState<number | null>(null);
  const [open, setOpen] = useState(false);

  // Their own place until they search for another one, or clear the box to see every room.
  const place = search.place === undefined ? user.place : search.place;
  const where = place ? `near ${placeLabel(place)}` : "in Delhi NCR";
  const filters = { ...search, place, km: dragged ?? search.km };
  const savedOnly = search.saved;
  const all = rooms.filter((r) => !blocked.some((b) => b.id === r.ownerId));
  const results = searchRooms(all, filters).filter(({ room }) => !savedOnly || saved.includes(room.id));
  const noneSaved = savedOnly && !saved.length;
  // "Clear filters" keeps the place, which has its own cross.
  const clear = () => change({ ...emptySearch, place: search.place });

  return (
    <>
      <section className="search" aria-label="Search">
        <div className="wrap">
          <h1>Rooms near your office, metro or area</h1>
          <div className="searchbar">
            <div>
              <Label htmlFor="near" className="text-sm text-muted-foreground">Office, metro station or area</Label>
              <PlaceSearch id="near" value={place} onPick={(next) => change({ place: next })} className={`${plain} [&_input]:px-0`} />
            </div>
            <div>
              <Label htmlFor="budget" className="text-sm text-muted-foreground">Monthly budget</Label>
              <Select items={amounts} value={filters.maxShare} onValueChange={(maxShare) => change({ maxShare })}>
                <SelectTrigger id="budget" className={`${plain} data-[size=default]:h-10`}><SelectValue /></SelectTrigger>
                <SelectContent alignItemWithTrigger={false} align="start">
                  {amounts.map((b) => <SelectItem key={b.label} value={b.value}>{b.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="move" className="text-sm text-muted-foreground">Move in by</Label>
              <DatePicker id="move" className={plain} value={filters.moveBy} placeholder="Any date" clearable onChange={(moveBy) => change({ moveBy })} />
            </div>
          </div>
        </div>
      </section>
      <div className="wrap explore">
        <aside className="flex min-w-0 flex-col gap-5" aria-label="Filters">
          <Button variant="outline" size="sm" className="w-full min-[761px]:hidden" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Hide filters" : "Show filters"}</Button>
          <div className="filters" data-open={open}>
            <div>
              <div className="font-medium">{place ? `Within ${filters.km} km` : "Distance"}</div>
              {place ? (
                <Slider
                  min={KM.min} max={KM.max} value={[filters.km]} thumbLabel="Distance in km"
                  onValueChange={(v) => setDragged(typeof v === "number" ? v : v[0])}
                  onValueCommitted={(v) => {
                    change({ km: typeof v === "number" ? v : v[0] });
                    setDragged(null);
                  }}
                />
              ) : <p className="text-sm text-muted-foreground">Choose a place above to filter by distance.</p>}
            </div>
            <ChipGroup small multiple label="Home" options={[...homes]} value={filters.kinds} onChange={(kinds) => change({ kinds })} />
            <ChipGroup small multiple label="Room" options={[...roomKinds]} value={filters.roomKinds} onChange={(next) => change({ roomKinds: next })} />
            <ChipGroup small multiple label="Lifestyle" options={lifestyles} value={filters.prefs} onChange={(prefs) => change({ prefs })} />
            <ChipGroup
              small multiple label="Show only"
              options={[["urgent", "Urgent"], ["saved", `Saved (${saved.length})`]]}
              value={[...(filters.urgent ? ["urgent" as const] : []), ...(savedOnly ? ["saved" as const] : [])]}
              onChange={(on) => change({ urgent: on.includes("urgent"), saved: on.includes("saved") })}
            />
            <Button variant="link" size="text" onClick={clear}>Clear filters</Button>
          </div>
        </aside>
        <main className="flex min-w-0 flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <h2 aria-live="polite">
              {results.length} {savedOnly ? "saved " : ""}{results.length === 1 ? "room" : "rooms"} {where}
            </h2>
            <span className="text-sm text-muted-foreground">{place ? "Nearest first" : "Newest first"}</span>
          </div>
          {all.every((r) => r.filled) ? (
            <Empty>
              <EmptyHeader>
                <EmptyTitle><h2>No rooms here yet</h2></EmptyTitle>
                <EmptyDescription>Nazdeek is new. If you have a room to share, be the first to post it.</EmptyDescription>
              </EmptyHeader>
              <EmptyContent><Link href="/post" className={buttonVariants()}>Post a room</Link></EmptyContent>
            </Empty>
          ) : results.length === 0 ? (
            <Empty>
              <EmptyHeader>
                <EmptyTitle><h2>{noneSaved ? "No saved rooms yet" : "No rooms match yet"}</h2></EmptyTitle>
                <EmptyDescription>{noneSaved ? "Tap the heart on a room to keep it here." : place ? "Try a larger distance or remove one filter." : "Try removing one filter."}</EmptyDescription>
              </EmptyHeader>
              <EmptyContent><Button onClick={clear}>Clear filters</Button></EmptyContent>
            </Empty>
          ) : (
            <div className="cards">
              {results.map(({ room, km }, i) => <RoomCard key={room.id} first={i < 3} room={room} km={km} place={place} saved={saved.includes(room.id)} />)}
            </div>
          )}
        </main>
      </div>
      <Footer />
    </>
  );
}
