"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { cn } from "cn";
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from "@/components/ui/combobox";
import { areaLabel, placeLabel, samePlace, type Area, type Place } from "@/lib/places";
import { placesQuery } from "@/lib/queries";

const kinds = { metro: "Metro", area: "Area", work: "Work, college or hospital" } as const;
/** An area on a post has no kind. */
type Chosen = Area & { kind?: Place["kind"] };

function useSettled(value: string, wait: number) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), wait);
    return () => clearTimeout(timer);
  }, [value, wait]);
  return settled;
}

/** A search box that suggests places while the person types. Only a place from the list can be chosen. */
export function PlaceSearch({
  id, value, onPick, areasOnly = false, invalid = false, className, inputRef,
}: {
  id: string;
  value: Chosen | null;
  /** null when the person emptied the box. */
  onPick: (place: Place | null) => void;
  areasOnly?: boolean;
  invalid?: boolean;
  className?: string;
  inputRef?: React.Ref<HTMLInputElement>;
}) {
  // null: not searching, so the chosen place is shown.
  const [typed, setTyped] = useState<string | null>(null);
  const text = (typed ?? "").trim();
  const settled = useSettled(text, 150);
  const { data, isError, isFetching } = useQuery(placesQuery(settled, areasOnly));

  const label = (p: Chosen) => (p.kind === "metro" ? placeLabel({ name: p.name, kind: "metro" }) : areaLabel(p));
  const items: Chosen[] = text.length >= 2 && settled.length >= 2 ? (data ?? []) : [];
  const waiting = isFetching || text !== settled;
  const message =
    text.length < 2 ? "Type 2 letters or more."
    : waiting ? "Searching…"
    : isError ? "Search didn’t work. Check your internet and type again."
    : areasOnly ? "No area found. Try a nearby area or sector."
    : "Nothing found. Try the area or the nearest metro station.";

  return (
    <Combobox<Chosen>
      items={items}
      // The server already picked the matches.
      filter={null}
      autoHighlight
      openOnInputClick={false}
      value={value}
      inputValue={typed ?? (value ? label(value) : "")}
      open={typed !== null}
      itemToStringLabel={label}
      isItemEqualToValue={samePlace}
      onInputValueChange={(next, { reason }) => {
        if (reason === "input-change") setTyped(next);
      }}
      onValueChange={(next, { reason }) => {
        if (next === null) {
          // Emptied by hand or with the cross. Escape only closes the list.
          if (reason === "clear-press") setTyped(null);
          if (reason === "clear-press" || reason === "input-clear") onPick(null);
          return;
        }
        if (!next.kind) return;
        setTyped(null);
        onPick({ ...next, kind: next.kind });
      }}
      onOpenChange={(open) => {
        if (!open) setTyped(null);
      }}
    >
      <ComboboxInput
        id={id} ref={inputRef} className={cn("w-full", className)} showTrigger={false} showClear maxLength={80} autoComplete="off" spellCheck={false}
        placeholder={areasOnly ? "Type your area or sector" : "Type an area, office or metro station"}
        aria-invalid={invalid}
        onFocus={(e) => e.target.select()}
        onKeyDown={(e) => {
          // Enter must not send the form while someone is still choosing a place.
          if (e.key === "Enter" && typed !== null) e.preventDefault();
        }}
        onBlur={() => setTyped(null)}
      />
      <ComboboxContent>
        <ComboboxEmpty>{message}</ComboboxEmpty>
        <ComboboxList>
          {(p: Place) => (
            <ComboboxItem key={`${p.kind}-${p.name}-${p.city}`} value={p}>
              <span className="flex min-w-0 flex-col leading-snug">
                <strong className="font-semibold">{placeLabel(p)}</strong>
                <span className="text-[15px] text-muted-foreground">{areasOnly ? p.city : `${kinds[p.kind]}, ${p.city}`}</span>
              </span>
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
