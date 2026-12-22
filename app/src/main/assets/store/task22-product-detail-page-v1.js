(function () {
  "use strict";
  if (document.getElementById("fc-task22-product-page")) return;

  const page = document.createElement("div");
  page.id = "fc-task22-product-page";
  page.className = "fc22-page";
  page.hidden = true;
  page.setAttribute("role", "region");
  page.setAttribute("aria-label", "Product details");
  document.body.appendChild(page);

  const originalTitle = document.title;
  const descriptionMeta = document.querySelector('meta[name="description"]');
  const originalDescription = descriptionMeta ? descriptionMeta.content : "";
  const originalOgTitle = document.querySelector('meta[property="og:title"]')?.content || "";
  const originalOgDescription = document.querySelector('meta[property="og:description"]')?.content || "";
  const originalOgImage = document.querySelector('meta[property="og:image"]')?.content || "";
  let currentProductId = null;
  let currentProductSnapshot = null;
  let quantity = 1;

  const escape = value => fcEscapeHtml(value);
  const price = value => formatPrice(Number(value) || 0);
  const imageSet = value => fcResponsiveImageSource(value, [480, 720, 960, 1200], "(max-width: 760px) 100vw, 54vw");

  function getProduct(id) {
    return products.find(item => Number(item.id) === Number(id));
  }

  function stockFor(product) {
    const stock = Math.max(0, Number(product.stock) || 0);
    const inCart = cart.find(item => Number(item.id) === Number(product.id));
    return { stock, remaining: Math.max(0, stock - (inCart ? Number(inCart.quantity) || 0 : 0)) };
  }

  function setBackgroundInert(active) {
    const elements = [
      document.querySelector("header.navbar"),
      document.querySelector("body > main"),
      document.querySelector("body > .footer"),
      document.querySelector(".fc-app-bottom-nav")
    ].filter(Boolean);
    elements.forEach(element => {
      element.inert = active;
      if (active) element.setAttribute("aria-hidden", "true");
      else element.removeAttribute("aria-hidden");
    });
  }

  function updateMeta(product) {
    const summary = String(product.description || ("Explore " + product.name + " in the FreshCart sample catalogue.")).slice(0, 155);
    document.title = product.name + " | FreshCart";
    if (descriptionMeta) descriptionMeta.content = summary;
    const ogTitle = document.querySelector('meta[property="og:title"]');
    const ogDescription = document.querySelector('meta[property="og:description"]');
    const ogImage = document.querySelector('meta[property="og:image"]');
    if (ogTitle) ogTitle.content = product.name + " | FreshCart";
    if (ogDescription) ogDescription.content = summary;
    if (ogImage) ogImage.content = fcSafeImageUrl(product.image);
  }

  function restoreMeta() {
    document.title = originalTitle;
    if (descriptionMeta) descriptionMeta.content = originalDescription;
    const ogTitle = document.querySelector('meta[property="og:title"]');
    const ogDescription = document.querySelector('meta[property="og:description"]');
    const ogImage = document.querySelector('meta[property="og:image"]');
    if (ogTitle) ogTitle.content = originalOgTitle;
    if (ogDescription) ogDescription.content = originalOgDescription;
    if (ogImage) ogImage.content = originalOgImage;
  }

  function setRoute(id, push) {
    const url = new URL(window.location.href);
    url.searchParams.set("product", String(id));
    url.hash = "";
    const state = Object.assign({}, window.history.state || {}, { fcTask22Product: true });
    if (push) window.history.pushState(state, "", url);
    else window.history.replaceState(state, "", url);
  }

  function removeRoute() {
    const url = new URL(window.location.href);
    url.searchParams.delete("product");
    window.history.replaceState(window.history.state || {}, "", url);
  }

  function renderRecommendations(product) {
    const related = products.filter(item => Number(item.id) !== Number(product.id) && item.category === product.category);
    const picks = (related.length ? related : products.filter(item => Number(item.id) !== Number(product.id))).slice(0, 4);
    if (!picks.length) return "";
    const cards = picks.map(item => {
      const src = imageSet(item.image);
      const srcset = src.srcset ? ' srcset="' + src.srcset + '" sizes="' + escape(src.sizes) + '"' : "";
      return '<button class="fc22-related-card" type="button" data-fc22-open="' + Number(item.id) + '">' +
        '<span class="fc22-related-image"><img src="' + src.src + '"' + srcset + ' alt="' + escape(item.name) + '" loading="lazy" decoding="async"></span>' +
        '<span class="fc22-related-copy"><strong>' + escape(item.name) + '</strong><small>' + escape(item.unit || item.category) + '</small><b>' + price(item.price) + '</b></span>' +
        '<span class="fc22-related-arrow" aria-hidden="true">↗</span></button>';
    }).join("");
    return '<section class="fc22-related" aria-labelledby="fc22-related-title">' +
      '<div class="fc22-related-heading"><div><span class="fc22-eyebrow">KEEP EXPLORING</span><h2 id="fc22-related-title">More to <em>love.</em></h2></div>' +
      '<span>Thoughtful picks from the catalogue</span></div><div class="fc22-related-grid">' + cards + '</div></section>';
  }

  function render(product) {
    const availability = stockFor(product);
    const stock = availability.stock;
    const remaining = availability.remaining;
    quantity = remaining > 0 ? Math.min(Math.max(1, quantity), remaining) : 0;
    const category = escape(product.category || "Fresh produce");
    const name = escape(product.name || "FreshCart product");
    const unit = escape(product.unit || "per item");
    const tag = escape(product.tag || "FRESH PICK");
    const description = escape(product.description || ("A versatile " + String(product.category || "fresh").toLowerCase() + " pick for everyday meals."));
    const image = imageSet(product.image);
    const srcset = image.srcset ? ' srcset="' + image.srcset + '" sizes="' + escape(image.sizes) + '"' : "";
    const stockLabel = stock <= 0 ? "Currently unavailable" :
      remaining <= 0 ? "Available sample stock is already in your bag" :
      stock <= 5 ? "Limited sample stock · " + remaining + " available to add" :
      "Available in the sample catalogue";
    const stockClass = remaining <= 0 ? "is-unavailable" : stock <= 5 ? "is-limited" : "is-available";
    const saved = fcV3Wishlist.includes(Number(product.id));
    const related = renderRecommendations(product);

    page.innerHTML = [
      '<div class="fc22-topbar"><div class="fc22-topbar-inner">',
      '<button class="fc22-back" type="button" data-fc22-action="back"><span aria-hidden="true">←</span><span>Back to shop</span></button>',
      '<a class="fc22-wordmark" href="/" aria-label="FreshCart home"><span class="fc22-mark">✳</span> Fresh<span>Cart</span></a>',
      '<div class="fc22-top-actions"><button class="fc22-icon-button" type="button" data-fc22-action="share" aria-label="Share this product" title="Share product">↗</button>',
      '<button class="fc22-icon-button ' + (saved ? "is-saved" : "") + '" type="button" data-fc22-action="wishlist" aria-label="' + (saved ? "Remove from wishlist" : "Save to wishlist") + '" aria-pressed="' + saved + '">' + (saved ? "♥" : "♡") + '</button></div></div></div>',
      '<div class="fc22-content"><nav class="fc22-breadcrumbs" aria-label="Breadcrumb"><button type="button" data-fc22-action="back">Shop</button><span aria-hidden="true">/</span><span>' + category + '</span><span aria-hidden="true">/</span><strong>' + name + '</strong></nav>',
      '<section class="fc22-product-hero" aria-labelledby="fc22-product-title"><div class="fc22-visual"><div class="fc22-visual-glow" aria-hidden="true"></div>',
      '<div class="fc22-visual-frame"><img class="fc22-main-image" src="' + image.src + '"' + srcset + ' alt="' + name + '" width="960" height="960" fetchpriority="high" decoding="async"></div>',
      '<span class="fc22-image-tag"><i aria-hidden="true">✳</i> ' + tag + '</span><span class="fc22-image-caption">FRESHCART · PRODUCT SPOTLIGHT</span></div>',
      '<div class="fc22-product-copy"><div class="fc22-product-kicker"><span class="fc22-kicker-dot"></span> THE FRESHCART EDIT <span>/</span> ' + category.toUpperCase() + '</div>',
      '<h1 id="fc22-product-title">' + name + '</h1><p class="fc22-description">' + description + '</p>',
      '<div class="fc22-quick-facts"><span><i aria-hidden="true">◈</i> ' + category + '</span><span><i aria-hidden="true">◷</i> ' + unit + '</span>',
      '<span class="fc22-stock ' + stockClass + '"><i aria-hidden="true">●</i> ' + escape(stockLabel) + '</span></div>',
      '<div class="fc22-purchase-card"><div class="fc22-price-line"><div><span class="fc22-price">' + price(product.price) + '</span><span class="fc22-unit"> / ' + unit + '</span></div><span class="fc22-demo-chip">Sample price</span></div>',
      '<div class="fc22-price-note">Price shown for the selected unit</div><div class="fc22-buy-row"><div class="fc22-quantity" aria-label="Quantity selector">',
      '<button type="button" data-fc22-action="decrease" aria-label="Decrease quantity" ' + (remaining <= 0 || quantity <= 1 ? "disabled" : "") + '>−</button>',
      '<output id="fc22-quantity" aria-live="polite">' + quantity + '</output>',
      '<button type="button" data-fc22-action="increase" aria-label="Increase quantity" ' + (remaining <= 0 || quantity >= remaining ? "disabled" : "") + '>+</button></div>',
      '<span class="fc22-line-total" id="fc22-line-total">' + price((Number(product.price) || 0) * quantity) + '</span></div>',
      '<button class="fc22-add-button" type="button" data-fc22-action="add" ' + (remaining <= 0 ? "disabled" : "") + '><span>' + (remaining <= 0 ? "Currently unavailable" : "Add to bag") + '</span><span aria-hidden="true">↗</span></button>',
      '<button class="fc22-wishlist-button ' + (saved ? "is-saved" : "") + '" type="button" data-fc22-action="wishlist" aria-pressed="' + saved + '">' + (saved ? "♥ Saved to your wishlist" : "♡ Save to wishlist") + '</button>',
      '<p class="fc22-demo-note">Demo catalogue · Sample prices and stock only. No real orders or fulfilment.</p></div>',
      '<div class="fc22-confidence-row"><span><b>01</b><small>Clear product<br>information</small></span><span><b>02</b><small>Stock-aware<br>bag quantity</small></span><span><b>03</b><small>Saved<br>favourites</small></span></div></div></section>',
      '<section class="fc22-details-strip" aria-label="Product information"><div><span class="fc22-eyebrow">GOOD TO KNOW</span><h2>Made for your <em>everyday.</em></h2></div>',
      '<p>' + description + '</p><div class="fc22-detail-pills"><span>' + category + '</span><span>' + unit + '</span><span>' + tag + '</span></div></section>',
      related, '</div>',
      '<div class="fc22-mobile-buy"><div><small>YOUR SELECTION</small><strong id="fc22-mobile-total">' + price((Number(product.price) || 0) * quantity) + '</strong></div>',
      '<button type="button" data-fc22-action="add" ' + (remaining <= 0 ? "disabled" : "") + '>' + (remaining <= 0 ? "Unavailable" : "Add to bag") + ' <span aria-hidden="true">↗</span></button></div>'
    ].join("");

    currentProductId = Number(product.id);
    currentProductSnapshot = product;
    updateMeta(product);
    page.hidden = false;
    document.body.classList.add("fc-task22-page-open");
    setBackgroundInert(true);
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }

  function openProduct(id, options) {
    options = options || {};
    const product = getProduct(id);
    if (!product) return false;
    if (options.push !== false) setRoute(product.id, true);
    render(product);
    const backButton = page.querySelector('[data-fc22-action="back"]');
    if (backButton) backButton.focus({ preventScroll: true });
    return true;
  }

  function closePage(removeQuery) {
    page.hidden = true;
    page.setAttribute("hidden", "");
    document.body.classList.remove("fc-task22-page-open");
    setBackgroundInert(false);
    currentProductId = null;
    currentProductSnapshot = null;
    restoreMeta();
    if (removeQuery !== false) removeRoute();
    document.body.dataset.fcAppScreen = "shop";
    document.querySelectorAll(".fc-app-nav-item[data-dest]").forEach(button => {
      button.setAttribute("aria-current", button.dataset.dest === "shop" ? "page" : "false");
    });
  }

  function back() {
    if (window.history.state && window.history.state.fcTask22Product) {
      window.history.back();
      window.setTimeout(() => {
        if (!new URL(window.location.href).searchParams.has("product")) closePage(false);
      }, 120);
    } else closePage(true);
  }

  async function share() {
    const product = getProduct(currentProductId);
    if (!product) return;
    const shareData = { title: product.name + " | FreshCart", text: product.description || "Explore this product in FreshCart.", url: window.location.href };
    try {
      if (navigator.share) await navigator.share(shareData);
      else if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(window.location.href);
        showToast("Product link copied");
      } else showToast("Copy this product link from your browser address bar");
    } catch (error) {
      if (error && error.name !== "AbortError") showToast("Could not share this product right now");
    }
  }

  function toggleWishlist() {
    if (!currentProductId) return;
    fcV3ToggleWishlist(currentProductId);
    const saved = fcV3Wishlist.includes(currentProductId);
    page.querySelectorAll('[data-fc22-action="wishlist"]').forEach(button => {
      button.classList.toggle("is-saved", saved);
      button.setAttribute("aria-pressed", String(saved));
      button.setAttribute("aria-label", saved ? "Remove from wishlist" : "Save to wishlist");
      button.textContent = button.classList.contains("fc22-wishlist-button")
        ? (saved ? "♥ Saved to your wishlist" : "♡ Save to wishlist")
        : (saved ? "♥" : "♡");
    });
  }

  function updateQuantity(next) {
    const product = getProduct(currentProductId);
    if (!product) return;
    const remaining = stockFor(product).remaining;
    quantity = remaining > 0 ? Math.min(remaining, Math.max(1, next)) : 0;
    const output = page.querySelector("#fc22-quantity");
    const total = price(Number(product.price) * quantity);
    if (output) output.textContent = String(quantity);
    const line = page.querySelector("#fc22-line-total");
    const mobile = page.querySelector("#fc22-mobile-total");
    if (line) line.textContent = total;
    if (mobile) mobile.textContent = total;
    page.querySelectorAll('[data-fc22-action="decrease"]').forEach(button => button.disabled = remaining <= 0 || quantity <= 1);
    page.querySelectorAll('[data-fc22-action="increase"]').forEach(button => button.disabled = remaining <= 0 || quantity >= remaining);
  }

  function addSelection() {
    const product = getProduct(currentProductId);
    if (!product || quantity <= 0) return;
    const remaining = stockFor(product).remaining;
    if (quantity > remaining) {
      showToast("Only " + remaining + " more available in the sample catalogue");
      updateQuantity(remaining);
      return;
    }
    for (let i = 0; i < quantity; i++) addToCart(Number(product.id));
    const left = stockFor(product).remaining;
    page.querySelectorAll('[data-fc22-action="add"]').forEach(button => {
      if (left <= 0) {
        button.disabled = true;
        button.textContent = "Added · no more available";
      } else {
        button.innerHTML = "<span>Added to bag ✓</span><span aria-hidden=\"true\">↗</span>";
      }
    });
    updateQuantity(left > 0 ? Math.min(quantity, left) : 0);
    const stockLine = page.querySelector(".fc22-stock");
    if (stockLine) {
      stockLine.className = "fc22-stock " + (left <= 0 ? "is-unavailable" : left <= 5 ? "is-limited" : "is-available");
      stockLine.textContent = left <= 0 ? "● No more sample stock available" : "● " + left + " remaining in sample stock";
    }
  }

  page.addEventListener("click", event => {
    const related = event.target.closest("[data-fc22-open]");
    if (related) {
      openProduct(Number(related.dataset.fc22Open));
      return;
    }
    const button = event.target.closest("[data-fc22-action]");
    if (!button) return;
    const action = button.dataset.fc22Action;
    if (action === "back") back();
    if (action === "share") share();
    if (action === "wishlist") toggleWishlist();
    if (action === "decrease") updateQuantity(quantity - 1);
    if (action === "increase") updateQuantity(quantity + 1);
    if (action === "add") addSelection();
  });

  document.addEventListener("click", event => {
    if (!page.hidden) return;
    const target = event.target instanceof Element ? event.target : null;
    const card = target && target.closest("[data-product-detail]");
    if (!card || target.closest("[data-wishlist-id], [data-product-id]")) return;
    event.preventDefault();
    event.stopPropagation();
    openProduct(Number(card.dataset.productDetail));
  }, true);

  window.addEventListener("popstate", () => {
    const id = new URL(window.location.href).searchParams.get("product");
    if (id) {
      const product = getProduct(id);
      if (product) render(product);
    } else if (!page.hidden || currentProductId !== null) {
      // A normal storefront history/hash change must not force the app back
      // to Shop. Only close the product page when that page is actually open.
      closePage(false);
    }
  });

  function openInitialRoute() {
    const id = new URL(window.location.href).searchParams.get("product");
    if (!id) return;
    const product = getProduct(id);
    if (product) render(product);
  }

  const grid = document.getElementById("product-grid");
  if (grid && "MutationObserver" in window) {
    const observer = new MutationObserver(() => {
      const id = new URL(window.location.href).searchParams.get("product");
      if (!id) return;
      const product = getProduct(id);
      if (product && (page.hidden || currentProductSnapshot !== product)) render(product);
    });
    observer.observe(grid, { childList: true });
  }

  openInitialRoute();
  window.fcTask22OpenProduct = openProduct;
})();