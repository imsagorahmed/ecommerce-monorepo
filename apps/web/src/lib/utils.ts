import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dhaka" });
const dayTime = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Dhaka" });
export const formatDate = (iso: string) => day.format(new Date(iso));
export const formatDateTime = (iso: string) => dayTime.format(new Date(iso));

export const options = (o: { size: string | null; color: string | null }) => [o.color, o.size].filter(Boolean).join(", ");

/** Only paths on this site, so a crafted link can't send people elsewhere after sign-in. */
export const safePath = (p: string | null | undefined) => (p && /^\/(?![/\\])/.test(p) ? p : "/");
