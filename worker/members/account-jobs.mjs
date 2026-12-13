import { AuthAdminApi } from "@supabase/auth-js";
import { branchId, supabaseRpc } from "./http.mjs";

const decisionText = {
  en: {
    subject: "An update from London Advanced", fallback: "There is an update to your London Advanced account.",
    review_decision: "The moderator has made a decision about your World Cuisines review.",
    appeal_decision: "The moderator has responded to your request for reconsideration.",
    account_status: "The moderator has updated your permission to contribute reviews.",
    instructions: "Log in to see the update. If you need help, reply to this email.",
  },
  it: {
    subject: "Un aggiornamento da London Advanced", fallback: "C’è un aggiornamento per il tuo account London Advanced.",
    review_decision: "Il moderatore ha preso una decisione sulla tua recensione di Cucine del mondo.",
    appeal_decision: "Il moderatore ha risposto alla tua richiesta di riesame.",
    account_status: "Il moderatore ha aggiornato la possibilità di inviare recensioni dal tuo account.",
    instructions: "Accedi per vedere l’aggiornamento. Se hai bisogno di aiuto, rispondi a questa email.",
  },
};

async function processClosures(env, rpc, fetchImpl) {
  if (env.LA_ACCOUNT_CLOSURE_JOBS !== "true" || !env.LA_SUPABASE_SECRET_KEY || !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(env.LA_SUPABASE_URL ?? "")) return;
  const claimed = await rpc("la_claim_closure_jobs", { max_items: 5 }, { admin: true });
  if (!Array.isArray(claimed.data)) return;
  const apiKey = env.LA_SUPABASE_SECRET_KEY;
  const admin = new AuthAdminApi({
    url: `${env.LA_SUPABASE_URL}/auth/v1`, headers: { apikey: apiKey, Authorization: `Bearer ${apiKey}` },
    fetch: (url, init) => fetchImpl(url, { ...init, signal: AbortSignal.timeout(10_000) }),
  });
  for (const job of claimed.data) {
    let outcome = "completed";
    if (job.member_id) {
      try {
        const { error } = await admin.deleteUser(job.member_id, false);
        if (error) outcome = "auth_retry";
      } catch {
        outcome = "auth_retry";
      }
    }
    // Deleting the Auth record clears the member reference via the foreign key.
    // A reclaimed job with an empty reference finalizes without another delete request.
    await rpc("la_finish_closure_job", { operation: job.id, lease: job.lease_id, outcome }, { admin: true });
  }
}

function mailtrapURL(env) {
  if (env.LA_MAILTRAP_INBOX_ID) return /^\d+$/.test(env.LA_MAILTRAP_INBOX_ID) ?
    `https://sandbox.api.mailtrap.io/api/send/${env.LA_MAILTRAP_INBOX_ID}` : "";
  return env.LA_MEMBER_ORIGIN === "https://www.londonadvanced.com" ? "https://send.api.mailtrap.io/api/send" : "";
}

async function deliver(job, endpoint, env, fetchImpl) {
  const locale = job.locale === "it" ? "it" : "en";
  const t = decisionText[locale];
  const memberPage = new URL(locale === "it" ? "/it/account/" : "/account/", env.LA_MEMBER_ORIGIN);
  if (job.venue_id && branchId.test(job.venue_id)) memberPage.searchParams.set("venue", job.venue_id);
  try {
    const result = await fetchImpl(endpoint, {
      method: "POST", signal: AbortSignal.timeout(10_000),
      headers: { Authorization: `Bearer ${env.LA_MAILTRAP_API_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: { email: env.LA_ACCOUNT_MAIL_FROM, name: "London Advanced" },
        to: [{ email: job.email }], reply_to: { email: "info@londonadvanced.com" },
        subject: t.subject, text: `${t[job.kind] ?? t.fallback}\n\n${t.instructions}\n${memberPage.href}`,
        category: "World Cuisines account", custom_variables: { notification_id: job.id },
      }),
    });
    if (result.ok && (await result.json()).success === true) return "sent";
    return result.status === 429 || result.status >= 500 ? "delivery_retry" : "delivery_rejected";
  } catch {
    return "delivery_retry";
  }
}

async function processNotifications(env, rpc, fetchImpl) {
  if (env.LA_ACCOUNT_NOTIFICATION_JOBS !== "true" || !env.LA_MAILTRAP_API_TOKEN || !env.LA_ACCOUNT_MAIL_FROM ||
    !/^https:\/\/[^/?#]+$/.test(env.LA_MEMBER_ORIGIN ?? "")) return;
  const endpoint = mailtrapURL(env);
  if (!endpoint) return;
  const claimed = await rpc("la_claim_review_notifications", { max_items: 5 }, { admin: true });
  if (!Array.isArray(claimed.data)) return;
  for (const job of claimed.data) {
    const outcome = await deliver(job, endpoint, env, fetchImpl);
    await rpc("la_finish_review_notification", { operation: job.id, lease: job.lease_id, outcome }, { admin: true });
  }
}

export async function runWorldAccountJobs(env, fetchImpl = fetch) {
  const rpc = supabaseRpc(env, fetchImpl);
  await Promise.all([processClosures(env, rpc, fetchImpl), processNotifications(env, rpc, fetchImpl)]);
}
