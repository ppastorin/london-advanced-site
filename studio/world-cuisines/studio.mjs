const status = document.querySelector("#studio-status");
const tools = document.querySelector("#studio-tools");
const selector = document.querySelector("#studio-queue");
const container = document.querySelector("#studio-items");
const more = document.querySelector("#studio-more");
const intake = document.querySelector("#studio-intake-action");
const intakeStatus = document.querySelector("#studio-intake-status");
const pageSize = 25;
let before;
let offset = 0;
let generation = 0;
let venues = new Map();
const titles = {
  fake_or_incentivised: "Fake or incentivised review", conflict: "Conflict of interest", personal_information: "Personal information",
  harassment: "Harassment", dispute: "Dispute", other: "Other concern",
};
const scores = { overall: "Overall", location: "Location", variety: "Menu variety", quality: "Food quality", value: "Value" };
const formatDate = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" });
const when = value => value ? formatDate.format(new Date(value)) : "";

function element(tag, text, className) {
  const item = document.createElement(tag);
  if (text) item.textContent = text;
  if (className) item.className = className;
  return item;
}

function message(text, focus = false) {
  status.textContent = text;
  if (focus) status.focus();
}

async function api(part, fields) {
  const result = await fetch(`/api/studio/world-cuisines/${part}`, fields ? {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(fields),
  } : {});
  const payload = await result.json();
  if (!result.ok) throw new Error(payload.error);
  return payload;
}

function actionForm(title, actions, endpoint, base) {
  const details = element("details");
  const choice = Object.assign(element("select"), { name: "change", required: true });
  for (const [change, title] of actions) choice.add(new Option(title, change));
  const actionLabel = element("label", "Action");
  actionLabel.append(choice);
  const reason = Object.assign(element("textarea"), { name: "reason", required: true, maxLength: 1000, rows: 3 });
  const reasonLabel = element("label", "Reason");
  reasonLabel.append(reason);
  const button = Object.assign(element("button", "Save decision"), { type: "submit" });
  const form = element("form");
  form.append(actionLabel, reasonLabel, button);
  details.append(element("summary", title), form);
  let operation = crypto.randomUUID();
  let preserved = "";
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(form));
    const fingerprint = JSON.stringify(fields);
    if (preserved && preserved !== fingerprint) operation = crypto.randomUUID();
    preserved = fingerprint;
    button.disabled = true;
    try {
      await api(endpoint, { ...base, ...fields, operation });
      await load(true);
      message("Decision saved.", true);
    } catch (error) {
      message(error.message.endsWith("_changed") ? "This item has changed. Refresh the queue before making a decision." : "The decision could not be saved. Try again.", true);
    } finally { button.disabled = false; }
  });
  return details;
}

function reviewItem(item, article) {
  article.append(element("h2", venues.get(item.venue_id) ?? item.venue_id), element("p", `${item.byline} · ${when(item.submitted_at)}`, "studio-meta"));
  article.append(element("p", Object.entries(scores).map(([key, title]) => `${title} ${item[key]}/5`).join(" · ")),
    element("p", `Visit month ${item.visit_month}`, "studio-meta"), element("p", item.body, "studio-text"));
  if (item.approved_revision_id) article.append(element("p", "This member has an approved version that is still public.", "studio-meta"));
  if (item.duplicate_text) article.append(element("p", "Matching text appears in another review submitted in the last 30 days.", "studio-meta"));
  article.append(actionForm("Moderate review", [["approve", "Approve"], ["return", "Return for changes"], ["reject", "Decline"]],
    "decision", { target: item.id, revision: item.revision_id }));
}

function reportItem(item, article) {
  article.append(element("h2", titles[item.category] ?? item.category), element("p", when(item.created_at), "studio-meta"),
    element("p", item.details, "studio-text"));
  if (item.reply_email) article.append(element("p", `Reply address ${item.reply_email}`, "studio-meta"));
  if (item.reported_text) article.append(element("blockquote", item.reported_text, "studio-text"));
  if (item.approved_revision_id) {
    article.append(actionForm("Remove the current public review", [["remove", "Remove public review"]], "decision",
      { target: item.review_id, revision: item.approved_revision_id }));
  }
  article.append(actionForm("Resolve report", [["report_resolve", "Resolve report"]], "action", { target: item.id, expected: item.state }));
}

function appealItem(item, article) {
  article.append(element("h2", venues.get(item.venue_id) ?? item.venue_id), element("p", when(item.created_at), "studio-meta"),
    element("p", item.details, "studio-text"), element("blockquote", item.body, "studio-text"));
  article.append(actionForm("Reply and resolve", [["appeal_resolve", "Resolve reconsideration request"], ["appeal_restore", "Approve the appealed revision"]], "action", { target: item.id, expected: item.state }));
}

