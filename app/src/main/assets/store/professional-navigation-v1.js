(() => {
  "use strict";
  const init = () => {
    const header = document.querySelector(".navbar");
    const nav = document.querySelector("#primary-navigation");
    const actions = header?.querySelector(".nav-actions");
    if (!header || !nav || !actions) return;

    let toggle = document.querySelector("#fc-mobile-menu-toggle");
    if (!toggle) {
      toggle = document.createElement("button");
      toggle.type = "button";
      toggle.id = "fc-mobile-menu-toggle";
      toggle.className = "fc-mobile-menu-toggle";
      toggle.setAttribute("aria-controls", "primary-navigation");
      toggle.setAttribute("aria-expanded", "false");
      toggle.setAttribute("aria-label", "Open navigation menu");
      toggle.innerHTML = '<span></span><span></span><span></span>';
      toggle.addEventListener("click", () => {
        const open = toggle.getAttribute("aria-expanded") !== "true";
        nav.classList.toggle("is-open", open);
        toggle.setAttribute("aria-expanded", String(open));
        toggle.setAttribute("aria-label", open ? "Close navigation menu" : "Open navigation menu");
      });
    }
    // Keep the brand first, then the complete action cluster, then the menu.
    // This prevents the hamburger from squeezing or splitting the wordmark.
    header.insertBefore(toggle, actions.nextSibling);

    const closeMenu = () => {
      nav.classList.remove("is-open");
      toggle.setAttribute("aria-expanded", "false");
      toggle.setAttribute("aria-label", "Open navigation menu");
    };

    nav.addEventListener("click", event => {
      const link = event.target.closest('a[href^="#"]');
      if (!link) return;
      const href = link.getAttribute("href");
      try {
        if (window.FreshCartOrbit && typeof window.FreshCartOrbit.close === "function") {
          window.FreshCartOrbit.close({ restoreFocus: false });
        }
      } catch (_) {}
      closeMenu();
      if (!href || href === "#" || href === "#native-orders") return;

      const screenByHash = {
        "#home": "home",
        "#categories": "home",
        "#products": "shop",
        "#product-grid": "shop",
        "#about": "story",
        "#my-orders": "orders"
      };
      const nextScreen = screenByHash[href];
      if (nextScreen) document.body.dataset.fcAppScreen = nextScreen;

      const targetId = href === "#my-orders" ? "fc-customer-orders-v8" : decodeURIComponent(href.slice(1));
      const target = document.getElementById(targetId);
      if (!target) return;
      event.preventDefault();
      if (window.location.hash !== href) window.location.hash = href;

      const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
      // The app stylesheet switches whole screens. Wait for that display state
      // to apply before scrolling, otherwise Android WebView can scroll to a
      // section that is still display:none.
      requestAnimationFrame(() => {
        target.scrollIntoView?.({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
      });
    });

    document.addEventListener("keydown", event => {
      if (event.key === "Escape") closeMenu();
    });
    document.addEventListener("click", event => {
      if (toggle.getAttribute("aria-expanded") === "true" &&
          !header.contains(event.target)) closeMenu();
    });
    const sections = ["home", "categories", "products", "about"]
      .map(id => document.getElementById(id)).filter(Boolean);
    const links = [...nav.querySelectorAll('a[href^="#"]')];
    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver(entries => {
        const visible = entries.filter(entry => entry.isIntersecting)
          .sort((a,b) => b.intersectionRatio-a.intersectionRatio)[0];
        if (!visible) return;
        links.forEach(link => {
          const active = link.getAttribute("href") === "#" + visible.target.id;
          if (active) link.setAttribute("aria-current","location");
          else link.removeAttribute("aria-current");
        });
      }, { rootMargin:"-25% 0px -60% 0px", threshold:[0,.15,.35] });
      sections.forEach(section => observer.observe(section));
    }
    window.addEventListener("resize", () => {
      if (window.innerWidth > 760) closeMenu();
    });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once:true });
  else init();
})();