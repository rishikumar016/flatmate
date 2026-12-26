"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Controller, useForm } from "react-hook-form";
import { GoogleMark } from "@/components/GoogleMark";
import { SubmitButton } from "@/components/SubmitButton";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { login, words } from "@/lib/api";
import { loginSchema } from "@/lib/schemas";

/** The form's own message, or why the last login didn't finish. */
function Problem({ message }: { message?: string }) {
  const returned = useSearchParams();
  // The technical reason helps while setting up, but means nothing to visitors.
  const reason = process.env.NODE_ENV === "development" ? returned.get("error_description") : null;
  return <FieldError>{message || (returned.has("error") && `Login didn’t finish. Please try again.${reason ? ` Reason: ${reason}` : ""}`)}</FieldError>;
}

/** Logged-in people never see this page: proxy.ts sends them on. */
export function LoginView() {
  const { control, handleSubmit, formState } = useForm({ resolver: zodResolver(loginSchema), defaultValues: { agree: false } });
  const { mutate, isPending, error } = useMutation({ mutationFn: login, meta: { quiet: true } });

  return (
    <div className="split">
      <div className="tiles">
        {["room1", "room5", "living", "room6", "room3", "kitchen"].map((name) => (
          <Image key={name} unoptimized loading="eager" src={`/art/${name}.svg`} alt="" width={800} height={600} />
        ))}
      </div>
      <main className="login">
        <strong className="name">Nazdeek</strong>
        <div className="my-auto flex max-w-[480px] flex-col gap-6">
          <h1>Find a room or a roommate near your office</h1>
          <p>For Delhi NCR. Free to use, with separate sections for women and men.</p>
          <form className="flex flex-col gap-3" noValidate onSubmit={handleSubmit(() => mutate())}>
            <Controller
              control={control}
              name="agree"
              render={({ field: { value, onChange, ...field }, fieldState }) => (
                <Field orientation="horizontal" className="items-start gap-3 py-2">
                  <Checkbox
                    id="agree" {...field} checked={value} onCheckedChange={onChange} aria-invalid={fieldState.invalid}
                    className="mt-0.5 border-field-ink bg-field-ink data-checked:border-field-ink data-checked:bg-field-ink data-checked:text-field"
                  />
                  <FieldLabel htmlFor="agree" className="cursor-pointer font-normal">I am 18 or older, and I agree to the terms and privacy policy.</FieldLabel>
                </Field>
              )}
            />
            <SubmitButton variant="outline" disabled={isPending} className="border-transparent text-foreground">
              <GoogleMark />
              {isPending ? "Opening Google…" : "Continue with Google"}
            </SubmitButton>
            <Suspense><Problem message={formState.errors.agree?.message ?? (error ? words(error) : "")} /></Suspense>
          </form>
        </div>
        <p className="max-w-[480px] text-sm">Other people never see your Google name, photo or email. You’ll choose a username next.</p>
      </main>
    </div>
  );
}
