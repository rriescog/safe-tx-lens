const form = document.getElementById('inspect-form');
const inputMode = document.getElementById('input-mode');
const input = document.getElementById('input');
const network = document.getElementById('network');
const customChainId = document.getElementById('custom-chain-id');
const scope = document.getElementById('scope');
const safeAddress = document.getElementById('safe-address');
const safeHash = document.getElementById('safe-hash');
const loadPending = document.getElementById('load-pending');
const loadHistory = document.getElementById('load-history');
const report = document.getElementById('report');
const status = document.getElementById('status');
const submit = document.getElementById('submit');
const watch = document.getElementById('watch');
const jsonFile = document.getElementById('json-file');
const jsonDrop = document.getElementById('json-drop');
const jsonChoose = document.getElementById('json-choose');
const jsonDropHint = document.getElementById('json-drop-hint');
const publicMode = document.body.dataset.publicMode === 'true';
const communityMode = document.body.dataset.communityMode === 'true';
const publicFacing = publicMode || communityMode;
const loopbackHost = ['127.0.0.1', 'localhost', '[::1]', '::1'].includes(globalThis.location?.hostname);
const simulationEnabled = document.body.dataset.simulationEnabled === 'true';
const howModes = ['safe-hash', 'execution-hash', 'safe-address', 'transaction-json'];
const featuredExampleHash = '0x53de3b97560824bbe774b2290e70bfdc37c5b9c502ac5e62d652e5f24190dc2a';
let selectedHowMode = 'safe-hash';
function showHowMode(mode) {
  selectedHowMode = mode;
  for (const option of howModes) {
    document.getElementById(`how-mode-${option}`).setAttribute('aria-pressed', String(option === mode));
    document.getElementById(`how-route-${option}`).hidden = option !== mode;
  }
}
for (const mode of howModes) document.getElementById(`how-mode-${mode}`).addEventListener('click', () => showHowMode(mode));
showHowMode(selectedHowMode);
// Duplicate the visual strips for a seamless loop. Accessibility sees one set.
for (const id of ['network-track', 'tier-diamond', 'tier-gold', 'tier-silver', 'tier-bronze']) {
  const track = document.getElementById(id);
  if (track?.children?.length) for (const item of [...track.children]) {
    const clone = item.cloneNode(true);
    clone.setAttribute('aria-hidden', 'true');
    track.appendChild(clone);
  }
}
if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
if (typeof window !== 'undefined') {
  let installPrompt = null;
  const installButton = document.getElementById('install-app');
  const refreshButton = document.getElementById('refresh-app');
  const standaloneDisplay = window.matchMedia?.('(display-mode: standalone)');
  const isInstalled = () => Boolean(standaloneDisplay?.matches || navigator.standalone === true);
  const updateAppControls = () => {
    refreshButton.hidden = !isInstalled();
    installButton.hidden = isInstalled() || !installPrompt;
  };
  updateAppControls();
  standaloneDisplay?.addEventListener?.('change', updateAppControls);
  refreshButton.addEventListener('click', () => window.location.reload());
  window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); installPrompt = event; updateAppControls(); });
  installButton.addEventListener('click', async () => {
    if (!installPrompt) return;
    const prompt = installPrompt;
    installPrompt = null;
    installButton.hidden = true;
    await prompt.prompt();
  });
  window.addEventListener('appinstalled', () => { installPrompt = null; updateAppControls(); });
}
// Wallet addresses come only from validated server configuration. Build the
// DOM with text nodes so addresses and labels cannot become HTML instructions.
let donationWalletsAvailable = false;
// Public running totals: three whole numbers and nothing about who
// produced them; instances that do not publish them answer 404.
fetch('/api/usage').then(response => response.ok ? response.json() : null).then(usage => {
  if (!usage || !Number.isSafeInteger(usage.reviews) || !Number.isSafeInteger(usage.pageLoads)) return;
  const number = new Intl.NumberFormat('en');
  const since = new Date(`${usage.since}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const hero = document.getElementById('usage-hero');
  const link = document.createElement('a'); link.href = '#privacy'; link.textContent = 'how we count without logs';
  hero.replaceChildren(`${number.format(usage.reviews)} ${usage.reviews === 1 ? 'review' : 'reviews'} run here since ${since}. See `, link, '.');
  hero.hidden = false;
  document.getElementById('usage-reviews').textContent = number.format(usage.reviews);
  document.getElementById('usage-mcp').textContent = number.format(usage.mcpReviews ?? 0);
  document.getElementById('usage-loads').textContent = number.format(usage.pageLoads);
  document.getElementById('usage-since').textContent = `Counting since ${since}. Each is a plain total: the service records no time of day, address, IP or input per event, so these numbers cannot be traced back to anyone.`;
  document.getElementById('usage-figures').hidden = false;
}).catch(() => {});
fetch('/api/public-config').then(response => response.ok ? response.json() : null).then(config => {
  if (!config?.wallets?.length) return;
  donationWalletsAvailable = true;
  const host = document.getElementById('donation-wallets');
  host.replaceChildren();
  const names = Object.fromEntries([...document.querySelector('#network').options].filter(option => option.value !== 'auto').map(option => [option.value, option.textContent]));
  for (const wallet of config.wallets) {
    const row = document.createElement('div'); row.className = 'donation-wallet';
    const label = document.createElement('strong'); label.textContent = names[wallet.network] ?? wallet.network;
    const address = document.createElement('code'); address.textContent = wallet.address;
    const copy = document.createElement('button'); copy.type = 'button'; copy.textContent = 'Copy address';
    copy.addEventListener('click', async () => { await navigator.clipboard.writeText(wallet.address); copy.textContent = 'Copied — thank you for your support'; });
    row.append(label, address, copy); host.append(row);
  }
}).catch(() => {});
// The moving network strip is an overview. The stationary catalog below it
// exposes every real sample as a separate choice, including keyboard use.
fetch('/api/network-examples').then(response => response.ok ? response.json() : null).then(catalog => {
  if (!Array.isArray(catalog?.networks)) throw new Error('Example catalog unavailable');
  const host = document.getElementById('example-catalog');
  const names = new Map([...document.querySelectorAll('.network-grid [data-network]')].map(card => [card.dataset.network, card.querySelector('strong')?.textContent]));
  let covered = 0;
  for (const row of catalog.networks) {
    if (![...network.options].some(option => option.value === row.network)) continue;
    const card = document.createElement('article'); card.className = 'example-card';
    const heading = document.createElement('h4'); heading.textContent = names.get(row.network) ?? row.network;
    card.append(heading);
    const samples = Array.isArray(row.examples) ? row.examples.filter(sample => /^0x[0-9a-fA-F]{64}$/.test(sample.hash)) : [];
    if (samples.length) covered++;
    else {
      const note = document.createElement('p');
      note.textContent = 'No public transaction example yet. An execution hash or transaction JSON can still be reviewed on this network.';
      card.append(note);
    }
    for (const sample of samples) {
      const button = document.createElement('button'); button.type = 'button'; button.className = 'network-try';
      button.textContent = `${sample.label} · nonce ${sample.nonce}${sample.kind === 'execution' ? ' · execution hash' : ''}`;
      button.title = `Review ${sample.hash} live; uses the shared request budget`;
      button.addEventListener('click', () => launchExample(sample.hash, row.network, sample.kind));
      card.append(button);
    }
    if (!samples.length) {
      const button = document.createElement('button'); button.type = 'button'; button.className = 'network-try';
      button.textContent = 'Use my transaction';
      button.addEventListener('click', () => {
        network.value = row.network;
        inputMode.value = 'auto';
        updateWizard();
        document.getElementById('inspect-form').scrollIntoView?.({ behavior: 'smooth' });
        input.focus();
      });
      card.append(button);
    }
    host.append(card);
  }
  document.getElementById('example-coverage').textContent = `${covered} networks have a real transaction example. Each example runs live checks; the evidence available depends on that network’s RPC and source providers. Other networks accept your own execution hash or JSON.`;
}).catch(() => { document.getElementById('example-coverage').textContent = 'Examples are temporarily unavailable. You can still inspect your own transaction above.'; });
function networkCoverageText(row) {
  const lists = row.pending === 'available' && row.history === 'available'
    ? 'Safe list endpoints responded'
    : row.pending === 'not_tested' || row.history === 'not_tested'
      ? 'Safe list endpoints not tested'
      : row.pending === 'not_available' && row.history === 'not_available'
        ? 'Safe queue/history unavailable via configured API'
        : 'Safe list endpoints inconclusive';
  const rpc = row.rpc === 'available' ? 'RPC chain ID matched' : 'RPC chain ID not confirmed';
  return `${lists} · ${rpc}${row.indexing === 'indexer_lagging' ? ' · Indexer behind' : ''}`;
}
fetch('/api/network-coverage').then(response => response.ok ? response.json() : null).then(snapshot => {
  if (!snapshot?.networks || !Array.isArray(snapshot.networks)) return;
  const note = document.getElementById('network-coverage-note');
  const checked = new Date(snapshot.checkedAt);
  const date = Number.isNaN(checked.getTime()) ? 'date unknown' : checked.toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
  note.textContent = `Checked ${date}. Safe list APIs were queried with an empty address; RPCs were asked only for their chain ID. This does not establish that a specific Safe, past block, or simulation is available. Try a sample for a transaction-level check.`;
  const byNetwork = new Map(snapshot.networks.map(row => [row.network, row]));
  for (const card of document.querySelectorAll('.network-grid [data-network]')) {
    const row = byNetwork.get(card.dataset.network);
    if (!row) continue;
    const label = document.createElement('span'); label.className = 'network-status';
    label.textContent = networkCoverageText(row);
    // Missing Safe list endpoints limit offchain discovery. They do not
    // establish that the network or its RPC is down.
    if (row.pending === 'not_available' && row.history === 'not_available' && row.rpc === 'available') label.classList.add('partial');
    else if (row.pending !== 'available' || row.history !== 'available' || row.rpc !== 'available' || row.indexing !== 'available') label.classList.add('limited');
    card.append(label);
  }
}).catch(() => {});
if (publicFacing || !loopbackHost) {
  if (communityMode) document.querySelector('.local-note').textContent = 'Public service: Safe lookups and hosted MCP share a usage budget. Simulation, when configured, runs only on request.';
  else {
  document.querySelector('.local-note').textContent = 'Public demo: limited requests, no owner API keys or simulation. Use the local tool for full review.';
  }
  document.querySelector('.watch-control').hidden = true;
  if (publicMode) {
  const autoOption = document.querySelector('#network option[value="auto"]');
  if (autoOption) autoOption.disabled = true;
  network.value = 'eth';
  }
}
let timer = null;
let watchInput = null;
let importedJson = null;
let lastFingerprints = new Map();
let activeReportInput = null;
let activeReportNetwork = null;
let activeReportEvidence = null;
let activeReportTargetChecks = null;

function selectedNetwork() {
  if (network.value !== 'other') return network.value;
  const id = customChainId.value.trim();
  if (!/^[1-9][0-9]{0,15}$/.test(id) || !Number.isSafeInteger(Number(id))) throw new Error('Enter a valid EVM chain ID');
  return id;
}
network.addEventListener('change', () => { document.getElementById('custom-chain-group').hidden = network.value !== 'other'; });

function selectedInputMode() {
  if (inputMode.value && inputMode.value !== 'auto') return inputMode.value;
  const value = input.value.trim();
  if (importedJson || value.startsWith('{')) return 'json';
  if (/^0x[0-9a-fA-F]{64}$/.test(value)) return 'hash';
  if (/^0x[0-9a-fA-F]{40}$/.test(value)) return 'safe';
  if (value.startsWith('https://app.safe.global/')) return 'url';
  return 'auto';
}
function updateWizard() {
  const mode = selectedInputMode();
  if (mode === 'json') showHowMode('transaction-json');
  else if (mode === 'safe' || mode === 'url') showHowMode('safe-address');
  else if (mode === 'hash' && selectedHowMode !== 'execution-hash') showHowMode('safe-hash');
  const isSafe = mode === 'safe' || mode === 'url';
  document.getElementById('json-import').hidden = mode !== 'json';
  document.getElementById('json-options').hidden = mode !== 'json';
  document.getElementById('network-group').hidden = mode === 'url';
  document.getElementById('scope-group').hidden = !isSafe;
  document.getElementById('safe-actions').hidden = !isSafe;
  const guidance = {
    auto: ['2 · Paste it here', 'Paste what you have; the tool will identify a hash, Safe address, URL, or JSON.'],
    hash: ['2 · Paste the transaction hash', 'The tool looks up its full transaction fields, then recalculates the Safe hash. A 1/1 proposal that has not been published may need transaction JSON instead.'],
    safe: ['2 · Paste the Safe address', 'Choose pending proposals or executed history, then select a transaction to review.'],
    url: ['2 · Paste the Safe URL', 'The URL supplies the network and Safe address. A transaction URL also identifies its hash.'],
    json: ['2 · Paste or upload JSON', 'Inspect the encoded calls offline, including an unpublished 1/1 proposal. Compare its hash with an independently obtained reference.'],
  };
  document.getElementById('input-label').textContent = guidance[mode][0];
  document.getElementById('mode-help').textContent = guidance[mode][1];
  document.getElementById('network-help').textContent = mode === 'json' ? 'Auto-detect uses the EVM chain ID inside the JSON; otherwise select a network.' : mode === 'safe' ? 'A Safe address can exist on several chains. Auto-detect checks configured networks; enter the chain ID for another EVM network.' : 'A hash does not contain its chain ID. Auto-detect checks configured networks; enter the chain ID for another EVM network.';
}
inputMode.addEventListener('change', updateWizard);
updateWizard();
function launchExample(hash, selectedNetwork, kind) {
  importedJson = null;
  inputMode.value = 'hash';
  input.value = hash;
  network.value = selectedNetwork;
  showHowMode(kind === 'execution' ? 'execution-hash' : 'safe-hash');
  document.getElementById('custom-chain-group').hidden = true;
  updateWizard();
  document.getElementById('inspect-form').scrollIntoView?.({ behavior: 'smooth' });
  report.innerHTML = '<div class="empty" role="status"><h2>Inspecting the example live</h2><p>Reading the published transaction and checking its target contracts through RPC.</p></div>';
  return inspect({ overrideInput: hash, overrideNetwork: selectedNetwork });
}
document.getElementById('try-example').addEventListener('click', () => {
  // Use a published Safe hash and the ordinary live inspection path. A saved
  // report would conceal whether the transaction source and RPC work today.
  return launchExample(featuredExampleHash, 'eth');
});
// A copied local link may include a transaction hash in its query string.
// Prefill only a valid hash and require an explicit review click, so merely
// opening a link cannot consume the shared upstream quota.
const linkQuery = new URL(globalThis.location?.search ?? '', 'http://localhost/').searchParams;
const linkedInput = linkQuery.get('hash') ?? linkQuery.get('tx') ?? linkQuery.get('input') ?? [...linkQuery.keys()][0];
if (/^0x[0-9a-fA-F]{64}$/.test(linkedInput ?? '')) {
  input.value = linkedInput;
  updateWizard();
  status.textContent = 'Transaction hash loaded from the link. Select Review transaction to inspect it.';
}

function esc(value) { return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]); }
function safeExternalUrl(value) { try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password ? url.href : null; } catch { return null; } }
function pill(value) { return `<span class="pill ${esc(String(value).toLowerCase())}">${esc(value)}</span>`; }
function short(value) { const s = String(value ?? ''); return s.length > 48 ? `${s.slice(0, 24)}…${s.slice(-12)}` : s; }
function field(label, value) { return `<div class="field"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`; }
function argValue(arg, call) {
  if (Array.isArray(arg.value) && (arg.name === 'datas' || (call.children?.length && arg.value.length && arg.value.every(item => typeof item === 'string' && item.startsWith('0x'))))) return `${arg.value.length} payloads · ${call.children?.length ? 'decoded below' : 'inspect raw calldata'}`;
  if (typeof arg.value === 'string' && /^0x[0-9a-fA-F]+$/.test(arg.value) && arg.value.length > 66) {
    const bytes = (arg.value.length - 2) / 2;
    return `${bytes} bytes${call.children?.length ? ' · decoded below' : ' · inspect raw calldata'}`;
  }
  return JSON.stringify(arg.value);
}
function callExpression(call) {
  if (!call.method) return call.data === '0x' ? 'Native transfer or empty call' : `Unknown selector ${call.selector ?? '0x'}`;
  const name = call.method.split('(')[0];
  const allArgs = call.args ?? [];
  const args = allArgs.slice(0, 3).map((arg, index) => {
    const value = typeof arg.value === 'string' && /^(?:-?\d+|0x[0-9a-fA-F]{1,64})$/.test(arg.value)
      ? arg.value : argValue(arg, call) ?? 'unavailable';
    const compact = /^0x[0-9a-fA-F]{24,}$/.test(value) ? `${value.slice(0, 10)}…${value.slice(-6)}` : value.length > 48 ? `${value.slice(0, 45)}…` : value;
    return `${arg.name || `arg${index}`}: ${compact}`;
  });
  return `${name}(${args.join(', ')}${allArgs.length > 3 ? `, … +${allArgs.length - 3} more` : ''})`;
}
function callSource(call) {
  if (call.approval?.onchainApproval === 'observed') return { tone: 'matched', label: 'Approval event confirmed onchain', detail: 'The target contract emitted a matching ApproveHash event in this Safe execution receipt. This proves the approval happened; the linked transaction fields are checked separately below.' };
  if (!call.method) return call.data === '0x'
    ? { tone: 'matched', label: 'No function call', detail: 'No function calldata was supplied. Check the value field to see whether native currency moves.' }
    : { tone: 'unknown', label: 'Function unknown', detail: 'No reliable ABI was found for this selector. Inspect the target code and raw calldata.' };
  if (call.decodeBasis === 'verified_abi') return call.decodeSource?.includes('current bytecode')
    ? { tone: 'partial', label: 'ABI matches current code', detail: 'The code at the historical execution block was unavailable, so this name may not describe past behavior.' }
    : { tone: 'matched', label: 'ABI matches checked code', detail: 'The runtime bytecode at the inspected block matches the verified source used for this ABI. A function name still does not prove the outcome.' };
  if (call.decodeBasis === 'verified_proxy_abi') return { tone: 'matched', label: 'Proxy route checked at this block', detail: 'The proxy bytecode matches a reviewed delegatecall fallback. Its implementation address at the inspected block points to code whose checked ABI decoded this call. An execution trace is still needed to confirm the path actually taken.' };
  if (call.decodeBasis === 'proxy_candidate_abi') return { tone: 'partial', label: 'Proxy route unconfirmed', detail: 'The implementation ABI decodes the calldata, but the proxy forwarding path has not been independently confirmed.' };
  if (call.decodeBasis === 'explorer_abi' && /hard-fork/i.test(call.decodeSource ?? '')) return { tone: 'partial', label: 'Hard-fork code · ABI only', detail: 'The protocol replaced this contract\'s code in a hard fork. The code matches the client configuration, but has no verified source; the ABI comes from the earlier verified version.' };
  if (call.decodeBasis === 'explorer_abi') return { tone: 'partial', label: 'Explorer ABI only', detail: 'An explorer supplied this ABI. Its runtime bytecode was not independently matched here.' };
  if (call.decodeBasis === 'selector_candidate') return { tone: 'candidate', label: 'Possible function name', detail: `${call.decodeCandidateSource ?? 'A signature database'} supplied this candidate. Its arguments fit the calldata, but the target contract has not been matched to that ABI.` };
  if (call.decodeBasis === 'known_signature') return { tone: 'candidate', label: 'Function format recognized; contract unchecked', detail: 'A built-in ABI decoded the calldata. This review has not matched that ABI to the called contract or its implementation, so the function name is provisional.' };
  return { tone: 'candidate', label: 'ABI source unconfirmed', detail: 'The function decoded, but this report does not establish where its ABI came from.' };
}
function decodeEvidence(call) {
  if (call.decodeSource) return `<div class="decode-source">${call.decodeBasis === 'proxy_candidate_abi' ? 'Possible call through a proxy: ' : 'ABI from '}${esc(call.decodeSource)}${safeExternalUrl(call.decodeSourceUrl) ? ` · <a href="${esc(safeExternalUrl(call.decodeSourceUrl))}" target="_blank" rel="noopener noreferrer">source</a>` : ''}. Function name does not prove behavior.</div>`;
  if (call.decodeBasis === 'selector_candidate') return `<div class="decode-source">Candidate signature from ${esc(call.decodeCandidateSource ?? 'a 4byte database')}. Arguments fit the calldata, but this is not verified against the called contract. Inspect target bytecode before relying on the name.</div>`;
  if (call.decodeCandidates?.length) return `<div class="decode-source">Ambiguous selector candidates: ${esc(call.decodeCandidates.join(' · '))}. No function was chosen.</div>`;
  if (call.decodeBasis === 'known_signature') return '<div class="decode-source">Calldata fits a built-in function format. The called code or proxy implementation has not been matched to that format.</div>';
  return '';
}
// A delegatecall to Safe's own MultiSend, with address and code both matched,
// is the routine way a Safe batches calls and is not shown as a danger.
function officialBatch(call) { return call.operation === 1 && call.library?.status === 'code_match'; }
function callHtml(call) {
  const title = call.method ?? (call.data === '0x' ? 'Native transfer or nonce-only call' : `Unknown ${call.selector}`);
  const args = call.args?.length ? `<div>${call.args.map(arg => `<div class="arg"><span>${esc(arg.name)}</span><span>${esc(argValue(arg, call))}</span></div>`).join('')}</div>` : '';
  const children = call.children?.length ? `<div class="call-children">${call.children.map(callHtml).join('')}</div>` : '';
  return `<div class="call"><div class="call-title">${esc(title)} ${call.operation === 1 ? officialBatch(call) ? `<span class="pill info">Official Safe ${esc(call.library.name)} ${esc(call.library.version)}</span>` : pill('DELEGATECALL') : ''} ${call.stage === 'schedule' ? pill('scheduled') : ''}</div><div class="call-detail mono">${call.via ? `${esc(call.via)} · ` : ''}To ${esc(call.to)} · ${esc(call.value)} wei</div>${decodeEvidence(call)}${args}${call.decodeError ? `<p class="notice danger">Decode error: ${esc(call.decodeError)}</p>` : ''}${children}<details><summary>Raw calldata</summary><div class="raw">${esc(call.data)}</div></details></div>`;
}
// Every mark that is not green gets a plain explanation and a next step, so
// a reader never has to guess whether a label means "danger", "be careful" or
// "we could not check". kind: fail = a check failed; attention = the
// transaction is powerful, read it carefully; incomplete = evidence missing.
const STATUS_HELP = {
  fail: ['fail', 'A check failed.', 'Do not sign until you understand the reason given in this step.'],
  mismatch: ['fail', 'Two things that must be identical are different, for example the hash you were given and the hash calculated from the fields.', 'Do not sign. Find out which side changed before going on.'],
  block: ['fail', 'This pattern is blocked by the review rules.', 'Do not sign unless an independent reviewer explains why it is expected.'],
  critical: ['attention', 'Critical impact: this call can take control of the Safe or all of its funds, for example by changing owners, the threshold, modules, or by running other code with the Safe\'s authority. Legitimate admin batches do this too, so it is not proof of an attack.', 'Confirm with the proposer that you expected exactly this target, function and arguments.'],
  delegatecall: ['attention', 'DELEGATECALL: the target\'s code runs as if it were the Safe itself, with full access to its funds and settings. Normal for known libraries such as Safe MultiSend.', 'Check that the target is the library you expect; the Contracts step shows whether its code is verified.'],
  high: ['attention', 'High impact: it moves funds, grants spending approvals or changes permissions.', 'Check every amount, recipient and spender against what you agreed to sign.'],
  warning: ['attention', 'A pattern worth a second look. The line next to it says what was found. It does not mean the transaction is malicious.', 'Read that line and make sure it matches the purpose of the transaction.'],
  review: ['attention', 'This needs a human decision; the tool cannot judge it alone.', 'Read the detail and decide whether it is expected.'],
  no_code: ['attention', 'There is no contract code at this address. Calling it with data does nothing, which is often a typo or the wrong network.', 'Check the address and network.'],
  unverified: ['incomplete', 'No source offered verified code for this address, so its behaviour cannot be read from source.', 'Treat the call as a black box unless you already trust this address. You can check it on a block explorer.'],
  unavailable: ['incomplete', 'A source could not answer: a usage limit, an outage or a service not set up here. This is missing evidence, not a bad result.', 'Retry later, or check this part yourself.'],
  partial: ['incomplete', 'Only part of the evidence could be checked; the detail line says which part is missing.', 'Check the missing part yourself before relying on this step.'],
  not_requested: ['incomplete', 'This check was not run for this request.', 'Run it from the button in this step if you need it.'],
  explorer_abi: ['incomplete', 'The call was decoded with an interface published by a block explorer, but the code itself was not matched to verified source.', 'The decoding is probably right; for full certainty compare the code on the explorer.'],
  verified_current: ['incomplete', 'The source matches the code deployed now, but it could not be matched at the exact block reviewed.', 'Usually fine. If the contract is upgradeable, confirm it was not changed recently.'],
};
const STATUS_CAPTION = { ok: 'Checked', fail: 'Failed', attention: 'Read carefully', incomplete: 'Not fully checked', info: 'To read' };
function statusesIn(html) {
  return [...new Set([...String(html).matchAll(/class="pill ([a-z_]+)"/g)].map(match => match[1]))].filter(status => Object.hasOwn(STATUS_HELP, status));
}
function stepState(statuses) {
  for (const kind of ['fail', 'attention', 'incomplete']) if (statuses.some(status => STATUS_HELP[status]?.[0] === kind)) return kind;
  return 'ok';
}
function statusHelpHtml(body) {
  const statuses = statusesIn(body);
  if (!statuses.length) return '';
  const rank = Object.keys(STATUS_HELP);
  statuses.sort((a, b) => rank.indexOf(a) - rank.indexOf(b));
  return `<div class="status-help"><p class="status-help-title">Why this step is not all green</p><dl>${statuses.map(status => { const [, meaning, todo] = STATUS_HELP[status]; return `<div><dt>${pill(status)}</dt><dd>${esc(meaning)}<br><strong>What to do:</strong> ${esc(todo)}</dd></div>`; }).join('')}</dl></div>`;
}
function section(title, body) {
  const id = title.startsWith('1 ·') ? 'evidence-checks' : title.startsWith('2 ·') ? 'call-path' : title.startsWith('4 ·') ? 'target-code' : title.startsWith('5 ·') ? 'simulation-results' : '';
  // The opening step leads with the score and the actions; the legend for its marks comes last.
  const help = statusHelpHtml(body);
  return `<section class="report-section"${id ? ` id="${id}"` : ''}><h3>${esc(title)}</h3>${title.startsWith('Start here') ? `${body}${help}` : `${help}${body}`}</section>`;
}
function approvedHashHtml(approval, network) {
  if (!approval) return '';
  const states = {
    rpc_matched: ['pass', 'Hash matches recovered fields and RPC contract response'],
    matched_fields: ['warning', 'Hash matches recovered fields; contract hash unconfirmed'],
    mismatch: ['fail', 'Hash mismatch — do not sign'],
    unavailable: ['unavailable', 'Approved transaction could not be recovered'],
    not_checked: ['unverified', 'Approved transaction not checked in this preview'],
    limit_reached: ['unavailable', 'Approval lookup limit reached'],
  };
  const [tone, label] = states[approval.status] ?? states.unavailable;
  const event = approval.onchainApproval === 'observed' ? 'Matching ApproveHash event observed in the execution receipt.'
    : approval.onchainApproval === 'not_observed' ? 'No matching ApproveHash event was found in the execution receipt.'
      : approval.onchainApproval === 'pending' ? 'The proposal source records no execution of this nested transaction; no onchain approval is established here.'
        : 'Onchain approval event was not verified.';
  const linked = approval.transaction;
  const sourceLabel = linked?.source === 'safe_api' ? 'Safe Transaction Service' : linked?.source === 'safe_gateway' ? 'Safe Client Gateway' : linked?.source ?? '';
  const summary = linked ? `<p>Recovered from ${esc(sourceLabel)}: Safe ${esc(linked.safe)}, nonce ${esc(linked.nonce)}, target ${esc(linked.to)}. Its fields recalculate to <code>${esc(linked.calculatedHash)}</code>.</p>` : '';
  const rpc = approval.rpc?.status === 'pass' ? `<p>The contract at the target Safe address returned the same hash through RPC at ${esc(approval.rpc.blockTag === 'latest' ? 'current state' : `block ${approval.rpc.blockTag}`)}. Check its code separately.</p>` : approval.rpc?.reason ? `<p>${esc(approval.rpc.reason)}</p>` : '';
  const button = linked && approval.status !== 'mismatch' ? `<button type="button" class="approval-review" data-approved-hash="${esc(approval.approvedHash)}" data-approved-network="${esc(network)}">Review the approved transaction</button>` : '';
  const fallback = !linked && approval.status === 'unavailable' ? '<p>To inspect what this hash authorizes, import the target Safe transaction JSON and compare it with this approved hash. The hash alone does not reveal its calldata.</p>' : '';
  return `<div class="approved-hash"><div>${pill(tone)}<strong>${esc(label)}</strong></div><p>Approved hash: <code>${esc(approval.approvedHash)}</code></p>${summary}${rpc}<p>${esc(event)}</p>${approval.reason ? `<p>${esc(approval.reason)}</p>` : ''}${fallback}${button}<small>Approving a hash does not execute the linked transaction. Compare its full calldata and hash before signing.</small></div>`;
}
function flowHtml(node, path, labels) {
  const method = node.method?.split('(')[0] ?? (node.data === '0x' ? 'Empty or value call' : `Unknown ${node.selector}`);
  const expression = callExpression(node);
  const interpretation = labels.get(path);
  const source = callSource(node);
  const kind = /^schedule/.test(method) || node.stage === 'schedule' ? 'Schedule' : /^execute/.test(method) ? 'Execute' : officialBatch(node) ? 'Safe batch' : node.operation === 1 ? 'Delegatecall' : 'Call';
  const children = node.children?.length ? `<ul class="flow-children">${node.children.map((child, i) => flowHtml(child, `${path}.${i + 1}`, labels)).join('')}</ul>` : '';
  const meaning = node.method && interpretation && interpretation !== expression ? `<span class="flow-interpretation">Likely meaning: ${esc(interpretation)}</span>` : '';
  const argumentsHtml = node.args?.length ? `<div class="flow-args"><strong>Decoded arguments</strong>${node.args.map((arg, index) => { const raw = typeof arg.value === 'string' && /^-?\d+$/.test(arg.value) ? arg.value : JSON.stringify(arg.value) ?? 'unavailable'; const display = raw.length > 512 ? `${raw.slice(0, 509)}… (full bytes in raw calldata)` : raw; return `<div><span>${esc(arg.name || `arg${index}`)}</span><code>${esc(display)}</code></div>`; }).join('')}</div>` : '';
  const proof = `<details class="flow-proof"><summary>Source and limits</summary><p>${esc(source.detail)}</p>${node.method ? `<p>Function signature: <code>${esc(node.method)}</code></p>` : ''}${node.selector && node.selector !== '0x' ? `<p>Selector: <code>${esc(node.selector)}</code></p>` : ''}${node.decodeSource ? `<p>ABI evidence: ${esc(node.decodeSource)}</p>` : ''}${safeExternalUrl(node.decodeSourceUrl) ? `<a href="${esc(safeExternalUrl(node.decodeSourceUrl))}" target="_blank" rel="noopener noreferrer">Open verified source</a>` : ''}${argumentsHtml}</details>`;
  return `<li><div class="flow-node ${node.children?.length ? 'flow-group' : 'flow-leaf'}"><span class="flow-kind">${esc(kind)}</span><div><strong class="flow-expression">${esc(expression)}</strong>${meaning}<span class="flow-source flow-source-${source.tone}">${esc(source.label)}</span><span class="flow-address mono">${esc(node.to)}</span>${node.token ? `<span class="token-identity">${esc(node.token.amount ?? 'Raw amount unavailable')} ${esc(node.token.symbol)} · ${esc(node.token.address)}<small>Symbol and decimals reported by the contract via RPC at ${esc(node.token.blockTag === 'latest' ? 'current state' : `block ${node.token.blockTag}`)}; identity unverified.</small></span>` : ''}${node.approval ? approvedHashHtml(node.approval, node.approval.network) : ''}${proof}</div></div>${children}</li>`;
}
function graphElements(r) {
  const elements = [{ data: { id: 'safe', label: `Safe nonce ${r.transaction.nonce}`, detail: `Safe ${r.transaction.safe}`, kind: 'safe' } }];
  const labels = new Map(r.actions.map(action => [action.path, action.label]));
  let omitted = 0;
  function visit(call, path, parent) {
    if (elements.filter(element => !element.data.source).length >= 80) { omitted++; return; }
    const method = call.method?.split('(')[0] ?? (call.data === '0x' ? 'Value or empty call' : `Unknown ${call.selector}`);
    const kind = call.operation === 1 && !officialBatch(call) ? 'delegatecall' : call.stage === 'schedule' || /^schedule/.test(method) ? 'schedule' : /^execute/.test(method) ? 'execute' : 'call';
    const interpretation = labels.get(path);
    const detail = `${callExpression(call)}${interpretation && interpretation !== callExpression(call) ? `\nLikely meaning: ${interpretation}` : ''}\n${callSource(call).label}\n${kind} to ${call.to}\nValue: ${call.value} wei${call.decodeSource ? `\nABI evidence: ${call.decodeSource}` : ''}${call.decodeError ? `\nDecode error: ${call.decodeError}` : ''}`;
    // Keep canvas labels short; the selected-node panel has the full action.
    elements.push({ data: { id: path, label: method.length > 27 ? `${method.slice(0, 24)}…` : method, detail, kind } });
    elements.push({ data: { id: `edge-${path}`, source: parent, target: path } });
    for (const [index, child] of (call.children ?? []).entries()) visit(child, `${path}.${index + 1}`, path);
  }
  visit(r.call, '1', 'safe');
  return { elements, omitted };
}
let activeGraph;
// The call graph is drawn on a canvas, so it cannot read CSS. Take its
// colours from the active design's tokens, with the original palette as the
// fallback where styles are unavailable.
function graphStyle() {
  const computed = typeof getComputedStyle === 'function' ? getComputedStyle(document.documentElement) : null;
  const token = (name, fallback) => computed?.getPropertyValue(name).trim() || fallback;
  const line = token('--line', '#6ca7bd');
  return [
    { selector: 'node', style: { 'background-color': token('--surface-2', '#e8f3f7'), 'border-width': 2, 'border-color': line, label: 'data(label)', color: token('--ink', '#153345'), 'font-size': 11, 'font-weight': 700, 'text-wrap': 'wrap', 'text-max-width': 132, 'text-valign': 'center', 'text-halign': 'center', width: 160, height: 58, shape: 'round-rectangle' } },
    { selector: 'node[kind = "safe"]', style: { 'background-color': token('--btn', '#075477'), color: token('--on-accent', '#ffffff'), 'border-color': token('--btn', '#075477') } },
    { selector: 'node[kind = "delegatecall"]', style: { 'background-color': token('--red-bg', '#fff0e7'), 'border-color': token('--red', '#bf643b') } },
    { selector: 'node[kind = "schedule"]', style: { 'background-color': token('--amber-bg', '#fff7e4'), 'border-color': token('--amber', '#c99b3f') } },
    { selector: 'edge', style: { width: 2, 'line-color': token('--muted', '#87adbc'), 'target-arrow-shape': 'triangle', 'target-arrow-color': token('--muted', '#87adbc'), 'curve-style': 'bezier' } },
    { selector: ':selected', style: { 'border-width': 4, 'border-color': token('--blue-dark', '#087b95') } },
  ];
}
document.addEventListener?.('skinchange', () => { activeGraph?.style(graphStyle()); });
function showCallGraph(r) {
  activeGraph?.destroy();
  activeGraph = null;
  const shell = report.querySelector('.graph-shell');
  if (!shell || typeof cytoscape !== 'function') return;
  const disclosure = report.querySelector('.graph-extra');
  disclosure.addEventListener('toggle', () => { if (disclosure.open && !activeGraph) renderGraph(); });
  function renderGraph() {
  const { elements, omitted } = graphElements(r);
  const detail = shell.querySelector('.graph-selection');
  detail.textContent = `Select a call to see its target and decoded intent.${omitted ? ` Showing the first 79 calls; ${omitted} more omitted from the graph. The text path below includes all calls.` : ''}`;
  activeGraph = cytoscape({
    container: shell.querySelector('.call-graph'), elements,
    layout: { name: 'breadthfirst', directed: true, roots: '#safe', padding: 28, spacingFactor: 1.35 },
    style: graphStyle(),
  });
  activeGraph.on('tap', 'node', event => { detail.textContent = event.target.data('detail'); });
  }
}
function verificationHtml(r) {
  const sources = { safe_api: 'Safe Transaction Service', safe_api_untrusted: 'Safe Transaction Service (unsigned, untrusted record)', safe_gateway: 'Safe Client Gateway', onchain_execution: 'Onchain execution via RPC', tenderly_monitor: 'Tenderly monitor snapshot', tenderly_storage: 'Imported monitor JSON' };
  const source = sources[r.evidence?.source] ?? (r.transaction?.lookupSource ? 'External transaction source' : 'Supplied JSON');
  const local = r.checks.find(check => check.name === 'Local EIP-712 hash');
  const contract = r.checks.find(check => check.name.startsWith('Safe contract hash'));
  const requested = r.evidence?.requestedHash;
  const step = (number, label, state, detail, unavailableLabel = 'Not run') => `<div class="item">${state === 'unverified' ? '<span class="pill unverified">Your check</span>' : state === 'unavailable' ? `<span class="pill unavailable">${esc(unavailableLabel)}</span>` : pill(state)}<div class="item-content"><strong>${number}. ${esc(label)}</strong><p>${esc(detail)}</p></div></div>`;
  const requestStep = requested
    ? step(1, 'Hash supplied by you', requested.toLowerCase() === r.hash?.toLowerCase() ? 'pass' : 'fail', 'The returned Safe transaction identifier matches the exact hash entered. Trust in that original hash depends on where you obtained it.')
    : r.evidence?.source === 'onchain_execution' && r.transaction.safeTxHash
      ? step(1, 'Hash in the onchain Safe event', r.transaction.safeTxHash.toLowerCase() === r.calculatedHash?.toLowerCase() ? 'pass' : 'fail', `The Safe event contains ${r.transaction.safeTxHash}; it matches the hash calculated from execution calldata when this check passes. Both came through the selected RPC. If you are about to sign, also compare the hash on your signing device.`)
      : step(1, 'Compare with your signing device', 'unverified', `No hash was independently supplied to this review. Compare ${r.calculatedHash ?? r.hash ?? 'the calculated Safe hash'} with the hash displayed by your signing device. This app cannot read that device or mark the comparison as passed for you.`);
  const localStep = step(2, 'Local EIP-712 calculation', local?.status ?? 'unavailable', 'Calculated locally from the transaction fields. If those fields and the embedded hash both came from Safe, a pass proves consistency, not an independent source of the fields.');
  const contractDetail = contract?.status === 'unavailable'
    ? `The Safe contract could not answer getTransactionHash${r.transaction?.isExecuted ? ' at the block before execution' : ''}: ${contract.detail || 'RPC request unavailable'}. ${r.transaction?.isExecuted ? 'This commonly needs an archive-capable RPC for that network; configure one locally and rerun the inspection.' : 'Check the RPC for this network and retry.'}`
    : contract ? 'The Safe contract returned this hash through the selected RPC. This is independent of Safe Transaction Service if the RPC is separately trusted.'
      : 'This check did not run because no usable RPC was available. Configure a network RPC locally, then rerun the inspection.';
  const contractStep = step(3, 'Safe contract calculation by RPC', contract?.status ?? 'unavailable', contractDetail, contract ? 'RPC read failed' : 'Not run');
  const stateSource = r.safeState?.source ? `Signer and threshold state came from ${r.safeState.source === 'safe_api' ? 'Safe Transaction Service' : esc(r.safeState.source)}; this report does not independently validate every API confirmation.` : 'Signer and threshold state was not available; API confirmations are not independently verified here.';
  const rpcKind = r.rpc?.kind === 'public' ? 'Shared public RPC' : r.rpc?.kind === 'custom' ? 'Configured RPC' : 'No RPC used';
  const rpcDetail = r.rpc?.label ?? 'RPC provider not reported by this version.';
  return `<p class="meta"><strong>Transaction fields:</strong> ${esc(source)}. ${stateSource}</p><p class="meta"><strong>Onchain check:</strong> ${esc(rpcKind)}.${r.rpc?.kind === 'none' ? '' : ' Its responses add another source only if you trust that RPC separately.'}</p><details class="rpc-details"><summary>Which RPC answered?</summary><p>${esc(rpcDetail)}${r.rpc?.kind === 'public' ? '. Shared endpoint; no personal RPC key was provided.' : ''}</p></details>${requestStep}${localStep}${contractStep}<p class="meta">A matching hash does not prove the target code, signer approvals, or execution outcome. Review the decoded calls and target bytecode before signing.</p>`;
}
const EVIDENCE_OUTCOME = Object.freeze({
  match: ['pass', 'Matches RPC bytecode'], different_bytecode: ['fail', 'Verified, but different bytecode'], abi_only: ['partial', 'Source and ABI only'],
  not_verified: ['unverified', 'Not verified'], not_configured: ['unverified', 'Not configured'], rate_limited: ['warning', 'Provider at its limit'], error: ['warning', 'Unavailable'],
  rejected: ['warning', 'Import rejected'], failed: ['warning', 'Import failed'], pending: ['partial', 'Import in progress'],
});
function evidenceHtml(evidence) {
  if (!evidence?.length) return '';
  return `<div class="source-evidence"><p class="meta"><strong>What each source returned</strong></p><ul>${evidence.map(item => {
    const [tone, label] = EVIDENCE_OUTCOME[item.outcome] ?? ['unverified', item.outcome];
    const link = safeExternalUrl(item.url) ? ` <a href="${esc(safeExternalUrl(item.url))}" target="_blank" rel="noopener noreferrer">↗</a>` : '';
    return `<li><span class="pill ${tone}">${esc(label)}</span> <strong>${esc(item.label)}</strong>${link}<br><span>${esc(item.detail)}</span></li>`;
  }).join('')}</ul></div>`;
}
function evidenceHeadline(check) {
  const evidence = check.sourceEvidence ?? [];
  const pick = outcome => evidence.filter(item => item.outcome === outcome).map(item => item.label);
  const parts = [];
  if (pick('different_bytecode').length) parts.push(`${pick('different_bytecode').join(', ')} verified different bytecode`);
  if (pick('abi_only').length) parts.push(`${pick('abi_only').join(', ')} has source and ABI but no bytecode to compare`);
  if (pick('rejected').length || pick('failed').length) parts.push('Sourcify import of the explorer source did not verify it');
  if (pick('pending').length) parts.push('Sourcify import still running');
  if (pick('rate_limited').length) parts.push(`${pick('rate_limited').join(', ')} at its request limit, so not checked there`);
  if (pick('error').length) parts.push(`${pick('error').join(', ')} unavailable`);
  return parts.join('; ');
}
// The network a transaction belongs to decides which Safe, which contracts and
// which funds it touches, so the report names it in full at the very top.
const NETWORK_LABELS = { eth: 'Ethereum', gno: 'Gnosis Chain', pol: 'Polygon', arb1: 'Arbitrum One', oeth: 'Optimism', base: 'Base', bnb: 'BNB Chain', avax: 'Avalanche', kat: 'Katana', xlayer: 'X Layer', imx: 'Immutable zkEVM', zkevm: 'Polygon zkEVM', amoy: 'Polygon Amoy', sep: 'Ethereum Sepolia' };
const TESTNETS = ['amoy', 'sep'];
function networkTagHtml(r) {
  const testnet = TESTNETS.includes(r.network);
  return `<div class="network-tag${testnet ? ' network-tag-test' : ''}"><span class="network-tag-label">Network</span><strong>${esc(NETWORK_LABELS[r.network] ?? r.network)}</strong>${testnet ? '<span class="pill warning">Testnet</span>' : ''}<span class="network-tag-id mono">chain ID ${esc(r.chainId ?? 'unknown')}</span></div>`;
}
// The new implementation of an upgrade is the code the proxy runs afterwards.
// When it has no verified source, say so above everything else.
const UPGRADE_VERIFIED = ['verified', 'verified_current'];
function upgradeAlertsHtml(r) {
  return (r.upgradeChecks ?? []).filter(upgrade => !UPGRADE_VERIFIED.includes(upgrade.status)).map(upgrade => {
    const unchecked = upgrade.status === 'unavailable';
    const title = unchecked ? 'New implementation could not be checked' : upgrade.status === 'no_code' ? 'New implementation has no code' : 'New implementation is not verified';
    const body = unchecked ? `The check did not complete${upgrade.reason ? ` (${upgrade.reason})` : ''}. Confirm that this contract has verified source before signing.` : upgrade.status === 'no_code' ? 'There is no contract at this address on this network. The proxy would stop working after the upgrade.' : 'No verified source matches the code at this address, so nobody can read what the proxy will run after the upgrade. Do not sign until the source is published and matches.';
    return `<div class="notice notice-inset upgrade-alert${unchecked ? ' upgrade-alert-unchecked' : ''}" role="alert"><strong>${title}</strong><p>This transaction upgrades ${upgrade.proxy ? `proxy <span class="mono">${esc(upgrade.proxy)}</span>` : 'a proxy'} to <span class="mono">${esc(upgrade.implementation)}</span>. ${esc(body)}</p></div>`;
  }).join('');
}
function upgradeChecksHtml(r) {
  return (r.upgradeChecks ?? []).map(upgrade => `<div class="item">${pill(UPGRADE_VERIFIED.includes(upgrade.status) ? 'pass' : upgrade.status === 'unavailable' ? 'unavailable' : 'fail')}<div class="item-content"><strong>New implementation of the upgrade</strong><p><span class="mono">${esc(upgrade.implementation)}</span>${upgrade.proxy ? ` · for proxy <span class="mono">${esc(upgrade.proxy)}</span>` : ''}</p><p>${UPGRADE_VERIFIED.includes(upgrade.status) ? 'Its code matches verified source.' : upgrade.status === 'unavailable' ? `Not checked${upgrade.reason ? `: ${esc(upgrade.reason)}` : ''}.` : upgrade.status === 'no_code' ? 'No code at this address.' : 'No matching verified source.'}</p></div></div>`).join('');
}
function targetVerificationSummary(r) {
  const checks = r.targetChecks ?? [];
  if (!r.targetVerificationAttempted && !checks.length) return { tone: 'unverified', label: 'Bytecode check not run', detail: 'No target runtime bytecode has been compared yet.' };
  const targets = checks.flatMap(check => [check, ...(check.proxy ? [check.proxy.implementationCode ?? { status: 'unavailable' }] : []), ...(check.plannedImplementationCode ? [check.plannedImplementationCode] : [])]).concat((r.upgradeChecks ?? []).filter(upgrade => !checks.some(check => check.address?.toLowerCase() === upgrade.implementation.toLowerCase())).map(upgrade => ({ address: upgrade.implementation, status: upgrade.status, reason: upgrade.reason ?? 'new implementation of an upgrade' })));
  if (!targets.length) return { tone: 'unavailable', label: 'Bytecode check unavailable', detail: 'The check ran but returned no target results.' };
  const matched = targets.filter(target => ['verified', 'verified_current'].includes(target.status)).length;
  if (targets.some(target => target.status === 'mismatch')) return { tone: 'fail', label: `Bytecode mismatch · ${matched}/${targets.length} matched`, detail: 'At least one RPC runtime bytecode differs from the verified source. Review before signing.' };
  if (matched !== targets.length) {
    const reasons = targets.filter(target => !['verified', 'verified_current'].includes(target.status)).map(target => target.protocolReplacement ? `${target.address ?? 'target'}: ${target.protocolReplacement.label}` : `${target.address ?? 'target'}: ${evidenceHeadline(target) || target.reason || target.status}`);
    return { tone: 'warning', label: `Bytecode check incomplete · ${matched}/${targets.length} matched`, detail: `Not matched with verified source. ${reasons.join(' · ')}` };
  }
  if (targets.some(target => target.status === 'verified_current')) return { tone: 'partial', label: `Current bytecode matches · ${matched}/${targets.length}`, detail: 'All inspected contracts match verified source now. The RPC could not return bytecode from before this execution, so past code remains unverified.' };
  return { tone: 'pass', label: `Verified bytecode · ${matched}/${targets.length}`, detail: 'Every inspected runtime bytecode matched verified source from a named provider at the checked block. This does not prove the code is safe.' };
}
function targetChecksHtml(r, retryNote = '') {
  const checks = r.targetChecks ?? [];
  const summary = targetVerificationSummary(r);
  const inferredRoutes = checks.filter(check => ['implementation() fallback', 'ZeppelinOS implementation slot'].includes(check.proxy?.standard) && check.proxy.forwarding?.status !== 'verified_at_block').length;
  const confirmedRoutes = checks.filter(check => check.proxy?.forwarding?.status === 'verified_at_block');
  const confirmedNotice = confirmedRoutes.length ? `<div class="verification-summary verification-pass"><span class="pill pass">Proxy route checked</span><div><strong>${confirmedRoutes.length} reviewed proxy fallback${confirmedRoutes.length === 1 ? '' : 's'} matched at the inspected block</strong><p>The runtime bytecode matched verified proxy source, and the implementation address at the inspected block was read through RPC. A trace is still needed to confirm the exact path taken, especially if proxy state changed earlier in the transaction.</p>${confirmedRoutes.map(check => `<p>${safeExternalUrl(check.proxy.forwarding.source) ? `<a href="${esc(safeExternalUrl(check.proxy.forwarding.source))}" target="_blank" rel="noopener noreferrer">Review ${esc(check.proxy.forwarding.pattern)} source</a>` : esc(check.proxy.forwarding.pattern)} · block ${esc(check.proxy.forwarding.blockTag)}</p>`).join('')}</div></div>` : '';
  const routeNotice = inferredRoutes ? `<div class="verification-summary verification-warning"><span class="pill warning">Check call path</span><div><strong>${inferredRoutes} contract${inferredRoutes === 1 ? '' : 's'} may forward calls to another contract</strong><p>For each one, the tool read its implementation() address and used that contract’s ABI to explain the call. It has not confirmed that the proxy’s fallback actually sends this call there. Check the proxy’s fallback code or an execution trace${r.transaction?.isExecuted ? ' from the execution block' : ''} before relying on the decoded function name.</p></div></div>` : '';
  const missingSelectors = checks.flatMap(check => {
    const effective = check.proxy ? check.proxy.implementationCode : check;
    if (!['verified', 'verified_current'].includes(effective?.status)) return [];
    return effective.abiSelectors?.filter(selector => !selector.present && !(check.proxy && check.abiSelectors?.some(outer => outer.selector === selector.selector && outer.present)) && !(['verified', 'verified_current'].includes(check.plannedImplementationCode?.status) && check.plannedImplementationCode?.abiSelectors?.some(planned => planned.selector === selector.selector && planned.present))).map(selector => ({ address: check.address, selector: selector.selector })) ?? [];
  });
  const abiNotice = missingSelectors.length ? `<div class="verification-summary verification-warning"><span class="pill warning">ABI review</span><div><strong>${missingSelectors.length} call selector${missingSelectors.length === 1 ? '' : 's'} absent from the matched ABI</strong><p>The runtime bytecode matches verified source. This separate warning concerns how its calls are interpreted: a fallback or proxy implementation may handle these selectors. Review the implementation and call path before trusting the function labels.</p></div></div>` : '';
  const rows = checks.map(check => {
    const proxy = check.proxy ? `<p>${esc(check.proxy.standard ?? 'ERC-1967')} implementation: <span class="mono">${esc(check.proxy.implementation)}</span> · ${esc(check.proxy.implementationCode?.status ?? 'unavailable')}${check.proxy.implementationCode?.bytecodeHash ? ` · <span class="mono">${esc(check.proxy.implementationCode.bytecodeHash)}</span>` : ''}</p>` : '';
    const observation = check.plannedImplementationObservation;
    const missingBefore = check.proxy?.implementationCode?.abiSelectors?.filter(item => !item.present && check.plannedImplementationCode?.abiSelectors?.some(after => after.selector === item.selector && after.present)).map(item => item.selector) ?? [];
    const observedUpgrade = observation ? `<div class="verification-summary verification-pass"><span class="pill pass">Observed</span><div><strong>Upgrade observed in block ${esc(observation.blockNumber)}</strong><p>The old implementation ABI lacked ${esc(missingBefore.join(', ') || 'the later call selector')}; the new verified ABI includes it. RPC shows the proxy changed from <span class="mono">${esc(observation.before)}</span> to <span class="mono">${esc(observation.after)}</span> by the end of that block, and the Safe emitted ExecutionSuccess. An execution trace is still needed to attribute the exact internal call.</p></div></div>` : '';
    const planned = check.plannedImplementationCode ? `<p>Proposed upgrade to <span class="mono">${esc(check.plannedImplementation)}</span>: ${esc(check.plannedImplementationCode.status)}.${observation ? ' The post-block implementation was checked by RPC.' : ' Its ABI can describe later calls only if the upgrade executes first.'}</p>` : '';
    const effective = check.proxy ? check.proxy.implementationCode : check;
    const abi = effective?.abiSelectors?.length ? `<p>Selectors in ${effective.status === 'explorer_abi' ? 'explorer' : 'verified'} ${check.proxy ? 'implementation' : 'target'} ABI: ${effective.abiSelectors.map(item => `${esc(item.selector)} ${item.present ? 'yes' : 'no'}`).join(' · ')}</p>` : effective?.abiWarning ? `<p>${esc(effective.abiWarning)}</p>` : '';
    const badge = check.status === 'verified_current' ? '<span class="pill verified_current">Current code matched</span>' : check.status === 'explorer_abi' ? (check.protocolReplacement ? '<span class="pill warning">Hard-fork code · ABI only</span>' : '<span class="pill warning">Explorer ABI only</span>') : pill(check.status);
    const plainResult = check.status === 'verified_current' ? 'Current code matches verified source. Code at execution time was not checked.' : check.status === 'verified' ? 'Code at the inspected block matches verified source.' : check.status === 'mismatch' ? 'Verified source and onchain bytecode differ. Stop and investigate.' : check.protocolReplacement ? `${check.protocolReplacement.label}. Its bytecode matches the client configuration, but no source provider verified that code.` : evidenceHeadline(check) || check.reason;
    const technical = `<details><summary>Technical evidence</summary><p>${esc(check.reason)} · block ${esc(check.blockTag)}${check.bytecodeHash ? `<br>Runtime bytecode hash: <span class="mono">${esc(check.bytecodeHash)}</span>` : ''}</p>${abi}${proxy}${planned}</details>`;
    return `<div class="item">${badge}<div class="item-content"><strong class="mono">${esc(check.address)}</strong><p>${esc(plainResult)}${safeExternalUrl(check.source) ? `<br><a href="${esc(safeExternalUrl(check.source))}" target="_blank" rel="noopener noreferrer">Inspect ${check.status === 'explorer_abi' ? 'explorer ABI record' : 'verified source'}</a>` : ''}</p>${evidenceHtml(check.sourceEvidence)}${observedUpgrade}${technical}</div></div>`;
  }).join('');
  const archiveNextStep = summary.tone === 'partial' ? `<div class="next-step"><strong>To verify code at execution time</strong><p>${publicFacing ? 'This service needs an archive-capable RPC for this network. The service operator must add one; clicking again on the current public RPC will not change this result. You can also run the open-source tool locally with an archive RPC.' : `Set RPC_URL_${esc(String(r.network ?? '').toUpperCase())} to an archive-capable endpoint, restart the local service, and inspect this transaction again. Clicking again with the same RPC will not change this result.`}</p></div>` : '';
  const action = publicMode ? ['pass', 'partial', 'fail'].includes(summary.tone) ? '' : '<p class="meta">The public demo checks at most four targets per selected transaction. For an unchecked target, run the open-source tool with your own RPC.</p>' : ['pass', 'partial', 'fail'].includes(summary.tone) ? '' : `<div class="simulation-action"><button type="button" id="verify-targets">${checks.length ? 'Check bytecode again' : 'Check target bytecode'}</button><p>Asks this network’s RPC for runtime bytecode and compares it with Sourcify or a supported Blockscout explorer. Etherscan and OKLink can supply an ABI when no matching bytecode source is available; those labels stay unconfirmed.</p></div>`;
  const summaryBadge = summary.tone === 'partial' ? '<span class="pill partial">Past code unchecked</span>' : summary.tone === 'unverified' ? '<span class="pill unverified">Not checked</span>' : pill(summary.tone);
  return `<div class="verification-summary verification-${summary.tone}">${summaryBadge}<div><strong>${esc(summary.label)}</strong><p>${esc(summary.detail)}</p></div></div>${abiNotice}${confirmedNotice}${routeNotice}${retryNote ? `<div class="next-step" role="status">${esc(retryNote)}</div>` : ''}${rows}${archiveNextStep}${action}`;
}
function tokenMetadata(root) {
  const tokens = new Map();
  const visit = node => {
    if (node.token?.address && /^[A-Za-z0-9.$_+-]{1,16}$/.test(node.token.symbol ?? '') && Number.isInteger(node.token.decimals) && node.token.decimals >= 0 && node.token.decimals <= 36) tokens.set(node.token.address.toLowerCase(), node.token);
    for (const child of node.children ?? []) visit(child);
  };
  if (root) visit(root);
  return tokens;
}
function formatRawToken(raw, token) {
  if (!token || !/^\d{1,78}$/.test(String(raw))) return String(raw);
  const digits = BigInt(raw).toString().padStart(token.decimals + 1, '0');
  const whole = token.decimals ? digits.slice(0, -token.decimals) : digits;
  const fraction = token.decimals ? digits.slice(-token.decimals).replace(/0+$/, '') : '';
  return `${whole}${fraction ? `.${fraction}` : ''} ${token.symbol}`;
}
function mappedStorage(effect, token) {
  if (effect.label !== 'balanceOf' || String(effect.before).length > 12000 || String(effect.after).length > 12000) return '';
  try {
    const before = JSON.parse(effect.before);
    const after = JSON.parse(effect.after);
    if (!before || !after || Array.isArray(before) || Array.isArray(after) || typeof before !== 'object' || typeof after !== 'object') return '';
    const addresses = [...new Set([...Object.keys(before), ...Object.keys(after)])];
    if (addresses.length > 20 || !addresses.every(address => /^0x[0-9a-fA-F]{40}$/.test(address) && /^\d{1,78}$/.test(String(before[address] ?? '0')) && /^\d{1,78}$/.test(String(after[address] ?? '0')))) return '';
    return `<div class="storage-map">${addresses.filter(address => String(before[address] ?? '0') !== String(after[address] ?? '0')).map(address => `<div><code>${esc(address)}</code><span>${esc(formatRawToken(before[address] ?? '0', token))} → ${esc(formatRawToken(after[address] ?? '0', token))}</span></div>`).join('')}</div>`;
  } catch { return ''; }
}
function effectHtml(effect, tokens = new Map()) {
  const token = tokens.get(String(effect.address).toLowerCase());
  if (effect.kind === 'asset_transfer') {
    const title = effect.label === 'Transfer' ? 'Token transfer' : `${effect.label || 'Asset'} transfer`;
    return `<div class="item effect-transfer"><span class="pill info">movement</span><div class="item-content"><strong>${esc(title)}</strong><div class="effect-amount">${esc(effect.amount || 'Amount unavailable')}${token ? ` <span>${esc(token.symbol)}</span>` : ''}</div><div class="effect-parties"><div><small>From</small><code>${esc(effect.before || 'unknown')}</code></div><div><small>To</small><code>${esc(effect.after || 'unknown')}</code></div></div><p class="effect-source">Token contract ${esc(effect.address || 'unknown')}${token ? ' · symbol reported by contract via RPC; identity unverified' : ''}</p></div></div>`;
  }
  const title = effect.kind === 'native_balance' ? 'Native balance (wei)' : `${effect.label || 'Storage slot'} changed`;
  const hasValues = effect.before != null && effect.after != null && effect.before !== '' && effect.after !== '';
  const mapped = hasValues ? mappedStorage(effect, token) : '';
  const values = hasValues ? `${esc(short(effect.before))} → ${esc(short(effect.after))}` : 'Before/after values unavailable';
  const detail = hasValues ? `<details><summary>Raw before and after values</summary><div class="raw mono">Before: ${esc(effect.before)}<br>After: ${esc(effect.after)}</div></details>` : '';
  return `<div class="item effect-storage">${pill(effect.severity)}<div class="item-content"><strong>${esc(title)}</strong><p class="mono">${esc(effect.address || 'Address unavailable')}${mapped ? '' : `<br>${values}`}</p>${mapped}${token && mapped ? '<p class="effect-source">Amounts use symbol and decimals reported by this contract via RPC; token identity is unverified.</p>' : ''}${detail}</div></div>`;
}
function measuredEffectsHtml(r, emptyText) {
  const tokens = tokenMetadata(r.call);
  const groups = [
    ['Simulated asset movements', r.effects.filter(effect => effect.kind === 'asset_transfer')],
    ['Simulated native balance changes', r.effects.filter(effect => effect.kind === 'native_balance')],
    ['Simulated storage changes', r.effects.filter(effect => !['asset_transfer', 'native_balance'].includes(effect.kind))],
  ].filter(([, effects]) => effects.length);
  const main = groups.length ? `<p class="effect-intro">These are effects returned by one Tenderly simulation. A transfer shown here is an observed simulation result, not a separate safety warning or proof of the historical execution.</p>${groups.map(([title, effects]) => `<div class="effect-group"><h4>${title} <span>${effects.length}</span></h4>${effects.map(effect => effectHtml(effect, tokens)).join('')}</div>`).join('')}` : `<div class="state-empty"><strong>No measured state changes available</strong><p>${esc(emptyText)}</p></div>`;
  const incomplete = r.simulation?.balanceDataIncompleteCount ? `<div class="notice">${esc(r.simulation.balanceDataIncompleteCount)} native balance diff record(s) lacked before/after values and were not shown as measured changes.</div>` : '';
  const summaries = r.simulation?.balanceSummaryCount ? `<details class="effect-coverage"><summary>About ${esc(r.simulation.balanceSummaryCount)} additional Tenderly balance summaries</summary><p>Tenderly returned balance_change summaries without full balances before and after. They are not native balance diffs. The asset movements and storage changes above come from separate simulation fields.</p></details>` : '';
  return `${main}${incomplete}${summaries}`;
}
function pendingCheckAction(kind) {
  if (kind === 'rpc' || kind === 'bytecode') {
    if (!publicMode) return `<button type="button" class="pending-action" data-pending-action="verify">${kind === 'rpc' ? 'Retry RPC check' : 'Run bytecode check'}</button>`;
    return `<a class="pending-action" href="#${kind === 'rpc' ? 'evidence-checks' : 'target-code'}">View check details</a>`;
  }
  if (kind === 'simulation' && !publicMode && (!communityMode || simulationEnabled)) return '<button type="button" class="pending-action" data-pending-action="simulate">Run simulation</button>';
  const target = ['hash', 'hash_mismatch', 'rpc'].includes(kind) ? 'evidence-checks' : kind === 'decode' ? 'call-path' : ['bytecode', 'archive', 'proxy'].includes(kind) ? 'target-code' : 'simulation-results';
  const label = kind === 'decode' ? 'Review call path' : ['archive', 'proxy'].includes(kind) ? 'View code status' : kind === 'hash' || kind === 'hash_mismatch' ? 'Open hash checks' : 'View limitations';
  return `<a class="pending-action" href="#${target}">${label}</a>`;
}
function confidenceHtml(confidence) {
  if (!confidence) return '';
  const gaps = confidence.gaps ?? [];
  const pendingTitle = gaps.length === 1 ? `Pending check: ${esc(gaps[0].title ?? 'Review missing evidence')}` : `${gaps.length} pending checks`;
  const pending = gaps.length ? `<div class="pending-heading"><strong>${pendingTitle}</strong></div><ul class="pending-checks">${gaps.map(gap => `<li><div><strong>${esc(gap.title ?? 'Review missing evidence')}</strong><p>${esc(gap.label)}</p></div>${pendingCheckAction(gap.kind)}</li>`).join('')}</ul>` : '<p class="checks-complete">All scored checks completed. Review the limitations below.</p>';
  return `<div class="confidence confidence-${esc(confidence.color)}"><div class="confidence-score"><span class="confidence-number">${esc(confidence.score)}<small>/10</small></span><span>Evidence confidence</span></div><div class="confidence-content"><p>How much of this report could be checked. This is not a safety score.</p>${pending}<details><summary>How this was scored</summary><ul>${confidence.reasons.map(reason => `<li>${esc(reason)}</li>`).join('')}</ul></details></div></div>`;
}
function priorityExplanation(risk) {
  // The risk engine already records the evidence behind each priority. Show
  // only the strongest contributing signals, without inventing a narrative.
  const reasons = risk.reasons ?? [];
  const strongestScore = Math.max(0, ...reasons.map(reason => Number(reason.score) || 0));
  const grouped = new Map();
  for (const reason of reasons.filter(reason => Number(reason.score) === strongestScore)) {
    const stage = /^(Scheduled|Called): (.*)$/.exec(reason.message);
    const key = stage?.[2] ?? reason.message;
    const item = grouped.get(key) ?? { message: key, stages: new Set() };
    if (stage) item.stages.add(stage[1]);
    grouped.set(key, item);
  }
  const drivers = [...grouped.values()].slice(0, 3).map(item => item.stages.size === 2 ? `Scheduled and called: ${item.message}` : item.stages.size === 1 ? `${[...item.stages][0]}: ${item.message}` : item.message);
  const why = drivers.length
    ? `<ul>${drivers.map(message => `<li>${esc(message)}</li>`).join('')}</ul>`
    : '<p>No specific driver was returned. Inspect the decoded call path before relying on this priority.</p>';
  return `<div class="priority-explanation"><strong>Why ${esc(risk.reviewPriority)} priority</strong>${why}<small>Based on ${esc(risk.basis || 'the available transaction evidence')}.</small></div>`;
}
function lifecycleStatus(r, stale = false, source = r.evidence?.source) {
  const tx = r.transaction;
  const onchain = source === 'onchain_execution';
  if (tx.isExecuted && tx.isSuccessful === true) return { kind: 'success', label: 'Executed successfully', detail: onchain ? 'Confirmed by the onchain Safe ExecutionSuccess event.' : 'Reported by the transaction source; the execution event has not been checked independently here.' };
  if (tx.isExecuted && tx.isSuccessful === false) return { kind: 'failure', label: 'Executed · Safe call failed', detail: onchain ? 'Confirmed by the onchain Safe ExecutionFailure event. The outer Ethereum transaction may still have succeeded.' : 'Reported by the transaction source; the execution event has not been checked independently here.' };
  if (tx.isExecuted) return { kind: 'unknown', label: 'Executed · outcome unknown', detail: 'An execution is reported, but its Safe success or failure was not established.' };
  if (stale) return { kind: 'stale', label: 'Unexecuted · obsolete nonce', detail: 'No execution is recorded by this source, and its nonce is below the reported current Safe nonce.' };
  if (source === 'safe_api_untrusted') return { kind: 'unsigned', label: 'Unsigned record', detail: 'The Safe service returned this record without a trusted owner signature; no execution is recorded.' };
  if (['safe_api', 'safe_gateway'].includes(source)) return { kind: 'pending', label: 'Pending · not executed', detail: 'The Safe service reports no execution. This does not independently prove the proposal is still executable.' };
  return { kind: 'unconfirmed', label: 'Execution not established', detail: 'The supplied data does not prove that this transaction is queued or executed onchain.' };
}
function lifecycleBadge(state) {
  return `<span class="lifecycle-badge lifecycle-${state.kind}">${esc(state.label)}</span>`;
}
// app.safe.global uses EIP-3770 short names, which differ from internal keys for some chains.
const SAFE_UI_PREFIX = Object.freeze({ pol: 'matic', xlayer: 'okb' });
// The first thing a signer needs: how serious this is, what it does and what
// to check. The numbered steps after it hold the evidence for each line.
function startHereHtml(r, bytecodeStatus) {
  const groups = new Map();
  for (const action of r.risk.actionRatings) {
    const key = `${action.method ?? action.label}|${action.to}|${action.level}`;
    const group = groups.get(key) ?? groups.set(key, { ...action, count: 0 }).get(key);
    group.count++;
  }
  const actions = [...groups.values()].sort((first, second) => second.score - first.score).map(group => `<div class="planned-action">${pill(group.level)}<div><strong>${group.count > 1 ? `${group.count} × ${esc(group.method ?? group.label)}` : esc(group.label)}</strong><p>On <span class="mono">${esc(group.to)}</span>. ${esc(group.reason)}</p></div></div>`).join('');
  const seen = new Set();
  const todo = [];
  const add = (status, text, step) => { if (text && !seen.has(text)) { seen.add(text); todo.push(`<div class="item">${pill(status)}<div class="item-content"><p>${esc(text)}${step ? ` <span class="meta">Evidence in step ${esc(step)}.</span>` : ''}</p></div></div>`); } };
  for (const check of r.checks) if (!['pass', 'ok', 'verified', 'info'].includes(String(check.status).toLowerCase())) add(check.status, `${check.name}: ${check.detail}`, '1');
  for (const reason of r.risk.reasons.filter(item => !/^(Called|Scheduled):/.test(item.message))) add(reason.level, reason.message, '2');
  for (const finding of r.findings) if (['warning', 'critical', 'high'].includes(finding.severity)) add(finding.severity, finding.message, '2');
  if (bytecodeStatus.tone !== 'pass') add(bytecodeStatus.tone, `${bytecodeStatus.label}${bytecodeStatus.detail ? `. ${bytecodeStatus.detail}` : ''}`, '4');
  const checklist = todo.length ? todo.join('') : '<p class="meta">Nothing was flagged. That is not proof of safety.</p>';
  const calls = r.risk.actionRatings.length;
  return `${confidenceHtml(r.confidence)}<div class="risk-summary"><div>${pill(r.risk.level)}<strong>${esc(r.risk.reviewPriority)} review priority</strong><span>${esc(r.risk.impactLevel)} potential impact</span></div>${priorityExplanation(r.risk)}<p>Priority reflects the possible impact of the decoded calls. It does not say the transaction is malicious or prove what will happen onchain.</p></div><h4 class="start-heading">What this transaction does${calls > 1 ? ` · ${calls} calls` : ''}</h4>${actions || '<p class="meta">No decoded action available.</p>'}<h4 class="start-heading">Check before you sign</h4>${checklist}<div class="item"><span class="pill info">Always</span><div class="item-content"><p>Compare the Safe hash shown above with the hash on your signing device. They must be identical.</p></div></div>`;
}
function reportHtml(r, retryNote = '') {
  const tx = r.transaction;
  const exampleContext = r.network === 'eth' && r.hash?.toLowerCase() === featuredExampleHash
    ? `<div class="example-context"><strong>About this example</strong><p>This public Ethereum transaction was linked by the Safe Ecosystem Foundation in its <a href="https://forum.safefoundation.org/t/sep-55-phase-2-fund-safenet-beta-for-safe-token-utility/6967/16" target="_blank" rel="noopener noreferrer">community forum post ↗</a>. It is sample data for this independent review tool, not a partnership or endorsement.</p></div>`
    : '';
  const safeUiKnown = r.network !== 'kat';
  const safeUrl = safeUiKnown ? `https://app.safe.global/home?safe=${encodeURIComponent(`${SAFE_UI_PREFIX[r.network] ?? r.network}:${tx.safe}`)}` : `https://katanascan.com/address/${encodeURIComponent(tx.safe)}`;
  const evidence = r.evidence?.source === 'onchain_execution'
    ? `<div class="notice notice-inset"><strong>Verified from ${esc(r.network)} onchain execution</strong> · block ${esc(r.evidence.blockNumber)}${r.evidence.blockTime ? ` · ${esc(r.evidence.blockTime)}` : ''}<br>Execution transaction: <span class="mono">${esc(r.evidence.executionHash)}</span>. ${r.evidence.discoveredBy === 'etherscan_index' ? 'Located through an indexed Safe event. ' : ''}The call graph comes from its execTransaction calldata. State changes below require a separate trace or simulation.</div>`
    : ['safe_api', 'safe_api_untrusted', 'safe_gateway'].includes(r.evidence?.source)
      ? `<div class="notice notice-inset"><strong>Fetched live from ${r.evidence.source === 'safe_api_untrusted' ? 'Safe Transaction Service (unsigned record)' : r.evidence.source === 'safe_api' ? 'Safe Transaction Service' : 'Safe Client Gateway'}</strong> · ${esc(r.evidence.retrievedAt)}<br>The Safe address, nonce, target and calldata came from this source. The EIP-712 hash is recalculated locally; check the RPC result and any limitations below.</div>`
      : '';
  const actionLabels = new Map(r.actions.map(action => [action.path, action.label]));
  const flow = `<p class="flow-guide">Each call shows decoded calldata, its likely meaning, and how its function name was checked. Open “Source and limits” for full arguments and evidence.</p><div class="flow-map"><div class="flow-origin"><span class="flow-kind">Safe transaction</span><strong>Nonce ${esc(tx.nonce)}</strong><span class="mono">${esc(tx.safe)}</span></div><ul class="flow-root">${flowHtml(r.call, '1', actionLabels)}</ul></div><details class="graph-extra"><summary>Explore this call tree as an interactive graph</summary><div class="graph-shell"><div class="graph-top"><strong>Interactive call graph</strong><span>Drag to pan · scroll or pinch to zoom · select a node</span></div><div class="call-graph" role="img" aria-label="Interactive graph of calls encoded in this Safe transaction"></div><div class="graph-selection" aria-live="polite"></div></div></details>`;
  const actionSummary = r.risk.actionRatings.map(action => `<div class="planned-action">${pill(action.level)}<div><span class="action-stage">${esc(action.stage === 'schedule' ? 'Encoded to schedule' : 'Encoded to call')} · interpretation</span><strong>${esc(action.label)}</strong><p>${esc(action.reason)}</p></div></div>`).join('');
  const riskReasons = r.risk.reasons.filter(reason => !/^(Called|Scheduled):/.test(reason.message)).map(reason => `<div class="semantic-reason">${pill(reason.level)}<span>${esc(reason.message)}</span></div>`).join('');
  const riskHtml = riskReasons;
  const checks = r.checks.map(c => `<div class="item">${pill(c.status)}<div class="item-content"><strong>${esc(c.name)}</strong><p class="mono">${esc(c.detail)}</p></div></div>`).join('');
  const findings = r.findings.length ? r.findings.map(f => `<div class="item">${pill(f.severity)}<div class="item-content"><strong>${esc(f.code)} · call ${esc(f.path)}</strong><p>${esc(f.message)}</p></div></div>`).join('') : '<p class="meta">No known intent pattern matched. This does not establish safety.</p>';
  const emptyEffects = r.simulation?.unavailable ? 'Simulation was unavailable, so no state change was measured.' : r.simulation && r.simulation.stateDiffAvailable === false ? 'The simulation provider did not return a storage diff. Absence of a diff is not evidence of no change.' : r.simulation ? 'The simulation returned no complete storage, balance, or asset changes in its response.' : 'No simulation or execution trace has measured these changes yet.';
  const effects = measuredEffectsHtml(r, emptyEffects);
  const sim = r.simulation ? r.simulation.unavailable ? `<div class="notice">Simulation unavailable: ${esc(r.simulation.unavailable)}</div>` : `<div class="item">${pill(r.simulation.mode === 'conditional_threshold_override' ? 'warning' : r.simulation.success === true ? 'pass' : r.simulation.success === false ? 'fail' : 'unavailable')}<div class="item-content"><strong>${r.simulation.mode === 'conditional_threshold_override' ? 'Conditional preview with temporary 1-of-N threshold' : r.simulation.success === true ? 'Safe execution succeeded in simulation' : r.simulation.success === false ? 'Safe execution failed in simulation' : 'EVM completed; Safe inner result unverified'}</strong><p>Block: ${esc(r.simulation.blockNumber)}${r.simulation.error ? ` · ${esc(r.simulation.error)}` : ''}${!publicFacing && safeExternalUrl(r.simulation.url) ? ` · <a href="${esc(safeExternalUrl(r.simulation.url))}" target="_blank" rel="noopener noreferrer">Open Tenderly trace (project access required)</a>` : ''}</p><p>${r.simulation.mode === 'conditional_threshold_override' ? 'Tenderly temporarily treated the Safe as 1-of-N and simulated an approved-hash signature from a verified owner. This previews one possible call path, not whether the actual owners will approve or the real Safe execution will pass. The override exists only inside this simulation.' : 'The measured effects shown here come from Tenderly’s API response.'} A dashboard trace saved in the service’s project is not publicly accessible unless its owner enables sharing.</p></div></div>` : '<p class="meta">Simulation has not been run for this transaction.</p>';
  const simulateAction = publicMode ? '<p class="meta">Simulation is available in the local tool with your own Tenderly credentials.</p>' : communityMode && !simulationEnabled ? '<p class="meta">Simulation is not configured for this public service. Decode and hash checks remain available.</p>' : `<div class="simulation-action"><button type="button" id="run-simulation">${r.simulation ? 'Run simulation again' : 'Run simulation and inspect state changes'}</button><p>Sends this transaction's calldata and signatures to the configured Tenderly project. The saved simulation covers one chain state and execution path.</p></div>`;
  const bytecodeStatus = targetVerificationSummary(r);
  const lifecycle = lifecycleStatus(r);
  const stage = lifecycle.detail;
  return `<div class="report-header">${networkTagHtml(r)}<div class="safe-identity"><span>SAFE MULTISIG</span><a href="${esc(safeUrl)}" target="_blank" rel="noopener noreferrer" aria-label="${safeUiKnown ? 'Open Safe' : 'Open contract'} ${esc(tx.safe)} on ${safeUiKnown ? 'Safe Global' : 'KatanaScan'}">${esc(tx.safe)} ↗</a><small>${safeUiKnown ? 'Open in Safe' : 'Open in KatanaScan · Safe web UI availability not verified'}</small></div><div class="report-heading">${lifecycleBadge(lifecycle)}<h2>Safe nonce ${esc(tx.nonce)}</h2><span>${esc(stage)}</span></div><div class="hash-line mono">${esc(r.hash)}</div><div class="header-verification">${bytecodeStatus.tone === 'partial' ? '<span class="pill partial">Past code unchecked</span>' : pill(bytecodeStatus.tone)}<span>${esc(bytecodeStatus.label)}</span></div></div>${exampleContext}${upgradeAlertsHtml(r)}${evidence}${r.warnings.map(w => `<div class="notice notice-inset">${esc(w)}</div>`).join('')}${section('Start here · risk and what to check', startHereHtml(r, bytecodeStatus))}${section('1 · Evidence and hash checks', verificationHtml(r))}${section('2 · What this transaction can do', `${riskHtml}${flow}<details class="technical"><summary>Technical details: decoded arguments and raw calldata for this call graph</summary><div class="technical-body">${callHtml(r.call)}${findings}</div></details>`)}${section('3 · Changes encoded in the transaction', `${actionSummary || '<p class="meta">No decoded action available.</p>'}<p class="meta">These are intended calls, not measured state changes. A scheduled call and an execute call can both appear in the same Safe transaction.</p>`)}${section('4 · Target bytecode and verified source', `${upgradeChecksHtml(r)}${targetChecksHtml(r, retryNote)}`)}${section('5 · Measured effects and simulation', `${sim}${effects}${checks}${simulateAction}`)}${section('Transaction facts', `<div class="field-grid">${field('Safe', tx.safe)}${field('Target', tx.to)}${field('Operation', tx.operation === 1 ? 'Delegatecall' : 'Call')}${field('Nonce', tx.nonce)}${field('Value', `${tx.value} wei`)}${field('Execution', lifecycle.label)}</div>`)}${section('What this review cannot prove', '<p class="meta">Decoded calldata shows intended calls. Confirm the Safe hash on the signing device, verify target bytecode and delegatecalls, and inspect a simulation trace for actual state changes. A simulation covers one block and one execution path.</p>')}`;
}
function queueActionSummary(r) {
  const actions = r.actions ?? [];
  if (!actions.length) return r.call.method || r.call.selector;
  const groups = new Map();
  let unnamed = 0;
  for (const action of actions) {
    if (!action.method && /^Unknown call /.test(action.label)) { unnamed += 1; continue; }
    groups.set(action.label, (groups.get(action.label) ?? 0) + 1);
  }
  const named = [...groups].map(([label, count]) => count > 1 ? `${count} × ${label}` : label);
  const shown = named.slice(0, 3);
  if (named.length > shown.length) shown.push(`${named.length - shown.length} more kinds of call`);
  const open = `open it to decode ${unnamed === 1 ? 'it' : 'them'}`;
  const batch = r.call.children?.length ? `${r.call.method?.split('(')[0] ?? 'Batch'} with ${actions.length} ${actions.length === 1 ? 'call' : 'calls'}` : '';
  if (unnamed && !named.length) return batch ? `${batch}, not named in this preview, ${open}` : `${unnamed} ${unnamed === 1 ? 'call' : 'calls'} not named in this preview, ${open}`;
  if (unnamed) shown.push(`${unnamed} ${unnamed === 1 ? 'call' : 'calls'} not named in this preview, ${open}`);
  return `${batch ? `${batch}: ` : ''}${shown.join('; ')}`;
}
function queueHtml(result) {
  const title = result.availability === 'not_safe' ? 'This address does not appear to be a Safe' : result.availability === 'absent' ? 'No Safe contract on this network' : result.scope === 'history' ? 'Executed history' : result.scope === 'both' ? 'Pending and executed' : 'Queued proposals';
  const notices = (result.warnings ?? []).map(warning => `<div class="notice notice-inset notice-inset-both">${esc(warning)}</div>`).join('');
  const choices = result.networks?.length > 1 ? `<div class="network-choices"><strong>Choose a network</strong><div>${result.networks.map(chain => `<button type="button" data-network="${esc(chain)}">${esc(chain)}</button>`).join('')}</div></div>` : '';
  const currentNonce = /^\d+$/.test(String(result.safeState?.nonce ?? '')) ? BigInt(result.safeState.nonce) : null;
  const rows = result.reports.map((report, index) => ({ report, index }));
  const obsolete = currentNonce == null || result.scope === 'history' ? [] : rows.filter(({ report: r }) => !r.transaction.isExecuted && /^\d+$/.test(String(r.transaction.nonce)) && BigInt(r.transaction.nonce) < currentNonce);
  const obsoleteIndexes = new Set(obsolete.map(row => row.index));
  const actionable = rows.filter(row => !obsoleteIndexes.has(row.index));
  const rowHtml = ({ report: r, index }, stale = false) => {
    const lifecycle = lifecycleStatus(r, stale, r.evidence?.source ?? result.source);
    const signatures = !r.transaction.isExecuted && result.safeState?.threshold != null ? ` · ${r.transaction.confirmations?.length ?? 0}/${result.safeState.threshold} confirmations reported by service` : '';
    return `<div class="queue-row${stale ? ' queue-row-obsolete' : ''}" data-index="${index}" role="button" tabindex="0">${lifecycleBadge(lifecycle)}${pill(r.risk.reviewPriority)}<strong class="mono">${esc(r.hash)}</strong><p>${esc(lifecycle.detail)} · ${esc(r.network)} · Nonce ${esc(r.transaction.nonce)}${signatures} · ${esc(queueActionSummary(r))} · ${esc(r.risk.impactLevel)} potential impact</p></div>`;
  };
  const count = obsolete.length ? `${actionable.length} at or above reported Safe nonce ${currentNonce} · ${obsolete.length} obsolete in this page` : `${rows.length} shown`;
  const header = `<div class="queue-header"><h2>${title}</h2><div class="meta mono">${esc(result.safe)} · ${esc(result.networks?.join(', ') ?? result.network)} · ${count} · ${esc(result.source === 'safe_api_untrusted' ? 'Safe Transaction Service · unsigned record' : result.source)}${result.truncated ? ' · more may exist' : ''}</div></div>`;
  const explanation = rows.length ? `<div class="queue-explanation">This list is a preview from the transaction source. Select a transaction to check its target code through RPC and review the full call path.${result.scope !== 'history' ? ' “Unexecuted” means the source has no execution recorded. A nonce below the reported current Safe nonce cannot execute if that nonce is accurate; confirm it independently onchain. Priority labels describe potential impact if executed, not whether a proposal is malicious.' : ''}</div>` : '';
  const empty = result.availability === 'not_safe' ? `<div class="empty"><h2>Unsupported address</h2><p>The selected RPC found a contract, but its owner and threshold views did not behave like a supported Safe. Check the address and network before trying again.</p></div>` : result.availability === 'absent' ? `<div class="empty"><h2>No Safe contract on ${esc(result.network)}</h2><p>The selected RPC found no bytecode at this address on this network. It may be a regular wallet or the wrong network. This tool will not silently switch chains.</p></div>` : result.availability === 'unavailable' ? `<div class="empty"><h2>Queue source unavailable</h2><p>${result.source === 'tenderly_storage' ? 'The monitor JSON did not contain complete transaction details for this filter.' : 'Neither Safe Transaction Service nor Safe Client Gateway returned the offchain proposals. The notice above shows both responses.'}</p></div>` : `<div class="empty"><h2>No ${esc(title.toLowerCase())} in the returned range</h2><p>Check the coverage notice above before interpreting an empty list.</p></div>`;
  const staleSection = obsolete.length ? `<details class="obsolete-list"><summary>${obsolete.length} obsolete proposals in this page · nonce below ${currentNonce}</summary><p>Kept for historical review. They are still marked unexecuted by the service, but their nonce is below the current nonce reported by the same source.</p>${obsolete.map(row => rowHtml(row, true)).join('')}</details>` : '';
  return `${header}${choices}${notices}${explanation}${actionable.map(row => rowHtml(row)).join('')}${!actionable.length && obsolete.length ? '<div class="queue-explanation">No proposals at or above the current Safe nonce were returned.</div>' : ''}${staleSection}${!rows.length ? empty : ''}`;
}
function builderHtml(r) {
  const actions = r.risk.actionRatings.map(action => `<div class="semantic-action">${pill(action.level)}<div><strong>${action.stage === 'schedule' ? 'Would schedule' : 'Would execute'}: ${esc(action.label)}</strong><p>${esc(action.reason)}<br><span class="mono">${esc(action.to)}</span></p></div></div>`).join('');
  const comparison = `<div class="item">${pill(r.comparison.status)}<div class="item-content"><strong>Safe hash and JSON comparison</strong><p>${esc(r.comparison.detail)}${r.comparison.safeHash ? `<br>Verified hash: <span class="mono">${esc(r.comparison.safeHash)}</span> · nonce ${esc(r.comparison.nonce)}` : ''}</p></div></div>`;
  const findings = r.findings.map(f => `<div class="item">${pill(f.severity)}<div class="item-content"><strong>${esc(f.code)} · call ${esc(f.path)}</strong><p>${esc(f.message)}</p></div></div>`).join('');
  return `<div class="report-header">${pill('BUILDER PLAN')}<h2>${esc(r.name)}</h2><div class="meta mono">Safe: ${esc(r.safe ?? 'not supplied')} · chain ${esc(r.chainId)} · ${r.calls.length} top-level calls</div></div>${r.warnings.map(w => `<div class="notice notice-inset">${esc(w)}</div>`).join('')}${section('Safe hash comparison', `${comparison}<p class="meta">A Builder export omits Safe nonce and gas fields. Its metadata checksum is not a Safe transaction hash.</p>`)}${section('What the JSON plans to do', `<div class="risk-summary"><div>${pill(r.risk.reviewPriority)}<strong>${esc(r.risk.reviewPriority)} review priority</strong><span>${esc(r.risk.impactLevel)} potential impact · decoded JSON only</span></div>${priorityExplanation(r.risk)}<p>${esc(r.risk.note)}</p></div>${actions}`)}${section('Decoded call path', `${r.calls.map(callHtml).join('')}${findings}`)}${section('What this review cannot prove', '<p class="meta">This is an unsigned Builder plan. To compare it with a Safe transaction, enter its Safe hash above. A pending hash needs the Safe Transaction Service; a recent executed hash can also be found through Ethereum RPC.</p>')}`;
}
// ---- Report views -------------------------------------------------------
// One report, three ways to read it: a guided walk through its sections, the
// complete report, or the raw data behind both. Nothing is sent anywhere:
// the saved file and the print view are built in this browser.
const GUIDED_STEPS = [
  ['Start here', 'Start here', 'The short answer: how much could be checked, how serious the calls are, what they do and what to check. The steps after this one hold the evidence.'],
  ['1 ·', 'Hash', 'Your signing device shows a hash. This step recalculates it from the transaction fields, so an altered interface cannot fake it. Compare it with the hash on your device.'],
  ['2 ·', 'Action', 'This is what the calldata does, in plain words. It is the part an attacker disguises, so read it here and not in the signing interface.'],
  ['3 ·', 'Changes', 'These are the changes the calls ask for. They are intended calls, not measured results.'],
  ['4 ·', 'Contracts', 'A call is only as safe as the code that runs it. Each source says separately whether it verified the code at this address.'],
  ['5 ·', 'Effects', 'A simulation shows what would change in one block, on one path. It adds evidence; it does not prove safety.'],
  ['Transaction facts', 'Facts', 'The raw fields of this Safe transaction.'],
  ['What this review cannot prove', 'Limits', 'What still needs your own check before you sign.'],
];
const REPORT_VIEWS = ['guided', 'complete', 'raw'];
function guidedStepFor(title) {
  const known = GUIDED_STEPS.find(([prefix]) => String(title).startsWith(prefix));
  return known ? { label: known[1], why: known[2] } : { label: String(title), why: '' };
}
// Raw data is never remembered: a later review that opened on a wall of JSON
// looked like a broken page.
function storedReportView() {
  try { const value = localStorage.getItem('reportView'); return REPORT_VIEWS.includes(value) && value !== 'raw' ? value : 'complete'; } catch { return 'complete'; }
}
function reportViewBarHtml(view = 'complete') {
  const button = (name, label) => `<button type="button" data-view="${name}" aria-pressed="${name === view}">${label}</button>`;
  return `<div class="view-bar"><div class="view-switch" role="group" aria-label="How to read this report">${button('complete', 'Complete')}${button('guided', 'Step by step')}${button('raw', 'Raw data')}</div><div class="view-actions"><button type="button" class="secondary-action" data-report-action="download">Save report file</button><button type="button" class="secondary-action" data-report-action="print">Print or save as PDF</button></div><p class="view-note" role="status"></p></div>`;
}
// A saved report is a self-contained file: the report as shown, its styles,
// and the raw data. "<" is escaped inside the data block so no transaction
// field can close the script element.
function exportReportHtml(result, css, skin, savedAt, theme = 'dark') {
  const data = JSON.stringify(result).replace(/</g, '\\u003c');
  const styles = String(css).replace(/<\/style/gi, '<\\/style');
  return `<!doctype html><html lang="en" data-skin="${esc(skin)}" data-theme="${theme === 'light' ? 'light' : 'dark'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Safe Tx Lens report · ${esc(result.hash ?? '')}</title><style>${styles}\nbutton,.view-bar,.guided-steps,.guided-pager,.guided-why{display:none!important}.report-section[hidden]{display:block!important}.export-note{max-width:1100px;margin:18px auto;padding:0 18px;font-size:13px}main.results{max-width:1100px;margin:0 auto 40px;padding:0 18px}</style></head><body><p class="export-note">Saved from Safe Tx Lens on ${esc(savedAt)}. This file is a copy of the report as it was shown. It was built in your browser and was not stored by the service. A report cannot prove a transaction is safe: confirm the hash on your signing device.</p><main class="results"><div id="report">${reportHtml(result)}</div></main><script type="application/json" id="report-data">${data}</script></body></html>`;
}
async function saveReportFile(result, note) {
  try {
    const skin = document.documentElement.dataset.skin === 'modern' ? 'modern' : 'retro';
    const css = (await Promise.all(['/web/style.css', `/web/skins/${skin}.css`].map(url => fetch(url).then(response => response.ok ? response.text() : '')))).join('\n');
    const file = new Blob([exportReportHtml(result, css, skin, new Date().toISOString(), document.documentElement.dataset.theme)], { type: 'text/html' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = `safe-tx-lens-${String(result.network ?? 'report')}-${String(result.hash ?? '').slice(0, 10)}.html`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
    note.textContent = 'Report file built in your browser. Nothing was uploaded or stored.';
  } catch { note.textContent = 'Could not build the file here. Use Print or save as PDF instead.'; }
}
function setupReportViews(result) {
  report.insertAdjacentHTML('afterbegin', reportViewBarHtml(storedReportView()));
  const sections = [...report.querySelectorAll('.report-section')];
  if (!sections.length) return;
  const bar = report.querySelector('.view-bar');
  const note = bar.querySelector('.view-note');
  const steps = document.createElement('ol');
  steps.className = 'guided-steps';
  const whys = [];
  sections.forEach((section, index) => {
    const heading = section.querySelector('h3');
    const step = guidedStepFor(heading?.textContent ?? `Step ${index + 1}`);
    // The help box repeats each mark, so read marks from the body only.
    const help = section.querySelector('.status-help');
    const body = [...section.children].filter(child => child !== help && child !== heading).map(child => child.outerHTML).join('');
    const informational = ['Facts', 'Limits'].includes(step.label);
    const state = informational ? 'info' : stepState(statusesIn(body));
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.step = String(index);
    const dot = document.createElement('span');
    dot.className = `step-dot step-${state}`;
    dot.setAttribute('aria-hidden', 'true');
    dot.textContent = { ok: '✓', fail: '✕', attention: '!', incomplete: '?', info: String(index + 1) }[state];
    const text = document.createElement('span');
    text.className = 'step-text';
    const label = document.createElement('span');
    label.textContent = step.label;
    const caption = document.createElement('small');
    caption.textContent = STATUS_CAPTION[state];
    text.append(label, caption);
    button.setAttribute('aria-label', `${step.label}: ${STATUS_CAPTION[state]}`);
    button.append(dot, text);
    item.append(button);
    steps.append(item);
    if (step.why && heading) { const why = document.createElement('p'); why.className = 'guided-why'; why.textContent = step.why; heading.insertAdjacentElement('afterend', why); whys.push(why); }
  });
  bar.insertAdjacentElement('afterend', steps);
  const legend = document.createElement('p');
  legend.className = 'guided-legend';
  legend.textContent = '✓ Checked   ! Read carefully: powerful but not necessarily wrong   ? Not fully checked: evidence missing   ✕ Failed: do not sign yet';
  steps.insertAdjacentElement('afterend', legend);
  const pager = document.createElement('div');
  pager.className = 'guided-pager';
  const back = document.createElement('button'); back.type = 'button'; back.className = 'secondary-action'; back.textContent = 'Back';
  const next = document.createElement('button'); next.type = 'button'; next.textContent = 'Next';
  const position = document.createElement('span');
  pager.append(back, position, next);
  report.append(pager);
  const raw = document.createElement('div');
  raw.className = 'raw-view';
  raw.hidden = true;
  report.append(raw);
  let view = storedReportView();
  let step = 0;
  const apply = () => {
    sections.forEach((section, index) => { section.hidden = view === 'raw' || (view === 'guided' && index !== step); });
    whys.forEach(why => { why.hidden = view !== 'guided'; });
    steps.hidden = pager.hidden = legend.hidden = view !== 'guided';
    raw.hidden = view !== 'raw';
    if (view === 'raw' && !raw.firstChild) {
      const copy = document.createElement('button'); copy.type = 'button'; copy.className = 'secondary-action'; copy.textContent = 'Copy JSON';
      const pre = document.createElement('pre'); pre.className = 'raw-json'; pre.tabIndex = 0; pre.textContent = JSON.stringify(result, null, 2);
      copy.addEventListener('click', () => (navigator.clipboard?.writeText(pre.textContent) ?? Promise.reject()).then(() => { note.textContent = 'JSON copied.'; }, () => { note.textContent = 'Select the text to copy it.'; }));
      const lead = document.createElement('p'); lead.className = 'meta'; lead.textContent = 'The exact data behind the other two views, as returned for this inspection.';
      raw.append(lead, copy, pre);
    }
    bar.querySelectorAll('[data-view]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.view === view)));
    steps.querySelectorAll('[data-step]').forEach(button => { if (Number(button.dataset.step) === step) button.setAttribute('aria-current', 'step'); else button.removeAttribute('aria-current'); });
    back.disabled = step === 0;
    next.disabled = step === sections.length - 1;
    position.textContent = `Step ${step + 1} of ${sections.length}`;
    activeGraph?.resize();
  };
  bar.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => { view = button.dataset.view; try { if (view !== 'raw') localStorage.setItem('reportView', view); } catch {} note.textContent = ''; apply(); }));
  steps.querySelectorAll('[data-step]').forEach(button => button.addEventListener('click', () => { step = Number(button.dataset.step); apply(); }));
  // Back and Next sit under the step, so after a press the new step starts
  // above the screen. Bring its heading to the top and move focus there.
  const showStepStart = () => {
    const section = sections[step];
    const heading = section?.querySelector('h3') ?? section;
    if (!heading) return;
    heading.tabIndex = -1;
    section.scrollIntoView({ block: 'start', behavior: 'instant' });
    heading.focus({ preventScroll: true });
  };
  back.addEventListener('click', () => { step = Math.max(0, step - 1); apply(); showStepStart(); });
  next.addEventListener('click', () => { step = Math.min(sections.length - 1, step + 1); apply(); showStepStart(); });
  // A link inside the report may point at a section the guided view hides.
  report.querySelectorAll('a[href^="#"]').forEach(link => link.addEventListener('click', () => {
    const target = report.querySelector(link.getAttribute('href'));
    const index = target ? sections.findIndex(section => section === target || section.contains(target)) : -1;
    if (index >= 0 && view === 'guided') { step = index; apply(); }
  }));
  bar.querySelector('[data-report-action="download"]').addEventListener('click', () => saveReportFile(result, note));
  bar.querySelector('[data-report-action="print"]').addEventListener('click', () => window.print());
  apply();
}
function showTransactionReport(result, retryNote = '') {
  // Reuse the already resolved transaction for simulation. A queue row may
  // have come from a monitor even when a fresh Safe API lookup hits quota.
  activeReportInput = result.transaction;
  activeReportNetwork = result.network;
  activeReportEvidence = result.evidence ?? null;
  activeReportTargetChecks = result.targetChecks ?? null;
  report.innerHTML = reportHtml(result, retryNote);
  showCallGraph(result);
  setupReportViews(result);
  report.querySelectorAll('[data-approved-hash]').forEach(button => button.addEventListener('click', () => {
    inputMode.value = 'hash';
    input.value = button.dataset.approvedHash;
    network.value = button.dataset.approvedNetwork;
    updateWizard();
    inspect({ overrideInput: button.dataset.approvedHash, overrideNetwork: button.dataset.approvedNetwork });
  }));
  report.querySelector('#run-simulation')?.addEventListener('click', event => {
    event.currentTarget.disabled = true;
    inspect({ overrideInput: activeReportInput, overrideNetwork: activeReportNetwork, simulate: true });
  });
  report.querySelector('#verify-targets')?.addEventListener('click', event => {
    event.currentTarget.disabled = true;
    inspect({ overrideInput: activeReportInput, overrideNetwork: activeReportNetwork, verifyTargets: true, retryTargets: true });
  });
  report.querySelectorAll('[data-pending-action]').forEach(button => button.addEventListener('click', event => {
    event.currentTarget.disabled = true;
    if (event.currentTarget.dataset.pendingAction === 'simulate') inspect({ overrideInput: activeReportInput, overrideNetwork: activeReportNetwork, simulate: true });
    else inspect({ overrideInput: activeReportInput, overrideNetwork: activeReportNetwork, verifyTargets: true, retryTargets: true });
  }));
}
// A failed request must say what stopped it: our quota (JSON with a code),
// an edge or proxy in front of the service (HTML or empty body), or no
// connection at all. Never a bare "Failed to fetch".
function waitText(seconds) {
  const total = Math.max(1, Math.ceil(Number(seconds) || 0));
  const parts = [[Math.floor(total / 86400), 'day'], [Math.floor(total % 86400 / 3600), 'h'], [Math.floor(total % 3600 / 60), 'min'], [total % 60, 's']];
  return parts.filter(([value]) => value).map(([value, unit]) => unit === 'day' ? `${value} day${value === 1 ? '' : 's'}` : `${value} ${unit}`).join(' ');
}
function retryHint(seconds) {
  if (!Number.isFinite(Number(seconds)) || Number(seconds) <= 0) return '';
  const at = new Date(Date.now() + Number(seconds) * 1000);
  return `Available again in ${waitText(seconds)} (about ${at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} your time).`;
}
async function readServiceFailure(response) {
  const text = typeof response.text === 'function' ? await response.text().catch(() => '') : '';
  let body = null;
  if (text) { try { body = JSON.parse(text); } catch {} }
  else if (typeof response.json === 'function') body = await response.json().catch(() => null);
  const header = Number(response.headers?.get?.('retry-after'));
  const retryAfterSeconds = body?.retryAfterSeconds ?? (Number.isFinite(header) && header > 0 ? header : null);
  if (body?.error) return Object.assign(new Error(body.error), { code: body.code ?? (response.status === 429 ? 'USAGE_LIMIT' : 'SERVICE_ERROR'), limitScope: body.limitScope ?? null, simulationScope: body.simulationScope ?? 'daily', incidentId: body.incidentId ?? null, retryAfterSeconds });
  const cloudflare = /cloudflare|cf-ray|cf-error|cdn-cgi/i.test(text) || Boolean(response.headers?.get?.('cf-ray'));
  const cfCode = /error code:?\s*(1\d{3})|cf-error-code[^0-9]*(\d{4})/i.exec(text);
  const code = cfCode?.[1] ?? cfCode?.[2] ?? null;
  const via = cloudflare ? `Cloudflare${code ? ` error ${code}` : ''}, HTTP ${response.status}` : `HTTP ${response.status}`;
  if (response.status === 429 || code === '1015') return Object.assign(new Error(`The request was rate limited before it reached safetxlens.org (${via}). This limit is not this service's quota; it comes from the network edge or a proxy between you and the service, often shared by everyone behind the same VPN or office IP.`), { code: 'EDGE_RATE_LIMITED', retryAfterSeconds });
  if (response.status === 403 || /^10(0\d|1\d|2\d)$/.test(code ?? '') || /just a moment|attention required|access denied|blocked/i.test(text)) return Object.assign(new Error(`The request was blocked before it reached safetxlens.org (${via}). A security check, firewall, VPN or company proxy is refusing it. If you are on a company network or VPN, try without it or ask its administrator to allow safetxlens.org.`), { code: 'EDGE_BLOCKED' });
  if ([502, 503, 504, 520, 521, 522, 523, 524, 525, 526].includes(response.status)) return Object.assign(new Error(`safetxlens.org is not responding right now (${via}). The service may be restarting or overloaded.`), { code: 'ORIGIN_UNAVAILABLE', retryAfterSeconds: retryAfterSeconds ?? 30 });
  return Object.assign(new Error(`The service returned an unexpected response (${via}).`), { code: 'SERVICE_ERROR' });
}
function networkFailure(error) {
  return Object.assign(new Error(`Your browser could not connect to safetxlens.org (${error?.message || 'network error'}). Check your connection. A VPN, company firewall or content filter may be blocking this site; it is a new domain, which some filters block by default.`), { code: 'NETWORK_UNREACHABLE' });
}
const FAILURE_TITLES = {
  HUMAN_CHECK_FAILED: 'The bot check did not pass', HUMAN_CHECK_REQUIRED: 'The bot check did not pass',
  ip_daily: 'Your daily request limit is used up', ip_minute: 'Too many requests in a short time', service_daily: 'Daily service capacity reached',
  service_monthly: 'Monthly service capacity reached', busy: 'The service is busy', EDGE_RATE_LIMITED: 'Rate limited before reaching the service',
  EDGE_BLOCKED: 'Blocked before reaching the service', ORIGIN_UNAVAILABLE: 'The service is not responding', NETWORK_UNREACHABLE: 'Could not reach safetxlens.org',
  UPSTREAM_LIMITED: 'Safe is at its request limit', SERVICE_BUSY: 'The service is busy',
};
// Browser check (Cloudflare Turnstile). Present only when the server enabled
// it. One check yields a pass kept in memory for this tab; nothing is stored.
const turnstileSiteKey = document.body.dataset.turnstileSitekey || '';
let humanPass = null;
let humanPassPending = null;
function humanCheckFailure(message) { return Object.assign(new Error(message), { code: 'HUMAN_CHECK_FAILED' }); }
function turnstileToken() {
  return new Promise((accept, reject) => {
    if (!window.turnstile) return reject(humanCheckFailure('The bot check could not load from challenges.cloudflare.com. An ad blocker, VPN or company filter may be blocking it. Allow that address and reload the page.'));
    let slot = document.getElementById('human-check');
    if (!slot) { slot = document.createElement('div'); slot.id = 'human-check'; status.after(slot); }
    let id = null;
    const finish = (settle, value) => { clearTimeout(timer); try { if (id !== null) window.turnstile.remove(id); } catch {} settle(value); };
    const timer = setTimeout(() => finish(reject, humanCheckFailure('The bot check did not finish in time. Reload the page and try again.')), 90000);
    id = window.turnstile.render(slot, {
      sitekey: turnstileSiteKey, appearance: 'interaction-only',
      callback: token => finish(accept, token),
      'error-callback': code => { finish(reject, humanCheckFailure(`The bot check failed (Cloudflare code ${code ?? 'unknown'}). Reload the page and try again.`)); return true; },
    });
  });
}
function ensureHumanPass() {
  if (humanPass && Date.now() < humanPass.expires) return Promise.resolve(humanPass.value);
  humanPassPending ??= (async () => {
    const token = await turnstileToken();
    const response = await fetch('/api/human', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) }).catch(error => { throw networkFailure(error); });
    if (!response.ok) throw await readServiceFailure(response);
    const granted = await response.json();
    humanPass = { value: granted.pass, expires: Date.now() + (granted.expiresInSeconds - 60) * 1000 };
    return humanPass.value;
  })().finally(() => { humanPassPending = null; });
  return humanPassPending;
}
// Every review request goes through here. A pass the server no longer accepts
// (restart, changed IP address) is renewed once, without bothering the user.
async function postInspect(payload) {
  for (let attempt = 0; ; attempt += 1) {
    const headers = { 'Content-Type': 'application/json' };
    if (turnstileSiteKey) headers['X-Human-Pass'] = await ensureHumanPass();
    const response = await fetch('/api/inspect', { method: 'POST', headers, body: JSON.stringify(payload) }).catch(error => { throw networkFailure(error); });
    if (turnstileSiteKey && attempt === 0 && response.status === 403 && (await response.clone().json().catch(() => null))?.code === 'HUMAN_CHECK_REQUIRED') { humanPass = null; continue; }
    return response;
  }
}
async function inspect({ silent = false, overrideInput = null, overrideNetwork = null, simulate = false, verifyTargets = !publicMode && (!communityMode || ['hash', 'json'].includes(selectedInputMode())), retryTargets = false } = {}) {
  const selectedInput = overrideInput ?? importedJson ?? input.value.trim();
  const previousTargetChecks = retryTargets ? activeReportTargetChecks : null;
  const priorEvidence = simulate || verifyTargets ? activeReportEvidence : null;
  const priorHash = simulate || verifyTargets ? activeReportInput?.safeTxHash : null;
  const priorTargetChecks = simulate ? activeReportTargetChecks : null;
  if (!selectedInput) return;
  if (!silent) { submit.disabled = true; status.textContent = simulate ? 'Simulating Safe execution and measuring state changes…' : 'Inspecting Safe data and recalculating hashes…'; }
  try {
    const isJson = selectedInputMode() === 'json';
    const response = await postInspect({ input: selectedInput, network: overrideNetwork ?? selectedNetwork(), scope: scope.value, simulate, verifyTargets, decodeCandidates: true, safeAddress: isJson ? safeAddress.value.trim() || undefined : undefined, safeHash: isJson ? safeHash.value.trim() || undefined : undefined });
    if (!response.ok) throw await readServiceFailure(response);
    const result = await response.json().catch(() => null);
    if (!result) throw Object.assign(new Error('The service returned an unreadable response. Please retry.'), { code: 'SERVICE_ERROR' });
    report.classList.remove('empty');
    document.body.classList.add('has-report');
    if (result.kind === 'builder') { report.innerHTML = builderHtml(result); status.textContent = 'Builder JSON decoded'; }
    else if (result.kind === 'queue') {
      if (['unavailable', 'absent', 'not_safe'].includes(result.availability)) { report.innerHTML = queueHtml(result); status.textContent = result.availability === 'not_safe' ? 'This address does not appear to be a Safe' : result.availability === 'absent' ? 'No Safe contract on selected network' : 'Queue source unavailable'; return; }
      let exitNotice = '';
      if (silent) {
        const current = new Map(result.reports.map(r => [r.hash, `${r.transaction.confirmations?.length ?? 0}:${r.status}`]));
        const changed = [...current].filter(([hash, fp]) => lastFingerprints.get(hash) !== fp).length;
        const disappeared = [...lastFingerprints.keys()].filter(hash => !current.has(hash));
        if (changed || disappeared.length) status.textContent = `${changed} new or changed, ${disappeared.length} left pending queue · ${new Date().toLocaleTimeString()}`;
        lastFingerprints = current;
        if (disappeared.length) {
          const hash = disappeared[0];
          try {
            const finalResponse = await postInspect({ input: hash, network: result.network, scope: scope.value });
            if (finalResponse.ok) {
              const finalReport = await finalResponse.json();
              const label = finalReport.transaction.isExecuted ? lifecycleStatus(finalReport).label : 'No longer pending';
              status.textContent = `${label}: ${hash}`;
              exitNotice = `<div class="notice">${esc(label)}: ${esc(hash)}. Inspect this hash for the full report.</div>`;
            }
          } catch {}
        }
      } else {
        lastFingerprints = new Map(result.reports.map(r => [r.hash, `${r.transaction.confirmations?.length ?? 0}:${r.status}`]));
        status.textContent = `Inspected ${result.reports.length} ${result.scope} transaction(s)`;
      }
      report.innerHTML = exitNotice + queueHtml(result);
      report.querySelectorAll('[data-network]').forEach(button => button.addEventListener('click', () => {
        network.value = button.dataset.network;
        inspect({ overrideInput: result.safe });
      }));
      report.querySelectorAll('.queue-row').forEach(row => {
        const open = () => {
          const selected = result.reports[Number(row.dataset.index)];
          report.innerHTML = '<div class="empty" role="status"><h2>Checking this transaction</h2><p>Reading its target contracts through RPC and checking available source. The full report will appear when those checks finish.</p></div>';
          status.textContent = 'Checking target contracts through RPC…';
          inspect({ overrideInput: selected.transaction, overrideNetwork: selected.network, verifyTargets: !publicMode });
        };
        row.addEventListener('click', open);
        row.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
      });
    } else { if (priorHash?.toLowerCase() === result.hash?.toLowerCase()) { if (priorEvidence) result.evidence = priorEvidence; if (priorTargetChecks?.length) result.targetChecks = priorTargetChecks; } const retryNote = retryTargets ? JSON.stringify(previousTargetChecks) === JSON.stringify(result.targetChecks) ? 'Checked again: no new bytecode evidence. This RPC and Sourcify returned the same result. Review the reason below or use another trusted RPC locally.' : 'Checked again: bytecode evidence changed. Review the updated status and contract details below.' : ''; showTransactionReport(result, retryNote); status.textContent = retryTargets ? 'Bytecode check completed' : simulate ? 'Simulation reviewed' : 'Inspection complete'; if (watch.checked) { watch.checked = false; clearInterval(timer); timer = null; } }
  } catch (error) {
    const recorded = error.incidentId ? `<p class="meta">We recorded this issue to improve the service. Reference: <code>${esc(error.incidentId)}</code></p>` : '';
    const simulationLimited = error.code === 'SIMULATION_LIMIT';
    const limited = simulationLimited || ['USAGE_LIMIT', 'UPSTREAM_LIMITED', 'SERVICE_BUSY'].includes(error.code);
    const quotaLimited = simulationLimited || error.code === 'USAGE_LIMIT';
    const limitTitle = simulationLimited ? `${error.simulationScope === 'monthly' ? 'Monthly' : 'Daily'} simulation limit reached` : FAILURE_TITLES[error.limitScope] ?? FAILURE_TITLES[error.code] ?? 'Request limit reached';
    const edgeTitle = FAILURE_TITLES[error.code];
    const retry = retryHint(error.retryAfterSeconds) ? `<p class="meta"><strong>${esc(retryHint(error.retryAfterSeconds))}</strong></p>` : '';
    const donationAction = donationWalletsAvailable ? '<a href="#community-support">Donate to support capacity</a>' : '<span>Donations open when a wallet is configured</span>';
    const support = quotaLimited ? `<div class="limit-support"><strong>Help us increase public capacity</strong><p>Donations and infrastructure sponsors can fund more transaction lookups, RPC access, and simulations. They do not bypass this limit or guarantee immediate availability.</p><div>${donationAction}<a href="https://x.com/rriescog" target="_blank" rel="noopener noreferrer">Sponsor the service ↗</a></div></div>` : '';
    status.textContent = limited ? limitTitle : edgeTitle ?? (error.code === 'INVALID_OR_UNAVAILABLE_INPUT' || error.code === 'TRANSACTION_UNAVAILABLE' ? 'Check the input or network' : 'Sorry, we could not complete the inspection');
    if (simulate && simulationLimited && activeReportInput) {
      report.querySelector('.simulation-limit-notice')?.remove?.();
      report.insertAdjacentHTML('afterbegin', `<div class="notice simulation-limit-notice" role="alert"><strong>${limitTitle}</strong><p>${esc(error.message)}</p>${retry}${support}</div>`);
      return;
    }
    report.innerHTML = `<div class="empty" role="alert"><h2>${esc(limited ? limitTitle : edgeTitle ?? (error.code === 'INVALID_OR_UNAVAILABLE_INPUT' || error.code === 'TRANSACTION_UNAVAILABLE' ? 'We could not inspect this input' : 'Sorry, something went wrong'))}</h2><p>${esc(error.message)}</p>${retry}${recorded}${support}</div>`;
  }
  finally { submit.disabled = false; }
}
form.addEventListener('submit', event => { event.preventDefault(); inspect(); });
input.addEventListener('input', () => { importedJson = null; updateWizard(); });
function inspectSafe(selectedScope) {
  const primary = input.value.trim();
  let address = /^0x[0-9a-fA-F]{40}$/.test(primary) || primary.startsWith('https://app.safe.global/') ? primary : safeAddress.value.trim();
  if (address.startsWith('https://app.safe.global/')) {
    try {
      const url = new URL(address);
      const safe = url.searchParams.get('safe');
      address = safe ? `https://app.safe.global/home?safe=${encodeURIComponent(safe)}` : '';
    } catch { address = ''; }
  }
  if (!address || !(/^0x[0-9a-fA-F]{40}$/.test(address) || address.startsWith('https://app.safe.global/home?safe='))) { status.textContent = 'Enter a Safe multisig address or Safe URL first'; safeAddress.focus(); return; }
  scope.value = selectedScope;
  inspect({ overrideInput: address });
}
loadPending.addEventListener('click', () => inspectSafe('pending'));
loadHistory.addEventListener('click', () => inspectSafe('history'));
watch.addEventListener('change', () => { if (publicFacing || !loopbackHost) { watch.checked = false; return; } clearInterval(timer); timer = null; watchInput = null; if (watch.checked) { scope.value = 'pending'; watchInput = safeAddress.value.trim() || input.value.trim(); inspect({ overrideInput: watchInput }); timer = setInterval(() => inspect({ silent: true, overrideInput: watchInput }), 30000); } });
scope.addEventListener('change', () => { if (watch.checked && scope.value !== 'pending') { watch.checked = false; clearInterval(timer); timer = null; } });
jsonChoose.addEventListener('click', () => jsonFile.click());
async function importJsonFile(file) {
  if (!file) return;
  try {
    const limit = publicFacing ? 262144 : 5000000;
    if (file.size > limit) throw new Error(`JSON file exceeds ${publicFacing ? '256 KB' : '5 MB'}`);
    const contents = await file.text();
    if (new TextEncoder().encode(contents).length > limit) throw new Error(`JSON file exceeds ${publicFacing ? '256 KB' : '5 MB'}`);
    const parsed = JSON.parse(contents);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Expected a JSON object');
    importedJson = parsed;
    inputMode.value = 'json';
    input.value = `Imported ${file.name.slice(0, 120)}`;
    jsonDropHint.textContent = file.name.slice(0, 120);
    updateWizard();
    if (!safeAddress.value && parsed.meta?.createdFromSafeAddress) safeAddress.value = parsed.meta.createdFromSafeAddress;
    status.textContent = `Imported ${file.name.slice(0, 120)}. Decoding…`;
    await inspect();
  } catch (error) { status.textContent = `Could not import JSON: ${error.message}`; }
}
jsonFile.addEventListener('change', () => importJsonFile(jsonFile.files?.[0]));
for (const name of ['dragenter', 'dragover']) jsonDrop.addEventListener(name, event => { event.preventDefault(); event.stopPropagation(); jsonDrop.classList.add('dragging'); });
jsonDrop.addEventListener('dragleave', event => { event.preventDefault(); event.stopPropagation(); jsonDrop.classList.remove('dragging'); });
jsonDrop.addEventListener('drop', event => {
  event.preventDefault(); event.stopPropagation(); jsonDrop.classList.remove('dragging');
  if (event.dataTransfer?.files?.length !== 1) { status.textContent = 'Choose exactly one JSON file'; return; }
  importJsonFile(event.dataTransfer.files[0]);
});
// Ask for the browser check as soon as the page is ready, so the first review
// does not wait for it. A failure here stays silent: the review asks again and
// explains what went wrong.
if (turnstileSiteKey) ensureHumanPass().catch(() => {});
