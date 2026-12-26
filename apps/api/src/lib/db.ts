import { PrismaPg } from "@prisma/adapter-pg";
import { env } from "../env.js";
import { Prisma, PrismaClient } from "../generated/prisma/client.js";

export const db = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: env.DATABASE_URL,
    max: env.DATABASE_POOL_MAX,
    // Leaves room for a sleeping free-tier database to wake up.
    connectionTimeoutMillis: 15_000,
  }),
  transactionOptions: { maxWait: 10_000, timeout: 15_000 },
});
export type Tx = Prisma.TransactionClient;
export { Prisma };

export const isUniqueViolation = (e: unknown) =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

/** See the last statement of the first migration for why this matters. */
export async function assertUtc() {
  const [row] = await db.$queryRaw<{ off: number }[]>`SELECT extract(timezone FROM now())::int AS off`;
  if (row?.off !== 0) throw new Error("The database time zone must be UTC. Run: ALTER DATABASE your_db SET timezone TO 'UTC'");
}
