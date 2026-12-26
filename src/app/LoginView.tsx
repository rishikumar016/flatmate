"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { GoogleMark } from "@/components/GoogleMark";
import { Failed } from "@/components/MemberShell";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { login, words } from "@/lib/api";
import { loginSchema } from "@/lib/schemas";
import { useAccount } from "@/lib/use-account";

export function LoginView() {
  const account = useAccount();
  const router = useRouter();
  const { control, handleSubmit, reset, formState } = useForm({ resolver: zodResolver(loginSchema), defaultValues: { agree: false } });
  const { mutate, reset: forget, isPending, error } = useMutation({ mutationFn: login, meta: { quiet: true } });
  const next = account.status === "member" ? "/rooms" : account.status === "new" ? "/welcome" : null;

  useEffect(() => {
    if (next) router.replace(next);
  }, [next, router]);

  // Next.js keeps this page in memory after leaving it, so clear the consent box for the next person.
  useEffect(
    () => () => {
      reset();
      forget();
    },
    [reset, forget],
  );

  if (account.status === "failed") return <Failed title="We couldn’t load your account" error={account.error} retry={account.retry} />;
  const problem = formState.errors.agree?.message ?? (error ? words(error) : account.status === "out" ? account.problem : "");

  return (
    <div className="split">
      <div className="tiles">
        {["room1", "room5", "living", "room6", "room3", "kitchen"].map((name) => (
          <Image key={name} unoptimized loading="eager" src={`/art/${name}.svg`} alt="" width={800} height={600} />
        ))}
      </div>
      <main className="login">
        <div className="text-2xl font-extrabold">Nazdeek</div>
        <div className="my-auto flex max-w-[480px] flex-col gap-6.5">
          <h1>Find a room or a roommate near your office</h1>
          <p className="text-lg">For Delhi NCR. Free to use, with separate sections for women and men.</p>
          <form className="flex flex-col gap-3.5" noValidate onSubmit={handleSubmit(() => mutate())}>
            <Controller
              control={control}
              name="agree"
              render={({ field: { value, onChange, ...field }, fieldState }) => (
                <Field orientation="horizontal" className="items-start gap-3 py-2">
                  <Checkbox
                    id="agree" {...field} checked={value} onCheckedChange={onChange} aria-invalid={fieldState.invalid}
                    className="mt-0.5 border-white bg-white text-foreground data-checked:border-sun data-checked:bg-sun data-checked:text-foreground"
                  />
                  <FieldLabel htmlFor="agree" className="cursor-pointer text-base font-normal">I am 18 or older, and I agree to the terms and privacy policy.</FieldLabel>
                </Field>
              )}
            />
            <Button type="submit" variant="secondary" disabled={isPending} className="min-h-[58px] bg-white text-lg text-foreground hover:bg-secondary">
              <GoogleMark />
              {isPending ? "Opening Google…" : "Continue with Google"}
            </Button>
            <FieldError className="text-[#ffd766]">{problem}</FieldError>
          </form>
        </div>
        <p className="max-w-[480px] text-base">Other people never see your Google name, photo or email. You’ll choose a username next.</p>
      </main>
    </div>
  );
}
