import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

// Cloudflare Turnstile gate for the browser API. A visitor solves one
// (normally invisible) check and receives a pass; later requests carry the
// pass instead of a new check. Nothing is stored: the pass is an HMAC over
// its expiry and the caller's address, signed with a key that lives only in
// this process, so a restart simply asks browsers to check again.
export function humanCheck({ siteKey, secret, hostname, ttlSeconds = 7200, fetcher = fetch, now = () => Date.now() }) {
  if (!/^[0-9A-Za-z_-]{10,100}$/.test(siteKey ?? '') || typeof secret !== 'string' || secret.length < 10 || !hostname) throw new Error('Invalid Turnstile configuration');
  const key = randomBytes(32);
  const sign = (expiry, clientIp) => createHmac('sha256', key).update(`${expiry}|${clientIp}`).digest('base64url');
  return {
    siteKey,
    issue(clientIp) {
      const expiry = Math.floor(now() / 1000) + ttlSeconds;
      return { pass: `${expiry}.${sign(expiry, clientIp)}`, expiresInSeconds: ttlSeconds };
    },
    valid(pass, clientIp) {
      const match = typeof pass === 'string' ? /^(\d{10,12})\.([A-Za-z0-9_-]{43})$/.exec(pass) : null;
      if (!match || Number(match[1]) * 1000 <= now()) return false;
      return timingSafeEqual(Buffer.from(match[2]), Buffer.from(sign(Number(match[1]), clientIp)));
    },
    // 'human' | 'rejected' | 'unavailable'. Only Cloudflare being unreachable
    // is 'unavailable'; the caller lets those through, because a visitor cannot
    // cause it and the per-IP quota still applies.
    async verify(token) {
      if (typeof token !== 'string' || token.length < 1 || token.length > 2048) return 'rejected';
      let response;
      try {
        response = await fetcher(VERIFY_URL, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ secret, response: token }), signal: AbortSignal.timeout(5000) });
      } catch { return 'unavailable'; }
      if (response.status >= 500) return 'unavailable';
      const result = await response.json().catch(() => null);
      if (!result || typeof result !== 'object') return 'unavailable';
      return result.success === true && result.hostname === hostname ? 'human' : 'rejected';
    },
  };
}
