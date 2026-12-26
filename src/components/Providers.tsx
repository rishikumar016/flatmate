"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import { newClient } from "@/lib/queries";

export function Providers({ children }: { children: React.ReactNode }) {
  // The id keeps the same message from showing twice.
  const [client] = useState(() => newClient((message) => void toast.error(message, { id: message })));
  return (
    <QueryClientProvider client={client}>
      {children}
      <Toaster position="top-center" closeButton />
    </QueryClientProvider>
  );
}
