/* FreshCart signature interactions v1 — non-commerce UI enhancements only. */
(() => {
  "use strict";

  const init = () => {
    const navLinks = Array.from(document.querySelectorAll('.nav-links a[href^="#"]'));
    const sections = navLinks
      .map(link => document.querySelector(link.getAttribute("href")))
      .filter(Boolean);

    if ("IntersectionObserver" in window && navLinks.length && sections.length) {
      const linkById = new Map(
        navLinks.map(link => [link.getAttribute("href").slice(1), link])
      );
      const observer = new IntersectionObserver(entries => {
        const visible = entries
          .filter(entry => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (!visible) return;

        navLinks.forEach(link => link.removeAttribute("aria-current"));
        const active = linkById.get(visible.target.id);
        if (active) active.setAttribute("aria-current", "location");
      }, {
        rootMargin: "-24% 0px -58% 0px",
        threshold: [0, .15, .35, .6]
      });

      sections.forEach(section => observer.observe(section));
    }

    const count = document.getElementById("cart-count");
    if (count && "MutationObserver" in window) {
      let previous = count.textContent.trim();
      const observer = new MutationObserver(() => {
        const next = count.textContent.trim();
        if (next === previous) return;
        previous = next;
        count.classList.remove("fc-count-pop");
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        window.requestAnimationFrame(() => count.classList.add("fc-count-pop"));
      });
      observer.observe(count, { childList: true, characterData: true, subtree: true });
      count.addEventListener("animationend", () => count.classList.remove("fc-count-pop"));
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
