"use client";

import { useSearchParams } from "next/navigation";
import { startTransition, useOptimistic } from "react";
import { readSearch, writeSearch, type Search } from "./search-url.ts";

/** The room search from the page address, and a way to change part of it. */
export function useSearch() {
  const params = useSearchParams();
  // Next.js updates the address a moment later, so the new choice shows at once and the address takes over after.
  const [search, show] = useOptimistic(readSearch(params));
  function change(part: Partial<Search>) {
    // The address itself is always up to date, even between two quick changes.
    const next = { ...readSearch(new URLSearchParams(window.location.search)), ...part };
    const query = writeSearch(next);
    startTransition(() => {
      show(next);
      window.history.replaceState(null, "", query ? `?${query}` : window.location.pathname);
    });
  }
  return [search, change] as const;
}
