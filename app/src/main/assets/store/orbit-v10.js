/* FreshCart V10 ORBIT - engine (Phase A)
   Deterministic, rule-based logic only. No DOM, no network, no AI model.
   Reads the page's own `products` and `cart` variables; never writes to them. */
(function (root) {
  "use strict";

  var MAXQ = 999;
  var SOURCES = { catalogue: 1, rule: 1, history: 1, manual: 1 };

  /* ---------- small helpers ---------- */
  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function todayStr() {
    var d = new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }
  function parseYMD(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ""));
    if (!m) return null;
    var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return isNaN(d.getTime()) ? null : d;
  }
  function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function dayDiff(a, b) { return Math.round((a.getTime() - b.getTime()) / 86400000); }
  function fmtDate(d) {
    try { return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }); }
    catch (e) { return pad(d.getDate()) + "/" + pad(d.getMonth() + 1); }
  }
  function money(n) {
    n = Number(n) || 0;
    try { return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n); }
    catch (e) { return "\u20B9" + Math.round(n); }
  }
  function clampInt(v, lo, hi, dflt) {
    var n = Math.floor(Number(v));
    if (isNaN(n)) return dflt;
    return Math.min(hi, Math.max(lo, n));
  }
  function str(v, max) { return String(v == null ? "" : v).slice(0, max || 200); }

  /* ---------- catalogue and bag (read-only) ---------- */
  function catalogue() {
    try { if (typeof products !== "undefined" && Array.isArray(products)) return products; } catch (e) {}
    return [];
  }
  function productById(id) {
    var l = catalogue();
    for (var i = 0; i < l.length; i++) { if (Number(l[i].id) === Number(id)) return l[i]; }
    return null;
  }
  /* Returns a whole number, or null when the page has no stock figure for this product. */
  function stockOf(p) {
    if (!p || p.stock == null || p.stock === "") return null;
    var n = Number(p.stock);
    return isFinite(n) ? Math.max(0, Math.floor(n)) : null;
  }
  function bagMap() {
    var map = {};
    try {
      if (typeof cart !== "undefined" && Array.isArray(cart)) {
        cart.forEach(function (it) {
          var id = Number(it && it.id);
          var q = Number(it && (it.quantity != null ? it.quantity : it.qty));
          if (!isNaN(id) && q > 0) map[id] = (map[id] || 0) + Math.floor(q);
        });
      }
    } catch (e) {}
    return map;
  }

  /* ---------- tokens and matching ---------- */
  var STOP = {};
  ("a an the some of fresh ripe kg kgs kilo kilos g gm gms gram grams pc pcs piece pieces pack packs dozen please need want get buy me i and with for my add x box " +
   "plan make create build mission shopping shop list basket ideas")
    .split(" ").forEach(function (w) { STOP[w] = 1; });

  function stem(w) {
    w = String(w || "").toLowerCase().replace(/[^a-z]/g, "");
    if (w.length > 3) {
      if (/ies$/.test(w)) return w.slice(0, -3) + "y";
      if (/oes$/.test(w)) return w.slice(0, -2);
      if (/ss$/.test(w)) return w;
      if (/s$/.test(w)) return w.slice(0, -1);
    }
    return w;
  }
  function tokens(text) {
    var out = [];
    String(text || "").toLowerCase().split(/[^a-z]+/).forEach(function (w) {
      if (!w || STOP[w]) return;
      var s = stem(w);
      if (s && out.indexOf(s) < 0) out.push(s);
    });
    return out;
  }

  /* Weights in grams from strings like "1 kg", "250g". Returns null for non-weight units. */
  function packGrams(unit) {
    var m = /(\d+(?:\.\d+)?)\s*(kg|g|gm)\b/i.exec(String(unit || ""));
    if (!m) return null;
    var n = Number(m[1]);
    return /kg/i.test(m[2]) ? n * 1000 : n;
  }
  function packPieces(unit) {
    var m = /(\d+)\s*(?:pcs?|pieces?)\b/i.exec(String(unit || ""));
    return m ? Number(m[1]) : null;
  }
  function servingsPerPack(product) {
    var name = String(product && product.name || "").toLowerCase();
    var unit = String(product && product.unit || "");
    var dm = /(\d+(?:\.\d+)?)\s*dozen\b/i.exec(unit);
    var pm = /(\d+(?:\.\d+)?)\s*(?:pcs?|pieces?)\b/i.exec(unit);
    var gm = /(\d+(?:\.\d+)?)\s*(kg|g|gm)\b/i.exec(unit);
    if (/banana/.test(name)) return dm ? Math.max(1, Math.round(Number(dm[1]) * 12)) : (pm ? Math.max(1, Math.round(Number(pm[1]))) : 12);
    if (pm && /avocado/.test(name)) return Math.max(1, Math.round(Number(pm[1])));
    if (pm && /pineapple|watermelon|muskmelon/.test(name)) return Math.max(1, Math.round(Number(pm[1]) * 4));
    if (dm) return Math.max(1, Math.round(Number(dm[1]) * 12));
    if (pm) return Math.max(1, Math.round(Number(pm[1])));
    if (gm) {
      var grams = Number(gm[1]) * (/kg/i.test(gm[2]) ? 1000 : 1);
      var portion = /strawberr|grape|berry/.test(name) ? 50 : (/orange|lemon|lime|citrus/.test(name) ? 250 : 200);
      return Math.max(1, Math.round(grams / portion));
    }
    return 1;
  }

  var NUMW = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  function readQty(chunk) {
    var s = String(chunk || "").trim();
    var m = /^(\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten)\s*(?:(kgs?|kilos?|kilograms?|grams?|gms?|gm|g|x|pcs?|pieces?|packs?|dozen)\b)?\s*(?:of\s+)?(.*)$/i.exec(s);
    if (!m) return { amount: null, unit: "", rest: s };
    var num = isNaN(Number(m[1])) ? NUMW[m[1].toLowerCase()] : Number(m[1]);
    var u = (m[2] || "").toLowerCase();
    var unit = "";
    if (/^(kg|kgs|kilo|kilos|kilogram|kilograms)$/.test(u)) unit = "kg";
    else if (/^(g|gm|gms|gram|grams)$/.test(u)) unit = "g";
    else if (/^(pc|pcs|piece|pieces)$/.test(u)) unit = "pcs";
    else if (u === "dozen") unit = "dozen";
    else unit = "pack";
    return { amount: num, unit: u ? unit : "", rest: m[3] || "", raw: s };
  }

  /* Turns a typed quantity into whole packs for a product, or says it could not. */
  function packsFor(product, q) {
    if (q.amount == null) return { packs: 1, basis: "No quantity given: 1 pack", explicit: false };
    var num = q.amount;
    var unit = q.unit;
    var packs = null;
    if (unit === "" || unit === "pack") packs = Math.ceil(num);
    else if (unit === "kg" || unit === "g") {
      var pg = packGrams(product.unit);
      var req = unit === "kg" ? num * 1000 : num;
      if (pg) packs = Math.ceil(req / pg - 1e-9);
    } else if (unit === "pcs") {
      var pp = packPieces(product.unit);
      if (pp) packs = Math.ceil(num / pp - 1e-9);
    } else if (unit === "dozen") {
      if (/dozen/i.test(String(product.unit))) packs = Math.ceil(num);
    }
    if (packs == null || packs < 1 || packs > MAXQ) {
      return { packs: 1, basis: "Could not use the quantity you typed: 1 pack", explicit: false };
    }
    return { packs: packs, basis: "You asked for " + packs + (packs === 1 ? " pack" : " packs") + " (" + str(product.unit, 20) + " each)", explicit: true };
  }

  /* Finds a catalogue product (or category) for a piece of text. Never guesses beyond word overlap. */
  function matchText(text) {
    var tk = tokens(text);
    if (!tk.length) return null;
    var list = catalogue();
    var best = null, bestScore = 0, tie = false;
    list.forEach(function (p) {
      var pt = tokens(p.name);
      var score = 0;
      tk.forEach(function (t) { if (pt.indexOf(t) > -1) score++; });
      if (score > bestScore) { best = p; bestScore = score; tie = false; }
      else if (score === bestScore && score > 0) tie = true;
    });
    if (best) {
      var bt = tokens(best.name);
      var ignored = tk.filter(function (t) { return bt.indexOf(t) < 0; });
      return { kind: "product", product: best, ambiguous: tie, ignored: ignored };
    }
    var cat = list.filter(function (p) { return tk.indexOf(stem(p.category)) > -1; });
    if (cat.length) return { kind: "category", products: cat, category: cat[0].category };
    return null;
  }

  /* ---------- mission templates (rule-based) ---------- */
  var TEMPLATES = [
    { id: "breakfast", title: "Breakfast fruit", blurb: "Easy fruit for the morning.", words: /breakfast/, defaultPeople: 2, slots: [
      { label: "Everyday fruit", keys: ["banana"], cats: ["Tropical"], perPerson: 0.25 },
      { label: "Something juicy", keys: ["orange"], cats: ["Citrus"], perPerson: 0.25 },
      { label: "A berry or an apple", keys: ["strawberry", "apple"], cats: ["Berries", "Apples"], perPerson: 0.25 } ] },
    { id: "smoothie", title: "Smoothie blend", blurb: "Fruit that blends well together.", words: /smoothie|blend/, defaultPeople: 2, slots: [
      { label: "Creamy base", keys: ["banana", "avocado"], cats: ["Tropical", "Exotic"], perPerson: 0.25 },
      { label: "A berry", keys: ["strawberry"], cats: ["Berries"], perPerson: 0.25 },
      { label: "Something tropical", keys: ["mango", "pineapple"], cats: ["Tropical"], perPerson: 0.25 } ] },
    { id: "salad", title: "Fruit salad", blurb: "A mix to chop and toss.", words: /fruit\s*salad|salad/, defaultPeople: 4, slots: [
      { label: "Juicy chunks", keys: ["pineapple", "mango"], cats: ["Tropical"], perPerson: 0.25 },
      { label: "Crunch", keys: ["apple"], cats: ["Apples"], perPerson: 0.25 },
      { label: "Sweet bites", keys: ["grape"], cats: ["Berries"], perPerson: 0.25 },
      { label: "Citrus", keys: ["orange"], cats: ["Citrus"], perPerson: 0.25 } ] },
    { id: "snack", title: "Snack box", blurb: "Grab-and-go fruit for school or work.", words: /snack|lunch\s*box|lunchbox/, defaultPeople: 2, slots: [
      { label: "Grab-and-go", keys: ["apple", "banana"], cats: ["Apples", "Tropical"], perPerson: 0.25 },
      { label: "A handful", keys: ["grape"], cats: ["Berries"], perPerson: 0.25 },
      { label: "Something sweet", keys: ["strawberry", "mango"], cats: ["Berries", "Tropical"], perPerson: 0.25 } ] },
    { id: "party", title: "Party platter", blurb: "A colourful spread for guests.", words: /party|platter|guests|gathering/, defaultPeople: 6, slots: [
      { label: "Grapes", keys: ["grape"], cats: ["Berries"], perPerson: 0.25 },
      { label: "Pineapple", keys: ["pineapple"], cats: ["Tropical"], perPerson: 0.25 },
      { label: "Strawberries", keys: ["strawberry"], cats: ["Berries"], perPerson: 0.25 },
      { label: "Mangoes", keys: ["mango"], cats: ["Tropical"], perPerson: 0.25 },
      { label: "Apples", keys: ["apple"], cats: ["Apples"], perPerson: 0.25 } ] },
    { id: "tropical", title: "Tropical treat", blurb: "Sunny fruit for the week.", words: /tropical/, defaultPeople: 2, slots: [
      { label: "Mangoes", keys: ["mango"], cats: ["Tropical"], perPerson: 0.25 },
      { label: "Pineapple", keys: ["pineapple"], cats: ["Tropical"], perPerson: 0.25 },
      { label: "Bananas", keys: ["banana"], cats: ["Tropical"], perPerson: 0.25 } ] }
  ];
  function templateById(id) {
    for (var i = 0; i < TEMPLATES.length; i++) { if (TEMPLATES[i].id === id) return TEMPLATES[i]; }
    return null;
  }

  function uid() { return "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function newMission(kind, title, people) {
    var now = Date.now();
    return { id: uid(), title: str(title, 60), kind: kind, templateId: null, people: people || 2, budget: null,
      creditPantry: true, lines: [], requirements: [], unmatched: [], notice: "", status: "draft",
      createdAt: now, updatedAt: now, approvedAt: null };
  }
  function newLine(pid, need, source, basis, slot) {
    return { pid: Number(pid), need: clampInt(need, 0, MAXQ, 1), userQty: null, included: true,
      source: SOURCES[source] ? source : "manual", slot: str(slot, 60), basis: str(basis, 160), note: "" };
  }

  function slotBasis(slot, product, people) {
    var serves = servingsPerPack(product);
    return "Estimate: " + str(product.unit || "1 pack", 20) + " serves about " + serves +
      (serves === 1 ? " person" : " people") + "; rounded up for " + people + (people === 1 ? " person" : " people");
  }
  function resolveSlot(slot, taken) {
    var list = catalogue();
    var i, j, p;
    for (i = 0; i < slot.keys.length; i++) {
      var k = stem(slot.keys[i]);
      for (j = 0; j < list.length; j++) {
        p = list[j];
        if (tokens(p.name).indexOf(k) > -1 && !taken[p.id] && stockOf(p) !== 0) return p;
      }
    }
    var cats = slot.cats.map(stem);
    var pool = list.filter(function (q) { return cats.indexOf(stem(q.category)) > -1 && !taken[q.id] && stockOf(q) !== 0; });
    pool.sort(function (a, b) { return (Number(a.price) - Number(b.price)) || (Number(a.id) - Number(b.id)); });
    return pool[0] || null;
  }

  /* Re-runs the template rules. Keeps your own quantity edits and any products you added. */
  function applyTemplate(m) {
    var tpl = templateById(m.templateId);
    if (!tpl) return;
    var old = {};
    m.lines.forEach(function (l) { old[l.pid] = l; });
    var extras = m.lines.filter(function (l) { return l.source !== "rule"; });
    var extraIds = {};
    extras.forEach(function (l) { extraIds[l.pid] = true; });
    var taken = {};
    var lines = [], reqs = [];
    tpl.slots.forEach(function (slot) {
      var p = resolveSlot(slot, taken);
      if (!p) { reqs.push({ label: slot.label, pid: null }); return; }
      taken[p.id] = true;
      if (extraIds[Number(p.id)]) { reqs.push({ label: slot.label, pid: Number(p.id) }); return; }
      var need = Math.max(1, Math.ceil(m.people / servingsPerPack(p) - 1e-9));
      var line = newLine(p.id, need, "rule", slotBasis(slot, p, m.people), slot.label);
      var prev = old[Number(p.id)];
      if (prev && prev.source === "rule") { line.userQty = prev.userQty; line.included = prev.included; }
      lines.push(line);
      reqs.push({ label: slot.label, pid: Number(p.id) });
    });
    m.lines = lines.concat(extras);
    m.requirements = reqs;
  }

  function buildTemplate(tpl, people, budget) {
    var m = newMission("template", tpl.title, people || tpl.defaultPeople);
    m.templateId = tpl.id;
    m.budget = budget > 0 ? budget : null;
    if (tpl.id === "breakfast") m.notice = "Fruit-focused breakfast accompaniment only. The current catalogue does not represent a complete breakfast menu; add any other ingredients you need separately.";
    applyTemplate(m);
    return m;
  }

  /* Variety first (cheapest of each category), then one of everything that fits, then top-ups. */
  function buildBudget(budget) {
    var m = newMission("budget", "Budget basket under " + money(budget));
    m.budget = budget;
    var list = catalogue().filter(function (p) { return stockOf(p) !== 0 && Number(p.price) > 0; })
      .slice().sort(function (a, b) { return (Number(a.price) - Number(b.price)) || (Number(a.id) - Number(b.id)); });
    if (!list.length) { m.notice = "No products are available to plan with right now."; return m; }
    if (budget < Number(list[0].price)) {
      m.notice = "Your budget is below the cheapest product (" + money(list[0].price) + "), so ORBIT has nothing to propose.";
      return m;
    }
    var qty = {}, order = [], spent = 0;
    function cap(p) { var s = stockOf(p); return s == null ? MAXQ : Math.min(MAXQ, s); }
    function add(p) { qty[p.id] = (qty[p.id] || 0) + 1; if (order.indexOf(p.id) < 0) order.push(p.id); spent += Number(p.price); }
    var seen = {};
    list.forEach(function (p) {
      var c = stem(p.category);
      if (!seen[c] && spent + Number(p.price) <= budget) { seen[c] = true; add(p); }
    });
    list.forEach(function (p) { if (!qty[p.id] && spent + Number(p.price) <= budget) add(p); });
    var progressed = true, guard = 0;
    while (progressed && guard++ < 200) {
      progressed = false;
      for (var i = 0; i < list.length; i++) {
        var p = list[i];
        if (qty[p.id] && qty[p.id] < cap(p) && spent + Number(p.price) <= budget) { add(p); progressed = true; }
      }
    }
    order.forEach(function (id) {
      m.lines.push(newLine(id, qty[id], "rule", "Estimate: chosen by ORBIT's budget rules (variety first)", ""));
    });
    return m;
  }

  function buildHistory(title, entries) {
    var m = newMission("history", title);
    entries.forEach(function (e) {
      m.lines.push(newLine(e.pid, e.qty, "history", e.basis, ""));
    });
    return m;
  }

  /* ---------- command parsing (typed or spoken text) ---------- */
  function normalizePeopleWords(text) {
    var tens = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
    var ones = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
    return String(text || "").toLowerCase().replace(/\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[-\s]+(one|two|three|four|five|six|seven|eight|nine))?\b/g, function (_, ten, one) {
      return String(tens[ten] + (one ? ones[one] : 0));
    });
  }
  function describeParse(result) {
    var parts = [];
    if (result.templateId) {
      var tpl = templateById(result.templateId);
      if (tpl) parts.push(tpl.title);
    }
    if (result.people) parts.push("for " + result.people + (result.people === 1 ? " person" : " people"));
    if (result.budget) parts.push("within " + money(result.budget));
    if (result.items && result.items.length) parts.push(result.items.length + (result.items.length === 1 ? " matched product" : " matched products"));
    if (result.unmatched && result.unmatched.length) parts.push("needs checking: " + result.unmatched.join(", "));
    return parts.length ? "I understand: " + parts.join(" · ") + ". Quantities are estimated from catalogue pack sizes; review before adding anything." : "I can interpret a meal, group size, budget, or named FreshCart products.";
  }
  function parseCommand(raw) {
    var text = String(raw || "").trim();
    if (!text) return { ok: false, error: "empty" };
    var low = normalizePeopleWords(text.toLowerCase());
    var m, i;

    var budget = null;
    var budgetRes = [
      /(?:under|below|within|budget(?:\s+of)?|max(?:imum)?|up\s*to|upto|less\s+than)\s*(?:rs\.?|inr|\u20B9)?\s*(\d{2,6})/,
      /(?:rs\.?|inr|\u20B9)\s*(\d{2,6})/,
      /(\d{2,6})\s*(?:rupees|rs\b|inr)/
    ];
    for (i = 0; i < budgetRes.length; i++) {
      m = budgetRes[i].exec(low);
      if (m) { budget = Number(m[1]); low = low.replace(m[0], " "); break; }
    }

    var people = null;
    var peopleRes = [
      /(?:for|serves?|serving)\s+(\d{1,4}|one|two|three|four|five|six|seven|eight|nine|ten)\b(?:\s*(?:people|persons?|guests?))?(?!\s*(?:kg|g\b|rupees|rs\b|\u20B9))/,
      /(\d{1,4})\s*(?:people|persons?|guests?|of us)\b/
    ];
    for (i = 0; i < peopleRes.length; i++) {
      m = peopleRes[i].exec(low);
      if (m) {
        var pv = isNaN(Number(m[1])) ? NUMW[m[1]] : Number(m[1]);
        if (pv >= 1 && pv <= 1000) { people = pv; low = low.replace(m[0], " "); break; }
      }
    }

    var tpl = null;
    for (i = 0; i < TEMPLATES.length; i++) {
      var tm = TEMPLATES[i].words.exec(low);
      if (tm) { tpl = TEMPLATES[i]; low = low.replace(tm[0], " "); break; }
    }

    var chunks = low.split(/[,;\n]+|\s+and\s+|\s+&\s+/).map(function (c) { return c.trim(); }).filter(Boolean);
    var items = [], unmatched = [];
    chunks.forEach(function (chunk) {
      var q = readQty(chunk);
      var name = q.rest;
      if (!tokens(name).length) return;
      var mt = matchText(name);
      if (!mt) { unmatched.push(chunk); return; }
      if (mt.kind === "product") {
        var pk = packsFor(mt.product, q);
        var note = "";
        if (mt.ignored.length) note = "Partial match: ORBIT matched \"" + tokens(mt.product.name).join(" ") + "\" and ignored \"" + mt.ignored.join(" ") + "\". Check this is what you meant.";
        else if (mt.ambiguous) note = "More than one product fit this word; ORBIT picked the first. Check it.";
        items.push({ product: mt.product, packs: pk.packs, basis: pk.basis, note: note });
      } else {
        mt.products.forEach(function (p) {
          items.push({ product: p, packs: 1, basis: "Matched the category " + mt.category + ": 1 pack", note: "" });
        });
      }
    });

    if (!tpl && !items.length && !unmatched.length && budget == null) return { ok: false, error: "nomatch" };
    if (!tpl && !items.length && budget == null) return { ok: false, error: "nomatch", unmatched: unmatched };
    return { ok: true, templateId: tpl ? tpl.id : null, people: people, budget: budget, items: items, unmatched: unmatched };
  }

  function addItems(m, items) {
    items.forEach(function (it) {
      var pid = Number(it.product.id);
      var existing = null;
      m.lines.forEach(function (l) { if (l.pid === pid) existing = l; });
      if (existing) {
        existing.note = existing.note || "Also mentioned in your request.";
        return;
      }
      var ln = newLine(pid, it.packs, "catalogue", it.basis, "");
      ln.note = it.note || "";
      m.lines.push(ln);
    });
  }

  function missionFromParse(r, defaultPeople) {
    var m;
    if (r.templateId) {
      var tpl = templateById(r.templateId);
      m = buildTemplate(tpl, r.people || tpl.defaultPeople, r.budget);
    } else if (r.items.length || r.unmatched.length) {
      var d = new Date();
      m = newMission("list", "My list, " + fmtDate(d), defaultPeople || 2);
      m.budget = r.budget > 0 ? r.budget : null;
    } else {
      m = buildBudget(r.budget);
      return m;
    }
    addItems(m, r.items);
    r.unmatched.forEach(function (t) {
      m.unmatched.push({ text: str(t, 80), reason: "Not found in the FreshCart catalogue. ORBIT does not guess substitutes." });
    });
    return m;
  }

  /* ---------- pantry ---------- */
  function pantryStatus(it) {
    var d = parseYMD(it.purchasedOn);
    var days = Number(it.shelfDays);
    if (!d || !(days >= 1)) return { state: "unknown" };
    var est = addDays(d, Math.floor(days));
    var left = dayDiff(est, parseYMD(todayStr()));
    return { state: left < 0 ? "past" : (left <= 2 ? "soon" : "ok"), est: est, left: left };
  }
  /* Counts only linked, whole packs that are not past their estimate. */
  function pantryCredit(items) {
    var map = {};
    (items || []).forEach(function (it) {
      if (it.pid == null) return;
      var st = pantryStatus(it);
      if (st.state === "past") return;
      var q = Math.floor(Number(it.qty) || 0);
      if (q > 0) map[it.pid] = (map[it.pid] || 0) + q;
    });
    return map;
  }

  /* ---------- evaluation: live prices, stock, bag and pantry ---------- */
  function evaluate(m, pantryItems) {
    var bag = bagMap();
    var credit = pantryCredit(pantryItems);
    var rows = [];
    var total = 0, addCount = 0, addCost = 0, includedCount = 0;
    m.lines.forEach(function (ln) {
      var p = productById(ln.pid);
      var row = { line: ln, product: p, status: "ok", qty: 0, stock: null, inBag: 0, pantry: 0, suggested: 0, addNow: 0, price: 0, lineTotal: 0 };
      rows.push(row);
      if (!p) { row.status = "gone"; return; }
      row.price = Number(p.price) || 0;
      row.stock = stockOf(p);
      row.inBag = bag[Number(p.id)] || 0;
      row.pantry = m.creditPantry ? (credit[Number(p.id)] || 0) : 0;
      row.suggested = Math.max(0, ln.need - row.pantry);
      var q = ln.userQty != null ? ln.userQty : row.suggested;
      if (row.stock === 0) { row.status = "out"; return; }
      if (row.stock != null && q > row.stock) { q = row.stock; row.status = "capped"; }
      else if (row.stock == null) row.status = "unknown";
      else row.status = "ok";
      row.qty = q;
      if (q === 0 && row.pantry > 0 && ln.userQty == null) row.status = "covered";
      if (ln.included) {
        row.lineTotal = q * row.price;
        total += row.lineTotal;
        includedCount++;
        row.addNow = Math.max(0, q - row.inBag);
        addCount += row.addNow;
        addCost += row.addNow * row.price;
      }
    });
    var b = m.budget > 0 ? m.budget : null;
    var budget = null;
    if (b != null) {
      budget = { amount: b, ratio: total / b, remaining: b - total, state: total > b ? "over" : (total / b >= 0.9 ? "near" : "under") };
    }
    var reqs = (m.requirements || []).map(function (r) {
      var state = "missing";
      if (r.pid != null) {
        rows.forEach(function (row) {
          if (row.line.pid !== r.pid) return;
          if (!row.line.included) state = "off";
          else if (row.status === "out") state = "out";
          else if (row.status === "covered") state = "covered";
          else if (row.qty > 0) state = "met";
          else state = "off";
        });
      }
      return { label: r.label, pid: r.pid, state: state };
    });
    return { rows: rows, total: total, addCount: addCount, addCost: addCost, includedCount: includedCount, budget: budget, reqs: reqs };
  }

  /* Trims the last items on the list first. Edits the mission draft only; never the bag. */
  function fitToBudget(m, pantryItems) {
    var changes = {};
    var order = [];
    var guard = 0;
    while (guard++ < 500) {
      var ev = evaluate(m, pantryItems);
      if (!(m.budget > 0) || ev.total <= m.budget) break;
      var cand = ev.rows.filter(function (r) { return r.line.included && r.qty > 0 && r.product; });
      if (!cand.length) break;
      var target = null;
      for (var i = cand.length - 1; i >= 0; i--) { if (cand[i].qty > 1) { target = cand[i]; break; } }
      var name;
      if (target) {
        name = target.product.name;
        if (!changes[name]) { changes[name] = { from: target.qty, to: target.qty, removed: false }; order.push(name); }
        target.line.userQty = target.qty - 1;
        changes[name].to = target.qty - 1;
      } else {
        var last = cand[cand.length - 1];
        name = last.product.name;
        if (!changes[name]) { changes[name] = { from: last.qty, to: 0, removed: false }; order.push(name); }
        last.line.included = false;
        changes[name].removed = true;
        changes[name].to = 0;
      }
    }
    var log = order.map(function (n) {
      var c = changes[n];
      return c.removed ? "Removed " + n : "Reduced " + n + " from " + c.from + " to " + c.to;
    });
    return { log: log, fits: evaluate(m, pantryItems).total <= m.budget };
  }

  function resetSuggestions(m) {
    m.lines.forEach(function (l) { l.userQty = null; l.included = true; });
    if (m.kind === "template") applyTemplate(m);
  }

  /* ---------- order history (read from the signed-in customer's own orders) ---------- */
  function statusGroup(s) {
    s = String(s == null ? "placed" : s).toLowerCase().replace(/[_-]/g, "");
    return (s === "cancelled" || s === "canceled") ? "cancelled" : "other";
  }
  function matchHistoryItem(i) {
    var pid = i.product_id != null ? i.product_id : (i.productId != null ? i.productId : null);
    if (pid != null) { var p = productById(pid); return p ? Number(p.id) : null; }
    var nm = String(i.product_name || i.productName || i.name || "").toLowerCase().trim();
    if (!nm) return null;
    var list = catalogue();
    for (var k = 0; k < list.length; k++) { if (String(list[k].name).toLowerCase().trim() === nm) return Number(list[k].id); }
    var nt = tokens(nm).sort().join(" ");
    if (!nt) return null;
    for (var j = 0; j < list.length; j++) { if (tokens(list[j].name).sort().join(" ") === nt) return Number(list[j].id); }
    return null;
  }
  function summarizeOrders(orders) {
    var live = orders.filter(function (o) { return o && statusGroup(o.status) !== "cancelled"; });
    if (!live.length) return { state: "empty" };
    var withItems = 0, unmatched = 0;
    var agg = {};
    var dated = [];
    live.forEach(function (o) {
      var items = Array.isArray(o.items) ? o.items : (Array.isArray(o.order_items) ? o.order_items : []);
      var when = new Date(o.created_at != null ? o.created_at : (o.createdAt != null ? o.createdAt : o.date));
      var ts = isNaN(when.getTime()) ? 0 : when.getTime();
      if (!items.length) return;
      withItems++;
      var perOrder = {};
      items.forEach(function (i) {
        var q = Math.max(1, Math.floor(Number(i.quantity != null ? i.quantity : (i.qty != null ? i.qty : 1)) || 1));
        var pid = matchHistoryItem(i);
        if (pid == null) { unmatched++; return; }
        perOrder[pid] = (perOrder[pid] || 0) + q;
        if (!agg[pid]) agg[pid] = { pid: pid, orders: 0, units: 0, last: 0 };
        agg[pid].units += q;
      });
      Object.keys(perOrder).forEach(function (pid) {
        agg[pid].orders++;
        if (ts > agg[pid].last) agg[pid].last = ts;
      });
      dated.push({ ts: ts, items: perOrder });
    });
    if (!withItems) return { state: "noitems", orderCount: live.length };
    var arr = Object.keys(agg).map(function (k) {
      var a = agg[k];
      return { pid: a.pid, orders: a.orders, units: a.units, last: a.last, typical: Math.max(1, Math.round(a.units / a.orders)) };
    });
    var repeat = arr.filter(function (a) { return a.orders >= 2; });
    var usual = (repeat.length ? repeat : arr).slice().sort(function (a, b) { return (b.orders - a.orders) || (b.units - a.units) || (b.last - a.last); }).slice(0, 6);
    dated.sort(function (a, b) { return b.ts - a.ts; });
    var lastItems = dated.length ? Object.keys(dated[0].items).map(function (k) { return { pid: Number(k), qty: Math.min(MAXQ, dated[0].items[k]) }; }) : [];
    return { state: "ok", orderCount: live.length, usual: usual, usualIsRepeat: repeat.length > 0,
      lastOrder: { ts: dated.length ? dated[0].ts : 0, items: lastItems }, unmatchedCount: unmatched };
  }

  /* ---------- sanitising anything read back from storage ---------- */
  function sanitizeMission(raw) {
    if (!raw || typeof raw !== "object") return null;
    var kinds = { template: 1, list: 1, budget: 1, history: 1 };
    var m = {
      id: str(raw.id, 40) || uid(),
      title: str(raw.title, 60) || "Mission",
      kind: kinds[raw.kind] ? raw.kind : "list",
      templateId: templateById(raw.templateId) ? raw.templateId : null,
      people: clampInt(raw.people, 1, 1000, 2),
      budget: Number(raw.budget) > 0 && Number(raw.budget) <= 1000000 ? Math.round(Number(raw.budget)) : null,
      creditPantry: raw.creditPantry !== false,
      lines: [], requirements: [], unmatched: [],
      notice: str(raw.notice, 200),
      status: raw.status === "approved" ? "approved" : "draft",
      createdAt: Number(raw.createdAt) || Date.now(),
      updatedAt: Number(raw.updatedAt) || Date.now(),
      approvedAt: Number(raw.approvedAt) || null
    };
    if (m.kind === "template" && !m.templateId) m.kind = "list";
    (Array.isArray(raw.lines) ? raw.lines : []).slice(0, 60).forEach(function (l) {
      if (!l || isNaN(Number(l.pid))) return;
      var ln = newLine(l.pid, clampInt(l.need, 0, MAXQ, 1), SOURCES[l.source] ? l.source : "manual", l.basis, l.slot);
      ln.userQty = l.userQty == null ? null : clampInt(l.userQty, 0, MAXQ, 0);
      ln.included = l.included !== false;
      ln.note = str(l.note, 200);
      m.lines.push(ln);
    });
    (Array.isArray(raw.requirements) ? raw.requirements : []).slice(0, 12).forEach(function (r) {
      if (r && r.label) m.requirements.push({ label: str(r.label, 60), pid: r.pid == null || isNaN(Number(r.pid)) ? null : Number(r.pid) });
    });
    (Array.isArray(raw.unmatched) ? raw.unmatched : []).slice(0, 30).forEach(function (u) {
      if (u && u.text) m.unmatched.push({ text: str(u.text, 80), reason: str(u.reason, 160) });
    });
    return m;
  }
  function sanitizePantryItem(raw) {
    if (!raw || typeof raw !== "object") return null;
    var name = str(raw.name, 60).trim();
    if (!name) return null;
    var qty = Number(raw.qty);
    var shelf = Number(raw.shelfDays);
    return {
      id: str(raw.id, 40) || uid(),
      pid: raw.pid == null || isNaN(Number(raw.pid)) ? null : Number(raw.pid),
      name: name,
      qty: qty >= 0 && qty <= 99 ? qty : 1,
      purchasedOn: parseYMD(raw.purchasedOn) ? raw.purchasedOn : todayStr(),
      shelfDays: shelf >= 1 && shelf <= 60 ? Math.floor(shelf) : 3
    };
  }

  root.FreshCartOrbitEngine = {
    MAXQ: MAXQ, TEMPLATES: TEMPLATES, templateById: templateById,
    money: money, fmtDate: fmtDate, todayStr: todayStr, parseYMD: parseYMD, uid: uid,
    catalogue: catalogue, productById: productById, stockOf: stockOf, bagMap: bagMap,
    stem: stem, tokens: tokens, readQty: readQty, packsFor: packsFor, matchText: matchText,
    parseCommand: parseCommand, describeParse: describeParse, servingsPerPack: servingsPerPack, missionFromParse: missionFromParse, buildTemplate: buildTemplate,
    buildBudget: buildBudget, buildHistory: buildHistory, applyTemplate: applyTemplate,
    newMission: newMission, newLine: newLine, evaluate: evaluate, fitToBudget: fitToBudget,
    resetSuggestions: resetSuggestions, pantryStatus: pantryStatus, pantryCredit: pantryCredit,
    summarizeOrders: summarizeOrders, sanitizeMission: sanitizeMission, sanitizePantryItem: sanitizePantryItem
  };
})(typeof window !== "undefined" ? window : globalThis);

