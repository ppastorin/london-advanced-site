import { reviewCopy } from "./review-copy.mjs";
import { routes as accountRoutes } from "./member-copy.mjs";

let turnstileScript;
const h = (tag, text, className) => {
  const item = document.createElement(tag);
  if (text) item.textContent = text;
  if (className) item.className = className;
  return item;
};
const button = (text, type = "button") => Object.assign(h("button", text, "wc-button"), { type });
const at = (target, title) => Object.assign(h("a", title), { href: target });
const label = (title, control) => {
  const result = h("label", title);
  result.append(control);
  return result;
};
const checkbox = (name, title) => {
  const field = Object.assign(h("input"), { name, type: "checkbox", required: true });
  const result = h("label", "", "wc-review-check");
  result.append(field, h("span", title));
  return result;
};
const actorMessage = (text = "") => {
  const result = h("p", text, "wc-note");
  result.setAttribute("role", "status");
  return result;
};
const group = (title, child) => {
  const result = h("details");
  result.append(h("summary", title), child);
  return result;
};

async function api(path, { fields, signal } = {}) {
  const response = await fetch(path, fields ? {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(fields), signal,
  } : { signal });
  if (response.status === 404) return null;
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? "unavailable");
  return data;
}

function alertText(t, error) {
  const messages = {
    intake_paused: t.paused, review_changed: t.stale, report_changed: t.stale,
    report_rate_limit: t.limited, review_rate_limit: t.limited, captcha_required: t.captcha,
  };
  return messages[error.message] || t.error;
}

function bindForm(form, status, operate, t) {
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    try { await operate(Object.fromEntries(new FormData(form))); }
    catch (error) { status.textContent = alertText(t, error); }
    finally { submit.disabled = false; }
  });
}

