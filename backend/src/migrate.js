import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import pg from "pg";

const { Pool } = pg;
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const directory = join(dirname(fileURLToPath(import.meta.url)), "../migrations");
const files = (await readdir(directory)).filter((file) => /^\d+.*\.sql$/.test(file)).sort();
const client = await pool.connect();
try {
  for (const file of files) {
    await client.query("BEGIN");
    try {
      await client.query(await readFile(join(directory, file), "utf8"));
      await client.query("COMMIT");
      console.log(`Applied ${file}`);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  }
} finally {
  client.release();
  await pool.end();
}
