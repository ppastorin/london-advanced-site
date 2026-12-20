import { DurableObject } from 'cloudflare:workers';
import { freshState } from './capacity.mjs';
import { TransportCoordinator } from './coordinator.mjs';

// Each provider has a single deterministic coordinator (one for both rail
// products and one for TfL). This is the necessary coordination boundary for
// the provider-wide quota. Unrelated requests stay in the normal site Worker.
class SqliteCapacityStore {
  constructor(storage) {
    this.storage = storage;
    storage.sql.exec('CREATE TABLE IF NOT EXISTS capacity (provider TEXT PRIMARY KEY, body TEXT NOT NULL)');
  }
  read(group) {
    const row = this.storage.sql.exec('SELECT body FROM capacity WHERE provider = ?', group).toArray()[0];
    return row ? JSON.parse(row.body) : freshState();
  }
  update(group, edit) {
    return this.storage.transactionSync(() => {
      const state = this.read(group);
      const previous = JSON.stringify(state);
      const result = edit(state);
      const next = JSON.stringify(state);
      // Unchanged state does not incur a write (including repeated denials).
      if (previous !== next) this.storage.sql.exec('INSERT INTO capacity(provider,body) VALUES (?,?) ON CONFLICT(provider) DO UPDATE SET body=excluded.body', group, next);
      return result;
    });
  }
  sync() { return this.storage.sync(); }
}

export class DepartureDeskTransport extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.transport = new TransportCoordinator(env, new SqliteCapacityStore(ctx.storage), { waitUntil: promise => ctx.waitUntil(promise) });
  }
  // Internal RPC only. No public fetch route or usage administrator HTTP endpoint.
  snapshot(kind, id) { return this.transport.snapshot(kind, id); }
  maintenance(group) { return this.transport.maintenance(group); }
}
