import 'dotenv/config';
import { pool } from '../../src/lib/db.js';
try {
  const r = await pool.query(`select count(*)::int n, coalesce(extract(day from now()-min(queued_at)),0)::int oldest_days from essentials.bill_topic_queue`);
  console.log(JSON.stringify(r.rows[0]));
} finally { await pool.end(); }
