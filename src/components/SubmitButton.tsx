"use client";

import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";

const never = () => () => {};

/** Sends a form. Until the page's code has loaded, a tap does nothing: the browser would reload the page and lose what was typed. */
export function SubmitButton(props: React.ComponentProps<typeof Button>) {
  const ready = useSyncExternalStore(never, () => true, () => false);
  return <Button {...props} type={ready ? "submit" : "button"} />;
}
