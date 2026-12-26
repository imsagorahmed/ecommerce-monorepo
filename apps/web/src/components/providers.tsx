"use client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Toaster, toast } from "sonner";
import { ApiError, mayHaveSession, refreshSession, setSessionEndHandler } from "@/lib/api";
import { becomeGuest, startSession, useSession } from "@/stores/session";

const channel = typeof window !== "undefined" && "BroadcastChannel" in window ? new BroadcastChannel("session") : null;
/** Tells other tabs to sign out too. */
export const announceSignOut = () => channel?.postMessage("signed-out");

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Wrong input won't get better by asking again; a waking server will.
            retry: (n, e) => n < 3 && !(e instanceof ApiError && e.status >= 400 && e.status < 500),
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  useEffect(() => {
    // Never show one person's data to the next person on the same browser.
    const forget = () => client.removeQueries({ predicate: (q) => q.queryKey[0] !== "public" });
    const unsubscribe = useSession.subscribe((now, before) => {
      if (before.status === "user" && now.user?.id !== before.user?.id) forget();
    });
    setSessionEndHandler((reason) => {
      const wasSignedIn = useSession.getState().status === "user";
      becomeGuest();
      if (reason === "TOKEN_REUSED") toast.error("We signed you out everywhere to protect your account. Sign in again.", { duration: 12_000 });
      else if (wasSignedIn) toast("Your session has ended. Sign in again to continue.");
    });
    if (channel)
      channel.onmessage = () => {
        if (useSession.getState().status === "user") becomeGuest();
      };

    if (!mayHaveSession()) becomeGuest();
    else
      refreshSession()
        .then((s) => (s ? startSession(s) : becomeGuest()))
        .catch(becomeGuest);
    return unsubscribe;
  }, [client]);

  return (
    <QueryClientProvider client={client}>
      {children}
      <Toaster position="bottom-center" toastOptions={{ style: { borderRadius: 3, fontFamily: "var(--font-sans)", fontSize: "1rem", border: "2px solid #1b2350", color: "#1b2350", boxShadow: "none" } }} />
    </QueryClientProvider>
  );
}
