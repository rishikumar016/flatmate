"use client";

import { useId } from "react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

/** A labelled row of options. Someone picks one of them, or any number with `multiple`. */
export function ChipGroup<T extends string>({
  label, options, value, onChange, multiple = false, small = false,
}: {
  label: string;
  options: readonly (T | readonly [T, string])[];
  value: readonly T[];
  onChange: (value: T[]) => void;
  multiple?: boolean;
  small?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <div id={id} className="font-semibold">{label}</div>
      <ToggleGroup
        aria-labelledby={id} variant="outline" size={small ? "sm" : "default"} className="w-full flex-wrap"
        multiple={multiple} value={value}
        // With one choice, tapping the chosen chip again must not leave nothing chosen.
        onValueChange={(next) => (multiple || next.length ? onChange(next as T[]) : undefined)}
      >
        {options.map((option) => {
          const [name, text] = typeof option === "string" ? [option, option] : option;
          return <ToggleGroupItem key={name} value={name}>{text}</ToggleGroupItem>;
        })}
      </ToggleGroup>
    </div>
  );
}
