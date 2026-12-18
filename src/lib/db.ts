import { attachDatabasePool } from "@vercel/functions";
import { Pool } from "pg";

function cleanEnv(value: string | undefined) {
  const trimmed = value?.trim();
  if (!trimmed) return "";
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

const globalForPools = globalThis as typeof globalThis & {
  __prospectorAuthPool?: Pool;
  __prospectorAppPool?: Pool;
};

function createManagedPool(connectionString: string) {
  const pool = new Pool({
    connectionString,
    max: 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
  });
  attachDatabasePool(pool);
  return pool;
}

export function getAuthPool() {
  const connectionString = cleanEnv(process.env.AUTH_DATABASE_URL);
  if (!connectionString) return null;
  if (!globalForPools.__prospectorAuthPool) {
    globalForPools.__prospectorAuthPool = createManagedPool(connectionString);
  }
  return globalForPools.__prospectorAuthPool;
}

export function getAppPool() {
  const connectionString = cleanEnv(process.env.DATABASE_URL);
  if (!connectionString) return null;
  if (!globalForPools.__prospectorAppPool) {
    globalForPools.__prospectorAppPool = createManagedPool(connectionString);
  }
  return globalForPools.__prospectorAppPool;
}