function setupTurnstile() {
  turnstileScript ??= new Promise((resolve, reject) => {
    const script = h("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.onload = resolve;
    script.onerror = reject;
    document.head.append(script);
  });
  return turnstileScript;
}

function reportForm(review, key, t, locale, signal) {
  const form = Object.assign(h("form", "", "wc-review-form"), { method: "post" });
  const categories = h("select");
  categories.name = "category";
  for (const [value, title] of Object.entries(t.reasons)) categories.add(new Option(title, value));
  const description = Object.assign(h("textarea"), { name: "details", required: true, minLength: 10, maxLength: 1500, rows: 3 });
  const reply = Object.assign(h("input"), { type: "email", name: "replyEmail", maxLength: 254, autocomplete: "email" });
  const captchaContainer = h("div");
  const status = actorMessage();
  const send = button(t.sendReport, "submit");
  send.disabled = true;
  form.append(label(t.caseType, categories), label(t.reportDetails, description), label(t.reply, reply), captchaContainer, send, status);
  const details = group(t.report, form);
  const operation = crypto.randomUUID();
  let widget;
  details.addEventListener("toggle", async () => {
    if (!details.open || widget != null) return;
    try {
      await setupTurnstile();
      if (signal.aborted || !details.isConnected) return;
      widget = window.turnstile.render(captchaContainer, { sitekey: key, action: "review_report", language: locale });
      send.disabled = false;
    } catch { status.textContent = t.error; }
  });
  signal.addEventListener("abort", () => {
    if (widget != null) window.turnstile.remove(widget);
  }, { once: true });
  bindForm(form, status, async fields => {
    try {
      const result = await api("/api/world-cuisines/reports", { fields: {
        ...fields, operation, reviewId: review.id, revision: review.revision_id, captchaToken: window.turnstile.getResponse(widget),
      }, signal });
      if (!result) throw new Error("report_changed");
      form.replaceChildren(actorMessage(`${t.reported} ${t.receipt} ${result.receipt}`));
    } finally { window.turnstile.reset(widget); }
  }, t);
  return details;
}

function reviewCard(review, key, t, locale, signal) {
  const card = h("article", "", "wc-review-item");
  const language = locale === "it" ? "it-IT" : "en-GB";
  const formatDate = (value, options) => new Intl.DateTimeFormat(language, { ...options, timeZone: "UTC" }).format(new Date(value));
  const visit = formatDate(review.visit_month, { month: "long", year: "numeric" });
  const published = formatDate(review.approved_at, { dateStyle: "medium" });
  card.append(h("strong", review.byline), h("p", `${t.reviewed} ${published} · ${t.visited} ${visit}`, "wc-note"));
  const scores = h("dl", "", "wc-review-scores");
  for (const [name, title] of Object.entries(t.scores)) {
    const score = h("div");
    score.append(h("dt", title), h("dd", `${review[name]} / 5`));
    scores.append(score);
  }
  card.append(scores, h("p", review.body, "wc-review-text"));
  if (key) card.append(reportForm(review, key, t, locale, signal));
  return card;
}

export function createRatingFields(t, draft, make = h) {
  const scores = make("div", "", "wc-review-fields");
  scores.append(make("p", t.choose, "wc-note"));
  for (const [name, title] of Object.entries(t.scores)) {
    const field = make("fieldset", "", "wc-review-rating");
    field.append(make("legend", title));
    const choices = make("div", "", "wc-review-rating-options");
    for (const i of [1, 2, 3, 4, 5]) {
      const option = make("label", "", "wc-review-rating-option");
      const control = Object.assign(make("input"), {
        type: "radio", name, value: String(i), required: true,
        checked: String(draft?.[name] ?? "") === String(i),
      });
      option.append(control, make("span", String(i)));
      choices.append(option);
    }
    field.append(choices);
    scores.append(field);
  }
  return scores;
}

async function makeReviewForm(venue, review, container, t, signal) {
  const draft = review?.latest;
  const form = Object.assign(h("form", "", "wc-review-form"), { method: "post" });
  const scores = createRatingFields(t, draft);
  const month = Object.assign(h("input"), { type: "month", name: "visitMonth", required: true,
    max: new Date().toISOString().slice(0, 7), value: draft?.visitMonth?.slice(0, 7) ?? "" });
  const note = h("p", t.length, "wc-note");
  note.id = "wc-review-length";
  const text = Object.assign(h("textarea"), { required: true, name: "text", minLength: 20, maxLength: 1500, rows: 5, value: draft?.body ?? "" });
  text.setAttribute("aria-describedby", note.id);
  const status = actorMessage();
  const state = actorMessage(review ? (t[review.state] ?? "") : "");
  if (review?.state === "pending" && review.approvedRevision) container.append(h("p", t.keeps, "wc-note"));
  if (review?.decision?.reason) container.append(h("p", `${t.reason} · ${review.decision.reason}`, "wc-note"));
  container.append(state);
  form.append(scores, label(t.visit, month), label(t.text, text), note,
    checkbox("firsthand", t.firsthand), checkbox("conflictFree", t.conflict), button(t.submit, "submit"), status);
  let previousRevision = draft?.id ?? null;
  let operation = crypto.randomUUID();
  let lastPayload;
  bindForm(form, status, async fields => {
    const newPayload = JSON.stringify(fields);
    if (lastPayload && lastPayload !== newPayload) operation = crypto.randomUUID();
    lastPayload = newPayload;
    const result = await api("/api/account/submit-review", { signal, fields: {
      ...fields, venue: venue.id, previousRevision, operation,
      firsthand: fields.firsthand === "on", conflictFree: fields.conflictFree === "on",
      ...Object.fromEntries(Object.keys(t.scores).map(key => [key, Number(fields[key])])),
    } });
    if (!result) throw new Error("review_changed");
    previousRevision = result.review.latest.id;
    operation = crypto.randomUUID();
    lastPayload = null;
    container.replaceChildren(actorMessage(t.sent));
    await makeReviewForm(venue, result.review, container, t, signal);
  }, t);
  container.append(group(t.write, form));
  if (draft && review.state !== "withdrawn") {
    const withdraw = Object.assign(h("form", "", "wc-review-form"), { method: "post" });
    const localStatus = actorMessage();
    const part = Object.assign(h("select"), { name: "part" });
    if (review.state === "pending" && review.approvedRevision) part.add(new Option(t.withdrawDraft, "draft"));
    part.add(new Option(t.withdrawAll, "all"));
    withdraw.append(label(t.confirmWithdraw, part), button(t.confirmWithdraw, "submit"), localStatus);
    bindForm(withdraw, localStatus, async fields => {
      const result = await api("/api/account/withdraw-review", { signal, fields: { ...fields, venue: venue.id, revision: draft.id } });
      if (!result) throw new Error("review_changed");
      container.replaceChildren(actorMessage(t.withdrawn));
      await makeReviewForm(venue, result.review, container, t, signal);
      container.dispatchEvent(new Event("review-withdrawn", { bubbles: true }));
    }, t);
    container.append(group(t.withdrawAll, withdraw));
  }
  if (draft && ["returned", "rejected", "removed"].includes(review.state)) {
    const appeal = Object.assign(h("form", "", "wc-review-form"), { method: "post" });
    const localStatus = actorMessage();
    const why = Object.assign(h("textarea"), { name: "text", required: true, minLength: 20, maxLength: 1500, rows: 3 });
    appeal.append(label(t.appealText, why), button(t.appeal, "submit"), localStatus);
    bindForm(appeal, localStatus, async fields => {
      const result = await api("/api/account/appeal-review", { signal, fields: { ...fields, venue: venue.id, revision: draft.id } });
      if (!result) throw new Error("review_changed");
      appeal.replaceChildren(actorMessage(`${t.appealed} ${t.receipt} ${result.receipt}`));
    }, t);
    container.append(group(t.appeal, appeal));
  }
}

export async function loadRestaurantReviews(venue, root, locale, signal) {
  const t = reviewCopy[locale];
  const endpoint = `/api/world-cuisines/venues/${venue.id}/reviews`;
  const content = h("div");
  const contribution = h("div");
  let count = 0;
  let offset = 0;
  const more = button(t.more);
  const text = actorMessage();
  more.hidden = true;
  const renderPublic = async (reset = false) => {
    if (reset) offset = 0;
    const results = await api(`${endpoint}?offset=${offset}`, { signal });
    if (!results) return false;
    if (reset) content.replaceChildren();
    count = results.count;
    const average = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    text.textContent = count ? t.rating(average.format(results.average), count) : t.empty;
    for (const review of results.reviews) content.append(reviewCard(review, results.reportSiteKey, t, locale, signal));
    offset += results.reviews.length;
    more.hidden = offset >= count || !results.reviews.length;
    return true;
  };
  try {
    if (!await renderPublic(true)) return;
    root.hidden = false;
    root.replaceChildren(h("h3", t.title), text, content, more, contribution);
    more.addEventListener("click", async () => {
      more.disabled = true;
      try { await renderPublic(); }
      catch (error) { if (!signal.aborted) text.textContent = alertText(t, error); }
      finally { more.disabled = false; }
    });
    root.addEventListener("review-withdrawn", () => renderPublic(true).catch(() => { text.textContent = t.error; }), { signal });
    const account = `${accountRoutes[locale]}?venue=${venue.id}`;
    const session = await api("/api/account/session", { signal });
    if (!session?.member) {
      const links = h("p", "", "wc-links");
      const options = await api("/api/account/options", { signal });
      if (options) links.append(at(account, t.login));
      if (options?.signupOpen) links.append(at(`${account}&flow=signup`, t.signup));
      contribution.append(links);
    } else if (session.member.profile.state === "active" && session.member.profile.acceptedTerms === session.member.profile.requiredTerms) {
      const mine = await api(`/api/account/reviews?venue=${venue.id}`, { signal });
      if (mine) await makeReviewForm(venue, mine.reviews[0], contribution, t, signal);
    } else if (session.member.profile.state === "suspended") {
      contribution.append(actorMessage(t.suspended));
    } else {
      contribution.append(at(account, t.profile));
    }
  } catch (error) {
    if (signal.aborted) return;
    root.hidden = false;
    if (!root.contains(text)) root.replaceChildren(h("h3", t.title), text);
    text.textContent = alertText(t, error);
  }
}
