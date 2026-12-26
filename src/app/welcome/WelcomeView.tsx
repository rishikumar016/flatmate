"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm, useWatch, type Control } from "react-hook-form";
import type { z } from "zod";
import { PlaceSearch } from "@/components/PlaceSearch";
import { TextField } from "@/components/TextField";
import { SubmitButton } from "@/components/SubmitButton";
import { Button } from "@/components/ui/button";
import { Field, FieldContent, FieldDescription, FieldError, FieldLabel, FieldTitle } from "@/components/ui/field";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { words } from "@/lib/api";
import { createUserMutation } from "@/lib/queries";
import { welcomeSchema } from "@/lib/schemas";
import { useFollowLogin } from "@/lib/session";
import { useRecheck } from "@/lib/use-recheck";

type Values = z.input<typeof welcomeSchema>;
type Ready = z.output<typeof welcomeSchema>;
const empty: Values = { section: null, need: null, place: null, username: "" };
/** What each step asks for. */
const steps = [["section"], ["need"], ["place", "username"]] as const;

const noSpaces = (typed: string) => typed.replace(/\s/g, "_");

function Choices({ control, name, label, options, onPick }: {
  control: Control<Values, unknown, Ready>;
  name: "section" | "need";
  label: string;
  options: { value: string; title: string; text?: string }[];
  onPick?: () => void;
}) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field: { onChange, value, ...field }, fieldState: { error } }) => (
        <div className="flex flex-col gap-4">
          <RadioGroup
            {...field} value={value} aria-label={label} aria-invalid={!!error}
            onValueChange={(next) => {
              onChange(next);
              onPick?.();
            }}
          >
            {options.map((o) => (
              <FieldLabel key={o.value} htmlFor={o.value}>
                <Field orientation="horizontal" className="has-[>[data-slot=field-content]]:items-center">
                  <FieldContent>
                    <FieldTitle>{o.title}</FieldTitle>
                    {o.text && <FieldDescription>{o.text}</FieldDescription>}
                  </FieldContent>
                  <RadioGroupItem value={o.value} id={o.value} />
                </Field>
              </FieldLabel>
            ))}
          </RadioGroup>
          <FieldError>{error?.message}</FieldError>
        </div>
      )}
    />
  );
}

export function WelcomeView({ me }: { me: string }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const form = useForm<Values, unknown, Ready>({ resolver: zodResolver(welcomeSchema), defaultValues: empty });
  const { control, handleSubmit, trigger, setValue } = form;
  useRecheck(form);
  useFollowLogin(me);
  const create = useMutation(createUserMutation(me));
  const forget = create.reset;
  const need = useWatch({ control, name: "need" });
  const sharing = need === "roommate";

  const save = handleSubmit((user) =>
    create.mutate({ ...user, tags: [] }, {
      // Someone with a room to share goes straight to posting it.
      onSuccess: () => router.replace(user.need === "roommate" ? "/post" : "/rooms"),
    }),
  );
  const saving = create.isPending || create.isSuccess;

  async function next(e: React.FormEvent) {
    e.preventDefault();
    if (step === steps.length - 1) return save(e);
    if (await trigger(steps[step])) setStep(step + 1);
  }

  return (
    <main>
      <div className="flex max-w-[560px] flex-col gap-6">
        <div className="flex items-center justify-between gap-4">
          <strong className="name">Nazdeek</strong>
          <span className="text-sm text-muted-foreground">Step {step + 1} of 3</span>
        </div>
        <Progress value={((step + 1) / 3) * 100} aria-label="Sign-up progress" />
      </div>
      <form onSubmit={next} onChange={() => create.error && forget()} noValidate className="flex max-w-[560px] flex-1 flex-col gap-7">
        {step === 0 && (
          <>
            <div className="flex flex-col gap-3">
              <h1>Are you a woman or a man?</h1>
              <p className="text-muted-foreground">Women see only women’s rooms. Men see only men’s rooms.</p>
            </div>
            <Choices control={control} name="section" label="Are you a woman or a man?" options={[{ value: "women", title: "Woman" }, { value: "men", title: "Man" }]} />
            <p className="text-sm text-muted-foreground">You can’t change this later, so please choose carefully.</p>
          </>
        )}
        {step === 1 && (
          <>
            <div className="flex flex-col gap-3">
              <h1>What do you need?</h1>
              <p className="text-muted-foreground">You can switch between these any time.</p>
            </div>
            <Choices
              control={control} name="need" label="What do you need?"
              options={[
                { value: "room", title: "I need a room", text: "Near my office or metro station" },
                { value: "roommate", title: "I need a roommate", text: "To share my room or flat and split the bills" },
              ]}
              // The next step asks a different question for each, so an earlier answer no longer fits.
              onPick={() => setValue("place", null)}
            />
          </>
        )}
        {step === 2 && (
          <>
            <h1>{sharing ? "Where is your room?" : "Where do you travel every day?"}</h1>
            <Controller
              control={control}
              name="place"
              render={({ field, fieldState: { error } }) => (
                <Field data-invalid={!!error}>
                  <FieldLabel htmlFor="place">{sharing ? "Area or sector" : "Office, metro station or area"}</FieldLabel>
                  <PlaceSearch id="place" inputRef={field.ref} value={field.value} onPick={field.onChange} areasOnly={sharing} invalid={!!error} />
                  <FieldError>{error?.message}</FieldError>
                </Field>
              )}
            />
            <TextField
              control={control} name="username" label="Choose a username" maxLength={24} autoCapitalize="none" spellCheck={false} clean={noSpaces}
              help="People see only this name. Nazdeek never shows your phone number or full address."
            />
          </>
        )}
        {create.error && <FieldError>{words(create.error)}</FieldError>}
        <div className="mt-auto flex items-center justify-between gap-3">
          {step > 0 ? <Button variant="outline" size="sm" onClick={() => { setStep(step - 1); forget(); }}>Back</Button> : <span />}
          <SubmitButton disabled={saving}>{saving ? "Saving…" : step < 2 ? "Continue" : sharing ? "Post my room" : "Show rooms near me"}</SubmitButton>
        </div>
      </form>
    </main>
  );
}
