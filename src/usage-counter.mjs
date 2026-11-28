import { readFileSync, renameSync, writeFileSync } from 'node:fs';

const FIELDS = ['pageLoads', 'reviews', 'mcpReviews'];

// Public running totals. The file holds three whole numbers and the date
// counting started: no IP, hash, input, timestamp per event or visitor id.
// Increments are batched in memory and flushed periodically so a burst of
// page loads does not turn into a burst of disk writes.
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
  let dirty = false;
  const flush = () => {
    if (!dirty) return;
    const temporary = `${file}.${process.pid}.tmp`;
    try {
      writeFileSync(temporary, JSON.stringify(totals), { mode: 0o600 });
      renameSync(temporary, file);
      dirty = false;
    } catch { /* keep counting in memory; the next flush retries */ }
  };
  const timer = setInterval(flush, flushMs);
  timer.unref();
  return {
    available: true,
    count(field) {
      if (!FIELDS.includes(field)) return;
      totals[field] = Math.min(totals[field] + 1, Number.MAX_SAFE_INTEGER);
      dirty = true;
    },
    snapshot: () => ({ since: totals.since, pageLoads: totals.pageLoads, reviews: totals.reviews + totals.mcpReviews, mcpReviews: totals.mcpReviews }),
    flush,
    close() { clearInterval(timer); flush(); },
  };
}
