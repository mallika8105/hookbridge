import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { pool } from './pool.js';

const here = path.dirname(fileURLToPath(import.meta.url));

export async function migrate(): Promise<void> {
  // schema.sql sits next to this file in src/ and is copied beside dist/db by the build
  const candidates = [path.join(here, 'schema.sql'), path.join(here, '../../src/db/schema.sql')];
  let sql: string | undefined;
  for (const file of candidates) {
    try {
      sql = await readFile(file, 'utf8');
      break;
    } catch {
      /* try next */
    }
  }
  if (!sql) throw new Error('schema.sql not found');
  await pool.query(sql);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  migrate()
    .then(() => {
      console.log('[migrate] schema applied');
      return pool.end();
    })
    .catch((err) => {
      console.error('[migrate] failed', err);
      process.exit(1);
    });
}
