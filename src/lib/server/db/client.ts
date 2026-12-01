import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { schema } from "@/lib/server/db/schema";

/*
 * Postgres (Neon) over WebSockets: unlike the HTTP driver it supports
 * interactive transactions, which the export claim needs for its row lock.
 * Created lazily so builds and local dev without a database still work.
 */
let instance: ReturnType<typeof create> | null = null;

function create(url: string) {
  return drizzle({ client: new Pool({ connectionString: url }), schema });
}

export type Database = ReturnType<typeof create>;

export function getDb(): Database {
  if (instance) return instance;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");
  instance = create(url);
  return instance;
}
