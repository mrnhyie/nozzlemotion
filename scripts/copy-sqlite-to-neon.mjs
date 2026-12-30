import { createClient } from "@libsql/client";
import { db, migrate, one, run } from "../src/lib/db.ts";

// One-time copy of the local SQLite dev data into Neon. Idempotent: existing ids are skipped.
const source = createClient({ url: `file:${process.env.NM_SQLITE_PATH ?? "data/nozzle-motion.db"}` });

const TABLES = [
  { name: "users", columns: ["id", "email", "password_hash", "name", "role", "created_at"], stamps: ["created_at"] },
  { name: "orders", columns: ["id", "user_id", "title", "material", "notes", "status", "quote_amount", "created_at", "updated_at"], stamps: ["created_at", "updated_at"] },
  { name: "files", columns: ["id", "order_id", "user_id", "filename", "storage_key", "url", "size_bytes", "created_at"], stamps: ["created_at"] },
  { name: "messages", columns: ["id", "thread_key", "user_id", "author_role", "body", "attachments", "created_at"], stamps: ["created_at"] },
];

await migrate();

for (const table of TABLES) {
  const { rows } = await source.execute(`SELECT * FROM ${table.name}`);
  for (const row of rows) {
    const values = table.columns.map((column) =>
      table.stamps.includes(column) ? `${String(row[column])} UTC` : (row[column] ?? null)
    );
    const placeholders = table.columns.map((column, i) =>
      table.stamps.includes(column) ? `$${i + 1}::timestamptz` : `$${i + 1}`
    );
    await run(
      `INSERT INTO ${table.name} (${table.columns.join(", ")}) VALUES (${placeholders.join(", ")}) ON CONFLICT (id) DO NOTHING`,
      values
    );
  }
  await run(
    `SELECT setval(pg_get_serial_sequence('${table.name}', 'id'), (SELECT COALESCE(MAX(id), 1) FROM ${table.name}), true)`
  );
  const inNeon = await one(`SELECT COUNT(*)::int AS n FROM ${table.name}`);
  console.log(`${table.name}: ${rows.length} in SQLite -> ${Number(inNeon?.n ?? 0)} in Neon`);
}

await db().end({ timeout: 2 });
source.close();
