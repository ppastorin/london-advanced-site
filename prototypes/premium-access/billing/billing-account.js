(() => {
  const message = document.querySelector("#account-message");
  const entry = document.querySelector("#account-entry");
  const verify = document.querySelector("#account-verify-section");
  const recovery = document.querySelector("#account-reset-section");
  const settings = document.querySelector("#account-settings");
  const credentials = document.querySelector("#account-credentials");
  const submit = document.querySelector("#account-create");
  const toggle = document.querySelector("#account-toggle");
  const next = new URLSearchParams(location.search).get("next") || "/membership/";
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
    submit.textContent = signIn ? "Sign in" : "Create account";
    toggle.textContent = signIn ? "I need an account" : "I already have an account";
  };
  document.querySelector("#account-open-verify").onclick = () => openPanel(verify);
  document.querySelector("#account-open-reset").onclick = () => openPanel(recovery);

  for (const form of document.querySelectorAll("form[data-action]")) {
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const button = event.submitter;
      button.disabled = true;
      const action = form.dataset.action;
      const data = Object.fromEntries(new FormData(form));
      for (const field of form.querySelectorAll('input[type="password"],input[name="code"]')) field.value = "";
      try {
        const result = await api(action, data);
        if (action === "signin" || action === "verify") return location.assign(returnTo);
        if (action === "signup") openPanel(verify, data.email);
        if (action === "forgot") recovery.querySelector('form[data-action="reset"] input[name="email"]').value = data.email;
        if (["password","reset","signout"].includes(action)) {
          verify.hidden = recovery.hidden = settings.hidden = true;
          entry.hidden = false;
          if (credentials.dataset.action !== "signin") toggle.click();
          inform(action === "signout" ? "Signed out." : "Password updated. Sign in again.", true);
        } else inform(result.message || "Account updated.", true);
      } catch (error) { inform(error.message, true); }
      finally { button.disabled = false; }
    });
  }

  api("status").then(({configured, email}) => {
    if (!configured) return inform("Independent sign-in is awaiting the Sandbox identity project. The existing private preview remains available.");
    entry.hidden = Boolean(email);
    settings.hidden = !email;
    document.querySelector("#account-identity").textContent = email ? "Signed in as " + email : "";
    inform(email ? "Your email address is verified." : "Use a test account. All purchases remain in Stripe Sandbox.");
  }).catch(error => inform(error.message));
})();
