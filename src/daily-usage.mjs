import { readFileSync } from 'node:fs';
import { batchedFile } from './batched-file.mjs';
import { PROVIDERS } from './provider-usage.mjs';

export const LIMIT_SCOPES = Object.freeze(['busy', 'ip_daily', 'ip_minute', 'service_daily', 'service_monthly', 'ip_simulation_daily', 'service_simulation_monthly']);
const RETENTION_DAYS = 90;
// Only these names can ever be written, so no address, hash or other request
// value can end up in the file by mistake.
const NAMES = new Set(['web', 'mcp', 'failed', ...PROVIDERS.flatMap(provider => [`${provider}.calls`, `${provider}.limited`]), ...LIMIT_SCOPES.map(scope => `limit.${scope}`)]);

const isRecord = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const validDay = ([date, counts]) => /^\d{4}-\d{2}-\d{2}$/.test(date) && isRecord(counts) && Object.entries(counts).every(([name, value]) => NAMES.has(name) && Number.isSafeInteger(value) && value >= 0);

// Totals per UTC day: reviews, provider requests and limits reached. Nothing
// says who made a request, what it contained or at what time of day.
export function dailyUsage({ file, flushMs = 30_000, now = () => Date.now() }) {
  if (!file) throw new Error('Daily usage needs a file');
  let days = {};
  try {
    const record = JSON.parse(readFileSync(file, 'utf8'));
    if (!isRecord(record) || !Object.entries(record).every(validDay)) throw new Error('invalid');
    days = record;
  } catch (error) {
    // As with the running totals, a damaged file is left for the operator.
    if (error.code !== 'ENOENT') return { available: false, count() {}, snapshot: () => null, flush() {}, close() {} };
  }
  const date = offset => new Date(now() - offset * 86_400_000).toISOString().slice(0, 10);
  const prune = () => {
    const oldest = date(RETENTION_DAYS - 1);
    days = Object.fromEntries(Object.entries(days).filter(([day]) => day >= oldest));
  };
  const store = batchedFile({ file, flushMs, content: () => { prune(); return days; } });
  return {
    available: true,
    count(name) {
      if (!NAMES.has(name)) return;
      const counts = days[date(0)] ??= {};
      counts[name] = Math.min((counts[name] ?? 0) + 1, Number.MAX_SAFE_INTEGER);
      store.touch();
    },
    snapshot() {
      prune();
      return { retentionDays: RETENTION_DAYS, days: Object.keys(days).sort().reverse().map(day => ({ date: day, counts: { ...days[day] } })) };
    },
    flush: store.flush,
    close: store.close,
  };
}
