import { readFileSync } from 'node:fs';
import { batchedFile } from './batched-file.mjs';

const FIELDS = ['pageLoads', 'reviews', 'mcpReviews'];

// Public running totals. The file holds three whole numbers and the date
// counting started: no IP, hash, input, timestamp per event or visitor id.
export function usageCounter({ file, flushMs = 30_000, now = () => Date.now() }) {
  if (!file) throw new Error('Usage counter needs a file');
  let totals;
  try {
    const record = JSON.parse(readFileSync(file, 'utf8'));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(record?.since) || !FIELDS.every(field => Number.isSafeInteger(record[field]) && record[field] >= 0)) throw new Error('invalid');
    totals = { since: record.since, ...Object.fromEntries(FIELDS.map(field => [field, record[field]])) };
  } catch (error) {
    // A missing file starts the count. A damaged one disables counting rather
    // than silently resetting the published totals to zero.
    if (error.code !== 'ENOENT') return { available: false, count() {}, snapshot: () => null, flush() {}, close() {} };
    totals = { since: new Date(now()).toISOString().slice(0, 10), pageLoads: 0, reviews: 0, mcpReviews: 0 };
  }
  const store = batchedFile({ file, flushMs, content: () => totals });
  return {
    available: true,
    count(field) {
      if (!FIELDS.includes(field)) return;
      totals[field] = Math.min(totals[field] + 1, Number.MAX_SAFE_INTEGER);
      store.touch();
    },
    snapshot: () => ({ since: totals.since, pageLoads: totals.pageLoads, reviews: totals.reviews + totals.mcpReviews, mcpReviews: totals.mcpReviews }),
    flush: store.flush,
    close: store.close,
  };
}
