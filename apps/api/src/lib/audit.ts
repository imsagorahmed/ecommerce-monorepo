import { db, type Prisma, type Tx } from "./db.js";
import { logger } from "./logger.js";

interface Entry {
  action: string;
  actorId?: string | null;
  targetType?: string;
  targetId?: string;
  meta?: Prisma.InputJsonValue;
}
export async function audit(entry: Entry, tx: Tx = db) {
  await tx.auditLog.create({ data: entry });
}
/** Also logged at warn level with `securityAlert: true`, so a log alert can watch for it. */
export async function securityAlert(entry: Entry) {
  logger.warn({ securityAlert: true, ...entry }, `security alert: ${entry.action}`);
  await db.auditLog.create({ data: { ...entry, severity: "SECURITY" } });
}
