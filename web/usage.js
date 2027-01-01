// Daily totals. Each row is one UTC day of plain counts; the server holds
// nothing about who made a request, what it contained or at what time.
const PROVIDER_COLUMNS = ['safe', 'etherscan', 'sourcify', 'tenderly', 'other'];
const LIMIT_LABELS = {
  busy: 'Another review was running', ip_daily: 'Daily limit per IP', ip_minute: 'Per-minute limit per IP', service_daily: 'Daily capacity of the service',
  service_monthly: 'Monthly capacity of the service', ip_simulation_daily: 'Daily simulations per IP', service_simulation_monthly: 'Monthly simulations of the service',
};
fetch('/api/usage/daily').then(response => response.ok ? response.json() : Promise.reject(new Error('unavailable'))).then(({ days, retentionDays }) => {
  const state = document.getElementById('usage-state');
  if (!days.length) { state.textContent = 'No activity recorded yet.'; return; }
  const number = new Intl.NumberFormat('en');
  const cell = (tag, text) => { const element = document.createElement(tag); element.textContent = text; return element; };
  for (const { date, counts } of days) {
    const total = name => number.format(counts[name] ?? 0);
    const providers = PROVIDER_COLUMNS.map(name => `${total(`${name}.calls`)}${counts[`${name}.limited`] ? ` (${total(`${name}.limited`)} limited)` : ''}`);
    const limits = Object.entries(LIMIT_LABELS).filter(([scope]) => counts[`limit.${scope}`]).map(([scope, label]) => `${label}: ${total(`limit.${scope}`)}`);
    const row = document.createElement('tr');
    row.append(cell('th', date), ...[total('web'), total('mcp'), total('failed'), ...providers, limits.join(', ') || 'None'].map(text => cell('td', text)));
    document.getElementById('usage-days').append(row);
  }
  state.textContent = `Newest first. Days are UTC and are deleted after ${retentionDays} days.`;
  document.getElementById('usage-table').hidden = false;
}).catch(() => { document.getElementById('usage-state').textContent = 'The daily totals could not be loaded. Please try again later.'; });
