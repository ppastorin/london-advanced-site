(() => {
  const DATA = window.LONDON_ADVANCED;
  const toolId = document.body.dataset.toolId;
  const tool = DATA?.apps?.find(item => item.id === toolId);

  if (!tool) {
    document.querySelector(".frame-status").textContent = document.documentElement.lang.startsWith("it")
      ? "Impossibile configurare lo strumento."
      : "This tool could not be configured.";
    return;
  }

  const frame = document.querySelector("#tool-frame");
  const stage = document.querySelector(".tool-stage");
  const directLink = document.querySelector("#direct-link");
  const switcher = document.querySelector("#tool-switcher");
  const aboutTriggers = document.querySelectorAll(".about-trigger, [data-tool-about]");
  const siteNav = document.querySelector(".site-nav");
  const aboutPanel = document.querySelector(".about-panel");
  const aboutClose = document.querySelector(".panel-close");

  frame.title = tool.name;
  frame.src = tool.embedUrl;
  if (directLink) {
    directLink.href = tool.embedUrl;
    directLink.setAttribute("aria-label", `Open ${tool.name} directly in a new tab`);
  }

  if (switcher) {
    DATA.apps.forEach(item => {
      const option = document.createElement("option");
      option.value = item.href;
      option.textContent = item.name;
      option.selected = item.id === toolId;
      switcher.appendChild(option);
    });

    switcher.addEventListener("change", event => window.location.assign(event.target.value));
  }

  frame.addEventListener("load", () => {
    stage.classList.add("is-loaded");
    if (toolId === "travel-fare-calculator") {
      const app = frame.contentDocument?.getElementById("fare-calculator-app");
      if (app) {
        app.classList.add("is-embedded");
        const resizeFrame = () => {
          frame.style.height = `${Math.ceil(app.getBoundingClientRect().height)}px`;
        };
        resizeFrame();
        new ResizeObserver(resizeFrame).observe(app);
      }
    }
  });

  if (aboutPanel && aboutClose) {
    aboutTriggers.forEach(trigger => trigger.addEventListener("click", () => {
      const mobileMenu = trigger.closest(".mobile-menu");
      if (mobileMenu) {
        mobileMenu.open = false;
        mobileMenu.querySelector("summary").focus();
      }
      aboutPanel.showModal();
    }));
    aboutClose.addEventListener("click", () => aboutPanel.close());
    aboutPanel.addEventListener("click", event => {
      const bounds = aboutPanel.getBoundingClientRect();
      const inside = event.clientX >= bounds.left && event.clientX <= bounds.right &&
        event.clientY >= bounds.top && event.clientY <= bounds.bottom;
      if (!inside) aboutPanel.close();
    });
  }

  if (siteNav) {
    siteNav.querySelectorAll("[data-track]").forEach(link => {
      link.addEventListener("click", () => track(link.dataset.track));
    });
    siteNav.addEventListener("keydown", event => {
      if (event.key === "Escape") {
        event.target.closest(".nav-dropdown[open]")?.querySelector("summary").focus();
      }
    });
    window.addEventListener("blur", () => {
      if (document.activeElement === frame) {
        siteNav.querySelectorAll(".nav-dropdown[open]").forEach(menu => { menu.open = false; });
      }
    });
  }

  if (directLink) directLink.addEventListener("click", () => track(`tool-direct:${tool.name}`));
  document.querySelector(".guide-strip").addEventListener("click", () => track(`guide:tool-${tool.id}`));

  function track(label) {
    window.LAAnalytics?.track(label, { content_type: "link" });
  }
})();
