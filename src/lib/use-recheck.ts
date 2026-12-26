"use client";

import { useEffect } from "react";
import type { FieldValues, UseFormReturn } from "react-hook-form";

/**
 * Checks a box again on every change once it shows an error, so the error leaves as soon as it's fixed.
 * React Hook Form does this only after the whole form was sent, but our longer forms are checked step by step.
 */
export function useRecheck<T extends FieldValues, Out>({ subscribe, getFieldState, trigger }: Pick<UseFormReturn<T, unknown, Out>, "subscribe" | "getFieldState" | "trigger">) {
  useEffect(
    () =>
      subscribe({
        formState: { values: true },
        callback: ({ name }) => {
          const field = name as Parameters<typeof getFieldState>[0] | undefined;
          if (field && getFieldState(field).invalid) void trigger(field);
        },
      }),
    [subscribe, getFieldState, trigger],
  );
}
