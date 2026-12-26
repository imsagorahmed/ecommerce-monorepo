const pending = new Set<Promise<unknown>>();

/** Work that may finish after the response has gone out, such as sending an email. */
export function inBackground(work: Promise<unknown>) {
  pending.add(work);
  void work.finally(() => pending.delete(work)).catch(() => {});
}
/** On serverless hosts the process is frozen after a response unless someone waits for this. */
export async function backgroundDone() {
  while (pending.size) await Promise.allSettled(pending);
}
