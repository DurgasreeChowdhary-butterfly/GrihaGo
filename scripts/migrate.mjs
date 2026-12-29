import fs from "node:fs";
import pg from "pg";

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
await db.query("create table if not exists schema_migrations (name text primary key)");
for (const file of fs.readdirSync("db/migrations").sort()) {
  if ((await db.query("select 1 from schema_migrations where name=$1", [file])).rowCount) continue;
  await db.query("begin");
  await db.query(fs.readFileSync(`db/migrations/${file}`, "utf8"));
  await db.query("insert into schema_migrations values ($1)", [file]);
  await db.query("commit");
  console.log("applied", file);
}
await db.end();
