(() => {
  const message = document.querySelector("#account-message");
  const entry = document.querySelector("#account-entry");
  const recovery = document.querySelector("#account-reset-section");
  const newPassword = document.querySelector("#account-new-password");
  const settings = document.querySelector("#account-settings");
  const credentials = document.querySelector("#account-credentials");
  const submit = document.querySelector("#account-create");
  const toggle = document.querySelector("#account-toggle");
  const params = new URLSearchParams(location.search);
  const returnKey = "la-sandbox-signup-return";
  let remembered = null;
  try { remembered = params.has("code") ? sessionStorage.getItem(returnKey) : null; } catch {}
  const next = params.get("next") || remembered || "/membership/";
  const returnTo = /^\/membership\/(?:\?[^#]*)?$/.test(next) ? next : "/membership/";

  function inform(text, focus = false) {
    message.textContent = text;
    if (focus) message.focus();
  }

  async function api(action, body) {
    const response = await fetch("/api/account/" + action, body ? {
      method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body)
    } : undefined);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    return data;
  }

  function openPanel(panel, email = credentials.elements.email.value) {
    panel.hidden = false;
    for (const field of panel.querySelectorAll('input[name="email"]')) if (!field.value) field.value = email;
    panel.querySelector("input")?.focus();
  }

  toggle.onclick = () => {
    const signIn = credentials.dataset.action === "signup";
    credentials.dataset.action = signIn ? "signin" : "signup";
    credentials.elements.password.autocomplete = signIn ? "current-password" : "new-password";
    credentials.elements.password.minLength = signIn ? 1 : 12;
    submit.textContent = signIn ? "Sign in" : "Create account";
    toggle.textContent = signIn ? "I need an account" : "I already have an account";
  };
  document.querySelector("#account-open-reset").onclick = () => openPanel(recovery);

  for (const form of document.querySelectorAll("form[data-action]")) {
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const button = event.submitter;
      button.disabled = true;
      const action = form.dataset.action;
      const data = Object.fromEntries(new FormData(form));
      try {
        if (action === "reset" && data.password !== data.confirmPassword) {
          throw new Error("The two passwords don’t match.");
        }
        const result = await api(action, data);
        for (const field of form.querySelectorAll('input[type="password"]')) field.value = "";
        if (action === "signin") return location.assign(returnTo);
        if (action === "signup") try { sessionStorage.setItem(returnKey, returnTo); } catch {}
        if (result.passwordReset) {
          newPassword.hidden = recovery.hidden = entry.hidden = true;
          settings.hidden = false;
          document.querySelector("#account-identity").textContent = "Signed in as " + result.email;
          return inform("Password updated. You’re signed in with your new password.", true);
        }
        if (["password","reset"].includes(action)) {
          recovery.hidden = newPassword.hidden = settings.hidden = true;
          entry.hidden = false;
          if (credentials.dataset.action !== "signin") toggle.click();
          if (result.email) credentials.elements.email.value = result.email;
          inform(result.message || "Password updated. Sign in again.", true);
        } else inform(result.message || "Account updated.", true);
      } catch (error) { inform(error.message, true); }
      finally { button.disabled = false; }
    });
  }

  async function loadAccount() {
    const linkCode = params.get("code");
    const linkFailed = params.has("error") || location.hash.includes("error=");
    if (linkCode || linkFailed || location.hash) history.replaceState(null, "", location.pathname);
    let linkMessage = linkFailed ? "That email link could not be used. Request a fresh link." : "";
    if (linkCode) {
      try {
        const result = await api("email-link", {code:linkCode});
        if (!result.recovery) {
          try { sessionStorage.removeItem(returnKey); } catch {}
          return location.replace(returnTo);
        }
        if (result.recoveryEmail) document.querySelector("#account-recovery-email").textContent = "Resetting the password for " + result.recoveryEmail;
      } catch (error) { linkMessage = error.message; }
    }
    const {configured, email, recovery: resetting} = await api("status");
    if (!configured) return inform("Independent sign-in is awaiting the Sandbox identity project. The existing private preview remains available.");
    entry.hidden = Boolean(email) || resetting;
    settings.hidden = !email || resetting;
    newPassword.hidden = !resetting;
    document.querySelector("#account-identity").textContent = email ? "Signed in as " + email : "";
    const status = resetting ? "Reset link verified." : email
      ? "Your email address is verified."
      : "Use a test account. All purchases remain in Stripe Sandbox.";
    inform(linkMessage || status, Boolean(linkMessage));
  }

  loadAccount().catch(error => inform(error.message));
})();
