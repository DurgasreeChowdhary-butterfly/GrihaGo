import pg from "pg";

pg.types.setTypeParser(1082, (v) => v); // keep DATE as YYYY-MM-DD
const g = globalThis as unknown as { pool?: pg.Pool };
const pool = () => (g.pool ??= new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 10 }));

export type Q = <T = any>(sql: string, params?: unknown[]) => Promise<T[]>;
export const q: Q = async (sql, params) => (await pool().query(sql, params)).rows as any;
export const one = async <T = any>(sql: string, params?: unknown[]) => (await q<T>(sql, params))[0] as T | undefined;

export async function tx<T>(fn: (q: Q) => Promise<T>): Promise<T> {
  const c = await pool().connect();
  try {
    await c.query("begin");
    const out = await fn(async (s, p) => (await c.query(s, p)).rows as any);
    await c.query("commit");
    return out;
  } catch (e) {
    await c.query("rollback");
    throw e;
  } finally {
    c.release();
  }
}
