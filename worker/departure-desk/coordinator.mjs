import { alertEmail, acknowledgeAlerts, budgetsFor, capacityStatus, deferAlerts, DD_GROUPS, noteCooldown, reserveRequest, snapshotSpec, SnapshotCache } from './capacity.mjs';
import { FeedError, fetchTransportJson, transportRequest } from './providers.mjs';

const failure = (code = 'source_unavailable', retryAfter = 0) => ({ ok: false, code, retryAfter });

// The store must perform synchronous atomic updates and confirm persistence
// before an upstream call. Only public transport payloads enter the cache.
export class TransportCoordinator {
  constructor(env, store, {
    now = Date.now, fetchImpl = fetch, waitUntil = promise => { void promise; },
    logger = console, cache = new SnapshotCache()
  } = {}) {
    this.env = env; this.store = store; this.now = now; this.fetchImpl = fetchImpl;
    this.waitUntil = waitUntil; this.logger = logger; this.cache = cache;
    this.inFlight = new Map(); this.flushing = new Map();
  }
  async snapshot(kind, id) {
    const spec = snapshotSpec(kind, id);
    if (!spec) return failure();
    const key = kind + ':' + id;
    const hit = this.cache.get(key, this.now());
    if (hit) return hit; // Serve fresh shared data even when upstream budget is exhausted.
    if (this.inFlight.has(key)) return this.inFlight.get(key);
    // Bound a burst of distinct cache misses, as well as cumulative usage.
    if (this.inFlight.size >= 32) return failure('source_rate_limited', 5);
    const pending = this.load(spec, kind, id, key);
    this.inFlight.set(key, pending);
    try { return await pending; } finally { this.inFlight.delete(key); }
  }
  async load(spec, kind, id, key) {
    const group = spec.group;
    try {
      // Validate configuration before counting an attempt. Provider requests are
      // never constructed from arbitrary browser-supplied URLs or headers.
      const request = transportRequest(this.env, kind, id);
      const budgets = budgetsFor(group, this.env);
      const now = this.now();
      const reservation = this.store.update(group, state => reserveRequest(state, budgets, now));
      if (!reservation.ok) return failure('source_rate_limited', reservation.retryAfter);
      // Persist the reservation before sending any external request. Errors and
      // timeouts still consume an attempt; no refunds or fail-open path.
      await this.store.sync();
      for (const alert of reservation.alerts) {
        this.logger.warn(JSON.stringify({ event: 'departure_desk_quota_alert', group, ...alert }));
      }
      if (reservation.alerts.length) this.waitUntil(this.flushAlerts(group));
      let value;
      try {
        value = await fetchTransportJson(request.url, request.headers, this.fetchImpl, request.allowMissing);
      } catch (error) {
        if (error instanceof FeedError && error.code === 'source_rate_limited') {
          this.store.update(group, state => noteCooldown(state, this.now(), error.retryAfter));
          await this.store.sync();
        }
        throw error;
      }
      const expiresAt = this.now() + spec.ttl * 1000;
      this.cache.put(key, value, expiresAt, this.now());
      return { ok: true, value, expiresAt };
    } catch (error) {
      // Never log upstream URLs, response payloads, service IDs or credentials.
      if (error instanceof FeedError) return failure(error.code, error.retryAfter);
      this.logger.error(JSON.stringify({ event: 'departure_desk_coordinator_error', group }));
      return failure();
    }
  }
  async maintenance(group) {
    if (!DD_GROUPS.includes(group)) return;
    try {
      const now = this.now();
      const state = this.store.read(group);
      const status = capacityStatus(state, budgetsFor(group, this.env), now);
      this.logger.log(JSON.stringify({ event: 'departure_desk_usage', group, windows: status, cooldownUntil: state.cooldownUntil, pendingAlerts: state.pending.length }));
      await this.flushAlerts(group);
    } catch {
      this.logger.error(JSON.stringify({ event: 'departure_desk_maintenance_error', group }));
    }
  }
  async flushAlerts(group) {
    if (this.flushing.has(group)) return this.flushing.get(group);
    const pending = this.deliverAlerts(group);
    this.flushing.set(group, pending);
    try { await pending; } finally { this.flushing.delete(group); }
  }
  async deliverAlerts(group) {
    try {
      const state = this.store.read(group);
      if (!state.pending.length || state.nextAlertAt > this.now()) return;
      const alerts = state.pending.slice(); // Snapshot outbox; new alerts may be added during delivery.
      try {
        await this.env.CONTACT_EMAIL.send(alertEmail(group, alerts, this.env));
        this.store.update(group, latest => acknowledgeAlerts(latest, alerts.map(a => a.id)));
        await this.store.sync();
        this.logger.log(JSON.stringify({ event: 'departure_desk_alert_delivery_accepted', group, count: alerts.length }));
      } catch {
        this.store.update(group, latest => deferAlerts(latest, this.now()));
        await this.store.sync();
        this.logger.error(JSON.stringify({ event: 'departure_desk_alert_delivery_failed', group, count: alerts.length }));
      }
    } catch {
      this.logger.error(JSON.stringify({ event: 'departure_desk_alert_store_error', group }));
    }
  }
}
