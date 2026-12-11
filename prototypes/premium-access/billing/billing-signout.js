(() => {
  const signOutEvent = "la-sandbox-signout";
  for (const form of document.querySelectorAll("[data-sandbox-signout]")) {
    const button = form.querySelector("button");
    const message = document.createElement("span");
    message.setAttribute("role", "status");
    form.append(message);
    form.addEventListener("submit", async event => {
      event.preventDefault();
      button.disabled = true;
      message.textContent = "";
      try {
        const response = await fetch("/api/account/signout", {
          method: "POST", headers: {"Content-Type": "application/json"}, body: "{}"
        });
        if (!response.ok) throw new Error("Sign-out failed");
        try { localStorage.setItem(signOutEvent, String(Date.now())); } catch {}
        location.replace("/tools/");
      } catch {
        message.textContent = "Couldn’t sign out. Please try again.";
        button.disabled = false;
      }
    });
  }
  window.addEventListener("storage", event => {
    if (event.key === signOutEvent) location.reload();
  });
  window.addEventListener("pageshow", event => {
    if (event.persisted) location.reload();
  });
})();

for (const link of document.querySelectorAll("[data-la-account]")) {
  fetch("/api/account/status")
    .then(response => response.ok ? response.json() : null)
    .then(data => { if (data?.email) link.textContent = "My account"; })
    .catch(() => {});
}
