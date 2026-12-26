"use client";

import { useMutation } from "@tanstack/react-query";
import { HeartIcon } from "lucide-react";
import Link from "next/link";
import { Photo } from "@/components/Photo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { areaLabel, placeLabel, samePlace, type Place } from "@/lib/places";
import { saveRoomMutation } from "@/lib/queries";
import { freeText, isoDate, nearestMetro, rupees, share } from "@/lib/rooms";
import type { Room } from "@/lib/types";
import { useMember } from "@/lib/use-account";

export const roomTitle = (r: Pick<Room, "roomKind" | "area">) => `${r.roomKind} room, ${areaLabel(r.area)}`;
export const roomInfo = (r: Pick<Room, "kind" | "people" | "freeFrom">) =>
  `${r.kind} for ${r.people}, ${freeText(r.freeFrom, isoDate(new Date()))}`;

export function RoomCard({ room, km, place, saved }: { room: Room; km: number | null; place: Place | null; saved: boolean }) {
  const { me } = useMember();
  const save = useMutation(saveRoomMutation(me));
  const metro = nearestMetro(room.area);
  const mine = room.ownerId === me;
  return (
    <article className="card">
      <Link href={`/rooms/${room.id}`}>
        <Photo src={room.photos[0]} alt="" className="photo" />
        <strong className="text-lg">{roomTitle(room)}</strong>
        {place && <span className="text-base font-semibold">About {km} km from {placeLabel(place)}</span>}
        {!(place && samePlace(metro.metro, place)) && <span className="metro text-[15px] text-muted-foreground">{placeLabel(metro.metro)}, {metro.km} km</span>}
        <span className="text-[15px] text-muted-foreground">{roomInfo(room)}</span>
        <span className="text-[15px] text-muted-foreground">{room.prefs.length ? room.prefs.join(", ") : "Open to anyone"}</span>
        <span className="mt-1 text-base"><b className="text-xl">{rupees(share(room))}</b> a month, bills included</span>
      </Link>
      {(mine || room.urgent) && <Badge variant="urgent" className="absolute top-3.5 left-3.5">{mine ? "Your post" : "Urgent"}</Badge>}
      {!mine && (
        <Button
          variant="ghost" size="icon" className="absolute top-2.5 right-2.5 bg-background hover:bg-background"
          aria-pressed={saved} aria-label={`Save ${roomTitle(room)} by ${room.owner}`}
          onClick={() => save.mutate({ id: room.id, on: !saved })}
        >
          <HeartIcon className="size-5.5 text-primary" fill={saved ? "currentColor" : "none"} />
        </Button>
      )}
    </article>
  );
}
