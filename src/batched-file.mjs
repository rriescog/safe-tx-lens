import { renameSync, writeFileSync } from 'node:fs';

// Counts change in memory and reach the disk periodically, so a burst of
// requests does not turn into a burst of writes.
export function batchedFile({ file, flushMs, content }) {
  let dirty = false;
  const flush = () => {
    if (!dirty) return;
    const temporary = `${file}.${process.pid}.tmp`;
    try {
      writeFileSync(temporary, JSON.stringify(content()), { mode: 0o600 });
      renameSync(temporary, file);
      dirty = false;
    } catch { /* keep counting in memory; the next flush retries */ }
  };
  const timer = setInterval(flush, flushMs);
  timer.unref();
  return { touch() { dirty = true; }, flush, close() { clearInterval(timer); flush(); } };
}
