"use client";

import { useQueryErrorResetBoundary } from "@tanstack/react-query";
import { Failed } from "@/components/Failed";
import { words } from "@/lib/api";

/** Shown when a page's first load fails. After that, the last answer stays on screen instead. */
export default function PageError({ error, retry }: { error: Error; retry: () => void }) {
  const { reset } = useQueryErrorResetBoundary();
  return (
    <Failed
      title="We couldn’t load this page"
      message={words(error)}
      retry={() => {
        reset();
        retry();
      }}
    />
  );
}
