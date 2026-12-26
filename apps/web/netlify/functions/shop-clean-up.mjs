import { fillSettings } from "@repo/api/settings";

/** Once a day, removes expired tokens and old sign-in counters. */
export default async function shopCleanUp() {
  fillSettings();
  const { cleanUp } = await import("@repo/api/netlify");
  await cleanUp();
}
export const config = { schedule: "@daily" };
