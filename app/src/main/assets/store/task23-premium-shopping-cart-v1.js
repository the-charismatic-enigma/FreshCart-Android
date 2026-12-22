/* FreshCart Task 23 — premium, accurate shopping bag */
(() => {
    "use strict";

    const panel = document.querySelector(".cart-panel");
    const cartItems = document.getElementById("cart-items");
    const cartSummary = document.querySelector(".cart-summary");
    const checkoutButton = document.getElementById("checkout-button");
    const cartCount = document.getElementById("cart-count");
    const cartTotal = document.getElementById("cart-total");
    const cartHeader = document.querySelector(".cart-header");

    if (!panel || !cartItems || !cartSummary || !checkoutButton || typeof window.updateCart !== "function") return;

    const originalUpdateCart = window.updateCart;
    const intro = document.createElement("section");
    intro.className = "fc23-cart-intro";
    intro.setAttribute("aria-label", "Shopping bag summary");
    intro.innerHTML = '<div><span class="fc23-kicker">YOUR SELECTION</span><h3>Your fresh picks, together.</h3><p>Review every item and quantity before checkout.</p></div><span class="fc23-bag-mark" aria-hidden="true">✳</span>';
    cartHeader.insertAdjacentElement("afterend", intro);

    const meta = document.createElement("div");
    meta.className = "fc23-summary-meta";
    meta.setAttribute("aria-live", "polite");
    meta.setAttribute("aria-atomic", "true");
    cartSummary.insertBefore(meta, cartSummary.firstChild);
    const subtotalLabel = cartSummary.querySelector(".cart-total span");
    if (subtotalLabel) subtotalLabel.textContent = "Subtotal";

    const note = document.createElement("p");
    note.className = "fc23-checkout-note";
    note.textContent = "Your cart is checked again before the demo order is submitted. No payment is collected.";
    cartSummary.insertBefore(note, checkoutButton);

    const ctaCaption = document.createElement("span");
    ctaCaption.className = "fc23-cta-caption";
    ctaCaption.textContent = "Confirm your details on the next screen";
    checkoutButton.insertAdjacentElement("afterend", ctaCaption);
    checkoutButton.textContent = "Continue to checkout";

    function escape(value) {
        return typeof window.fcEscapeHtml === "function"
            ? window.fcEscapeHtml(value)
            : String(value ?? "").replace(/[&<>"']/g, character => ({
                "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
            })[character]);
    }

    function money(value) {
        const amount = Number(value);
        return Number.isFinite(amount) && amount >= 0
            ? new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(amount)
            : "—";
    }

    function safeImage(value) {
        return typeof window.fcSafeImageUrl === "function" ? window.fcSafeImageUrl(value) : "";
    }

    function render() {
        const savedItems = Array.isArray(cart) ? cart : [];
        const items = savedItems.map(item => {
            const latest = products.find(product => Number(product.id) === Number(item.id));
            return latest ? { ...latest, quantity: Math.max(1, Math.floor(Number(item.quantity) || 1)) } : item;
        });
        cart = items;
        try { localStorage.setItem("freshcartCart", JSON.stringify(cart)); } catch (error) { console.warn("FreshCart could not refresh the saved cart snapshot.", error); }
        const units = items.reduce((sum, item) => sum + Math.max(0, Math.floor(Number(item.quantity) || 0)), 0);
        const subtotal = items.reduce((sum, item) => {
            const price = Number(item.price);
            const quantity = Math.floor(Number(item.quantity) || 0);
            return sum + (Number.isFinite(price) && price >= 0 && quantity > 0 ? price * quantity : 0);
        }, 0);

        if (cartCount) cartCount.textContent = String(units);
        if (cartTotal) cartTotal.textContent = money(subtotal);
        meta.textContent = items.length
            ? items.length + " product" + (items.length === 1 ? "" : "s") + " · " + units + " item" + (units === 1 ? "" : "s")
            : "0 products · 0 items";

        checkoutButton.disabled = items.length === 0;
        checkoutButton.setAttribute("aria-disabled", String(items.length === 0));
        cartSummary.classList.toggle("fc23-empty", items.length === 0);

        if (!items.length) return;

        cartItems.innerHTML = items.map(item => {
            const id = Number(item.id);
            const name = escape(item.name || "Fresh product");
            const unit = escape(item.unit || "per pack");
            const category = escape(item.category || "Fresh produce");
            const quantity = Math.max(1, Math.floor(Number(item.quantity) || 1));
            const price = Number(item.price);
            const stock = Number(item.stock);
            const stockKnown = Number.isSafeInteger(stock) && stock >= 0;
            const available = stockKnown ? Math.max(0, stock) : 0;
            const stockText = !stockKnown
                ? "Availability checked at checkout"
                : available <= 0
                    ? "Currently unavailable"
                    : quantity > available
                        ? "Only " + available + " available — reduce quantity"
                    : available <= 5
                        ? "Only " + available + " left"
                        : "In stock";
            const stockClass = !stockKnown || available <= 0 ? "fc23-stock-muted" : available <= 5 ? "fc23-stock-low" : "fc23-stock-ok";
            const image = safeImage(item.image);
            const lineTotal = Number.isFinite(price) && price >= 0 ? money(price * quantity) : "Price updating";
            return '<article class="fc23-cart-item" data-cart-product="' + id + '">' +
                '<a class="fc23-cart-image" href="?product=' + encodeURIComponent(String(id)) + '" aria-label="View ' + name + '">' +
                (image ? '<img src="' + image + '" alt="' + name + '" width="88" height="88" loading="lazy" decoding="async">' : '<span aria-hidden="true">🌿</span>') +
                '</a>' +
                '<div class="fc23-cart-product">' +
                '<span class="fc23-cart-category">' + category + '</span>' +
                '<a class="fc23-cart-name" href="?product=' + encodeURIComponent(String(id)) + '">' + name + '</a>' +
                '<span class="fc23-cart-unit">' + unit + ' · ' + money(price) + '</span>' +
                '<span class="fc23-stock ' + stockClass + '">' + stockText + '</span>' +
                '<div class="fc23-cart-controls" aria-label="Quantity controls for ' + name + '">' +
                '<button type="button" data-action="minus" data-id="' + id + '" aria-label="Decrease ' + name + ' quantity">−</button>' +
                '<output aria-live="polite">' + quantity + '</output>' +
                '<button type="button" data-action="plus" data-id="' + id + '" aria-label="Increase ' + name + ' quantity"' + (stockKnown && quantity >= available ? ' disabled' : '') + '>+</button>' +
                '<button type="button" class="fc23-remove" data-fc23-remove="' + id + '" aria-label="Remove ' + name + ' from bag">Remove</button>' +
                '</div></div>' +
                '<strong class="fc23-line-total">' + lineTotal + '</strong>' +
                '</article>';
        }).join("");
    }

    window.updateCart = function () {
        originalUpdateCart.apply(this, arguments);
        render();
    };

    cartItems.addEventListener("click", event => {
        const remove = event.target.closest("[data-fc23-remove]");
        if (!remove) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        const id = Number(remove.dataset.fc23Remove);
        const item = cart.find(entry => Number(entry.id) === id);
        if (!item) return;
        cart = cart.filter(entry => Number(entry.id) !== id);
        window.updateCart();
        const heading = document.getElementById("cart-title");
        if (heading) heading.focus?.();
    }, true);

    checkoutButton.addEventListener("click", event => {
        const invalid = cart.some(item => {
            const product = products.find(entry => Number(entry.id) === Number(item.id));
            if (!product) return true;
            const stock = Number(product.stock);
            const quantity = Number(item.quantity);
            return !Number.isSafeInteger(stock) || stock < 0 ||
                !Number.isSafeInteger(quantity) || quantity < 1 || quantity > stock ||
                !Number.isFinite(Number(product.price)) || Number(product.price) < 0;
        });
        if (invalid) {
            event.preventDefault();
            event.stopImmediatePropagation();
            const message = document.createElement("p");
            message.className = "fc23-validation-message";
            message.setAttribute("role", "alert");
            message.textContent = "One or more items need an availability or quantity update. Please review your bag before continuing.";
            const old = cartSummary.querySelector(".fc23-validation-message");
            if (old) old.remove();
            cartSummary.insertBefore(message, checkoutButton);
        }
    }, true);

    window.updateCart();
})();
