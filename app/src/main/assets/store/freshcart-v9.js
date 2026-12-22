/* FreshCart V9 Part 2 - additive customer-side enhancements */
(function () {
  "use strict";

  function debounce(fn, ms) {
    var t = null;
    return function () { clearTimeout(t); t = setTimeout(fn, ms); };
  }
  function toArray(l) { return Array.prototype.slice.call(l); }
  function savedIds() {
    try {
      var raw = JSON.parse(localStorage.getItem("freshcartWishlist") || "[]");
      return Array.isArray(raw) ? raw.map(Number) : [];
    } catch (e) { return []; }
  }

  /* ---------- My Orders: search, status filters, expandable cards ---------- */
  function initOrders() {
    /* V8 owns the integrated order-history UI; avoid installing the older duplicate controller. */
    if (document.getElementById("fc-customer-orders-v8")) return;
    var list = document.getElementById("fc-orders-list");
    if (!list || !list.parentNode) return;

    var state = { q: "", status: "all" };
    var openMap = {};
    var defs = [["all", "All"], ["active", "In progress"], ["delivered", "Delivered"], ["cancelled", "Cancelled"]];
    var chipEls = {};

    function statusOf(card) {
      var el = card.querySelector(".fc-order-status");
      var s = (el ? el.textContent : "").toLowerCase();
      if (s.indexOf("cancel") > -1 || (el && el.classList.contains("cancelled"))) return "cancelled";
      if (s.indexOf("deliver") > -1) return "delivered";
      return "active";
    }
    function numberOf(card) {
      var el = card.querySelector(".fc-order-number");
      return (el ? el.textContent : "").trim().toLowerCase();
    }
    function cards() {
      return toArray(list.children).filter(function (c) { return c.classList && c.classList.contains("fc-order-card"); });
    }

    var bar = document.createElement("div");
    bar.className = "fc-v9-bar";
    bar.id = "fc-v9-bar";

    var search = document.createElement("input");
    search.type = "search";
    search.className = "fc-v9-search";
    search.id = "fc-v9-search";
    search.placeholder = "Search by order number or product";
    search.setAttribute("aria-label", "Search orders");

    var chips = document.createElement("div");
    chips.className = "fc-v9-chips";
    defs.forEach(function (d) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "fc-v9-chip" + (d[0] === "all" ? " is-active" : "");
      b.setAttribute("data-status", d[0]);
      b.textContent = d[1];
      chips.appendChild(b);
      chipEls[d[0]] = b;
    });

    var actions = document.createElement("div");
    actions.className = "fc-v9-actions";
    var expandAll = document.createElement("button");
    expandAll.type = "button";
    expandAll.className = "fc-v9-link";
    expandAll.textContent = "Expand all";
    var collapseAll = document.createElement("button");
    collapseAll.type = "button";
    collapseAll.className = "fc-v9-link";
    collapseAll.textContent = "Collapse all";
    actions.appendChild(expandAll);
    actions.appendChild(collapseAll);

    var meta = document.createElement("div");
    meta.className = "fc-v9-meta";
    meta.id = "fc-v9-count";
    var empty = document.createElement("div");
    empty.className = "fc-v9-empty";
    empty.id = "fc-v9-empty";
    empty.style.display = "none";
    empty.textContent = "No orders match your search or filter.";

    bar.appendChild(search);
    bar.appendChild(chips);
    bar.appendChild(actions);
    bar.appendChild(meta);
    bar.appendChild(empty);
    list.parentNode.insertBefore(bar, list);

    function setOpen(card, on) {
      card.classList.toggle("fc-v9-open", !!on);
      var b = card.querySelector(".fc-v9-toggle");
      if (b) {
        b.setAttribute("aria-expanded", on ? "true" : "false");
        b.setAttribute("aria-label", on ? "Hide order details" : "Show order details");
      }
    }

    function enhance() {
      cards().forEach(function (card) {
        if (card.getAttribute("data-v9") === "1") return;
        card.setAttribute("data-v9", "1");
        var n = card.querySelectorAll(".fc-order-item").length;
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "fc-v9-toggle";
        btn.setAttribute("data-summary", n + (n === 1 ? " item" : " items"));
        card.insertBefore(btn, card.querySelector(".fc-order-items"));
        setOpen(card, !!openMap[numberOf(card)]);
      });
    }

    function apply() {
      var all = cards();
      var q = state.q.trim().toLowerCase();
      var counts = { all: all.length, active: 0, delivered: 0, cancelled: 0 };
      var shown = 0;
      all.forEach(function (card) {
        var st = statusOf(card);
        counts[st]++;
        var okQ = !q || (card.textContent || "").toLowerCase().indexOf(q) > -1;
        var okS = state.status === "all" || st === state.status;
        var show = okQ && okS;
        card.style.display = show ? "" : "none";
        if (show) shown++;
      });
      defs.forEach(function (d) { chipEls[d[0]].textContent = d[1] + " (" + counts[d[0]] + ")"; });
      bar.style.display = all.length ? "" : "none";
      meta.textContent = "Showing " + shown + " of " + all.length + " order" + (all.length === 1 ? "" : "s");
      empty.style.display = all.length && shown === 0 ? "" : "none";
    }

    function refresh() { enhance(); apply(); }

    search.addEventListener("input", function () { state.q = search.value; apply(); });
    chips.addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest(".fc-v9-chip") : null;
      if (!b) return;
      state.status = b.getAttribute("data-status");
      Object.keys(chipEls).forEach(function (k) { chipEls[k].classList.toggle("is-active", k === state.status); });
      apply();
    });
    list.addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest(".fc-v9-toggle") : null;
      if (!b) return;
      var card = b.closest(".fc-order-card");
      if (!card) return;
      var on = !card.classList.contains("fc-v9-open");
      setOpen(card, on);
      openMap[numberOf(card)] = on;
    });
    function setAll(on) {
      cards().forEach(function (card) {
        if (card.style.display === "none") return;
        setOpen(card, on);
        openMap[numberOf(card)] = on;
      });
    }
    expandAll.addEventListener("click", function () { setAll(true); });
    collapseAll.addEventListener("click", function () { setAll(false); });

    new MutationObserver(debounce(refresh, 50)).observe(list, { childList: true });
    refresh();
  }

  /* ---------- Shop: quick price filters and saved-only ---------- */
  function initShop() {
    var grid = document.getElementById("product-grid");
    if (!grid || !grid.parentNode) return;

    var st = { price: "any", saved: false };
    var priceDefs = [
      ["any", "Any price"],
      ["low", "Under \u20B9100"],
      ["mid", "\u20B9100\u2013150"],
      ["high", "Over \u20B9150"]
    ];
    var chipEls = {};

    var bar = document.createElement("div");
    bar.className = "fc-v9-bar";
    bar.id = "fc-shop-bar";

    var chips = document.createElement("div");
    chips.className = "fc-v9-chips";
    priceDefs.forEach(function (d) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "fc-v9-chip" + (d[0] === "any" ? " is-active" : "");
      b.setAttribute("data-price", d[0]);
      b.textContent = d[1];
      chips.appendChild(b);
      chipEls[d[0]] = b;
    });

    var savedBtn = document.createElement("button");
    savedBtn.type = "button";
    savedBtn.className = "fc-v9-chip";
    savedBtn.setAttribute("aria-pressed", "false");
    savedBtn.textContent = "\u2665 Saved only";

    var meta = document.createElement("div");
    meta.className = "fc-v9-meta";
    meta.style.display = "none";
    var empty = document.createElement("div");
    empty.className = "fc-v9-empty";
    empty.style.display = "none";
    empty.appendChild(document.createTextNode("No products match these quick filters."));
    var reset = document.createElement("button");
    reset.type = "button";
    reset.textContent = "Reset filters";
    empty.appendChild(reset);

    bar.appendChild(chips);
    bar.appendChild(savedBtn);
    bar.appendChild(meta);
    bar.appendChild(empty);
    grid.parentNode.insertBefore(bar, grid);

    function priceOf(card) {
      var id = Number(card.getAttribute("data-product-detail"));
      try {
        if (typeof products !== "undefined" && Array.isArray(products)) {
          for (var i = 0; i < products.length; i++) {
            if (Number(products[i].id) === id) return Number(products[i].price);
          }
        }
      } catch (e) {}
      var el = card.querySelector(".product-price");
      var n = el ? parseFloat(el.textContent.replace(/[^0-9.]/g, "")) : NaN;
      return isNaN(n) ? null : n;
    }
    function inRange(key, p) {
      if (key === "any" || p === null) return true;
      if (key === "low") return p < 100;
      if (key === "mid") return p >= 100 && p <= 150;
      return p > 150;
    }

    function apply() {
      var all = toArray(grid.querySelectorAll(".product-card"));
      var saved = savedIds();
      var shown = 0;
      all.forEach(function (card) {
        var id = Number(card.getAttribute("data-product-detail"));
        var ok = inRange(st.price, priceOf(card)) && (!st.saved || saved.indexOf(id) > -1);
        card.style.display = ok ? "" : "none";
        if (ok) shown++;
      });
      var active = st.price !== "any" || st.saved;
      meta.style.display = active && all.length ? "" : "none";
      meta.textContent = "Quick filters: showing " + shown + " of " + all.length + " products";
      empty.style.display = active && all.length && shown === 0 ? "" : "none";
    }

    chips.addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest(".fc-v9-chip") : null;
      if (!b) return;
      st.price = b.getAttribute("data-price");
      Object.keys(chipEls).forEach(function (k) { chipEls[k].classList.toggle("is-active", k === st.price); });
      apply();
    });
    savedBtn.addEventListener("click", function () {
      st.saved = !st.saved;
      savedBtn.classList.toggle("is-active", st.saved);
      savedBtn.setAttribute("aria-pressed", st.saved ? "true" : "false");
      apply();
    });
    reset.addEventListener("click", function () {
      st.price = "any";
      st.saved = false;
      Object.keys(chipEls).forEach(function (k) { chipEls[k].classList.toggle("is-active", k === "any"); });
      savedBtn.classList.remove("is-active");
      savedBtn.setAttribute("aria-pressed", "false");
      apply();
    });
    document.addEventListener("click", function (e) {
      if (e.target.closest && e.target.closest("[data-wishlist-id],[data-wishlist-remove]")) {
        setTimeout(apply, 60);
      }
    });

    new MutationObserver(debounce(apply, 30)).observe(grid, { childList: true });
    apply();
  }

  /* ---------- Wishlist: add all saved items to the bag ---------- */
  function initWishlist() {
    var tries = 0;
    var iv = setInterval(function () {
      tries++;
      var list = document.getElementById("fc-v3-wishlist-list");
      if (list) { clearInterval(iv); build(list); }
      else if (tries > 24) { clearInterval(iv); }
    }, 250);

    function build(list) {
      if (document.getElementById("fc-v9-wl-addall")) return;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.id = "fc-v9-wl-addall";
      btn.className = "fc-v9-addall";
      list.parentNode.insertBefore(btn, list.nextSibling);

      function update() {
        var n = list.querySelectorAll(".fc-v3-wishlist-item").length;
        btn.style.display = n ? "" : "none";
        btn.textContent = "Add all " + n + " to bag";
      }
      btn.addEventListener("click", function () {
        var ids = savedIds();
        if (typeof addToCart !== "function") return;
        ids.forEach(function (id) { addToCart(Number(id)); });
        if (typeof showToast === "function" && ids.length) {
          showToast("Added " + ids.length + " saved item" + (ids.length === 1 ? "" : "s") + " to your bag");
        }
      });
      new MutationObserver(update).observe(list, { childList: true });
      update();
    }
  }

  [initOrders, initShop, initWishlist].forEach(function (fn) {
    try { fn(); } catch (e) { if (window.console) console.warn("FreshCart V9:", e); }
  });
})();