"use client";

import { cn } from "cn";
import { CalendarIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { isoDate } from "@/lib/rooms";

const toDate = (iso: string) => {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day);
};
const long = (iso: string) => toDate(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

/** Only shown while open, so "today" is always the day the person opened it. */
function Days({ value, onPick }: { value: string; onPick: (iso: string) => void }) {
  const today = new Date();
  const chosen = value ? toDate(value) : undefined;
  return (
    <Calendar
      mode="single" autoFocus selected={chosen} defaultMonth={chosen && chosen > today ? chosen : today}
      startMonth={today} disabled={{ before: today }}
      // Clicking the chosen day again keeps it.
      onSelect={(day) => onPick(day ? isoDate(day) : value)}
    />
  );
}

/** A date box that opens a calendar. Dates are text like 2027-01-05, and "" means no date. */
export function DatePicker({
  id, value, onChange, placeholder = "Choose a date", clearable = false, className, ref, onBlur, "aria-invalid": invalid,
}: {
  id: string;
  value: string;
  onChange: (iso: string) => void;
  placeholder?: string;
  clearable?: boolean;
  className?: string;
  ref?: React.Ref<HTMLButtonElement>;
  onBlur?: () => void;
  "aria-invalid"?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const pick = (iso: string) => {
    onChange(iso);
    setOpen(false);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        // The label is the button’s name, so the date itself is read out as its description.
        id={id} ref={ref} onBlur={onBlur} aria-invalid={invalid} aria-describedby={`${id}-value`}
        className={cn(
          "flex h-[52px] w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-input bg-sheet px-4 text-left text-base outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20",
          className,
        )}
      >
        <span id={`${id}-value`} className={cn("truncate", !value && "text-muted-foreground")}>{value ? long(value) : placeholder}</span>
        <CalendarIcon aria-hidden="true" className="size-4 flex-none text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto gap-1 rounded-xl p-3 shadow-xl">
        <Days value={value} onPick={pick} />
        {clearable && value && <Button variant="ghost" size="sm" className="min-h-11" onClick={() => pick("")}>Clear date</Button>}
      </PopoverContent>
    </Popover>
  );
}
