import type { SessionDto, UserDto } from "@repo/shared";
import { create } from "zustand";
import { api, setAccessToken } from "@/lib/api";
import { useGuestCart } from "./guest-cart";

interface SessionState {
  /** "loading" until the first silent refresh has answered. */
  status: "loading" | "guest" | "user";
  user: UserDto | null;
}
export const useSession = create<SessionState>()(() => ({ status: "loading", user: null }));

export function becomeGuest() {
  setAccessToken(null);
  useSession.setState({ status: "guest", user: null });
}
/** Starts a session. The guest cart is merged first, so the saved cart is complete the first time it's shown. */
export async function startSession(session: SessionDto) {
  setAccessToken(session.accessToken);
  const { items, clear } = useGuestCart.getState();
  if (items.length) {
    try {
      await api.post("/cart/merge", { items });
      clear();
    } catch {
      // Kept in the browser; the next page load tries again.
    }
  }
  useSession.setState({ status: "user", user: session.user });
}
export const isStaff = (u: UserDto | null) => u?.role === "ADMIN" || u?.role === "SUPER_ADMIN";
