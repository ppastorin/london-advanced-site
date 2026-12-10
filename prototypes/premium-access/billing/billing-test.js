(() => {
  const message = document.querySelector("#billing-message");
  const expiry = document.querySelector("#billing-expiry-test");
  const expiryStatus = document.querySelector("#billing-expiry-test-status");
  const start = document.querySelector("#billing-expiry-start");
  const end = document.querySelector("#billing-expiry-clear");
  const setup = document.querySelector("#billing-setup");
  const connect = document.querySelector("#billing-connect");
  const grant = document.querySelector("#billing-grant");
  const clear = document.querySelector("#billing-clear");
  const date = value => new Intl.DateTimeFormat("en-GB", {dateStyle:"medium", timeStyle:"medium", timeZone:"Europe/London"}).format(value * 1000);
  let refreshTimer;

  async function api(path = "", data) {
    const response = await fetch("/api/membership" + path, data ? {
      method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(data)
    } : undefined);
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    return result;
  }

  async function refresh() {
    const data = await api();
    document.querySelector("#billing-account-email").textContent = data.profile.email || "Email unavailable";
    const {membership, expiryTest} = data;
    document.querySelector("#billing-access").textContent = (membership.tier === "premium" ? "Premium" : "Free")
      + (membership.expiresAt ? " · Until " + date(membership.expiresAt) : "");
    setup.hidden = !data.canConnect;
    grant.closest("section").hidden = data.managed;
    grant.querySelector('button[type="submit"]').disabled = false;
    clear.disabled = !data.override;
    expiry.hidden = !data.managed;
    start.hidden = Boolean(expiryTest?.expiresAt);
    start.disabled = !expiryTest?.canStart;
    end.hidden = !expiryTest?.expiresAt;
    expiryStatus.textContent = expiryTest?.expiresAt ? (expiryTest.elapsed
      ? "Test expired. Open the customer portal in this browser to verify Free access."
      : "Test access ends " + date(expiryTest.expiresAt) + " UK time.")
      : "Requires an active paid pass. The Stripe payment stays intact.";
    clearTimeout(refreshTimer);
    if (expiryTest?.expiresAt && !expiryTest.elapsed) refreshTimer = setTimeout(load, (expiryTest.remainingSeconds + 1) * 1000);
    message.textContent = data.syncUnavailable ? "Stripe status could not be verified." : "";
  }

  async function load(action) {
    try {
      if (action) await action();
      await refresh();
    } catch (error) {
      message.textContent = error.message;
      message.focus();
    }
  }

  start.onclick = () => load(() => api("/expiry-test", {action:"start"}));
  end.onclick = () => load(() => api("/expiry-test", {action:"clear"}));
  grant.onsubmit = event => {
    event.preventDefault();
    load(() => api("/grant", {access:grant.elements.access.value, days:Number(grant.elements.days.value)}));
  };
  clear.onclick = () => load(() => api("/grant", {access:"clear"}));
  connect.onsubmit = event => {
    event.preventDefault();
    const key = connect.elements.key.value;
    connect.elements.key.value = "";
    load(() => api("/connect", {key}));
  };
  load();
})();
