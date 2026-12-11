(() => {
  const key = 'la-premium-preview';
  const products = {
    pass: {name: 'Explorer Pass', days: 30},
    annual: {name: 'Explorer Annual'}
  };
  const billing = document.body.hasAttribute('data-billing-enabled');
  let access = {status: document.body.dataset.toolAccess === 'premium' ? 'premium' : 'free'};
  try {
    const saved = JSON.parse(sessionStorage.getItem(key));
    if (!billing && ['free', 'premium', 'expired'].includes(saved?.status)) access = saved;
  } catch {
    // The prototype can still be used when browser storage is unavailable.
  }

  const toolbar = document.getElementById('premium-preview');
  const scenario = document.getElementById('premium-scenario');
  const status = document.getElementById('premium-status');
  const entry = document.getElementById('premium-entry');
  const signIn = document.getElementById('premium-sign-in');
  const signOut = document.getElementById('premium-sign-out');
  const dialog = document.getElementById('premium-dialog');
  const title = document.getElementById('premium-title');
  const prices = document.getElementById('premium-prices');
  const account = document.getElementById('premium-account');
  const reason = document.getElementById('premium-reason');
  const isPremium = () => access.status === 'premium';
  let onUnlock;
  let opener;
  let areaRenderer;

  function updateToolbar() {
    scenario.value = access.status;
    status.textContent = {free: 'Free demo', premium: 'Premium active', expired: 'Access expired'}[access.status];
    status.dataset.access = access.status;
    if (crossSell) crossSell.hidden = isPremium();
    entry.textContent = isPremium() ? 'Account & billing' : access.status === 'expired' ? 'Renew access' : 'See premium plans';
  }

  function setAccess(next) {
    access = next;
    try { if (!billing) sessionStorage.setItem(key, JSON.stringify(next)); } catch {}
    updateToolbar();
    toolbar.dispatchEvent(new Event('premiumchange'));
  }

  function open(message, unlock) {
    if (billing && isPremium()) {
      location.assign('/membership/');
      return;
    }
    opener = document.activeElement;
    onUnlock = unlock;
    prices.hidden = isPremium();
    account.hidden = !isPremium();
    if (isPremium()) {
      title.textContent = 'Account & billing';
      const product = products[access.product] || products.annual;
      const until = new Date(access.until);
      const date = new Intl.DateTimeFormat('en-GB', {dateStyle: 'long', timeZone: 'Europe/London'}).format(until);
      account.querySelector('strong').textContent = product.name;
      account.querySelector('[data-billing-date]').textContent = `Access ends on ${date}`;
      account.querySelector('[data-billing-note]').textContent = 'One-time payment. Access ends automatically.';
    } else {
      title.textContent = access.status === 'expired' ? 'Renew Explorer access' : 'Unlock the full tools';
      reason.textContent = message || (access.status === 'expired'
        ? 'Your premium access has ended. Choose a plan to unlock the full tools again.'
        : 'Choose the access period that fits how you explore London.');
    }
    dialog.showModal();
  }

  function activate(product) {
    const until = new Date();
    if (products[product].days) until.setUTCDate(until.getUTCDate() + products[product].days);
    else {
      const month = until.getUTCMonth();
      until.setUTCFullYear(until.getUTCFullYear() + 1);
      if (until.getUTCMonth() !== month) until.setUTCDate(0);
    }
    setAccess({status: 'premium', product, until: until.toISOString()});
  }

  if (billing) {
    scenario.hidden = true;
    toolbar.querySelector('label[for="premium-scenario"]').hidden = true;
    let timer;
    const toolTier = document.body.dataset.toolAccess;
    const update = () => fetch('/api/membership').then(response => {
      if (response.status === 401) return null;
      if (!response.ok) throw new Error('Membership unavailable');
      return response.json();
    }).then(data => {
      if (data?.managed && signIn && signOut) {
        signIn.textContent = 'My account';
        signOut.hidden = false;
      }
      const tier = data?.membership.tier === 'premium' ? 'premium' : 'free';
      if (toolTier && toolTier !== tier) { location.reload(); return; }
      setAccess({status:tier});
      clearTimeout(timer);
      if (tier === 'premium') {
        const remaining = (data.membership.expiresAt * 1000) - Date.now();
        timer = setTimeout(update, Math.max(800, Math.min(remaining + 400, 60000)));
      }
    }).catch(() => { status.textContent = 'Membership status unavailable'; });
    update();
    window.addEventListener('pageshow', event => { if (event.persisted) update(); });
    if (toolTier) {
      const link = prices.querySelector('a[href="/membership/"]');
      if (link) link.href += '?from=' + encodeURIComponent(location.pathname);
    }
  }
  scenario.addEventListener('change', () => {
    if (scenario.value === 'premium') activate('annual');
    else setAccess({status: scenario.value});
  });
  entry.addEventListener('click', () => open());
  const crossSell = document.querySelector('[data-premium-cross-sell]');
  crossSell?.addEventListener('click', () => open('London Advanced Premium unlocks Bookshops, Charity Shops, Markets, Day Trips, Smart Navigator and London by Mood.'));
  dialog.addEventListener('close', () => {
    if (opener?.isConnected && !opener.hidden && opener.getClientRects().length) opener.focus({preventScroll: true});
    else if (!dialog.contains(document.activeElement) && document.activeElement !== document.body) return;
    else entry.focus({preventScroll: true});
  });
  document.getElementById('premium-close').addEventListener('click', () => dialog.close());
  prices.addEventListener('submit', event => {
    event.preventDefault();
    const unlock = onUnlock;
    activate(new FormData(prices).get('plan'));
    dialog.close();
    if (unlock) unlock();
  });
  updateToolbar();

  window.laPremium = {
    isPremium,
    subscribe: listener => toolbar.addEventListener('premiumchange', listener),
    sample(rows, scope, limit, key = row => row.id) {
      if (isPremium()) return rows;
      return rows.filter(row => window.laPreviewSamples[scope].has(key(row))).slice(0, limit);
    },
    resultGate(host, count, message, unlock) {
      const previous = host.querySelector(':scope > .premium-result-gate');
      if (count <= 0 || isPremium()) {
        previous?.remove();
        return;
      }
      const button = previous || document.createElement('button');
      button.type = 'button';
      button.className = 'premium-gate premium-result-gate';
      button.setAttribute('aria-haspopup', 'dialog');
      button.textContent = `Unlock ${count.toLocaleString('en-GB')} more with London Advanced Premium`;
      button.onclick = () => open(message, unlock);
      if (!previous) host.append(button);
    },
    showShopAreas(layer, shops, leaflet) {
      const cells = new Map();
      for (const {lat, lon} of shops) {
        const row = Math.floor(lat / 0.018);
        const column = Math.floor(lon / 0.029);
        cells.set(`${row},${column}`, [(row + 0.5) * 0.018, (column + 0.5) * 0.029]);
      }
      areaRenderer ??= leaflet.svg();
      for (const center of cells.values()) {
        leaflet.circleMarker(center, {
          renderer: areaRenderer,
          radius: 8, color: '#31594c', fillColor: '#e2efe8', fillOpacity: .85,
          weight: 2, interactive: false, className: 'premium-area-pin'
        }).addTo(layer);
      }
      return [...cells.values()];
    },
    open
  };
})();
