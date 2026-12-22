/* FreshCart V9 Part 3 - Freshness Clock only
   Client-side product-card guidance. No planner, account data, or bag mutation. */
(function () {
  "use strict";
  var SHELF = [
    { k: "strawberr", d: 3, tip: "Keep unwashed in the fridge. Rinse just before eating." },
    { k: "banana", d: 4, tip: "Keep on the counter, away from other fruit." },
    { k: "mango", d: 5, tip: "Ripen on the counter, then move to the fridge." },
    { k: "papaya", d: 4, tip: "Ripen on the counter. Fridge once ripe." },
    { k: "pineapple", d: 5, tip: "Whole on the counter for a day or two, then fridge. Once cut, eat within 2 days." },
    { k: "grape", d: 6, tip: "Keep unwashed in the fridge." },
    { k: "watermelon", d: 5, tip: "Whole on the counter. Once cut, keep in the fridge." },
    { k: "orange", d: 10, tip: "Counter or fridge. Fridge keeps them longer." },
    { k: "apple", d: 14, tip: "Keep in the fridge crisper." },
    { k: "pomegranate", d: 14, tip: "Keep in a cool place or the fridge." }
  ];
  var DEFAULT_DAYS = 3;
  var DEFAULT_TIP = "Store cool and dry, and eat soon for best freshness.";
  try { localStorage.removeItem("freshcartFreshPlanPeople"); } catch (e) {}
  function toArray(l) { return Array.prototype.slice.call(l); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function productList() {
    try { if (typeof products !== "undefined" && Array.isArray(products)) return products; } catch (e) {}
    return [];
  }
  function productById(id) {
    var list = productList();
    for (var i = 0; i < list.length; i++) {
      if (Number(list[i].id) === Number(id)) return list[i];
    }
    return null;
  }
  function nameOf(p) { return p ? String(p.name || p.title || "") : ""; }
  function lifeFor(name) {
    var n = String(name || "").toLowerCase();
    for (var i = 0; i < SHELF.length; i++) {
      if (n.indexOf(SHELF[i].k) > -1) return { d: SHELF[i].d, tip: SHELF[i].tip, known: true };
    }
    return { d: DEFAULT_DAYS, tip: DEFAULT_TIP, known: false };
  }
  function decorateCards() {
    var grid = document.getElementById("product-grid");
    if (!grid) return;
    toArray(grid.querySelectorAll(".product-card")).forEach(function (card) {
      if (card.getAttribute("data-fc-fresh")) return;
      card.setAttribute("data-fc-fresh", "1");
      var id = Number(card.getAttribute("data-product-detail"));
      var p = productById(id);
      var life = lifeFor(nameOf(p));
      var chip = el("div", "fc-p3-chip");
      chip.appendChild(el("span", "fc-p3-dot"));
      chip.appendChild(document.createTextNode(life.known ? "Best within " + life.d + " days" : "Eat soon for best freshness"));
      var anchor = card.querySelector(".product-price");
      if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(chip, anchor.nextSibling);
      else card.appendChild(chip);
    });
  }
  function init() {
    decorateCards();
    var grid = document.getElementById("product-grid");
    if (grid && window.MutationObserver) {
      new MutationObserver(decorateCards).observe(grid, { childList: true });
    }
  }
  window.FreshCartV9Part3 = { lifeFor: lifeFor, version: "V9-FreshnessClock-only" };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () {
    try { init(); } catch (e) { if (window.console) console.warn("FreshCart Freshness Clock:", e); }
  });
  else { try { init(); } catch (e) { if (window.console) console.warn("FreshCart Freshness Clock:", e); } }
})();
