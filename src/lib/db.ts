import { Prisma, PrismaClient } from "@prisma/client";

/**
 * Errors meaning the database connection itself is gone (database restarted, network blip),
 * rather than a problem with the query.
 */
export function isConnectionError(e: unknown): boolean {
  if (e instanceof Prisma.PrismaClientInitializationError || e instanceof Prisma.PrismaClientRustPanicError) return true;
  if (e instanceof Prisma.PrismaClientKnownRequestError) return ["P1001", "P1002", "P1008", "P1017"].includes(e.code);
  return e instanceof Prisma.PrismaClientUnknownRequestError && /closed the connection|connection (reset|refused|terminated)/i.test(e.message);
}

function createClient() {
  const base = new PrismaClient();
  let resetting: Promise<void> | null = null;
  // When the database restarts, pooled connections die. Drop the pool so the next query reconnects,
  // instead of failing every request until the app is restarted.
  const client = base.$extends({
    query: {
      async $allOperations({ args, query }) {
        try {
          return await query(args);
        } catch (e) {
          if (isConnectionError(e) && !resetting) {
            console.warn("[db] connection lost; resetting the connection pool");
            resetting = base.$disconnect().catch(() => undefined).finally(() => { resetting = null; });
          }
          throw e;
        }
      },
    },
  });
  // The extension only adds error handling, so the client keeps the plain PrismaClient API.
  return client as unknown as PrismaClient;
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

export type Tx = Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0];
