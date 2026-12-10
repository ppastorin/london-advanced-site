(() => {
  const status = document.querySelector("#member-admin-status");
  const results = document.querySelector("#member-admin-results");
  const pages = document.querySelector("#member-admin-pages");
  const previous = document.querySelector("#member-admin-prev");
  const next = document.querySelector("#member-admin-next");
  const search = document.querySelector("#owner-search");
  const filter = document.querySelector("#owner-filter");
  const membersButton = document.querySelector("#owner-show-members");
  const paymentsButton = document.querySelector("#owner-show-payments");
  const summary = document.querySelector("#member-admin-summary");
  const refresh = document.querySelector("#owner-refresh");
  const cursors = [""];
  const dates = new Intl.DateTimeFormat("en-GB", {dateStyle:"medium", timeZone:"Europe/London"});
  const money = new Intl.NumberFormat("en-GB", {style:"currency", currency:"GBP"});
  const plans = {pass:"Explorer Pass", annual:"Explorer Annual"};
  const labels = {premium:"Premium", free:"Free", unknown:"Status unavailable", refunded:"Refunded", cancelled:"Cancelled",
    paid:"Paid", expired:"Expired", open:"Checkout open", complete:"Processing", initiated:"Initiated", inactive:"Inactive",
    "status unavailable":"Status unavailable"};
  let nextCursor;
  let members = [];
  let view = "members";

  function element(type, text) {
    const result = document.createElement(type);
    if (text) result.textContent = text;
    return result;
  }

  const date = value => value ? dates.format(value * 1000) : "—";
  const label = value => labels[value] || (value ? value.replaceAll("_", " ") : "—");
  const price = payment => payment.currency === "gbp" && Number.isInteger(payment.amount) ? money.format(payment.amount / 100) : "—";
  const title = member => member.historicalOwner
    ? (member.stripeEmails.length === 1 ? member.stripeEmails[0] : "Historical sandbox record")
    : member.name || member.accountEmail || "Member " + member.id.slice(0, 8);
  const matches = (terms, query) => terms.filter(Boolean).some(term => term.toLowerCase().includes(query));

  function memberCard(member) {
    const section = element("section");
    section.className = "billing-admin-member";
    section.append(element("h3", title(member)));
    if (member.historicalOwner) section.append(element("p", "Historical sandbox record"));
    else if (member.accountEmail && member.accountEmail !== title(member)) section.append(element("p", "Account email: " + member.accountEmail));
    const {tier, source, plan, expiresAt} = member.membership;
    section.append(element("p", [label(tier), source === "grant" ? "Manual grant" : plans[plan],
      expiresAt ? "Until " + date(expiresAt) : ""].filter(Boolean).join(" · ")));
    const preference = member.newsletter.updatedAt ? (member.newsletter.optedIn ? "Opted in" : "Opted out") + " on " +
      date(member.newsletter.updatedAt) : "No preference recorded";
    section.append(element("p", "Newsletter: " + preference));
    if (member.billing.length) {
      const items = element("ul");
      items.append(...member.billing.map(payment => element("li",
        [plans[payment.plan], label(payment.status), price(payment)].join(" · "))));
      section.append(items);
    }
    return section;
  }

  function paymentTable(entries) {
    const wrap = element("div");
    wrap.className = "owner-table-scroll";
    wrap.tabIndex = 0;
    const table = element("table");
    table.className = "owner-table";
    const headers = table.createTHead().insertRow();
    for (const name of ["Account", "Stripe email", "Pass", "Status", "Amount", "Paid", "Access"]) {
      const heading = element("th", name);
      heading.scope = "col";
      headers.append(heading);
    }
    const body = table.createTBody();
    for (const {member,payment} of entries) {
      const row = body.insertRow();
      let access = "—";
      if (payment.expiresAt && payment.active) access = "Ends " + date(payment.expiresAt);
      else if (payment.expiresAt && payment.status === "expired") access = "Ended " + date(payment.expiresAt);
      for (const value of [member.accountEmail || title(member), payment.customerEmail || "—", plans[payment.plan], label(payment.status), price(payment), date(payment.paidAt), access]) {
        row.append(element("td", value));
      }
    }
    table.prepend(element("caption", "Checkout payments recorded for members on this page"));
    wrap.append(table);
    return wrap;
  }

  function paymentEntries() {
    return members.flatMap(member => member.billing.map(payment => ({member,payment})))
      .sort((left,right) => (right.payment.paidAt || 0) - (left.payment.paidAt || 0));
  }

  function render() {
    const query = search.value.trim().toLowerCase();
    const state = filter.value;
    if (view === "members") {
      const found = members.filter(member => (!state || member.membership.tier === state)
        && (!query || matches([member.name, member.accountEmail, ...member.stripeEmails], query)));
      results.replaceChildren(...found.map(memberCard));
    } else {
      const found = paymentEntries().filter(({member,payment}) => (!state || payment.status === state)
        && (!query || matches([member.name, member.accountEmail, payment.customerEmail], query)));
      results.replaceChildren(...(found.length ? [paymentTable(found)] : []));
    }
    if (!results.childElementCount) results.append(element("p", "No matching records on this page."));
  }

  function setView(nextView) {
    view = nextView;
    membersButton.setAttribute("aria-pressed", String(view === "members"));
    paymentsButton.setAttribute("aria-pressed", String(view === "payments"));
    const values = view === "members" ? ["premium","free","unknown"] : [...new Set(paymentEntries().map(entry => entry.payment.status))];
    filter.replaceChildren(new Option("All statuses", ""), ...values.map(value => new Option(label(value), value)));
    render();
  }

  async function load() {
    status.textContent = "Loading records…";
    results.replaceChildren();
    summary.hidden = true;
    previous.disabled = next.disabled = refresh.disabled = true;
    try {
      const cursor = cursors.at(-1);
      const response = await fetch("/api/membership/admin" + (cursor ? "?after=" + encodeURIComponent(cursor) : ""));
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      members = data.members;
      nextCursor = data.next;
      status.textContent = members.length ? "Page " + cursors.length : "No membership records yet.";
      document.querySelector("#owner-member-count").textContent = String(members.length);
      document.querySelector("#owner-premium-count").textContent = String(members.filter(member => member.membership.tier === "premium").length);
      document.querySelector("#owner-payment-count").textContent = String(paymentEntries().filter(entry => entry.payment.paymentStatus === "paid" || entry.payment.paymentStatus === "refunded").length);
      summary.hidden = false;
      pages.hidden = cursors.length === 1 && !nextCursor;
      previous.disabled = cursors.length === 1;
      next.disabled = !nextCursor;
      setView(view);
    } catch (error) {
      members = [];
      status.textContent = error.message;
      previous.disabled = cursors.length === 1;
    } finally {
      refresh.disabled = false;
    }
  }

  search.addEventListener("input", render);
  filter.addEventListener("change", render);
  membersButton.onclick = () => setView("members");
  paymentsButton.onclick = () => setView("payments");
  refresh.onclick = load;
  previous.onclick = () => { cursors.pop(); load(); };
  next.onclick = () => { cursors.push(nextCursor); load(); };
  load();
})();
