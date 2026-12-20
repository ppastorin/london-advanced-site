import { copy, routes } from "./copy.mjs";
import { accountReturnTarget } from "./return-target.mjs";
import { reviewCopy } from "/world-cuisines/review-copy.mjs";

const locale = document.documentElement.lang.startsWith("it") ? "it" : "en";
const t = copy[locale];
const url = new URL(location.href);
const { directory, returnTo, fromDepartureDesk } = accountReturnTarget(locale, url.searchParams);
const guest = document.querySelector("#account-guest");
const member = document.querySelector("#account-member");
const status = document.querySelector("#account-status");
const panels = [...document.querySelectorAll("[data-panel]")];
const forms = [...document.querySelectorAll("form[data-action]")];
const returnLink = document.querySelector("#account-return");
returnLink.href = returnTo;
if (fromDepartureDesk) returnLink.textContent = locale === "it" ? "Torna ai tabelloni delle partenze" : "Return to Departure Desk";
const alternate = routes[locale === "it" ? "en" : "it"];
for (const link of document.querySelectorAll(`header a[href="${alternate}"]`)) link.search = url.search;

let options;
let captchaScript;
let pendingOperation;
const widget = new WeakMap();

function message(text, error = false, focus = false) {
  status.textContent = text;
  status.dataset.error = String(error);
  if (focus) status.focus();
}

async function api(action, fields) {
  const response = await fetch(`/api/account/${action}`, fields ? {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(fields),
  } : {});
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "account_service_unavailable");
  return data;
}

function explain(error) {
  const code = error.message;
  message(code === "registration_paused" ? t.registrationPaused : t.errors[code] || t.serviceUnavailable, true, true);
}

function showGuest(view, address = "") {
  guest.hidden = false;
  member.hidden = true;
  for (const panel of panels) {
    panel.hidden = panel.dataset.panel !== view;
    if (!panel.hidden && address) for (const field of panel.querySelectorAll('input[name="email"]')) field.value = address;
  }
  for (const button of document.querySelectorAll("[data-view]")) {
    if (button.dataset.view === view) button.setAttribute("aria-current", "true");
    else button.removeAttribute("aria-current");
  }
  renderCaptcha();
}

function showMember(current) {
  guest.hidden = true;
  member.hidden = false;
  document.querySelector("#account-verified-email").textContent = `${t.accountEmail} · ${current.email}`;
  const form = member.querySelector('form[data-action="profile"]');
  form.elements.firstName.value = current.profile.firstName ?? "";
  form.elements.lastName.value = current.profile.lastName ?? "";
  const requiresTerms = current.profile.acceptedTerms !== options.termsVersion;
  form.querySelector("[data-terms]").hidden = !requiresTerms;
  form.elements.accept.required = requiresTerms;
  form.elements.accept.checked = false;
  void loadReviewHistory();
}

async function loadReviewHistory() {
  const panel = document.querySelector("#account-review-history");
  const list = document.querySelector("#account-review-items");
  const reviewText = reviewCopy[locale];
  try {
    const { reviews } = await api("reviews");
    let venues = new Map();
    if (reviews.length) {
      const response = await fetch("/data/world-cuisines/catalogue.json");
      if (response.ok) venues = new Map((await response.json()).map(venue => [venue.id, venue.name]));
    }
    if (member.hidden) return;
    list.replaceChildren();
    for (const review of reviews) {
      const row = document.createElement("p");
      const link = document.createElement("a");
      link.href = `${directory}?venue=${encodeURIComponent(review.venueId)}`;
      link.textContent = venues.get(review.venueId) ?? review.venueId;
      row.append(link, ` · ${reviewText[review.state] ?? ""}`);
      list.append(row);
    }
    if (!reviews.length) list.textContent = reviewText.mineEmpty;
    panel.hidden = false;
  } catch {
    panel.hidden = true;
  }
}

function renderCaptcha() {
  if (!options?.captchaSiteKey) return;
  captchaScript ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.onload = resolve;
    script.onerror = reject;
    document.head.append(script);
  });
  captchaScript.then(() => {
    for (const container of document.querySelectorAll("[data-captcha]")) {
      if (!container.getClientRects().length || widget.has(container)) continue;
      const id = window.turnstile.render(container, { sitekey: options.captchaSiteKey, language: locale, theme: "light" });
      widget.set(container, id);
    }
  }).catch(() => message(t.serviceUnavailable, true));
}

