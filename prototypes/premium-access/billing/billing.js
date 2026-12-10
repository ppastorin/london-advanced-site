(() => {
  const access = document.querySelector("#billing-access");
  const message = document.querySelector("#billing-message");
  const records = document.querySelector("#billing-plans-status");
  const checkout = [...document.querySelectorAll("[data-plan]")];
  const grant = document.querySelector("#billing-grant");
  const clear = document.querySelector("#billing-clear");
  const connect = document.querySelector("#billing-connect");
  const setup = document.querySelector("#billing-setup");
  const setupPanel = document.querySelector("#billing-connect-panel");
  const setupLabel = document.querySelector("#billing-connect-label");
  const profile = document.querySelector("#billing-profile");
  const accountEmail = document.querySelector("#billing-account-email");
  const adminLinks = document.querySelector("#billing-admin-links");
  const newsletter = document.querySelector("#billing-newsletter");
  const planWarning = document.querySelector("#billing-plan-warning");
  const expiryPanel = document.querySelector("#billing-expiry-test");
  const expiryStatus = document.querySelector("#billing-expiry-test-status");
  const expiryStart = document.querySelector("#billing-expiry-start");
  const expiryClear = document.querySelector("#billing-expiry-clear");
  let expiryRefresh;
  const names = {pass: "Explorer Pass", annual: "Explorer Annual"};
  let returnParams = new URLSearchParams(location.search);

  async function api(path, data) {
    const response = await fetch("/api/membership" + path, data ? {
      method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(data)
    } : undefined);
    if (!data && response.status === 401) {
      const returnPath = location.pathname + location.search;
      location.replace("/account/?next=" + encodeURIComponent(returnPath));
      throw new Error("Sign in to continue.");
    }
    const body = await response.json();
    if (!response.ok) throw new Error(body.error);
    return body;
  }

  function date(secs, timeStyle = "short") {
    return new Intl.DateTimeFormat("en-GB", {
      dateStyle: "medium", timeStyle, timeZone: "Europe/London"
    }).format(secs * 1000);
  }

  async function refresh() {
    const session = returnParams.get("checkout");
    const data = await api(session ? "?checkout=" + encodeURIComponent(session) : "");
    const m = data.membership;
    accountEmail.textContent = data.profile.email ? "Signed in as " + data.profile.email : "Your sign-in has no email address.";
    profile.elements.name.value = data.profile.name;
    profile.elements.name.disabled = !data.profile.email;
    profile.querySelector("button").disabled = !data.profile.email;
    adminLinks.hidden = !data.admin;
    document.querySelector("#billing-sign-in-settings").hidden = !data.managed;
    document.querySelector("#billing-sign-out").hidden = !data.managed;
    document.querySelector("#billing-grants-section").hidden = data.managed;
    const tier = m.tier === "premium" ? "Premium" : "Free";
    const origin = m.source === "grant" ? "temporary grant" : names[m.plan];
    access.textContent = tier + (origin ? ` · ${origin} until ${date(m.expiresAt)} UK time` : "");
    records.replaceChildren(...data.billing.map(item => {
      const li = document.createElement("li");
      const endLabel = item.active ? "access ends" : item.status === "expired" ? "access ended" : "";
      const end = endLabel && item.expiresAt ? ` · ${endLabel} ${date(item.expiresAt)} UK time` : "";
      const status = {refunded: "Refunded", cancelled: "Cancelled"}[item.status] ?? item.status.replaceAll("_", " ");
      li.textContent = `${names[item.plan]} · ${status}${end}`;
      return li;
    }));
    records.hidden = !records.childElementCount;
    setup.hidden = !data.canConnect;
    setupPanel.open = !data.configured;
    setupLabel.textContent = data.configured ? "Replace test key" : "Enter test key";
    planWarning.hidden = !data.purchaseBlocked;
    const test = data.expiryTest;
    const testing = Boolean(test?.expiresAt);
    expiryPanel.hidden = !test?.canStart && !testing;
    expiryStart.hidden = testing;
    expiryClear.hidden = !testing;
    expiryStatus.textContent = testing
      ? (test.elapsed ? "Test expired. Checkout is paused until you end the test." : "Test access ends " + date(test.expiresAt, "medium") + " UK time.")
      : "Temporarily shorten access on this account in this browser. Your Stripe payment stays unchanged.";
    clearTimeout(expiryRefresh);
    if (testing && !test.elapsed) {
      expiryRefresh = setTimeout(() => run(refreshButton, refresh), (test.remainingSeconds + 1) * 1000);
    }
    checkout.forEach(form => { form.querySelector("button").disabled = !data.configured || data.purchaseBlocked || testing; });
    newsletter.elements.optedIn.checked = data.newsletter.optedIn;
    newsletter.elements.optedIn.disabled = false;
    newsletter.querySelector("button").disabled = false;
    grant.querySelector('button[type="submit"]').disabled = false;
    clear.disabled = !data.override;
    if (data.syncUnavailable) message.textContent = "Stripe status is temporarily unavailable. Refresh to check again.";
    else if (!data.configured) message.textContent = data.managed
      ? "Stripe Checkout is awaiting Sandbox setup."
      : "Stripe Checkout is awaiting Sandbox setup. Temporary grants are available.";
    else if (session) message.textContent = "Returned from Stripe Sandbox. Your current access appears below.";
    else if (returnParams.has("cancelled")) message.textContent = "You left Stripe Checkout. Check the status below or reopen checkout when ready.";
    else message.textContent = "Sandbox membership status is up to date.";
    if (returnParams.size) {
      returnParams = new URLSearchParams();
      history.replaceState(null, "", location.pathname);
    }
  }

  async function run(button, action) {
    button.disabled = true;
    try { await action(); } catch (error) {
      message.textContent = error.message;
      message.focus();
    }
    finally { button.disabled = false; }
  }

  connect.addEventListener("submit", event => {
    event.preventDefault();
    const field = connect.elements.key;
    const key = field.value.trim();
    field.value = "";
    run(event.submitter, async () => {
      await api("/connect", {key});
      await refresh();
    });
  });

  checkout.forEach(form => form.addEventListener("submit", event => {
    event.preventDefault();
    run(event.submitter, async () => { location.assign((await api("/checkout", {plan: form.dataset.plan})).url); });
  }));
  grant.addEventListener("submit", event => {
    event.preventDefault();
    run(event.submitter, async () => {
      const values = new FormData(grant);
      await api("/grant", {access: values.get("access"), days: Number(values.get("days"))});
      await refresh();
    });
  });
  clear.addEventListener("click", async () => {
    clear.disabled = true;
    try { await api("/grant", {access: "clear"}); await refresh(); }
    catch (error) { clear.disabled = false; message.textContent = error.message; }
  });
  profile.addEventListener("submit", event => {
    event.preventDefault();
    run(event.submitter, async () => {
      const saved = await api("/profile", {name: profile.elements.name.value});
      profile.elements.name.value = saved.name;
      message.textContent = "Profile saved.";
      message.focus();
    });
  });
  newsletter.addEventListener("submit", event => {
    event.preventDefault();
    run(event.submitter, async () => {
      await api("/newsletter", {optedIn: newsletter.elements.optedIn.checked});
      message.textContent = "Newsletter preference saved in the sandbox.";
      message.focus();
    });
  });
  expiryStart.addEventListener("click", () => run(expiryStart, async () => {
    await api("/expiry-test", {action: "start"});
    await refresh();
    expiryStatus.scrollIntoView({block: "nearest"});
  }));
  expiryClear.addEventListener("click", () => run(expiryClear, async () => {
    await api("/expiry-test", {action: "clear"});
    await refresh();
  }));
  const refreshButton = document.querySelector("#billing-refresh");
  refreshButton.addEventListener("click", () => run(refreshButton, refresh));
  run(refreshButton, refresh);
})();
