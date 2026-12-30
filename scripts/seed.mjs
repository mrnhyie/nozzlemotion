import bcrypt from "bcryptjs";
import { db, insertId, migrate, one, run } from "../src/lib/db.ts";

const email = (process.env.NM_ADMIN_EMAIL || process.argv[2] || "").toLowerCase().trim();
const password = process.env.NM_ADMIN_PASSWORD || process.argv[3] || "";

if (!email || !password) {
  console.error("Usage: NM_ADMIN_EMAIL=you@example.com NM_ADMIN_PASSWORD='strong-pass' npm run seed");
  process.exit(1);
}

await migrate();

const hash = await bcrypt.hash(password, 10);
const existing = await one("SELECT id FROM users WHERE email = $1", [email]);

if (existing) {
  await run("UPDATE users SET role = 'admin', password_hash = $1 WHERE id = $2", [hash, Number(existing.id)]);
  console.log(`Admin updated: ${email}`);
} else {
  await insertId("INSERT INTO users (email, password_hash, name, role) VALUES ($1, $2, 'Nozzle Motion', 'admin') RETURNING id", [email, hash]);
  console.log(`Admin created: ${email}`);
}

await db().end({ timeout: 2 });