for (const details of document.querySelectorAll("details")) details.addEventListener("toggle", renderCaptcha);
for (const button of document.querySelectorAll("[data-view]")) button.addEventListener("click", () => {
  message("");
  showGuest(button.dataset.view);
});
for (const button of document.querySelectorAll("[data-logout]")) button.addEventListener("click", async () => {
  button.disabled = true;
  try {
    await api("logout", { allSessions: button.dataset.logout === "global" });
    member.querySelectorAll("form").forEach(form => form.reset());
    showGuest("login");
    message(t.signedOut, false, true);
  } catch (error) {
    explain(error);
  } finally {
    button.disabled = false;
  }
});

async function finish(action, fields, result) {
  if (action === "login" || action === "verify") {
    if (returnTo !== directory && result.profile?.state === "active" && result.profile?.acceptedTerms === options.termsVersion) {
      location.assign(returnTo);
      return;
    }
    showMember({ email: fields.email, profile: result.profile });
    message("", false, true);
  } else if (action === "signup" || action === "resend") {
    showGuest("verify", fields.email);
    message(t.signupSent, false, true);
  } else if (action === "recover") {
    showGuest("reset", fields.email);
    message(t.recoverSent, false, true);
  } else if (action === "password" || action === "reset") {
    showGuest("login", fields.email);
    message(t.passwordSaved, false, true);
  } else if (action === "email") {
    document.querySelector("#account-email-confirmation").open = true;
    member.querySelector('form[data-action="verify-email"] input[name="email"]').value = fields.email;
    message(t.emailSent, false, true);
  } else if (action === "verify-email") {
    if (result.signedOut) showGuest("login");
    message(result.signedOut ? t.emailSaved : t.secondCode, false, true);
  } else if (action === "profile") {
    const form = member.querySelector('form[data-action="profile"]');
    if (result.profile?.acceptedTerms === options.termsVersion) {
      form.querySelector("[data-terms]").hidden = true;
      form.elements.accept.required = false;
      form.elements.accept.checked = false;
    }
    if (returnTo !== directory && result.profile?.state === "active" && result.profile?.acceptedTerms === options.termsVersion) {
      location.assign(returnTo);
      return;
    }
    message(t.profileSaved, false, true);
  } else if (action === "export" || action === "closure") {
    if (action === "closure") showGuest("login");
    pendingOperation = null;
    const receipt = action === "closure" ? t.closureQueued : t.exportQueued;
    message(`${receipt} ${t.reference} ${result.requestId}`, false, true);
  }
  renderCaptcha();
}

for (const form of forms) form.addEventListener("submit", async event => {
  event.preventDefault();
  const action = form.dataset.action;
  const fields = { ...Object.fromEntries(new FormData(form)), locale };
  if (fields.accept) fields.acceptedTerms = options.termsVersion;
  delete fields.accept;
  const container = form.querySelector("[data-captcha]");
  const captcha = container && widget.get(container);
  if (captcha != null) fields.captchaToken = window.turnstile.getResponse(captcha);
  const requestData = action === "export" || action === "closure";
  if (requestData) {
    if (!pendingOperation || pendingOperation.kind !== action) pendingOperation = { kind: action, id: crypto.randomUUID() };
    fields.kind = pendingOperation.kind;
    fields.operation = pendingOperation.id;
    fields.confirmed = fields.confirmed === "on";
  }
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  message(t.working);
  try {
    const result = await api(requestData ? "data-request" : action, fields);
    await finish(action, fields, result);
  } catch (error) {
    explain(error);
  } finally {
    button.disabled = false;
    for (const field of form.querySelectorAll('input[type="password"], input[name="code"]')) field.value = "";
    if (captcha != null) window.turnstile.reset(captcha);
  }
});

try {
  options = await api("options");
  document.querySelector("#account-signup").hidden = !options.signupOpen;
  document.querySelector("#account-verify").hidden = !options.signupOpen;
  const current = await api("session");
  if (current.member) showMember(current.member);
  else {
    const requested = url.searchParams.get("flow");
    const view = requested === "reset" || requested === "recover" || (options.signupOpen && ["signup", "verify"].includes(requested))
      ? requested : "login";
    showGuest(view);
  }
  message("");
} catch (error) {
  if (error.message === "sign_in_required" || error.message === "account_unavailable") showGuest("login");
  explain(error);
}

