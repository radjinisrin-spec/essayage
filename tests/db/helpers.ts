import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { Client, Pool, type PoolClient } from "pg";

export const TEST_DB_URL = process.env.TEST_DATABASE_URL;
const root = path.resolve(__dirname, "../..");

/** Recrée une base vide : imitation Supabase + migrations + seed. */
export async function resetDatabase(url: string) {
  const c = new Client({ connectionString: url });
  await c.connect();
  try {
    await c.query("drop schema if exists public cascade; drop schema if exists auth cascade; create schema public;");
    await c.query(readFileSync(path.join(__dirname, "supabase-stub.sql"), "utf8"));
    const dir = path.join(root, "supabase/migrations");
    for (const f of readdirSync(dir)
      .filter((f) => f.endsWith(".sql"))
      .sort()) {
      await c.query(readFileSync(path.join(dir, f), "utf8"));
    }
    await c.query(readFileSync(path.join(root, "supabase/seed.sql"), "utf8"));
  } finally {
    await c.end();
  }
}

type Role = { role: "authenticated"; sub: string } | { role: "service_role" } | { role: "anon" };

/** Exécute fn dans une transaction avec l'identité donnée (comme Supabase le fait). */
export async function as<T>(pool: Pool, who: Role, fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query("begin");
    await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(who)]);
    await c.query(`set local role ${who.role}`);
    const r = await fn(c);
    await c.query("commit");
    return r;
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
