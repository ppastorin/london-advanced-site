(() => {
  const access = document.querySelector("#billing-access");
  const message = document.querySelector("#billing-message");
  const records = document.querySelector("#billing-plans-status");
  const checkout = [...document.querySelectorAll("[data-plan]")];
  const profile = document.querySelector("#billing-profile");
  const accountEmail = document.querySelector("#billing-account-email");
  const newsletter = document.querySelector("#billing-newsletter");
  const planWarning = document.querySelector("#billing-plan-warning");
  const cancelCheckout = document.querySelector("#billing-cancel-checkout");
  const community = document.querySelector("#billing-community");
  const communityForm = document.querySelector("#billing-community-form");
  const returnLink = document.querySelector("#billing-return");
  const tool = new URLSearchParams(location.search).get("from");
  const from = ["/bookshops/", "/charity-shops/", "/markets/", "/day-trips/", "/home/smart-navigation/", "/home/london-by-mood/"].includes(tool) ? tool : "";
  if (from) {
    returnLink.querySelector("a").href = from;
    returnLink.hidden = false;
  }
  const names = {pass: "Explorer Pass", annual: "Explorer Annual"};
  let expiryRefresh;
  let returnParams = new URLSearchParams(location.search);

  async function api(path, data) {
    const response = await fetch("/api/membership" + path, data ? {
      method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(data)
    } : undefined);
    if (response.status === 401) return null;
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
    if (!data) {
      access.textContent = "Free preview · Log in to buy a pass or check your access.";
      checkout.forEach(form => { form.querySelector("button").disabled = false; });
      message.hidden = true;
      return;
    }
    document.querySelector("#billing-customer-account").hidden = false;
    document.querySelector("#billing-newsletter-panel").hidden = false;
    const m = data.membership;
    community.hidden = m.tier !== "premium" && !data.community;
    communityForm.hidden = m.tier !== "premium" || data.community === "approved";
    document.querySelector("#billing-community-status").textContent = {
      requested:"Request received. The owner can review it in the sandbox.",
      approved: m.tier === "premium" ? "Approved for this test." : "Your pass has ended. The owner will review group access.",
      removed:"Your previous group access has been closed."
    }[data.community] || "Request to join with your Facebook profile link.";
    access.dataset.tier = m.tier;
    accountEmail.textContent = data.profile.email ? "Signed in as " + data.profile.email : "Your sign-in has no email address.";
    profile.elements.name.value = data.profile.name;
    profile.elements.name.disabled = !data.profile.email;
    profile.querySelector("button").disabled = !data.profile.email;
    document.querySelector("#billing-sign-in-settings").hidden = !data.managed;
    document.querySelector("#billing-sign-out").hidden = !data.managed;
    const tier = m.tier === "premium" ? "Premium" : "Free";
    const origin = m.source === "complimentary" ? "complimentary pass" : m.source === "grant" ? "temporary grant" : names[m.plan];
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
    planWarning.hidden = !data.purchaseBlocked;
    const testing = Boolean(data.expiryTest?.expiresAt);
    clearTimeout(expiryRefresh);
    if (testing && !data.expiryTest.elapsed) {
      expiryRefresh = setTimeout(() => run(refreshButton, refresh), (data.expiryTest.remainingSeconds + 1) * 1000);
    }
    cancelCheckout.hidden = !data.openCheckout;
    checkout.forEach(form => {
      const button = form.querySelector("button");
      button.disabled = !data.configured || data.purchaseBlocked || testing || Boolean(data.openCheckout && data.openCheckout !== form.dataset.plan);
      button.textContent = data.openCheckout === form.dataset.plan ? "Resume " + names[form.dataset.plan] : "Choose " + names[form.dataset.plan];
    });
    newsletter.elements.optedIn.checked = data.newsletter.optedIn;
    newsletter.elements.optedIn.disabled = false;
    newsletter.querySelector("button").disabled = false;
    if (data.syncUnavailable) message.textContent = "Stripe status is temporarily unavailable. Refresh to check again.";
    else if (!data.configured) message.textContent = "Checkout is temporarily unavailable.";
    else if (session) message.textContent = "Returned from Stripe Sandbox. Your current access appears below.";
    else if (returnParams.has("cancelled")) message.textContent = "You left Stripe Checkout. Check the status below or reopen checkout when ready.";
    else message.textContent = "";
    message.hidden = !message.textContent;
    if (returnParams.size) {
      returnParams = new URLSearchParams();
      history.replaceState(null, "", location.pathname + (from ? "?from=" + encodeURIComponent(from) : ""));
    }
  }

  async function run(button, action) {
    button.disabled = true;
    try { await action(); } catch (error) {
      message.hidden = false;
      message.textContent = error.message;
      message.focus();
    }
    finally { button.disabled = false; }
  }

  checkout.forEach(form => form.addEventListener("submit", event => {
    event.preventDefault();
    run(event.submitter, async () => {
      const result = await api("/checkout", {plan: form.dataset.plan, from});
      if (!result) {
        location.assign("/account/?next=" + encodeURIComponent(location.pathname + location.search));
        return;
      }
      location.assign(result.url);
    });
  }));
  profile.addEventListener("submit", event => {
    event.preventDefault();
    run(event.submitter, async () => {
      const saved = await api("/profile", {name: profile.elements.name.value});
      profile.elements.name.value = saved.name;
      message.hidden = false;
      message.textContent = "Profile saved.";
      message.focus();
    });
  });
  newsletter.addEventListener("submit", event => {
    event.preventDefault();
    run(event.submitter, async () => {
      await api("/newsletter", {optedIn: newsletter.elements.optedIn.checked});
      message.hidden = false;
      message.textContent = "Newsletter preference saved.";
      message.focus();
    });
  });
  cancelCheckout.onclick = () => run(cancelCheckout, async () => {
    if (!await api("/cancel-checkout", {})) throw new Error("Log in again.");
    await refresh();
  });
  communityForm.addEventListener("submit", event => {
    event.preventDefault();
    run(event.submitter, async () => {
      if (!await api("/community", {profile:communityForm.elements.profile.value})) throw new Error("Log in again.");
      communityForm.reset();
      await refresh();
    });
  });
  const refreshButton = document.querySelector("#billing-refresh");
  refreshButton.addEventListener("click", () => run(refreshButton, refresh));
  run(refreshButton, refresh);
})();
