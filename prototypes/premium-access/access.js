(() => {
  const key = 'la-premium-preview';
  const products = {
    pass: {name: 'Explorer Pass', days: 30},
    annual: {name: 'Explorer Annual'}
  };
  let access = {status: 'free'};
  try {
    const saved = JSON.parse(sessionStorage.getItem(key));
    if (['free', 'premium', 'expired'].includes(saved?.status)) access = saved;
  } catch {
    // The prototype can still be used when browser storage is unavailable.
  }

  const toolbar = document.getElementById('premium-preview');
  const scenario = document.getElementById('premium-scenario');
  const status = document.getElementById('premium-status');
  const entry = document.getElementById('premium-entry');
  const dialog = document.getElementById('premium-dialog');
  const title = document.getElementById('premium-title');
  const prices = document.getElementById('premium-prices');
  const account = document.getElementById('premium-account');
  const reason = document.getElementById('premium-reason');
  const isPremium = () => access.status === 'premium';
  let onUnlock;
  let opener;

  function updateToolbar() {
    scenario.value = access.status;
    status.textContent = {free: 'Free demo', premium: 'Premium active', expired: 'Access expired'}[access.status];
    status.dataset.access = access.status;
    entry.textContent = isPremium() ? 'Account & billing' : access.status === 'expired' ? 'Renew access' : 'See premium plans';
  }

  function setAccess(next) {
    access = next;
    try { sessionStorage.setItem(key, JSON.stringify(next)); } catch {}
    updateToolbar();
    toolbar.dispatchEvent(new Event('premiumchange'));
  }

  function open(message, unlock) {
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
      account.querySelector('[data-billing-date]').textContent = product.days ? `Access ends on ${date}` : `Next renewal on ${date}`;
      account.querySelector('[data-billing-note]').textContent = product.days
        ? 'One-time pass. Access ends automatically.'
        : 'Annual subscription. In the billing sandbox, you’ll be able to manage renewal and payment details here.';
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

  scenario.addEventListener('change', () => {
    if (scenario.value === 'premium') activate('annual');
    else setAccess({status: scenario.value});
  });
  entry.addEventListener('click', () => open());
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
    button(label, onClick) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'premium-gate';
      button.setAttribute('aria-haspopup', 'dialog');
      button.append(label);
      const badge = document.createElement('small');
      badge.className = 'premium-badge';
      badge.textContent = 'Premium';
      button.append(' ', badge);
      button.addEventListener('click', onClick);
      return button;
    },
    gate(control, label, message, unlock) {
      const button = this.button(label, () => open(message, unlock));
      control.before(button);
      const sync = () => {
        control.hidden = !isPremium();
        button.hidden = isPremium();
      };
      this.subscribe(sync);
      sync();
    },
    open
  };
})();
