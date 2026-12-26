"use client";

import { Controller, type FieldPathByValue, type FieldValues, type UseControllerProps } from "react-hook-form";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

type Props<T extends FieldValues, Out> = {
  control: UseControllerProps<T, FieldPathByValue<T, string>, Out>["control"];
  name: FieldPathByValue<T, string>;
  label: string;
  help?: string;
  /** Tidies what was typed, for example removing letters from an amount. */
  clean?: (typed: string) => string;
  /** Shows a taller box with this many lines. */
  rows?: number;
} & Pick<React.ComponentProps<"input">, "type" | "maxLength" | "inputMode" | "placeholder" | "autoCapitalize" | "spellCheck">;

/** A box with its label, help text and error, connected to React Hook Form. */
export function TextField<T extends FieldValues, Out>({ control, name, label, help, clean = (t) => t, rows, ...input }: Props<T, Out>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field: { onChange, ...field }, fieldState: { error } }) => {
        const shared = {
          ...field, id: name, autoComplete: "off", "aria-invalid": !!error,
          "aria-describedby": [help && `${name}-help`, error && `${name}-error`].filter(Boolean).join(" ") || undefined,
        };
        return (
          <Field data-invalid={!!error}>
            <FieldLabel htmlFor={name}>{label}</FieldLabel>
            {rows
              ? <Textarea {...shared} rows={rows} maxLength={input.maxLength} onChange={(e) => onChange(clean(e.target.value))} />
              : <Input {...shared} {...input} onChange={(e) => onChange(clean(e.target.value))} />}
            {error && <FieldError id={`${name}-error`}>{error.message}</FieldError>}
            {help && <FieldDescription id={`${name}-help`}>{help}</FieldDescription>}
          </Field>
        );
      }}
    />
  );
}