/* FreshCart V10 ORBIT - interface (Phase A)
   Frontend only. Reads the bag and catalogue; changes the bag ONLY through the page's own
   addToCart() after you press the approve button. Stores data under freshcartOrbit* keys only.
   Never copies or stores the sign-in token. Source is ASCII-only (escapes used for symbols). */
(function () {
  "use strict";
  var E = window.FreshCartOrbitEngine;
  if (!E) { if (window.console) console.warn("FreshCart ORBIT: engine missing"); return; }

  var KEYS = { missions: "freshcartOrbitMissions", pantry: "freshcartOrbitPantry", prefs: "freshcartOrbitPrefs" };
  var TOKEN_KEY = "freshcartAuthToken";
  var MAX_MISSIONS = 20, MAX_PANTRY = 60, MAXQ = E.MAXQ;
  var SVG_NS = "http://www.w3.org/2000/svg";
  var money = E.money;

  var S = { open: false, tab: "missions", currentId: null, banner: null, orders: { state: "idle" },
            missions: [], pantry: [], prefs: { people: 2 }, listening: false,
            pf: { pid: "", custom: "", qty: 1, date: "", shelf: 3, touched: false, error: "" } };
  var ui = {};
  var recog = null;

  /* ---------- DOM helpers ---------- */
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function btn(label, cls, onClick) {
    var b = el("button", cls, label);
    b.type = "button";
    if (onClick) b.addEventListener("click", onClick);
    return b;
  }
  function svgEl(tag, attrs) {
    var n = document.createElementNS(SVG_NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    return n;
  }
  function safeImg(src) {
    return typeof src === "string" && /^(https?:\/\/|\/)/i.test(src) ? src : "";
  }

  /* ---------- storage (isolated keys; every access guarded) ---------- */
  function load(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return fallback;
      var v = JSON.parse(raw);
      return v == null ? fallback : v;
    } catch (e) { return fallback; }
  }
  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
  }
  function reloadState() {
    var ms = load(KEYS.missions, []);
    S.missions = (Array.isArray(ms) ? ms : []).slice(0, MAX_MISSIONS).map(E.sanitizeMission).filter(Boolean);
    var ps = load(KEYS.pantry, []);
    S.pantry = (Array.isArray(ps) ? ps : []).slice(0, MAX_PANTRY).map(E.sanitizePantryItem).filter(Boolean);
    var pr = load(KEYS.prefs, {});
    var pp = Math.floor(Number(pr && pr.people));
    S.prefs = { people: pp >= 1 && pp <= 1000 ? pp : 2 };
  }
  function saveMissions() {
    if (!save(KEYS.missions, S.missions)) setBanner("error", "ORBIT could not save on this device, so recent changes may be lost when you close the page.");
  }
  function savePantry() {
    if (!save(KEYS.pantry, S.pantry)) setBanner("error", "ORBIT could not save your pantry on this device.");
  }
  function touch(m) { m.updatedAt = Date.now(); saveMissions(); }
  function getMission(id) {
    for (var i = 0; i < S.missions.length; i++) { if (S.missions[i].id === id) return S.missions[i]; }
    return null;
  }
  function addMission(m) {
    if (S.missions.length >= MAX_MISSIONS) {
      setBanner("error", "You have " + MAX_MISSIONS + " saved missions. Discard one to start another.");
      return false;
    }
    S.missions.unshift(m);
    saveMissions();
    return true;
  }

  /* ---------- banners and messages ---------- */
  function setBanner(type, text, action) {
    S.banner = text ? { type: type, text: text, action: action || null } : null;
    renderBanner();
  }
  function renderBanner() {
    if (!ui.banner) return;
    var b = ui.banner;
    b.textContent = "";
    if (!S.banner) { b.className = "ob-banner"; return; }
    b.className = "ob-banner is-" + S.banner.type;
    b.appendChild(el("span", "ob-banner-text", S.banner.text));
    if (S.banner.action) b.appendChild(btn(S.banner.action.label, "ob-link", S.banner.action.fn));
    b.appendChild(btn("Dismiss", "ob-link", function () { setBanner(null); }));
  }
  function setCmdMsg(type, text) {
    ui.cmdmsg.textContent = text || "";
    ui.cmdmsg.className = "ob-cmdmsg" + (text ? " is-" + type : "");
  }

  /* ---------- command bar ---------- */
  function startMission(m) {
    if (!addMission(m)) return;
    S.tab = "missions";
    S.currentId = m.id;
    ui.input.value = "";
    setCmdMsg(null, "");
    renderAll(true);
  }
  function runCommand() {
    var r = E.parseCommand(ui.input.value);
    if (!r.ok) {
      if (r.error === "empty") {
        setCmdMsg("info", "Type what you need, for example \"breakfast for 2 under 300\" or \"oranges, 2 bananas\".");
      } else {
        var extra = r.unmatched && r.unmatched.length ? " Not in the catalogue: " + r.unmatched.join(", ") + "." : "";
        setCmdMsg("info", "ORBIT could not match that to a mission or a FreshCart product." + extra + " Try a mission below, a list such as \"2 oranges, bananas\", or a budget such as \"under 300\".");
      }
      return;
    }
    startMission(E.missionFromParse(r, S.prefs.people));
  }
  function startTemplate(id) {
    var tpl = E.templateById(id);
    if (tpl) startMission(E.buildTemplate(tpl, tpl.defaultPeople, null));
  }

  /* ---------- voice (browser speech recognition; typed text still works everywhere) ---------- */
  var SR = null;
  function initVoice() {
    SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;
    if (!SR) ui.mic.style.display = "none";
  }
  function micIdle() {
    S.listening = false;
    ui.mic.classList.remove("is-live");
    ui.mic.setAttribute("aria-pressed", "false");
    ui.mic.textContent = "Voice";
  }
  function toggleVoice() {
    if (!SR) return;
    if (S.listening) { try { recog.stop(); } catch (e) {} return; }
    try {
      recog = new SR();
      recog.lang = "en-IN";
      recog.interimResults = true;
      recog.maxAlternatives = 1;
      var base = ui.input.value ? ui.input.value + " " : "";
      recog.onresult = function (ev) {
        var t = "";
        for (var i = 0; i < ev.results.length; i++) t += ev.results[i][0].transcript;
        ui.input.value = base + t.trim();
      };
      recog.onerror = function (ev) {
        var code = ev && ev.error;
        if (code === "not-allowed" || code === "service-not-allowed") setCmdMsg("error", "Microphone access is blocked. Allow it in your browser settings, or type instead.");
        else if (code === "no-speech") setCmdMsg("info", "ORBIT did not hear anything. Try again, or type instead.");
        else setCmdMsg("error", "Voice input stopped (" + (code || "unknown") + "). You can type instead.");
      };
      recog.onend = micIdle;
      recog.start();
      S.listening = true;
      ui.mic.classList.add("is-live");
      ui.mic.setAttribute("aria-pressed", "true");
      ui.mic.textContent = "Stop";
      setCmdMsg("info", "Listening. Voice recognition is done by your browser's speech service, which may send audio to its provider.");
    } catch (e) {
      micIdle();
      setCmdMsg("error", "Voice input is not available here. You can type instead.");
    }
  }

  /* ---------- shell ---------- */
  var TABS = [["missions", "Missions"], ["pantry", "Pantry"], ["foryou", "For you"], ["about", "About"]];

  function buildShell() {
    ui.fab = btn("ORBIT", "ob-fab", openOrbit);
    ui.fab.id = "fc-orbit-fab";
    ui.fab.setAttribute("aria-haspopup", "dialog");
    ui.fab.setAttribute("aria-expanded", "false");

    ui.overlay = el("div", "ob-overlay");
    ui.overlay.id = "fc-orbit-overlay";
    var dlg = el("section", "ob-dialog");
    dlg.setAttribute("role", "dialog");
    dlg.setAttribute("aria-modal", "true");
    dlg.setAttribute("aria-label", "ORBIT shopping workspace");

    var head = el("div", "ob-head");
    var brand = el("div", "ob-brand");
    var mark = svgEl("svg", { viewBox: "0 0 24 24", "class": "ob-mark", "aria-hidden": "true" });
    mark.appendChild(svgEl("circle", { cx: "12", cy: "12", r: "9", fill: "none", stroke: "currentColor", "stroke-width": "2" }));
    mark.appendChild(svgEl("circle", { cx: "19.4", cy: "8", r: "2.6", fill: "currentColor" }));
    brand.appendChild(mark);
    brand.appendChild(el("strong", "ob-wordmark", "ORBIT"));
    brand.appendChild(el("span", "ob-tagline", "Shop around what you need"));
    head.appendChild(brand);
    ui.close = btn("Close", "ob-close", closeOrbit);
    head.appendChild(ui.close);
    dlg.appendChild(head);

    var cmd = el("div", "ob-command");
    ui.input = el("input", "ob-input");
    ui.input.type = "text";
    ui.input.id = "fc-orbit-input";
    ui.input.maxLength = 300;
    ui.input.placeholder = "Try \"breakfast for 21 people\", \"fruit salad for 6\", or \"2 kg oranges\"";
    ui.input.setAttribute("aria-label", "Tell ORBIT what you need");
    ui.input.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); runCommand(); } });
    ui.mic = btn("Voice", "ob-mic", toggleVoice);
    ui.mic.setAttribute("aria-pressed", "false");
    ui.mic.setAttribute("aria-label", "Speak your request");
    cmd.appendChild(ui.input);
    cmd.appendChild(ui.mic);
    cmd.appendChild(btn("Plan it", "ob-btn ob-btn-primary", runCommand));
    dlg.appendChild(cmd);

    ui.cmdmsg = el("div", "ob-cmdmsg");
    ui.cmdmsg.setAttribute("role", "status");
    ui.cmdmsg.setAttribute("aria-live", "polite");
    ui.input.addEventListener("input", function () {
      var value = ui.input.value.trim();
      if (!value) { setCmdMsg(null, ""); return; }
      var preview = E.parseCommand(value);
      if (preview.ok) setCmdMsg("info", E.describeParse(preview));
      else setCmdMsg("info", "Keep typing: add a meal or product, a group size (for example 21 people), and an optional budget.");
    });
    dlg.appendChild(ui.cmdmsg);

    var tabs = el("div", "ob-tabs");
    tabs.setAttribute("role", "tablist");
    ui.tabBtns = {};
    TABS.forEach(function (t) {
      var b = btn(t[1], "ob-tab", function () { selectTab(t[0]); });
      b.setAttribute("role", "tab");
      ui.tabBtns[t[0]] = b;
      tabs.appendChild(b);
    });
    dlg.appendChild(tabs);

    ui.banner = el("div", "ob-banner");
    ui.banner.setAttribute("role", "status");
    ui.banner.setAttribute("aria-live", "polite");
    dlg.appendChild(ui.banner);

    ui.body = el("main", "ob-body");
    dlg.appendChild(ui.body);

    ui.overlay.appendChild(dlg);
    ui.overlay.addEventListener("click", function (e) { if (e.target === ui.overlay) closeOrbit(); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && S.open) closeOrbit();
      if (e.key === "Tab" && S.open) trapTab(e, dlg);
    });
    document.body.appendChild(ui.overlay);
    document.body.appendChild(ui.fab);
  }

  function trapTab(e, dlg) {
    try {
      var nodes = dlg.querySelectorAll("button, input, select, textarea");
      var list = [];
      for (var i = 0; i < nodes.length; i++) { if (!nodes[i].disabled && nodes[i].style.display !== "none") list.push(nodes[i]); }
      if (!list.length) return;
      var first = list[0], last = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    } catch (err) {}
  }

  function openOrbit() {
    reloadState();
    S.open = true;
    ui.overlay.classList.add("is-open");
    document.body.classList.add("fc-orbit-lock");
    ui.fab.setAttribute("aria-expanded", "true");
    S.currentId = null;
    renderAll(true);
    ui.input.focus();
  }
  function closeOrbit(options) {
    if (!S.open) return;
    if (S.listening && recog) { try { recog.stop(); } catch (e) {} }
    S.open = false;
    S.orders = { state: "idle" };
    ui.overlay.classList.remove("is-open");
    document.body.classList.remove("fc-orbit-lock");
    ui.fab.setAttribute("aria-expanded", "false");
    setBanner(null);
    setCmdMsg(null, "");
    if (!options || options.restoreFocus !== false) ui.fab.focus();
  }
  function selectTab(id) {
    S.tab = id;
    if (id === "foryou") enterForYou();
    renderAll(true);
  }

  function renderAll(resetScroll) {
    renderBanner();
    TABS.forEach(function (t) {
      var on = S.tab === t[0];
      ui.tabBtns[t[0]].className = "ob-tab" + (on ? " is-active" : "");
      ui.tabBtns[t[0]].setAttribute("aria-selected", on ? "true" : "false");
    });
    renderBody(resetScroll);
  }
  function renderBody(resetScroll) {
    var keep = ui.body.scrollTop || 0;
    ui.body.textContent = "";
    if (S.tab === "missions") {
      var m = S.currentId ? getMission(S.currentId) : null;
      if (m) renderWorkspace(m); else { S.currentId = null; renderMissionHome(); }
    } else if (S.tab === "pantry") renderPantry();
    else if (S.tab === "foryou") renderForYou();
    else renderAbout();
    ui.body.scrollTop = resetScroll ? 0 : keep;
  }

  function sectionHead(title, sub) {
    var h = el("div", "ob-sechead");
    h.appendChild(el("h2", "ob-h2", title));
    if (sub) h.appendChild(el("p", "ob-sub", sub));
    return h;
  }
  function badge(text, kind) { return el("span", "ob-badge ob-badge-" + (kind || "plain"), text); }
  var KIND_LABEL = { template: "Mission", list: "Shopping list", budget: "Budget basket", history: "From your orders" };
  var SOURCE_BADGE = { catalogue: ["Catalogue match", "cat"], rule: ["Rule-based", "rule"], history: ["From your orders", "hist"], manual: ["Added by you", "plain"] };

  /* ---------- missions: home ---------- */
  function budgetText(b) {
    if (!b) return "";
    if (b.state === "over") return "Over budget by " + money(-b.remaining);
    if (b.state === "near") return money(b.remaining) + " left, close to your budget";
    return money(b.remaining) + " left in your budget";
  }

  function renderMissionHome() {
    var b = ui.body;
    b.appendChild(sectionHead("Start a mission", "Pick one below, or type what you need in the bar above."));
    var grid = el("div", "ob-grid");
    E.TEMPLATES.forEach(function (tpl) {
      var c = el("div", "ob-card");
      c.appendChild(el("h3", "ob-card-title", tpl.title));
      c.appendChild(el("p", "ob-card-text", tpl.blurb));
      c.appendChild(el("p", "ob-card-meta", "Looks for: " + tpl.slots.map(function (s) { return s.label.toLowerCase(); }).join(", ")));
      c.appendChild(btn("Start for " + tpl.defaultPeople, "ob-btn ob-btn-quiet", function () { startTemplate(tpl.id); }));
      grid.appendChild(c);
    });
    var bc = el("div", "ob-card");
    bc.appendChild(el("h3", "ob-card-title", "Budget basket"));
    bc.appendChild(el("p", "ob-card-text", "Tell ORBIT how much to spend. It picks variety first."));
    var row = el("div", "ob-inline");
    var bi = el("input", "ob-field");
    bi.type = "number"; bi.min = "1"; bi.step = "10"; bi.placeholder = "Amount in rupees";
    bi.setAttribute("aria-label", "Budget in rupees");
    row.appendChild(bi);
    row.appendChild(btn("Build", "ob-btn ob-btn-quiet", function () {
      var v = Math.round(Number(bi.value));
      if (!(v >= 1)) { setBanner("info", "Enter a budget amount first, for example 300."); return; }
      startMission(E.buildBudget(v));
    }));
    bc.appendChild(row);
    grid.appendChild(bc);
    b.appendChild(grid);

    b.appendChild(sectionHead("Your missions", "Saved on this device. Open one to review, edit or approve it."));
    if (!S.missions.length) {
      var empty = el("div", "ob-empty");
      empty.appendChild(el("p", "ob-empty-title", "No missions yet"));
      empty.appendChild(el("p", "ob-empty-text", "Start one above and ORBIT will propose a basket for you to review. Nothing is added to your bag until you approve it."));
      b.appendChild(empty);
      return;
    }
    var list = el("div", "ob-list");
    S.missions.forEach(function (m) {
      var ev = E.evaluate(m, S.pantry);
      var c = el("div", "ob-mission");
      var top = el("div", "ob-mission-top");
      top.appendChild(el("strong", "ob-mission-title", m.title));
      top.appendChild(badge(KIND_LABEL[m.kind] || "Mission", "plain"));
      top.appendChild(badge(m.status === "approved" ? "Approved" : "Draft", m.status === "approved" ? "good" : "plain"));
      c.appendChild(top);
      var meta = ev.includedCount + (ev.includedCount === 1 ? " item" : " items") + " \u00B7 " + money(ev.total);
      if (ev.budget) meta += " \u00B7 " + budgetText(ev.budget);
      c.appendChild(el("p", "ob-mission-meta", meta));
      c.appendChild(el("p", "ob-mission-date", "Updated " + E.fmtDate(new Date(m.updatedAt))));
      c.appendChild(btn("Open", "ob-btn ob-btn-quiet", function () { S.currentId = m.id; renderAll(true); }));
      list.appendChild(c);
    });
    b.appendChild(list);
  }

  /* ---------- missions: workspace ---------- */
  function ringEl(budget) {
    var r = 46, c = 2 * Math.PI * r;
    var svg = svgEl("svg", { viewBox: "0 0 112 112", "class": "ob-ring is-" + budget.state, role: "img",
      "aria-label": Math.round(budget.ratio * 100) + " percent of budget used" });
    svg.appendChild(svgEl("circle", { cx: "56", cy: "56", r: String(r), fill: "none", "class": "ob-ring-track", "stroke-width": "9" }));
    svg.appendChild(svgEl("circle", { cx: "56", cy: "56", r: String(r), fill: "none", "class": "ob-ring-bar", "stroke-width": "9",
      "stroke-linecap": "round", "stroke-dasharray": String(c), "stroke-dashoffset": String(c * (1 - Math.min(1, Math.max(0, budget.ratio)))),
      transform: "rotate(-90 56 56)" }));
    var t1 = svgEl("text", { x: "56", y: "58", "text-anchor": "middle", "class": "ob-ring-num" });
    t1.textContent = budget.ratio > 1 ? "Over" : Math.round(budget.ratio * 100) + "%";
    var t2 = svgEl("text", { x: "56", y: "76", "text-anchor": "middle", "class": "ob-ring-cap" });
    t2.textContent = "of budget";
    svg.appendChild(t1);
    svg.appendChild(t2);
    return svg;
  }

  function stepper(value, onMinus, onPlus, minusOff, plusOff, label) {
    var w = el("div", "ob-step");
    var mi = btn("-", "ob-stepbtn", onMinus);
    mi.setAttribute("aria-label", "Decrease " + label);
    mi.disabled = !!minusOff;
    var pl = btn("+", "ob-stepbtn", onPlus);
    pl.setAttribute("aria-label", "Increase " + label);
    pl.disabled = !!plusOff;
    w.appendChild(mi);
    w.appendChild(el("span", "ob-stepval", String(value)));
    w.appendChild(pl);
    return w;
  }

  function availabilityText(row) {
    if (row.status === "gone") return "No longer in the catalogue";
    if (row.status === "out") return "Out of stock";
    if (row.status === "capped") return "Only " + row.stock + " in stock, so the quantity is capped";
    if (row.status === "covered") return "Covered by your pantry";
    if (row.status === "unknown") return "Availability not shown";
    return row.stock != null ? row.stock + " in stock" : "";
  }

  function lineRow(m, row) {
    var ln = row.line;
    var off = row.status === "gone" || row.status === "out";
    var r = el("div", "ob-line" + (!ln.included || off ? " is-off" : ""));

    var chk = el("input", "ob-check");
    chk.type = "checkbox";
    chk.checked = ln.included && !off;
    chk.disabled = off;
    chk.setAttribute("aria-label", "Include " + (row.product ? row.product.name : "item"));
    chk.addEventListener("change", function () { ln.included = chk.checked; touch(m); renderBody(false); });
    r.appendChild(chk);

    var src = row.product ? safeImg(row.product.image) : "";
    if (src) {
      var img = el("img", "ob-thumb");
      img.alt = "";
      img.loading = "lazy";
      img.src = src;
      img.addEventListener("error", function () { img.style.display = "none"; });
      r.appendChild(img);
    } else r.appendChild(el("div", "ob-thumb ob-thumb-empty"));

    var main = el("div", "ob-linemain");
    var nm = el("div", "ob-linename");
    nm.appendChild(el("strong", null, row.product ? row.product.name : "Unavailable product"));
    if (row.product && row.product.unit) nm.appendChild(el("span", "ob-unit", row.product.unit));
    main.appendChild(nm);
    var badges = el("div", "ob-badges");
    var sb = SOURCE_BADGE[ln.source] || SOURCE_BADGE.manual;
    badges.appendChild(badge(sb[0], sb[1]));
    if (/^Estimate/.test(ln.basis)) badges.appendChild(badge("Estimate", "est"));
    if (ln.note && /^(Partial|More than one)/.test(ln.note)) badges.appendChild(badge("Check this match", "warn"));
    main.appendChild(badges);
    if (ln.basis) main.appendChild(el("div", "ob-basis", ln.basis));
    if (ln.note) main.appendChild(el("div", "ob-note", ln.note));
    var meta = "Need " + ln.need + (row.pantry > 0 ? ", pantry " + row.pantry : "") + " \u00B7 In bag " + row.inBag + " \u00B7 Adds " + row.addNow;
    if (!off) main.appendChild(el("div", "ob-linemeta", meta));
    var av = availabilityText(row);
    if (av) main.appendChild(el("div", "ob-avail is-" + row.status, av));
    r.appendChild(main);

    if (!off) {
      var maxQ = row.stock != null ? Math.min(MAXQ, row.stock) : MAXQ;
      r.appendChild(stepper(row.qty,
        function () { ln.userQty = Math.max(0, row.qty - 1); touch(m); renderBody(false); },
        function () { ln.userQty = Math.min(maxQ, row.qty + 1); touch(m); renderBody(false); },
        row.qty <= 0, row.qty >= maxQ, "quantity"));
      var tot = el("div", "ob-linetotal");
      tot.appendChild(el("span", "ob-each", money(row.price) + " each"));
      tot.appendChild(el("strong", null, money(row.lineTotal)));
      r.appendChild(tot);
    }
    if (ln.source !== "rule") {
      r.appendChild(btn("Remove", "ob-link ob-remove", function () {
        m.lines = m.lines.filter(function (x) { return x !== ln; });
        touch(m);
        renderBody(false);
      }));
    }
    return r;
  }

  function reqText(state) {
    return { met: "Covered", covered: "Covered by your pantry", out: "Out of stock right now",
             missing: "Nothing in the catalogue fits this today", off: "Left out of this basket" }[state] || "";
  }

  function renderWorkspace(m) {
    var b = ui.body;
    var ev = E.evaluate(m, S.pantry);

    var top = el("div", "ob-wtop");
    top.appendChild(btn("\u2190 Missions", "ob-link", function () { S.currentId = null; renderAll(true); }));
    var title = el("input", "ob-title");
    title.type = "text"; title.value = m.title; title.maxLength = 60;
    title.setAttribute("aria-label", "Mission name");
    title.addEventListener("change", function () {
      var v = title.value.trim();
      if (v) { m.title = v.slice(0, 60); touch(m); } else title.value = m.title;
    });
    top.appendChild(title);
    top.appendChild(badge(KIND_LABEL[m.kind] || "Mission", "plain"));
    top.appendChild(badge(m.status === "approved" ? "Approved " + E.fmtDate(new Date(m.approvedAt || m.updatedAt)) : "Draft", m.status === "approved" ? "good" : "plain"));
    b.appendChild(top);
    var acts = el("div", "ob-wacts");
    acts.appendChild(btn("Duplicate", "ob-link", function () { duplicateMission(m); }));
    acts.appendChild(btn("Discard mission", "ob-link ob-danger", function () { discardMission(m); }));
    acts.appendChild(el("span", "ob-saved", "Saved on this device"));
    b.appendChild(acts);

    if (m.notice) b.appendChild(el("div", "ob-inlinenote", m.notice));

    var ctl = el("div", "ob-controls");
    if (m.kind === "template") {
      var pw = el("div", "ob-ctl");
      pw.appendChild(el("span", "ob-ctl-label", "People"));
      pw.appendChild(stepper(m.people,
        function () { m.people = Math.max(1, m.people - 1); E.applyTemplate(m); touch(m); renderBody(false); },
        function () { m.people = Math.min(1000, m.people + 1); E.applyTemplate(m); touch(m); renderBody(false); },
        m.people <= 1, m.people >= 1000, "people"));
      ctl.appendChild(pw);
    }
    var bw = el("label", "ob-ctl");
    bw.appendChild(el("span", "ob-ctl-label", "Budget (optional)"));
    var bi = el("input", "ob-field");
    bi.type = "number"; bi.min = "0"; bi.step = "10"; bi.placeholder = "No budget";
    bi.value = m.budget ? String(m.budget) : "";
    bi.addEventListener("change", function () {
      var v = Math.round(Number(bi.value));
      m.budget = v > 0 ? v : null;
      touch(m);
      renderBody(false);
    });
    bw.appendChild(bi);
    ctl.appendChild(bw);
    var pc = el("label", "ob-ctl ob-ctl-check");
    var pci = el("input", "ob-check");
    pci.type = "checkbox"; pci.checked = m.creditPantry;
    pci.addEventListener("change", function () { m.creditPantry = pci.checked; touch(m); renderBody(false); });
    pc.appendChild(pci);
    pc.appendChild(el("span", null, "Count what's in my pantry"));
    ctl.appendChild(pc);
    b.appendChild(ctl);

    var sum = el("div", "ob-summary");
    if (ev.budget) sum.appendChild(ringEl(ev.budget));
    var mt = el("div", "ob-metrics");
    var m1 = el("div", "ob-metric");
    m1.appendChild(el("span", "ob-metric-label", "Estimated total"));
    m1.appendChild(el("strong", "ob-metric-value", money(ev.total)));
    mt.appendChild(m1);
    if (ev.budget) {
      var m2 = el("div", "ob-metric");
      m2.appendChild(el("span", "ob-metric-label", "Budget " + money(ev.budget.amount)));
      m2.appendChild(el("strong", "ob-metric-value ob-state-" + ev.budget.state, budgetText(ev.budget)));
      mt.appendChild(m2);
    }
    var m3 = el("div", "ob-metric");
    m3.appendChild(el("span", "ob-metric-label", "To add to your bag now"));
    m3.appendChild(el("strong", "ob-metric-value", ev.addCount + (ev.addCount === 1 ? " item" : " items") + " \u00B7 " + money(ev.addCost)));
    mt.appendChild(m3);
    sum.appendChild(mt);
    b.appendChild(sum);

    if (ev.budget && ev.budget.state === "over") {
      var fitRow = el("div", "ob-fitrow");
      fitRow.appendChild(el("span", null, "Over budget. ORBIT can trim the last items on the list first. This only edits the draft."));
      fitRow.appendChild(btn("Fit to budget", "ob-btn ob-btn-quiet", function () { doFit(m); }));
      b.appendChild(fitRow);
    }

    if (ev.reqs.length) {
      b.appendChild(sectionHead("What this mission needs", null));
      var rl = el("ul", "ob-reqs");
      ev.reqs.forEach(function (q) {
        var li = el("li", "ob-req is-" + q.state);
        li.appendChild(el("span", "ob-reqdot"));
        li.appendChild(el("span", "ob-reqlabel", q.label));
        li.appendChild(el("span", "ob-reqstate", reqText(q.state)));
        rl.appendChild(li);
      });
      b.appendChild(rl);
    }

    var lh = sectionHead("Proposed basket", "Review quantities, prices and availability. Your bag is not touched until you approve.");
    b.appendChild(lh);
    var legend = el("div", "ob-legend");
    legend.appendChild(badge("Catalogue match", "cat"));
    legend.appendChild(el("span", null, "you named it and FreshCart sells it"));
    legend.appendChild(badge("Rule-based", "rule"));
    legend.appendChild(el("span", null, "ORBIT's rules picked it"));
    legend.appendChild(badge("Estimate", "est"));
    legend.appendChild(el("span", null, "a rough quantity"));
    b.appendChild(legend);

    if (!ev.rows.length) {
      b.appendChild(el("div", "ob-empty-text", "No products in this mission yet. Add one below."));
    } else {
      var lines = el("div", "ob-lines");
      ev.rows.forEach(function (row) { lines.appendChild(lineRow(m, row)); });
      b.appendChild(lines);
    }

    var inMission = {};
    m.lines.forEach(function (l) { inMission[l.pid] = true; });
    var avail = E.catalogue().filter(function (p) { return !inMission[Number(p.id)]; });
    if (avail.length) {
      var add = el("div", "ob-addrow");
      var sel = el("select", "ob-field");
      sel.setAttribute("aria-label", "Add a product to this mission");
      var o0 = el("option", null, "Add a product...");
      o0.value = "";
      sel.appendChild(o0);
      avail.forEach(function (p) {
        var o = el("option", null, p.name + " (" + money(p.price) + ")");
        o.value = String(p.id);
        sel.appendChild(o);
      });
      add.appendChild(sel);
      add.appendChild(btn("Add", "ob-btn ob-btn-quiet", function () {
        var id = Number(sel.value);
        if (!sel.value || isNaN(id) || !E.productById(id)) return;
        m.lines.push(E.newLine(id, 1, "manual", "Added by you: 1 pack", ""));
        touch(m);
        renderBody(false);
      }));
      b.appendChild(add);
    }

    if (m.unmatched.length) {
      b.appendChild(sectionHead("Not in the catalogue", "ORBIT only proposes products FreshCart sells and never guesses a substitute."));
      var ul = el("ul", "ob-unmatched");
      m.unmatched.forEach(function (u, i) {
        var li = el("li", "ob-unm");
        li.appendChild(el("strong", null, u.text));
        li.appendChild(el("span", "ob-unm-reason", u.reason));
        li.appendChild(btn("Dismiss", "ob-link", function () { m.unmatched.splice(i, 1); touch(m); renderBody(false); }));
        ul.appendChild(li);
      });
      b.appendChild(ul);
    }

    var foot = el("div", "ob-approve");
    var label;
    if (ev.addCount > 0) label = "Approve and add " + ev.addCount + (ev.addCount === 1 ? " item" : " items") + " to my bag (" + money(ev.addCost) + ")";
    else label = m.status === "approved" ? "Approved. Nothing missing from your bag" : "Approve this mission";
    foot.appendChild(el("p", "ob-approve-note", "Nothing is added to your bag until you approve. ORBIT counts what your bag already holds, so items are never added twice."));
    var ab = btn(label, "ob-btn ob-btn-primary ob-btn-wide", function () { approve(m); });
    ab.disabled = ev.includedCount === 0;
    foot.appendChild(ab);
    b.appendChild(foot);
  }

  function doFit(m) {
    var res = E.fitToBudget(m, S.pantry);
    touch(m);
    if (res.log.length) setBanner(res.fits ? "success" : "info", "ORBIT adjusted this draft: " + res.log.join("; ") + "." + (res.fits ? "" : " It still does not fit your budget."), null);
    else setBanner("info", "There was nothing to adjust.");
    renderBody(false);
  }
  function duplicateMission(m) {
    var copy = E.sanitizeMission(JSON.parse(JSON.stringify(m)));
    copy.id = E.uid();
    copy.title = (m.title + " (copy)").slice(0, 60);
    copy.status = "draft";
    copy.approvedAt = null;
    copy.createdAt = copy.updatedAt = Date.now();
    if (addMission(copy)) { S.currentId = copy.id; setBanner("success", "Duplicated. You are now editing the copy."); renderAll(true); }
  }
  function discardMission(m) {
    if (!window.confirm("Discard \"" + m.title + "\"? This cannot be undone.")) return;
    S.missions = S.missions.filter(function (x) { return x !== m; });
    saveMissions();
    S.currentId = null;
    setBanner("info", "Mission discarded.");
    renderAll(true);
  }

  /* The only place ORBIT changes the bag: after you press approve, through the page's own addToCart(). */
  function approve(m) {
    if (typeof addToCart !== "function") {
      setBanner("error", "The bag is not available on this page, so ORBIT cannot add items.");
      return;
    }
    var ev = E.evaluate(m, S.pantry);
    var plan = ev.rows.filter(function (r) { return r.addNow > 0 && r.product; });
    var before = E.bagMap();
    var threw = false;
    try {
      plan.forEach(function (r) { for (var i = 0; i < r.addNow; i++) addToCart(Number(r.product.id)); });
    } catch (e) { threw = true; }
    var after = E.bagMap();
    var added = 0, cost = 0, short = [];
    plan.forEach(function (r) {
      var id = Number(r.product.id);
      var got = Math.max(0, (after[id] || 0) - (before[id] || 0));
      added += got;
      cost += got * r.price;
      if (got < r.addNow) short.push(r.product.name);
    });
    m.status = "approved";
    m.approvedAt = Date.now();
    touch(m);
    var viewBag = { label: "View bag", fn: function () { closeOrbit(); try { var cb = document.querySelector(".cart-button"); if (cb) cb.click(); } catch (e) {} } };
    if (threw || short.length) {
      setBanner("error", "Added " + added + (added === 1 ? " item" : " items") + ", but some could not be added" + (short.length ? ": " + short.join(", ") : "") + ". Check your bag.", viewBag);
    } else if (!plan.length) {
      setBanner("info", "Your bag already holds everything in this mission, so nothing was added.");
    } else {
      setBanner("success", "Added " + added + (added === 1 ? " item" : " items") + " (" + money(cost) + ") to your bag.", viewBag);
    }
    renderBody(false);
  }

  /* ---------- pantry ---------- */
  function shelfDefault(name) {
    try {
      var fp = window.FreshCartV9Part3;
      if (fp && typeof fp.lifeFor === "function") { var r = fp.lifeFor(name); return { days: r.d, known: !!r.known }; }
    } catch (e) {}
    return { days: 3, known: false };
  }
  var PANTRY_STATE = { ok: "Within the estimate", soon: "Use soon", past: "Past the estimate. Check it yourself before using", unknown: "Check the date" };

  function field(labelText, input) {
    var w = el("label", "ob-ctl");
    w.appendChild(el("span", "ob-ctl-label", labelText));
    w.appendChild(input);
    return w;
  }

  function renderPantry() {
    var b = ui.body;
    b.appendChild(sectionHead("Your pantry", "Tell ORBIT what you already have so it doesn't suggest it twice. The dates here are estimates, not expiry dates, and ORBIT never makes food-safety claims."));
    var f = S.pf;
    if (!f.date) f.date = E.todayStr();

    var card = el("div", "ob-card ob-form");
    var sel = el("select", "ob-field");
    sel.setAttribute("aria-label", "Product");
    var o0 = el("option", null, "Choose a product...");
    o0.value = "";
    sel.appendChild(o0);
    E.catalogue().forEach(function (p) { var o = el("option", null, p.name); o.value = String(p.id); sel.appendChild(o); });
    var oo = el("option", null, "Something else (type a name)");
    oo.value = "other";
    sel.appendChild(oo);
    sel.value = f.pid;
    var custom = el("input", "ob-field");
    custom.type = "text"; custom.maxLength = 60; custom.placeholder = "Item name"; custom.value = f.custom;
    custom.style.display = f.pid === "other" ? "" : "none";
    custom.addEventListener("input", function () { f.custom = custom.value; if (!f.touched) { f.shelf = shelfDefault(f.custom).days; shelf.value = String(f.shelf); } });
    var qty = el("input", "ob-field");
    qty.type = "number"; qty.min = "1"; qty.max = "99"; qty.value = String(f.qty);
    qty.addEventListener("change", function () { f.qty = Number(qty.value) || 1; });
    var date = el("input", "ob-field");
    date.type = "date"; date.value = f.date;
    date.addEventListener("change", function () { f.date = date.value; });
    var shelf = el("input", "ob-field");
    shelf.type = "number"; shelf.min = "1"; shelf.max = "60"; shelf.value = String(f.shelf);
    shelf.addEventListener("change", function () { f.shelf = Number(shelf.value) || 3; f.touched = true; });
    sel.addEventListener("change", function () {
      f.pid = sel.value;
      custom.style.display = f.pid === "other" ? "" : "none";
      var p = f.pid && f.pid !== "other" ? E.productById(f.pid) : null;
      if (!f.touched) { f.shelf = shelfDefault(p ? p.name : f.custom).days; shelf.value = String(f.shelf); }
    });

    var grid = el("div", "ob-formgrid");
    grid.appendChild(field("Item", sel));
    grid.appendChild(custom);
    grid.appendChild(field("Packs you have", qty));
    grid.appendChild(field("Bought on", date));
    grid.appendChild(field("Estimated days it keeps", shelf));
    card.appendChild(grid);
    card.appendChild(el("p", "ob-card-meta", "The days figure starts from a general estimate for that kind of fruit. Change it to match what you see."));
    var err = el("p", "ob-formerr", f.error);
    err.style.display = f.error ? "" : "none";
    card.appendChild(err);
    card.appendChild(btn("Add to pantry", "ob-btn ob-btn-primary", function () {
      if (S.pantry.length >= MAX_PANTRY) { f.error = "Your pantry is full (" + MAX_PANTRY + " items). Remove one first."; renderBody(false); return; }
      var p = f.pid && f.pid !== "other" ? E.productById(f.pid) : null;
      var name = p ? p.name : String(f.custom || "").trim();
      if (!name) { f.error = "Choose a product or type a name."; renderBody(false); return; }
      if (!(f.qty >= 1 && f.qty <= 99)) { f.error = "Packs must be between 1 and 99."; renderBody(false); return; }
      if (!E.parseYMD(f.date)) { f.error = "Enter the date you bought it."; renderBody(false); return; }
      if (!(f.shelf >= 1 && f.shelf <= 60)) { f.error = "Estimated days must be between 1 and 60."; renderBody(false); return; }
      var item = E.sanitizePantryItem({ id: E.uid(), pid: p ? Number(p.id) : null, name: name, qty: f.qty, purchasedOn: f.date, shelfDays: f.shelf });
      S.pantry.unshift(item);
      savePantry();
      S.pf = { pid: "", custom: "", qty: 1, date: E.todayStr(), shelf: 3, touched: false, error: "" };
      setBanner("success", name + " added to your pantry.");
      renderBody(false);
    }));
    b.appendChild(card);

    if (!S.pantry.length) {
      var empty = el("div", "ob-empty");
      empty.appendChild(el("p", "ob-empty-title", "Your pantry is empty"));
      empty.appendChild(el("p", "ob-empty-text", "Add fruit you already have. ORBIT will count it when it builds a mission, and show when it may be time to use it."));
      b.appendChild(empty);
    } else {
      var soon = S.pantry.filter(function (it) { var s = E.pantryStatus(it).state; return s === "soon" || s === "past"; }).length;
      b.appendChild(el("p", "ob-pantry-summary", S.pantry.length + (S.pantry.length === 1 ? " item" : " items") + (soon ? " \u00B7 " + soon + " to check or use soon" : "")));
      var list = el("div", "ob-list");
      S.pantry.forEach(function (it) { list.appendChild(pantryRow(it)); });
      b.appendChild(list);
    }

  }

  function pantryRow(it) {
    var st = E.pantryStatus(it);
    var r = el("div", "ob-pitem is-" + st.state);
    var head = el("div", "ob-pitem-head");
    head.appendChild(el("strong", null, it.name));
    head.appendChild(badge(PANTRY_STATE[st.state], st.state === "past" ? "warn" : (st.state === "soon" ? "est" : "good")));
    r.appendChild(head);
    var line = el("div", "ob-pitem-fields");
    var q = el("input", "ob-field"); q.type = "number"; q.min = "0"; q.max = "99"; q.value = String(it.qty);
    q.setAttribute("aria-label", "Packs of " + it.name);
    q.addEventListener("change", function () { var v = Number(q.value); it.qty = v >= 0 && v <= 99 ? v : it.qty; savePantry(); renderBody(false); });
    var d = el("input", "ob-field"); d.type = "date"; d.value = it.purchasedOn;
    d.setAttribute("aria-label", "Bought on for " + it.name);
    d.addEventListener("change", function () { if (E.parseYMD(d.value)) { it.purchasedOn = d.value; savePantry(); } renderBody(false); });
    var s = el("input", "ob-field"); s.type = "number"; s.min = "1"; s.max = "60"; s.value = String(it.shelfDays);
    s.setAttribute("aria-label", "Estimated days for " + it.name);
    s.addEventListener("change", function () { var v = Math.floor(Number(s.value)); if (v >= 1 && v <= 60) { it.shelfDays = v; savePantry(); } renderBody(false); });
    line.appendChild(field("Packs", q));
    line.appendChild(field("Bought on", d));
    line.appendChild(field("Est. days", s));
    r.appendChild(line);
    var est = st.est ? "Estimate only: around " + E.fmtDate(st.est) + (st.left >= 0 ? " (" + st.left + (st.left === 1 ? " day" : " days") + " from today)" : "") : "Add a valid date to see an estimate.";
    r.appendChild(el("p", "ob-card-meta", est));
    r.appendChild(btn("Remove from pantry", "ob-link ob-danger", function () {
      S.pantry = S.pantry.filter(function (x) { return x !== it; });
      savePantry();
      renderBody(false);
    }));
    return r;
  }

  /* ---------- for you: personalisation from your own signed-in order history ---------- */
  /* FreshCart stores the customer session in localStorage; ORBIT reads that same
     value directly and never copies it into another storage area. */
  function getAuthToken() {
    try { return localStorage.getItem(TOKEN_KEY); } catch (e) { return null; }
  }
  function hasToken() {
    return !!getAuthToken();
  }
  /* The token is read here, used for this one request, and never copied anywhere. */
  function fetchOrders(done) {
    var token = getAuthToken();
    if (!token) { done({ state: "signedout" }); return; }
    fetch("/api/orders", { headers: { Authorization: "Bearer " + token, Accept: "application/json" }, cache: "no-store" })
      .then(function (r) {
        if (r.status === 401 || r.status === 403) return { state: "expired" };
        if (!r.ok) return { state: "error", error: "The order service answered with HTTP " + r.status + "." };
        return r.json().then(function (data) {
          var orders = Array.isArray(data) ? data : (data && (data.orders || (data.data && data.data.orders) || data.data)) || [];
          if (!Array.isArray(orders)) return { state: "error", error: "ORBIT could not read the order response." };
          return E.summarizeOrders(orders);
        });
      })
      .then(done)
      .catch(function () { done({ state: "error", error: "ORBIT could not reach the order service." }); });
  }
  function loadOrders() {
    S.orders = { state: "loading" };
    if (S.open && S.tab === "foryou") renderBody(false);
    fetchOrders(function (res) {
      S.orders = res;
      if (S.open && S.tab === "foryou") renderBody(false);
    });
  }
  /* Always refetch when the tab is opened, so you never see stale or cached order data. */
  function enterForYou() {
    if (!hasToken()) { S.orders = { state: "signedout" }; return; }
    if (S.orders.state !== "loading") loadOrders();
  }

  function renderForYou() {
    var b = ui.body;
    var o = S.orders;
    b.appendChild(sectionHead("For you", "Suggestions from your own past orders. ORBIT counts what you ordered; it does not guess your tastes."));
    function note(title, text, action) {
      var box = el("div", "ob-empty");
      box.appendChild(el("p", "ob-empty-title", title));
      box.appendChild(el("p", "ob-empty-text", text));
      if (action) box.appendChild(btn(action.label, "ob-btn ob-btn-quiet", action.fn));
      b.appendChild(box);
    }
    if (o.state === "signedout") {
      note("Sign in to see your own suggestions", "ORBIT only looks at your order history when you are signed in. Close ORBIT, sign in on FreshCart, then open this tab again.");
    } else if (o.state === "loading" || o.state === "idle") {
      var sk = el("div", "ob-skeleton");
      sk.setAttribute("aria-busy", "true");
      sk.appendChild(el("div", "ob-skel"));
      sk.appendChild(el("div", "ob-skel"));
      sk.appendChild(el("div", "ob-skel"));
      b.appendChild(sk);
      b.appendChild(el("p", "ob-card-meta", "Loading your order history..."));
    } else if (o.state === "expired") {
      note("Please sign in again", "Your session has ended, so ORBIT cannot read your orders. Sign in on FreshCart and open this tab again.");
    } else if (o.state === "error") {
      note("Could not load your orders", o.error || "Something went wrong.", { label: "Try again", fn: loadOrders });
    } else if (o.state === "empty") {
      note("No orders yet", "When you place an order, ORBIT can suggest your usual items here.");
    } else if (o.state === "noitems") {
      note("Order details are not available yet", "ORBIT found " + o.orderCount + (o.orderCount === 1 ? " order" : " orders") + ", but the order history does not include the items, so ORBIT cannot suggest from it.", { label: "Check again", fn: loadOrders });
    } else if (o.state === "ok") {
      if (!o.usual.length) {
        note("Nothing to suggest yet", "Your past orders contain items that FreshCart does not list today, so ORBIT has nothing it can match.");
      } else {
        b.appendChild(sectionHead(o.usualIsRepeat ? "Your usual" : "From your recent orders", o.usualIsRepeat ? "Items you have ordered more than once." : "You have not repeated an item yet, so these come from what you ordered."));
        var list = el("div", "ob-list");
        o.usual.forEach(function (u) {
          var p = E.productById(u.pid);
          if (!p) return;
          var c = el("div", "ob-mission");
          c.appendChild(el("strong", "ob-mission-title", p.name));
          c.appendChild(el("p", "ob-mission-meta", "In " + u.orders + (u.orders === 1 ? " order" : " orders") + " \u00B7 usually " + u.typical + (u.typical === 1 ? " pack" : " packs") + (u.last ? " \u00B7 last on " + E.fmtDate(new Date(u.last)) : "")));
          list.appendChild(c);
        });
        b.appendChild(list);
        b.appendChild(btn("Build a mission from these", "ob-btn ob-btn-primary", function () {
          var entries = o.usual.filter(function (u) { return E.productById(u.pid); }).map(function (u) {
            return { pid: u.pid, qty: u.typical, basis: "Based on your past orders: usually " + u.typical + (u.typical === 1 ? " pack" : " packs") };
          });
          startMission(E.buildHistory(o.usualIsRepeat ? "Your usual" : "From my recent orders", entries));
        }));
      }
      if (o.lastOrder && o.lastOrder.items.length) {
        var again = o.lastOrder.items.filter(function (i) { return E.productById(i.pid); });
        if (again.length) {
          b.appendChild(btn("Plan my last order again", "ob-btn ob-btn-quiet", function () {
            startMission(E.buildHistory("My last order, again", again.map(function (i) { return { pid: i.pid, qty: i.qty, basis: "From your last order: " + i.qty + (i.qty === 1 ? " pack" : " packs") }; })));
          }));
        }
      }
      if (o.unmatchedCount) b.appendChild(el("p", "ob-card-meta", o.unmatchedCount + (o.unmatchedCount === 1 ? " past item is" : " past items are") + " not in today's catalogue, so ORBIT left " + (o.unmatchedCount === 1 ? "it" : "them") + " out."));
      b.appendChild(btn("Refresh", "ob-link", loadOrders));
    }
    b.appendChild(el("p", "ob-card-meta ob-privacy", "Your order history is read from your account only while this tab is open. ORBIT does not save it, and never stores your sign-in details."));
  }

  /* ---------- about ---------- */
  function renderAbout() {
    var b = ui.body;
    b.appendChild(sectionHead("How ORBIT works", "ORBIT uses a local language-aware planner. It interprets supported meal types, group sizes, budgets and catalogue products, then explains its estimates. It is not connected to a generative AI service."));
    var items = [
      ["Catalogue match", "You named something and FreshCart sells it. ORBIT matches by words in the product name, and tells you when a match is partial."],
      ["Meal and product intent", "ORBIT recognises supported meal requests, group sizes and product names, then estimates quantities from pack sizes in the catalogue."],
      ["Estimate", "Rough quantities and keeping times. They are guides, not facts, and you can change every one."],
      ["From your orders", "Counted from your own order history when you are signed in. Nothing is guessed."]
    ];
    var list = el("div", "ob-list");
    items.forEach(function (it) {
      var c = el("div", "ob-mission");
      c.appendChild(el("strong", "ob-mission-title", it[0]));
      c.appendChild(el("p", "ob-mission-meta", it[1]));
      list.appendChild(c);
    });
    b.appendChild(list);
    b.appendChild(sectionHead("What ORBIT will not do", null));
    var no = el("ul", "ob-plain");
    ["Add anything to your bag before you approve it.", "Invent products, prices, stock, discounts, nutrition facts or order history.", "Make food-safety or expiry claims. Pantry dates are your estimates.", "Understand every open-ended request like a generative AI model; it supports common meal, group-size, budget and product phrases, and flags anything it cannot confidently match."].forEach(function (t) { no.appendChild(el("li", null, t)); });
    b.appendChild(no);
    b.appendChild(sectionHead("Your data on this device", "Missions and pantry items are saved in this browser only, not on your account."));
    b.appendChild(el("p", "ob-card-meta", S.missions.length + " saved " + (S.missions.length === 1 ? "mission" : "missions") + " \u00B7 " + S.pantry.length + " pantry " + (S.pantry.length === 1 ? "item" : "items")));
    b.appendChild(btn("Clear ORBIT data on this device", "ob-btn ob-btn-quiet ob-danger", function () {
      if (!window.confirm("Clear all ORBIT missions and pantry items saved on this device? Your bag and orders are not affected.")) return;
      try { localStorage.removeItem(KEYS.missions); localStorage.removeItem(KEYS.pantry); localStorage.removeItem(KEYS.prefs); } catch (e) {}
      S.missions = []; S.pantry = []; S.currentId = null;
      setBanner("success", "ORBIT data cleared from this device.");
      renderAll(true);
    }));
  }

  /* ---------- start ---------- */
  function init() {
    if (document.getElementById("fc-orbit-fab")) return;
    reloadState();
    buildShell();
    initVoice();
  }
  window.FreshCartOrbit = {
    version: "V10-PhaseA",
    open: function () { if (ui.fab) openOrbit(); },
    close: function (options) { if (ui.fab) closeOrbit(options || { restoreFocus: false }); }
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { try { init(); } catch (e) { if (window.console) console.warn("FreshCart ORBIT:", e); } });
  else { try { init(); } catch (e) { if (window.console) console.warn("FreshCart ORBIT:", e); } }
})();