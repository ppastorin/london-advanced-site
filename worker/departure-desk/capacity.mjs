// Fixed coordination identities: rail shares one aggregate budget across both RDM
// subscriptions; TfL shares one across arrivals and line status. The versioned Tube
// station catalogue is deployment metadata and never consumes the live-data budget.
export const DD_BINDING = 'LA_DD_TRANSPORT';
export const DD_GROUPS = Object.freeze(['rail', 'tfl']);
const SECOND = 1000, MINUTE = 60 * SECOND, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
const THRESHOLDS = [50, 75, 90];
const MAX_PENDING_ALERTS = 100;
export const snapshotSpecs = Object.freeze({
  'rail-board': { group: 'rail', ttl: 25, valid: id => /^[A-Z]{3}$/.test(id) },
  // Service IDs originate from the upstream board, not the browser; encode as one path segment.
  'rail-detail': { group: 'rail', ttl: 25, valid: id => id.length > 0 && id.length <= 300 && !/[\x00-\x1f\x7f]/.test(id) },
  'tube-arrivals': { group: 'tfl', ttl: 15, valid: id => /^940GZZLU[A-Z0-9]+$/.test(id) && id.length <= 30 },
  'tram-arrivals': { group: 'tfl', ttl: 30, valid: id => id === 'all' },
  'tram-timetable': { group: 'tfl', ttl: 3600, valid: id => /^940GZZCR[A-Z]{3}:(?:inbound|outbound)$/.test(id) },
  'tube-status': { group: 'tfl', ttl: 60, valid: id => id === 'all' }
});
export function snapshotSpec(kind, id) {
  const spec = Object.hasOwn(snapshotSpecs, kind) && snapshotSpecs[kind];
  return spec && typeof id === 'string' && spec.valid(id) ? spec : null;
}
export function coordinator(env, group) {
  if (!DD_GROUPS.includes(group)) throw new Error('Invalid transport group');
  const binding = env[DD_BINDING];
  if (!binding) throw new Error('Departure Desk coordinator unavailable');
  return binding.getByName('departure-desk-' + group + '-v1');
}
// These are intentionally conservative application budgets, not a claim about
// the account-specific RDM products. Overrides can lower, but not silently raise,
// the provisional ceilings. UTC-day caps reserve storage-operation headroom.
function budget(env, name, fallback) {
  const raw = env[name];
  if (raw === undefined || raw === '') return fallback;
  if (!/^\d+$/.test(String(raw)) || Number(raw) < 1 || Number(raw) > fallback) throw new Error('Invalid Departure Desk budget: ' + name);
  return Number(raw);
}
export function budgetsFor(group, env) {
  if (group === 'rail') return [
    { name: 'minute', span: MINUTE, bucket: SECOND, limit: budget(env, 'LA_DD_RAIL_PER_MINUTE', 100) },
    { name: 'hour', span: HOUR, bucket: MINUTE, limit: budget(env, 'LA_DD_RAIL_PER_HOUR', 4000) },
    { name: 'utc_day', span: DAY, bucket: DAY, fixed: true, limit: budget(env, 'LA_DD_RAIL_PER_DAY', 50000) },
    { name: 'rolling_28_days', span: 28 * DAY, bucket: DAY, limit: budget(env, 'LA_DD_RAIL_PER_28_DAYS', 4000000) }
  ];
  if (group === 'tfl') return [
    { name: 'minute', span: MINUTE, bucket: SECOND, limit: budget(env, 'LA_DD_TFL_PER_MINUTE', env.LA_TFL_APP_KEY ? 400 : 40) },
    { name: 'utc_day', span: DAY, bucket: DAY, fixed: true, limit: budget(env, 'LA_DD_TFL_PER_DAY', 25000) }
  ];
  throw new Error('Invalid transport group');
}
export function freshState() {
  return { windows: {}, cooldownUntil: 0, pending: [], sequence: 0, nextAlertAt: 0, retryCount: 0 };
}
function inspectWindow(state, spec, now) {
  const start = Math.floor(now / spec.bucket) * spec.bucket;
  const window = state.windows[spec.name] ||= { buckets: {}, level: 0, epoch: start };
  const lower = spec.fixed ? start : now - spec.span;
  // Include the entire overlapping bucket; never underestimate a rolling quota
  // at hour/minute boundaries (at most one extra bucket is counted).
  for (const key of Object.keys(window.buckets)) {
    if (spec.fixed ? Number(key) !== start : Number(key) + spec.bucket <= lower) delete window.buckets[key];
  }
  if (spec.fixed && window.epoch !== start) { window.level = 0; window.epoch = start; }
  const count = Object.values(window.buckets).reduce((a, b) => a + b, 0);
  // Hysteresis prevents email storms if utilization oscillates near a threshold.
  if (count < spec.limit * 0.4) window.level = 0;
  let retryAt = spec.fixed ? start + spec.bucket : now + spec.span;
  if (!spec.fixed) {
    const keys = Object.keys(window.buckets).map(Number);
    if (keys.length) retryAt = Math.min(...keys) + spec.bucket + spec.span;
  }
  return { window, start, count, retryAt, spec };
}
export function capacityStatus(state, specs, now) {
  return specs.map(spec => {
    const { count } = inspectWindow(state, spec, now);
    return { window: spec.name, used: count, limit: spec.limit, percent: Math.floor(count * 100 / spec.limit) };
  });
}
export function reserveRequest(state, specs, now) {
  if (state.cooldownUntil > now) return { ok: false, retryAfter: Math.ceil((state.cooldownUntil - now) / SECOND), alerts: [] };
  const windows = specs.map(spec => inspectWindow(state, spec, now));
  const blocked = windows.filter(({count, spec}) => count >= spec.limit);
  if (blocked.length) return { ok: false, retryAfter: Math.max(1, Math.ceil((Math.max(...blocked.map(w => w.retryAt)) - now) / SECOND)), alerts: [] };
  const alerts = [];
  for (const {window, start, count, spec} of windows) {
    window.buckets[start] = (window.buckets[start] || 0) + 1;
    const percent = (count + 1) * 100 / spec.limit;
    for (const threshold of THRESHOLDS) {
      if (percent >= threshold && threshold > window.level) {
        const alert = { id: ++state.sequence, window: spec.name, threshold, used: count + 1, limit: spec.limit, at: now };
        alerts.push(alert);
        state.pending.push(alert);
        window.level = threshold;
      }
    }
  }
  // Persistent delivery retry queue is bounded even during prolonged email outages.
  // Every threshold is also written to structured Worker logs on crossing.
  if (state.pending.length > MAX_PENDING_ALERTS) state.pending.splice(0, state.pending.length - MAX_PENDING_ALERTS);
  return { ok: true, alerts };
}
export function noteCooldown(state, now, seconds) {
  state.cooldownUntil = Math.max(state.cooldownUntil, now + Math.max(1, Number(seconds) || 120) * SECOND);
}
export function acknowledgeAlerts(state, ids) {
  const sent = new Set(ids);
  state.pending = state.pending.filter(a => !sent.has(a.id));
  state.nextAlertAt = 0;
  state.retryCount = 0;
}
export function deferAlerts(state, now) {
  state.retryCount = Math.min(7, state.retryCount + 1);
  state.nextAlertAt = now + Math.min(HOUR, MINUTE * 2 ** state.retryCount);
}
export function alertEmail(group, alerts, env) {
  // Reuse existing encrypted contact addresses; never put recipient data in logs.
  const to = env.CONTACT_DESTINATION, from = env.CONTACT_SENDER;
  if (typeof to !== 'string' || typeof from !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(from)) throw new Error('Alert email not configured');
  const lines = alerts.map(a => `${a.threshold}% — ${a.window}: ${a.used.toLocaleString('en-GB')} / ${a.limit.toLocaleString('en-GB')} requests at ${new Date(a.at).toISOString()}`);
  return { to, from: { email: from, name: 'London Advanced' }, subject: `Departure Desk API usage alert — ${group === 'rail' ? 'National Rail' : 'TfL'}`, text: ['Departure Desk has reached a configured application API budget threshold.', '', ...lines, '', 'Limits apply only to Departure Desk and are conservative until the provider confirms the subscription quotas. At the hard limit, new upstream requests are blocked; fresh cached data remains available.', 'Review Workers logs and the provider dashboard before raising limits.'].join('\n') };
}

