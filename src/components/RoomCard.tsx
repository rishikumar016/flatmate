"use client";

import { useMutation } from "@tanstack/react-query";
import { HeartIcon, TrainFrontIcon } from "lucide-react";
import Link from "next/link";
import { Photo } from "@/components/Photo";
import { Button } from "@/components/ui/button";
import { areaLabel, placeLabel, type Place } from "@/lib/places";
import { saveRoomMutation } from "@/lib/queries";
import { dayInDelhi, freeText, nearestMetro, rupees, share } from "@/lib/rooms";
import type { Room } from "@/lib/types";
import { useMember } from "@/lib/use-account";

export const roomTitle = (r: Pick<Room, "roomKind" | "area">) => `${r.roomKind} room, ${areaLabel(r.area)}`;
export const roomInfo = (r: Pick<Room, "kind" | "people" | "freeFrom">) =>
  `${r.kind} for ${r.people}, ${freeText(r.freeFrom, dayInDelhi())}`;

/** What a room looks like in a list. The preview while posting shows the same. */
export function RoomFacts({ room }: { room: Pick<Room, "kind" | "people" | "freeFrom" | "prefs" | "rent" | "bills"> & { area: Room["area"] | null } }) {
  const near = room.area && nearestMetro(room.area);
  return (
    <>
      <span><b className="text-xl">{rupees(share(room))}</b> a month, bills included</span>
      <small>{roomInfo(room)}</small>
      <small>{room.prefs.length ? room.prefs.join(", ") : "Open to anyone"}</small>
      {near && <small className="metro"><TrainFrontIcon aria-hidden="true" /><span>{near.km} km to {placeLabel(near.metro)}</span></small>}
    </>
  );
}

export function RoomCard({ room, km, place, saved, first }: { room: Room; km: number | null; place: Place | null; saved: boolean; first: boolean }) {
  const { me } = useMember();
  const save = useMutation(saveRoomMutation(me));
  const mine = room.ownerId === me;
  return (
    <article className="card">
      <div className="card-photo">
        <Photo src={room.photos[0]} alt="" first={first} />
        {(mine || room.urgent) && <span className="tag top">{mine ? "Your post" : "Urgent"}</span>}
        {place && <span className="tag low">About {km} km away<span className="sr-only"> from {placeLabel(place)}</span></span>}
      </div>
      <Link href={`/rooms/${room.id}`} className="font-medium">{roomTitle(room)}</Link>
      <RoomFacts room={room} />
      {!mine && (
        <Button
          variant="ghost" size="icon" className="absolute top-2 right-2 bg-background hover:bg-background"
          aria-pressed={saved} aria-label={`Save ${roomTitle(room)} by ${room.owner}`}
          onClick={() => save.mutate({ id: room.id, on: !saved })}
        >
          <HeartIcon className="size-5.5 text-mark" fill={saved ? "currentColor" : "none"} />
        </Button>
      )}
    </article>
  );
}
