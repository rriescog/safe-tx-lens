// Upstream services are external input too. Stop reading as soon as their
// response exceeds the budget, before parsing or passing it to the decoder.
export async function readJsonResponse(response, maxBytes) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) throw new Error('Invalid response limit');
  const declared = Number(response.headers?.get?.('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) throw new Error('Upstream JSON response exceeded the review limit');
  if (response.body?.getReader) {
    const reader = response.body.getReader();
    const chunks = [];
    let length = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        length += value.byteLength;
        if (length > maxBytes) {
          await reader.cancel();
          throw new Error('Upstream JSON response exceeded the review limit');
        }
        chunks.push(value);
      }
    } finally { reader.releaseLock(); }
    return JSON.parse(Buffer.concat(chunks.map(chunk => Buffer.from(chunk)), length).toString('utf8'));
  }
  // Tests sometimes use minimal response doubles without a stream.
  if (typeof response.text === 'function') {
    const raw = await response.text();
    if (Buffer.byteLength(raw) > maxBytes) throw new Error('Upstream JSON response exceeded the review limit');
    return JSON.parse(raw);
  }
  return response.json();
}

// Some upstream answers carry bulk the review never reads: a simulation of a
// large batch returns tens of megabytes of contract source and per-call trace.
// This reader drops the values at the listed object key paths while the bytes
// stream in, replacing each with null, so only the kept part is held and
// parsed. Two budgets apply: keepBytes for what is kept, streamBytes for what
// is read in total. Paths are arrays of object keys from the root; values
// inside arrays are never matched.
export async function readJsonResponseWithout(response, { keepBytes, streamBytes, skip }) {
  if (![keepBytes, streamBytes].every(value => Number.isSafeInteger(value) && value > 0)) throw new Error('Invalid response limit');
  const tooLarge = () => new Error('Upstream JSON response exceeded the review limit');
  const declared = Number(response.headers?.get?.('content-length'));
  if (Number.isFinite(declared) && declared > streamBytes) throw tooLarge();
  const skipPaths = new Set(skip.map(path => JSON.stringify(path)));
  const depthLimit = Math.max(...skip.map(path => path.length));
  const stack = []; // one frame per open container: { object, key, expectKey }
  const kept = [];
  let keptLength = 0;
  let inString = false, escaped = false, keyBytes = null, skipDepth = -1;
  const keep = bytes => { keptLength += bytes.length; if (keptLength > keepBytes) throw tooLarge(); kept.push(bytes); };
  const NULL = Buffer.from('null');
  const scan = chunk => {
    let from = skipDepth < 0 ? 0 : -1; // start of the pending kept range, -1 while skipping
    for (let i = 0; i < chunk.length; i++) {
      const byte = chunk[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (byte === 0x5c) escaped = true;
        else if (byte === 0x22) {
          inString = false;
          if (keyBytes) { const frame = stack[stack.length - 1]; frame.key = Buffer.from(keyBytes).toString('utf8'); frame.expectKey = false; keyBytes = null; }
          continue;
        }
        if (keyBytes && keyBytes.length < 256) keyBytes.push(byte);
        continue;
      }
      const frame = stack[stack.length - 1];
      if (byte === 0x22) { inString = true; if (frame?.object && frame.expectKey) keyBytes = []; }
      else if (byte === 0x3a && skipDepth < 0 && frame?.object && stack.length <= depthLimit && stack.every(item => item.object) && skipPaths.has(JSON.stringify(stack.map(item => item.key)))) {
        keep(chunk.subarray(from, i + 1));
        keep(NULL);
        from = -1;
        skipDepth = stack.length;
      } else if (byte === 0x7b || byte === 0x5b) stack.push({ object: byte === 0x7b, key: null, expectKey: byte === 0x7b });
      else if (byte === 0x7d || byte === 0x5d || byte === 0x2c) {
        if (skipDepth === stack.length) { skipDepth = -1; from = i; }
        if (byte === 0x2c) { if (frame?.object) frame.expectKey = true; } else stack.pop();
      }
    }
    if (from >= 0) keep(chunk.subarray(from));
  };
  if (response.body?.getReader) {
    const reader = response.body.getReader();
    let length = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        length += value.byteLength;
        if (length > streamBytes) throw tooLarge();
        // Copy: the scanner keeps sub-ranges after the reader reuses its buffer.
        scan(Buffer.from(value));
      }
    } catch (error) { await reader.cancel().catch(() => {}); throw error; }
    finally { reader.releaseLock(); }
  } else {
    const raw = Buffer.from(await response.text());
    if (raw.length > streamBytes) throw tooLarge();
    scan(raw);
  }
  return JSON.parse(Buffer.concat(kept, keptLength).toString('utf8'));
}