function memberItem(item, article) {
  const name = [item.first_name, item.last_name].filter(Boolean).join(" ");
  article.append(element("h2", name || item.email), element("p", name ? item.email : "", "studio-meta"),
    element("p", `${item.verified ? "Email verified" : "Email verification pending"} · ${item.state ?? "Profile incomplete"}`, "studio-meta"));
  if (["active", "suspended"].includes(item.state)) {
    const actions = item.state === "active" ? [["account_suspend", "Suspend new contributions"]] : [["account_reactivate", "Restore contribution access"]];
    article.append(actionForm("Change contribution access", actions, "action", { target: item.id, expected: item.state }));
  }
}

function requestItem(item, article) {
  article.append(element("h2", item.kind === "closure" ? "Account closure" : "Personal data export"),
    element("p", `${item.status.replaceAll("_", " ")} · ${when(item.created_at)}`, "studio-meta"), element("p", `Request ${item.id}`));
  if (item.kind === "export") {
    const download = element("button", "Download export for review");
    download.type = "button";
    download.addEventListener("click", async () => {
      download.disabled = true;
      try {
        const result = await api("account-export", { target: item.id });
        const file = new Blob([JSON.stringify(result.export, null, 2)], { type: "application/json" });
        const temporary = URL.createObjectURL(file);
        const link = element("a");
        link.href = temporary;
        link.download = `london-advanced-export-${item.id}.json`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(temporary), 1000);
        message("Export prepared for secure review and delivery.", true);
      } catch { message("The export could not be prepared.", true); }
      finally { download.disabled = false; }
    });
    article.append(download, actionForm("Complete data request", [["complete_export", "Mark the export as delivered"]],
      "account-request", { target: item.id }));
  } else if (item.status === "needs_attention") {
    article.append(actionForm("Retry account closure", [["retry_closure", "Return the closure to its queue"]],
      "account-request", { target: item.id }));
  }
}

function publishedItem(item, article) {
  article.append(element("h2", venues.get(item.venue_id) ?? item.venue_id),
    element("p", `${item.byline} · ${when(item.approved_at)}`, "studio-meta"), element("p", item.body, "studio-text"));
  article.append(actionForm("Unpublish review", [["remove", "Remove public review"]], "decision",
    { target: item.id, revision: item.revision_id }));
}

function historyItem(item, article) {
  const action = item.action.replaceAll("_", " ");
  article.append(element("h2", action.slice(0, 1).toUpperCase() + action.slice(1)),
    element("p", [venues.get(item.venue_id) ?? item.venue_id, when(item.created_at)].filter(Boolean).join(" · "), "studio-meta"),
    element("p", item.reason, "studio-text"));
}

const render = { reviews: reviewItem, published: publishedItem, reports: reportItem, appeals: appealItem,
  accounts: memberItem, requests: requestItem, history: historyItem };

async function load(reset = false) {
  if (reset) offset = 0;
  const category = selector.value;
  const version = ++generation;
  message("Loading…");
  const response = await api(`queue?category=${category}&offset=${offset}`);
  if (version !== generation) return;
  if (reset) container.replaceChildren();
  tools.hidden = false;
  before = response.intakeOpen;
  intakeStatus.textContent = before ? "New review submissions open" : "New review submissions paused";
  intake.replaceChildren(actionForm("Set intake status", before ? [["intake_pause", "Pause new reviews"]] : [["intake_open", "Open new reviews"]],
    "action", { target: null, expected: String(before) }));
  for (const item of response.items) {
    const article = element("article");
    render[category](item, article);
    container.append(article);
  }
  offset += response.items.length;
  more.hidden = response.items.length < pageSize;
  message(offset ? `${offset} loaded` : "This queue is empty.");
}

function failed(error) {
  message(error.message === "owner_required" ? "This page requires the owner’s Studio account." : "The queue is unavailable. Refresh to try again.", true);
}

selector.addEventListener("change", () => load(true).catch(failed));
more.addEventListener("click", async () => {
  more.disabled = true;
  try { await load(); } catch (error) { failed(error); }
  finally { more.disabled = false; }
});
try {
  const response = await fetch("/data/world-cuisines/catalogue.json");
  if (response.ok) venues = new Map((await response.json()).map(venue => [venue.id, venue.name]));
} catch {
  // The queue displays stable venue identifiers when the catalogue is unavailable.
}
await load().catch(failed);
