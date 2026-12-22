(function () {
  "use strict";
  const body = document.body;
  if (!body || body.classList.contains("fc-app-experience-v2")) return;
  body.classList.add("fc-app-experience-v2");

  const $ = (selector, root = document) => root.querySelector(selector);
  const previousNav = $(".fc-app-bottom-nav");
  if (previousNav) previousNav.remove();

  const icon = {
    home: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/></svg>',
    shop: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16l-1.2 13H5.2L4 7Z"/><path d="M8 9V6a4 4 0 0 1 8 0v3"/></svg>',
    bag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h16l-1 13H5L4 8Z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/></svg>',
    orders: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h9l4 4v14H6z"/><path d="M15 3v5h4M9 13h7M9 17h7"/></svg>',
    account: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/></svg>'
  };

  const nav = document.createElement("nav");
  nav.className = "fc-app-bottom-nav fc-app-bottom-nav-v2";
  nav.setAttribute("aria-label", "Main app navigation");
  nav.innerHTML = [
    ["home", "Home"], ["shop", "Shop"], ["bag", "Bag"],
    ["orders", "Orders"], ["account", "Account"]
  ].map(([key, label]) =>
    '<button type="button" class="fc-app-nav-item" data-dest="' + key +
    '" aria-label="' + label + '" aria-current="' + (key === "home" ? "page" : "false") +
    '">' + icon[key] + '<span>' + label + '</span></button>'
  ).join("");
  document.body.appendChild(nav);

  const destinations = {
    home: ["#home", "#categories"],
    shop: ["#products"],
    orders: ["#fc-customer-orders-v8"]
  };

  function closeOrbitForNavigation() {
    try {
      if (window.FreshCartOrbit && typeof window.FreshCartOrbit.close === "function") {
        window.FreshCartOrbit.close({ restoreFocus: false });
      }
    } catch (_) {}
  }

  function setScreen(screen, options = {}) {
    if (!["home", "shop", "orders", "account", "story"].includes(screen)) return;
    closeOrbitForNavigation();
    body.dataset.fcAppScreen = screen;
    const panel = $("#fc-app-account");
    const storySection = $("#about");
    if (storySection) storySection.style.display = screen === "story" ? "grid" : "none";
    const accountOpen = screen === "account" && Boolean(panel);
    body.classList.toggle("fc-account-open", accountOpen);
    if (panel) panel.setAttribute("aria-hidden", accountOpen ? "false" : "true");
    nav.querySelectorAll("[data-dest]").forEach(button => {
      const selected = button.dataset.dest === screen;
      button.setAttribute("aria-current", selected ? "page" : "false");
    });
    if (options.scroll !== false) window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    if (screen === "shop" && options.focusSearch) {
      const input = $("#fc-search");
      if (input) input.focus({ preventScroll: true });
    }
  }

  nav.addEventListener("click", event => {
    const button = event.target.closest("[data-dest]");
    if (!button) return;
    const destination = button.dataset.dest;
    if (destination === "bag") {
      const cart = $(".cart-button");
      if (cart) cart.click();
      return;
    }
    setScreen(destination, { focusSearch: destination === "shop" && button.dataset.focusSearch === "true" });
  });

  const searchButton = $(".search-button");
  if (searchButton) {
    searchButton.addEventListener("click", () => setScreen("shop", { focusSearch: true }));
  }

  document.addEventListener("click", event => {
    // The hamburger is a section navigator while the app shell hides whole
    // storefront screens. Switch screen state in capture phase before the
    // navigation handler scrolls, so Android WebView never targets a hidden
    // section.
    const menuLink = event.target.closest("#primary-navigation a[href^='#']");
    if (menuLink) {
      const menuScreens = {
        "#home": "home",
        "#categories": "home",
        "#products": "shop",
        "#product-grid": "shop",
        "#about": "story",
        "#my-orders": "orders"
      };
      const screen = menuScreens[menuLink.getAttribute("href")];
      if (screen) setScreen(screen, { scroll: false });
    }

    const categoryCard = event.target.closest("[data-category-collection]");
    if (categoryCard) setScreen("shop", { scroll: false });
    const productLink = event.target.closest('a[href="#products"], a[href="#product-grid"]');
    if (productLink) setScreen("shop", { scroll: false });
    const ordersBack = event.target.closest("#fc-orders-back, #fc-orders-empty-shop");
    if (ordersBack) setScreen("shop");
  }, true);

  // Back and Orders change the app screen here. Profile and ORBIT
  // are handled by the account panel's own listener; intercepting them here
  // used to force the app back to Home before their actions could run.
  document.addEventListener("click", event => {
    const action = event.target.closest("#fc-app-account [data-action]");
    if (!action) return;
    if (action.dataset.action === "orders") setScreen("orders");
    if (action.dataset.action === "back") setScreen("home");
  }, true);

  if (window.location.hash === "#my-orders" || window.location.hash === "#fc-customer-orders-v8") {
    setScreen("orders", { scroll: false });
  } else {
    setScreen("home", { scroll: false });
  }

  // Keep the app-shell screen and bottom-nav selection synchronized with
  // the account manager's close/restore event. The manager can close its
  // panel while the shell is still on the account screen, which otherwise
  // leaves every storefront section hidden (a blank content area).
  window.addEventListener("freshcart:screen-restored", event => {
    const restored = event.detail && event.detail.screen;
    if (["home", "shop", "orders", "story"].includes(restored)) {
      setScreen(restored, { scroll: false });
    }
  });

  // Successful login dismisses the auth overlay. If no profile/address
  // manager is currently open, return the app shell to Home rather than
  // leaving the account screen selected with its panel hidden.
  // The auth module emits this after every modal dismissal (X, backdrop, Escape).
  // A signed-out Profile & Addresses prompt must never leave the shell on its
  // hidden Account screen.
  window.addEventListener("freshcart:auth-closed", () => {
    if (body.dataset.fcAppScreen === "account") setScreen("home");
  });

  const authOverlay = $("#fc-auth-overlay");
  if (authOverlay && typeof MutationObserver === "function") {
    const authScreenObserver = new MutationObserver(() => {
      const authClosed = !authOverlay.classList.contains("active");
      const manager = $("#fc-account-v9");
      const managerOpen = manager && !manager.hidden;
      if (authClosed && !managerOpen &&
          !body.classList.contains("fc-address-manager-open") &&
          body.dataset.fcAppScreen === "account") {
        setScreen("home");
      }
    });
    authScreenObserver.observe(authOverlay, {
      attributes: true,
      attributeFilter: ["class"]
    });
  }

  let installPrompt = null;
  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    installPrompt = event;
    const actions = $(".navbar .nav-actions");
    if (!actions || $("#fc-install-app")) return;
    const install = document.createElement("button");
    install.id = "fc-install-app";
    install.className = "fc-app-install-button";
    install.type = "button";
    install.textContent = "Install";
    install.setAttribute("aria-label", "Install FreshCart app");
    actions.prepend(install);
    install.addEventListener("click", async () => {
      if (!installPrompt) return;
      installPrompt.prompt();
      await installPrompt.userChoice;
      installPrompt = null;
      install.remove();
    });
  });

  if ("serviceWorker" in navigator && location.protocol === "https:") {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/service-worker.js", { scope: "/" }).catch(() => {});
    }, { once: true });
  }
})();