// A globally shared, bounded short-lived cache for one provider. Eviction or
// restart can cause a cache miss, but never resets the durable request budget.
export class SnapshotCache {
  constructor({ maxEntries = 1024, maxBytes = 16 * 1024 * 1024 } = {}) {
    this.maxEntries = maxEntries; this.maxBytes = maxBytes; this.entries = new Map(); this.bytes = 0;
  }
  delete(key) { const old = this.entries.get(key); if (old) { this.bytes -= old.size; this.entries.delete(key); } }
  get(key, now) {
    const hit = this.entries.get(key);
    if (!hit) return null;
    if (hit.expiresAt <= now) { this.delete(key); return null; }
    this.entries.delete(key); this.entries.set(key, hit);
    return { ok: true, value: hit.value, expiresAt: hit.expiresAt };
  }
  put(key, value, expiresAt, now) {
    const size = new TextEncoder().encode(JSON.stringify(value)).byteLength;
    this.delete(key);
    for (const [k,v] of this.entries) if (v.expiresAt <= now) this.delete(k);
    if (size > this.maxBytes) return;
    while (this.entries.size >= this.maxEntries || this.bytes + size > this.maxBytes) this.delete(this.entries.keys().next().value);
    this.entries.set(key, { value, expiresAt, size }); this.bytes += size;
  }
}
