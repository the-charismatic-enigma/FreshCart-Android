(() => {
  "use strict";

  const nav = document.querySelector("#primary-navigation.nav-links");
  if (!nav || nav.dataset.fcOrdersDedupeReady === "true") return;
  nav.dataset.fcOrdersDedupeReady = "true";

  const isOrdersLink = link =>
    (link.textContent || "").replace(/\s+/g, " ").trim().toLowerCase() === "my orders";

  const deduplicate = () => {
    const links = Array.from(nav.querySelectorAll("a")).filter(isOrdersLink);
    if (links.length < 2) return;

    // The Android bridge recognises this ID, so prefer it whenever it exists.
    const keeper = links.find(link => link.id === "ce-native-orders-link") || links[0];
    links.forEach(link => {
      if (link !== keeper) link.remove();
    });
  };

  deduplicate();
  const observer = new MutationObserver(deduplicate);
  observer.observe(nav, { childList: true, subtree: true });
})();
