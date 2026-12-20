import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { copy, routes } from "../members/copy.mjs";
import { reviewCopy } from "../world-cuisines/review-copy.mjs";
import { routes as directoryRoutes } from "../world-cuisines/copy.mjs";
import { escapeHtml, footer, navigation, pageHead } from "./build-journal.mjs";

function renderPolicy(markdown, locale) {
  const [, english, italian] = markdown.split(/^## .+$/m);
  const copy = locale === "it" ? italian : english;
  const [rules, privacy] = copy.trim().split(/\n### [^\n]+\n/);
  const paragraphs = text => text.split(/\n\s*\n/).map(paragraph => {
    const safe = escapeHtml(paragraph.trim().replaceAll("`", ""));
    return safe ? `<p>${safe.replaceAll("info@londonadvanced.com", '<a href="mailto:info@londonadvanced.com">info@londonadvanced.com</a>')}</p>` : "";
  }).join("");
  return { rules: paragraphs(rules.replace(/^### [^\n]+\n/, "")), privacy: paragraphs(privacy) };
}

function page(locale, policySource) {
  const t = copy[locale];
  const policy = renderPolicy(policySource, locale);
  const route = routes[locale];
  const other = routes[locale === "en" ? "it" : "en"];
  const input = (label, field, options = "") => `<label>${escapeHtml(label)}<input name="${field}" required ${options}></label>`;
  const address = input(t.email, "email", 'type="email" autocomplete="email" maxlength="254"');
  const addressForLogin = input(t.email, "email", 'type="email" autocomplete="username" maxlength="254"');
  const secureInput = 'type="password" autocomplete="new-password" minlength="12" maxlength="72"';
  const currentPassword = input(t.currentPassword, "currentPassword", 'type="password" autocomplete="current-password" maxlength="256"');
  const pass = input(t.newPassword, "password", secureInput);
  const otp = input(t.code, "code", 'inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,10}" maxlength="10"');
  const names = input(t.firstName, "firstName", 'autocomplete="given-name" maxlength="80"') + input(t.lastName, "lastName", 'autocomplete="family-name" maxlength="80"');
  const terms = `<label class="account-check" data-terms><input type="checkbox" name="accept" required><span>${escapeHtml(t.agree)} <a href="#member-terms">${escapeHtml(t.readRules)}</a></span></label>`;
  const button = label => `<button type="submit" class="button dark">${escapeHtml(label)}</button>`;
  const form = (action, fields, label, captcha = false) => `<form method="post" data-action="${action}">${fields}${captcha ? '<div data-captcha></div>' : ''}${button(label)}</form>`;
  const head = pageHead({ locale, route, alternateRoute: other, title: `${t.title} | London Advanced`, description: t.description,
    noindex: true, schema: { "@context": "https://schema.org", "@type": "WebPage", name: t.title },
    stylesheets: ["/journal.css", "/account/account.css"],
  }).replace("</head>", '<meta name="referrer" content="no-referrer"></head>');
  return `${head}<body>${navigation(locale, "member-account", other)}
<main class="account-main">
<p><a id="account-return" href="${directoryRoutes[locale]}">${escapeHtml(t.back)}</a></p>
<h1>${escapeHtml(t.title)}</h1><p>${escapeHtml(t.description)}</p>
<noscript><p>${escapeHtml(t.serviceUnavailable)}</p></noscript>
<p id="account-status" role="status" aria-live="polite" tabindex="-1">${escapeHtml(t.working)}</p>
<section id="account-guest" hidden>
<nav class="account-actions" aria-label="${escapeHtml(t.title)}">
<button type="button" data-view="login">${escapeHtml(t.login)}</button>
<button type="button" data-view="signup" id="account-signup">${escapeHtml(t.signup)}</button>
<button type="button" data-view="recover">${escapeHtml(t.recover)}</button>
<button type="button" data-view="verify" id="account-verify">${escapeHtml(t.verify)}</button>
</nav>
<div class="account-panel" data-panel="login" hidden><h2>${escapeHtml(t.login)}</h2>
${form("login", addressForLogin + input(t.passwordLabel, "password", 'type="password" autocomplete="current-password" maxlength="256"'), t.login, true)}</div>
<div class="account-panel" data-panel="signup" hidden><h2>${escapeHtml(t.signup)}</h2><p>${escapeHtml(t.byline)}</p>
${form("signup", names + address + input(t.passwordLabel, "password", secureInput) + `<p class="account-help">${escapeHtml(t.passwordHint)}</p>` + terms, t.signup, true)}</div>
<div class="account-panel" data-panel="verify" hidden><h2>${escapeHtml(t.verify)}</h2>
${form("verify", address + otp, t.verify)}
<details><summary>${escapeHtml(t.resend)}</summary>${form("resend", address, t.resend, true)}</details></div>
<div class="account-panel" data-panel="recover" hidden><h2>${escapeHtml(t.recover)}</h2>${form("recover", address, t.resend, true)}</div>
<div class="account-panel" data-panel="reset" hidden><h2>${escapeHtml(t.reset)}</h2>
${form("reset", address + otp + pass + `<p class="account-help">${escapeHtml(t.passwordHint)}</p>`, t.reset)}</div>
</section>
<section id="account-member" hidden>
<div class="account-panel"><h2>${escapeHtml(t.preferences)}</h2><p id="account-verified-email"></p>
<p>${escapeHtml(t.byline)}</p>${form("profile", names + terms, t.profile)}</div>
<div class="account-panel"><h2>${escapeHtml(t.security)}</h2>
<details><summary>${escapeHtml(t.password)}</summary>${form("password", currentPassword + pass, t.password, true)}</details>
<details><summary>${escapeHtml(t.emailChange)}</summary>${form("email", input(t.newEmail, "email", 'type="email" autocomplete="email" maxlength="254"') + currentPassword, t.emailChange, true)}</details>
<details id="account-email-confirmation"><summary>${escapeHtml(t.verifyEmail)}</summary>${form("verify-email", address + otp, t.verifyEmail)}</details>
<div class="account-actions"><button type="button" data-logout="local">${escapeHtml(t.logout)}</button>
<button type="button" data-logout="global">${escapeHtml(t.logoutAll)}</button></div></div>
<div class="account-panel" id="account-review-history" hidden><h2>${escapeHtml(reviewCopy[locale].mine)}</h2><div id="account-review-items"></div></div>
<div class="account-panel"><h2>${escapeHtml(t.data)}</h2>
<details><summary>${escapeHtml(t.export)}</summary>${form("export", currentPassword, t.export, true)}</details>
<details><summary>${escapeHtml(t.closure)}</summary><p>${escapeHtml(t.closureHelp)}</p>
${form("closure", currentPassword + `<label class="account-check"><input name="confirmed" type="checkbox" required><span>${escapeHtml(t.closeConfirm)}</span></label>`, t.closure, true)}</details></div>
</section>
<section id="member-terms" class="account-panel"><h2>${escapeHtml(t.terms)}</h2>${policy.rules}</section>
<section class="account-panel" id="member-privacy"><h2>${escapeHtml(t.privacy)}</h2>${policy.privacy}
<a href="${locale === "en" ? "/privacy/" : "/it/privacy/"}">${escapeHtml(t.privacy)}</a></section>
<p><a href="mailto:info@londonadvanced.com">${escapeHtml(t.support)}</a></p>
</main>${footer(locale)}<script src="/journal.js"></script><script type="module" src="/account/app.mjs"></script></body></html>`;
}

export async function buildMemberAccounts({ preview = false, output = "dist" } = {}) {
  const locales = Object.keys(routes);
  if (!preview) {
    await Promise.all(locales.map(locale => rm(path.join(output, routes[locale].slice(1)), { force: true, recursive: true })));
    return;
  }
  const policy = await readFile("docs/agent/world-cuisines/POLICY-DRAFT.md", "utf8");
  for (const locale of locales) {
    const folder = path.join(output, routes[locale].slice(1));
    await mkdir(folder, { recursive: true });
    await writeFile(path.join(folder, "index.html"), page(locale, policy));
  }
  await Promise.all(["app.mjs", "copy.mjs", "return-target.mjs", "account.css"].map(file => copyFile(path.join("members", file), path.join(output, "account", file))));
}

