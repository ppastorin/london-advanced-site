(() => {
  const status = document.querySelector("#member-admin-status");
  const results = document.querySelector("#member-admin-results");
  const pages = document.querySelector("#member-admin-pages");
  const previous = document.querySelector("#member-admin-prev");
  const next = document.querySelector("#member-admin-next");
  const cursors = [""];
  const formatter = new Intl.DateTimeFormat("en-GB", {dateStyle:"medium", timeZone:"Europe/London"});
  const date = value => formatter.format(value * 1000);
  const plans = {pass:"Explorer Pass", annual:"Explorer Annual"};
  let nextCursor;

  function element(type, text) {
    const result = document.createElement(type);
    if (text) result.textContent = text;
    return result;
  }

  function paymentLine(payment) {
    const cost = payment.currency === "gbp" && Number.isInteger(payment.amount)
      ? new Intl.NumberFormat("en-GB", {style:"currency", currency:"GBP"}).format(payment.amount / 100)
      : "";
    const status = {refunded:"Refunded", cancelled:"Cancelled"}[payment.status] ?? payment.status?.replaceAll("_", " ");
    const paymentStatus = payment.paymentStatus && payment.paymentStatus !== payment.status
      ? "Payment: " + payment.paymentStatus.replaceAll("_", " ") : "";
    const access = payment.expiresAt && (payment.active ? "Access ends " : payment.status === "expired" ? "Access ended " : "");
    const stripeEmail = payment.customerEmail ? "Stripe email: " + payment.customerEmail : "";
    return [plans[payment.plan], status, cost, paymentStatus, stripeEmail,
      payment.paidAt ? (payment.status === "refunded" ? "Originally paid " : "Paid ") + date(payment.paidAt) : "",
      access ? access + date(payment.expiresAt) : ""
    ].filter(Boolean).join(" · ");
  }

  function memberCard(member) {
    const section = element("section");
    section.className = "billing-admin-member";
    if (member.historicalOwner) {
      const email = member.stripeEmails.length === 1 ? member.stripeEmails[0] : null;
      section.append(element("h2", email || "Historical sandbox record"));
      if (email) section.append(element("p", "Historical sandbox record"));
    } else {
      section.append(element("h2", member.name || member.accountEmail || "Member " + member.id.slice(0, 8)));
      if (member.accountEmail) section.append(element("p", "Account email: " + member.accountEmail));
    }
    const access = {premium:"Premium", free:"Free", unknown:"Status unavailable"}[member.membership.tier];
    const source = member.membership.source === "grant" ? "Manual grant" : plans[member.membership.plan];
    section.append(element("p", [access, source,
      member.membership.expiresAt ? "Until " + date(member.membership.expiresAt) : ""].filter(Boolean).join(" · ")));
    const preference = member.newsletter.updatedAt ? (member.newsletter.optedIn ? "Opted in" : "Opted out") + " on " +
      date(member.newsletter.updatedAt) : "No preference recorded";
    section.append(element("p", "Newsletter: " + preference));
    if (member.billing.length) {
      const items = element("ul");
      items.append(...member.billing.map(payment => element("li", paymentLine(payment))));
      section.append(items);
    }
    return section;
  }

  async function load() {
    status.textContent = "Loading members…";
    previous.disabled = next.disabled = true;
    try {
      const cursor = cursors.at(-1);
      const response = await fetch("/api/membership/admin" + (cursor ? "?after=" + encodeURIComponent(cursor) : ""));
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      results.replaceChildren(...data.members.map(memberCard));
      nextCursor = data.next;
      status.textContent = data.members.length ? "Page " + cursors.length : "No memberships recorded.";
      pages.hidden = cursors.length === 1 && !nextCursor;
      previous.disabled = cursors.length === 1;
      next.disabled = !nextCursor;
    } catch (error) {
      results.replaceChildren();
      status.textContent = error.message;
      previous.disabled = cursors.length === 1;
    }
  }

  previous.addEventListener("click", () => { cursors.pop(); load(); });
  next.addEventListener("click", () => { cursors.push(nextCursor); load(); });
  load();
})();
