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
  const exportButton = document.querySelector("#owner-export");
  const stripeStatus = document.querySelector("#owner-stripe-status");
  let exportRows = [];
  let query = "";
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

  const clock = new Intl.DateTimeFormat("en-GB", {dateStyle:"medium",timeStyle:"short",timeZone:"Europe/London"});
  const time = value => value ? clock.format(value * 1000) : "—";
  const date = value => value ? dates.format(value * 1000) : "—";
  const label = value => labels[value] || (value ? value.replaceAll("_", " ") : "—");
  const price = payment => payment.currency === "gbp" && Number.isInteger(payment.amount) ? money.format(payment.amount / 100) : "—";
  const title = member => member.historicalOwner
    ? (member.stripeEmails.length === 1 ? member.stripeEmails[0] : "Historical sandbox record")
    : member.name || member.accountEmail || "Member " + member.id.slice(0, 8);
  async function post(path, data) {
    const response = await fetch("/api/membership/" + path, {method:"POST",
      headers:{"Content-Type":"application/json"}, body:JSON.stringify(data)});
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    return result;
  }

  function operation(label, action) {
    const button = element("button", label);
    button.type = "button";
    button.onclick = async () => {
      button.disabled = true;
      try { await action(); await load(); }
      catch (error) { status.textContent = error.message; button.disabled = false; }
    };
    return button;
  }

  function memberActions(member) {
    const details = element("details");
    details.append(element("summary", "Manage access"));
    details.append(element("p", "Member ID " + member.id));
    if (member.accountEmail) {
      const form = element("form");
      form.className = "billing-actions";
      const minutesLabel = element("label", "Duration in minutes ");
      const minutes = element("input");
      minutes.type = "number";
      minutes.value = "2";
      minutes.min = 1;
      minutes.max = 525600;
      minutes.required = true;
      minutesLabel.append(minutes);
      form.append(minutesLabel);
      for (const [access, text] of [["premium", "Grant Premium"], ["free", "Set temporary Free"], ["clear", "Clear override"]]) {
        form.append(operation(text, async () => {
          if (access !== "clear" && !minutes.reportValidity()) throw new Error("Enter a duration in minutes.");
          if (access === "free" && !confirm("Set this member to Free even if they have a paid pass?")) return;
          await post("grant", {member:member.id, access, minutes:Number(minutes.value)});
        }));
      }
      details.append(form);
    }
    if (member.audit?.length) {
      const list = element("ul");
      list.append(...member.audit.map(item => element("li", label(item.action) + " · " + date(item.changed_at) +
        (item.expires_at ? " · Until " + time(item.expires_at) : ""))));
      details.append(list);
    }
    return details;
  }

  function communityActions(member) {
    const community = member.community;
    const section = element("div");
    section.append(element("strong", "Facebook group · " + label(community.status)));
    const profile = element("a", "Review profile in Facebook");
    profile.href = community.profile_url;
    profile.target = "_blank";
    profile.rel = "noopener noreferrer";
    const reference = element("p");
    reference.append(profile);
    section.append(reference);
    if (member.membership.tier === "unknown") section.append(element("p", "Check Stripe before changing group access."));
    else if (community.status !== "removed" && member.membership.tier !== "premium") section.append(element("p", "Review removal. This member has no active access."));
    if (community.status === "requested" && member.membership.tier === "premium") {
      section.append(operation("Mark approved", () => post("community-review", {member:member.id,status:"approved"})));
    }
    if (community.status !== "removed") section.append(operation("Mark removed", () => post("community-review", {member:member.id,status:"removed"})));
    return section;
  }

  function memberCard(member) {
    const section = element("section");
    section.className = "billing-admin-member";
    section.append(element("h3", title(member)));
    if (member.historicalOwner) section.append(element("p", "Historical sandbox record"));
    else if (member.accountEmail && member.accountEmail !== title(member)) section.append(element("p", "Account email: " + member.accountEmail));
    const {tier, source, plan, expiresAt} = member.membership;
    section.append(element("p", [label(tier), source === "complimentary" ? "Complimentary pass" : source === "grant" ? "Manual grant" : plans[plan],
      expiresAt ? "Until " + time(expiresAt) : ""].filter(Boolean).join(" · ")));
    const preference = member.newsletter.updatedAt ? (member.newsletter.optedIn ? "Opted in" : "Opted out") + " on " +
      date(member.newsletter.updatedAt) : "No preference recorded";
    section.append(element("p", "Newsletter: " + preference));
    if (member.billing.length) {
      const items = element("ul");
      items.append(...member.billing.map(payment => element("li",
        [plans[payment.plan], label(payment.status), price(payment)].join(" · "))));
      section.append(items);
    }
    section.append(memberActions(member));
    if (member.community) section.append(communityActions(member));
    return section;
  }

  function paymentTable(entries) {
    const wrap = element("div");
    wrap.className = "owner-table-scroll";
    wrap.tabIndex = 0;
    const table = element("table");
    table.className = "owner-table";
    const headers = table.createTHead().insertRow();
    for (const name of ["Account", "Stripe email", "Pass", "Status", "Amount", "Paid", "Access", "Stripe reference"]) {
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
      const stripe = row.insertCell();
      if (/^pi_[a-zA-Z0-9_]+$/.test(payment.paymentIntent || "")) {
        const link = element("a", "Open payment");
        link.href = "https://dashboard.stripe.com/acct_1UitaxJnOCETYx6m/test/payments/" + payment.paymentIntent;
        stripe.append(link);
      } else stripe.textContent = "—";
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
    const state = filter.value;
    if (view === "members") {
      const found = members.filter(member => !state || member.membership.tier === state);
      results.replaceChildren(...found.map(memberCard));
      exportRows = [["Name","Account email","Member ID","Access","Source","Expires (UK)","Newsletter","Community"],
        ...found.map(m => [m.name,m.accountEmail,m.id,m.membership.tier,m.membership.source,time(m.membership.expiresAt),
          m.newsletter.updatedAt ? (m.newsletter.optedIn ? "Opted in" : "Opted out") : "",m.community?.status])];
    } else {
      const found = paymentEntries().filter(({payment}) => !state || payment.status === state);
      results.replaceChildren(...(found.length ? [paymentTable(found)] : []));
      exportRows = [["Account email","Stripe email","Pass","Status","Amount","Paid (UK)","Access ends (UK)","Payment reference"],
        ...found.map(({member:m,payment:p}) => [m.accountEmail,p.customerEmail,plans[p.plan],p.status,price(p),time(p.paidAt),time(p.expiresAt),p.paymentIntent])];
    }
    if (!results.childElementCount) results.append(element("p", "No matching records on this page."));
    exportButton.disabled = exportRows.length < 2;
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
    previous.disabled = next.disabled = refresh.disabled = exportButton.disabled = true;
    try {
      const cursor = cursors.at(-1);
      const params = new URLSearchParams({after:cursor, q:query});
      const response = await fetch("/api/membership/admin?" + params);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      members = data.members;
      stripeStatus.textContent = data.stripeConfigured ? "Shared sandbox checkout ready." : "Sandbox test key or prices need configuration.";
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

  document.querySelector("#owner-search-form").onsubmit = event => {
    event.preventDefault();
    query = search.value.trim();
    cursors.splice(1);
    load();
  };
  document.querySelector("#owner-key").onsubmit = async event => {
    event.preventDefault();
    const button = event.submitter;
    button.disabled = true;
    try { await post("connect", {key:event.target.elements.key.value}); await load(); }
    catch (error) { stripeStatus.textContent = error.message; }
    finally { event.target.reset(); button.disabled = false; }
  };
  exportButton.onclick = () => {
    const cell = value => {
      const content = String(value ?? "");
      const safe = /^\s*[=+@-]|^[\t\r\n]/.test(content) ? "'" + content : content;
      return '"' + safe.replaceAll('"', '""') + '"';
    };
    const blob = new Blob([exportRows.map(row => row.map(cell).join(",")).join("\r\n")], {type:"text/csv;charset=utf-8"});
    const url = URL.createObjectURL(blob);
    const link = element("a");
    link.href = url;
    link.download = "london-advanced-sandbox-" + view + ".csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  filter.addEventListener("change", render);
  membersButton.onclick = () => setView("members");
  paymentsButton.onclick = () => setView("payments");
  refresh.onclick = load;
  previous.onclick = () => { cursors.pop(); load(); };
  next.onclick = () => { cursors.push(nextCursor); load(); };
  const passForm = document.querySelector("#owner-complimentary-form");
  const passStatus = document.querySelector("#owner-complimentary-status");
  const passList = document.querySelector("#owner-complimentary-list");

  async function listPasses() {
    const response = await fetch("/api/membership/complimentary");
    if (!response.ok) throw new Error("Couldn’t load active complimentary passes.");
    const {passes} = await response.json();
    passList.replaceChildren(...passes.map(pass => {
      const item = element("li");
      item.append(element("span", pass.email + " · Ends " + time(pass.expires_at) + " UK time "));
      const revoke = element("button", "Revoke");
      revoke.type = "button";
      revoke.onclick = async () => {
        if (!confirm("Revoke complimentary access for " + pass.email + "?")) return;
        revoke.disabled = true;
        try {
          await post("complimentary", {action:"revoke", email:pass.email});
          await Promise.all([listPasses(), load()]);
          passStatus.textContent = "Complimentary pass revoked.";
        } catch (error) {
          passStatus.textContent = error.message;
          revoke.disabled = false;
        }
      };
      item.append(revoke);
      return item;
    }));
  }

  passForm.onsubmit = async event => {
    event.preventDefault();
    const button = event.submitter;
    button.disabled = true;
    try {
      const {expiresAt} = await post("complimentary", {action:"grant", email:passForm.elements.email.value,
        minutes:Number(passForm.elements.duration.value) * Number(passForm.elements.unit.value)});
      passStatus.textContent = "Saved. Access ends " + time(expiresAt) + " UK time.";
      await Promise.all([listPasses(), load()]);
    } catch (error) {
      passStatus.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  };
  listPasses().catch(error => { passStatus.textContent = error.message; });
  load();
})();
