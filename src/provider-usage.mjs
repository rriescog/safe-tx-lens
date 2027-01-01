import { channel } from 'node:diagnostics_channel';

// Every request to an upstream provider is announced here as a provider name
// and an event, never with its URL, input or key. A hosted instance adds the
// events up per day; with no listener they go nowhere.
export const PROVIDER_CHANNEL = 'safe-tx-lens:provider';
export const PROVIDERS = Object.freeze(['safe', 'etherscan', 'sourcify', 'tenderly', 'other']);
const events = channel(PROVIDER_CHANNEL);
const HOSTS = new Map([
  ['api.safe.global', 'safe'], ['safe-client.safe.global', 'safe'], ['api.etherscan.io', 'etherscan'],
  ['sourcify.dev', 'sourcify'], ['api.4byte.sourcify.dev', 'sourcify'], ['api.tenderly.co', 'tenderly'],
]);

export function providerOf(url) { return HOSTS.get(new URL(url).hostname) ?? 'other'; }

// For providers that report a limit inside an HTTP 200 answer.
export function noteLimited(provider) { events.publish({ provider, event: 'limited' }); }

export async function providerFetch(request, url, init) {
  const provider = providerOf(url);
  events.publish({ provider, event: 'calls' });
  const response = await request(url, init);
  if (response.status === 429) noteLimited(provider);
  return response;
}

const LABELS = { etherscan: 'Etherscan', sourcify: 'Sourcify', tenderly: 'Tenderly' };
export function limitOwner(name) { return `That limit is set by ${name}, not by Safe Tx Lens.`; }
export const REVIEW_STANDS = 'Only this check is missing; the rest of the review still stands.';

export function limitNotice(provider, status = '') {
  const name = LABELS[provider] ?? provider;
  return `${name} is at its request limit${status}. ${limitOwner(name)} ${REVIEW_STANDS}`;
}

const SAFE_LIMIT = /Safe API 429|Safe Client Gateway 429|Safe API rate limit or quota is cooling down|Safe API quota is exhausted|monthly quota exhausted/i;
export function isSafeLimit(message) { return SAFE_LIMIT.test(String(message)); }

// The internal error text drives fallbacks, so it stays as it is and is put
// into words only where a person reads it.
export function explainFailure(message) {
  if (!isSafeLimit(message)) return message;
  const seconds = /retry after (\d+) seconds/.exec(message)?.[1];
  // The advice to import the JSON is still the way forward, so it is kept.
  const advice = /For an offchain proposal without Safe API access[\s\S]*/.exec(message)?.[0];
  return `Safe's transaction service is at its request limit. ${limitOwner('Safe')}${seconds ? ` Try again in ${seconds} seconds.` : ''}${advice ? ` ${advice}` : ''}`;
}
