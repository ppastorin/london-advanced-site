// The runtime-only class export is kept separate so the site's existing
// Node tests can continue to import worker/index.mjs without Cloudflare modules.
export { default } from './index.mjs';
export { DepartureDeskTransport } from './departure-desk/durable-transport.mjs';
