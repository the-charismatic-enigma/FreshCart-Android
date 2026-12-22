let products = [
    {id:1,name:"Fresh Strawberries",category:"Berries",price:180,unit:"250g",tag:"BESTSELLER",image:"https://images.unsplash.com/photo-1464965911861-746a04b4bca6?w=600&q=80"},
    {id:2,name:"Sweet Oranges",category:"Citrus",price:90,unit:"1 kg",tag:"FRESH PICK",image:"https://images.unsplash.com/photo-1547514701-42782101795e?w=600&q=80"},
    {id:3,name:"Fresh Avocados",category:"Exotic",price:140,unit:"2 pcs",tag:"POPULAR",image:"https://images.unsplash.com/photo-1523049673857-eb18f1d7b578?w=600&q=80"},
    {id:4,name:"Green Apples",category:"Apples",price:160,unit:"1 kg",tag:"FRESH PICK",image:"https://images.unsplash.com/photo-1568702846914-96b305d2aaeb?w=600&q=80"},
    {id:5,name:"Fresh Mangoes",category:"Tropical",price:120,unit:"1 kg",tag:"SEASONAL",image:"https://images.unsplash.com/photo-1553279768-865429fa0078?w=600&q=80"},
    {id:6,name:"Red Grapes",category:"Berries",price:130,unit:"500g",tag:"POPULAR",image:"https://images.unsplash.com/photo-1537640538966-79f369143f8f?w=600&q=80"},
    {id:7,name:"Fresh Bananas",category:"Tropical",price:60,unit:"1 dozen",tag:"EVERYDAY",image:"https://images.unsplash.com/photo-1571771894821-ce9b6c11b08e?w=600&q=80"},
    {id:8,name:"Fresh Pineapple",category:"Tropical",price:85,unit:"1 pc",tag:"FRESH PICK",image:"https://images.unsplash.com/photo-1550258987-190a2d41a8ba?w=600&q=80"}
];

const $ = selector => document.querySelector(selector);

const productGrid = $("#product-grid");
const cartCount = $("#cart-count");
const cartOverlay = $("#cart-overlay");
const cartItems = $("#cart-items");
const cartTotal = $("#cart-total");
const cartButton = $(".cart-button");
const closeCart = $("#close-cart");
const checkoutButton = $("#checkout-button");

const formatPrice = amount =>
    new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        minimumFractionDigits: 0,
        maximumFractionDigits: 0
    }).format(amount);

// Treat database-backed catalogue text as untrusted whenever it enters HTML.
function fcEscapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

function fcSafeImageUrl(value) {
    const raw = String(value ?? "").trim();
    if (!raw) return "";
    try {
        const url = new URL(raw, window.location.origin);
        if (url.protocol !== "https:" && url.origin !== window.location.origin) return "";
        return fcEscapeHtml(url.href);
    } catch {
        return "";
    }
}

// Build responsive, modern-format variants only for trusted Unsplash image URLs.
// Other approved HTTPS/local image sources keep their original safe URL.
function fcResponsiveImageSource(value, widths = [320, 480, 640, 800], sizes = "(max-width: 700px) 44vw, (max-width: 950px) 45vw, 22vw") {
    const safeSource = fcSafeImageUrl(value);
    const result = { src: safeSource, srcset: "", sizes };
    if (!safeSource) return result;

    try {
        const sourceUrl = new URL(value, window.location.origin);
        if (sourceUrl.hostname !== "images.unsplash.com") return result;

        const variants = widths.map(width => {
            const candidate = new URL(sourceUrl.href);
            candidate.searchParams.set("auto", "format");
            candidate.searchParams.set("q", "72");
            candidate.searchParams.set("w", String(width));
            return fcSafeImageUrl(candidate.href) + " " + width + "w";
        });
        result.src = fcSafeImageUrl(new URL(sourceUrl.href).href);
        const fallback = new URL(sourceUrl.href);
        fallback.searchParams.set("auto", "format");
        fallback.searchParams.set("q", "72");
        fallback.searchParams.set("w", String(widths[1] || widths[0]));
        result.src = fcSafeImageUrl(fallback.href);
        result.srcset = variants.join(", ");
        return result;
    } catch {
        return result;
    }
}

function loadSavedCart() {
    try {
        const saved = JSON.parse(localStorage.getItem("freshcartCart") || "[]");
        if (!Array.isArray(saved)) return [];

        // Keep valid saved cart entries until the complete live catalogue loads.
        return saved
            .filter(item => item && Number.isSafeInteger(Number(item.id)))
            .map(item => {
                const product = products.find(p => p.id === Number(item.id));
                return {
                    ...(product || item),
                    id: Number(item.id),
                    quantity: Math.max(1, Math.floor(Number(item.quantity) || 1))
                };
            });
    } catch {
        return [];
    }
}

let cart = loadSavedCart();
let activeCategory = "All";
let searchTerm = "";
let sortMode = "featured";
let minPrice = "";
let maxPrice = "";
let stockFilter = "all";
let tagFilter = "all";

const fcCategoryGroups = {
    "Fresh Fruits": ["Berries", "Citrus", "Exotic", "Apples", "Tropical"],
    "Vegetables": ["Vegetables"],
    "Healthy Greens": ["Healthy Greens", "Greens"]
};

function fcRefreshCategoryButtons() {
    const container = document.getElementById("fc-categories");
    if (!container) return;

    const categories = [
        "All",
        ...Object.keys(fcCategoryGroups),
        ...products
            .map(product => String(product.category || "").trim())
            .filter(Boolean)
    ];
    const uniqueCategories = [...new Set(categories)];

    if (activeCategory !== "All" && !uniqueCategories.includes(activeCategory)) {
        activeCategory = "All";
    }

    container.textContent = "";

    uniqueCategories.forEach(category => {
        const button = document.createElement("button");
        const active = category === activeCategory;
        button.type = "button";
        button.className = "fc-category" + (active ? " active" : "");
        button.dataset.category = category;
        button.textContent = category;
        button.setAttribute("aria-pressed", String(active));
        container.appendChild(button);
    });
}


// FRESHCART_V41_LIVE_CATALOGUE
function setCatalogueStatus(kind, message, actionLabel) {
    let box = document.getElementById("fc-catalogue-status");
    if (!box) {
        box = document.createElement("div");
        box.id = "fc-catalogue-status";
        box.className = "fc-catalogue-status";
        box.setAttribute("role", "status");
        box.setAttribute("aria-live", "polite");
        if (productGrid && productGrid.parentNode) productGrid.parentNode.insertBefore(box, productGrid);
    }
    box.dataset.state = kind || "info";
    box.textContent = "";
    if (message) {
        const copy = document.createElement("span");
        copy.textContent = message;
        box.appendChild(copy);
    }
    if (actionLabel) {
        const retry = document.createElement("button");
        retry.type = "button";
        retry.textContent = actionLabel;
        retry.addEventListener("click", () => fcV41LoadProducts());
        box.appendChild(retry);
    }
    box.hidden = !message;
}
async function fcV41LoadProducts() {
    setCatalogueStatus("loading", "Loading the latest FreshCart catalogue…");
    try {
        const response = await fetch("/api/products", {
            method: "GET",
            headers: { Accept: "application/json" },
            cache: "no-store"
        });

        const payload = await response.json();

        if (!response.ok ||
            payload.success !== true ||
            !Array.isArray(payload.products) ||
            payload.products.length === 0) {
            throw new Error("Invalid or empty product API response.");
        }

        const liveProducts = payload.products.map(product => ({
            ...product,
            id: Number(product.id),
            price: Number(product.price),
            stock: Number(product.stock)
        }));

        products = liveProducts;
        fcRefreshCategoryButtons();

        cart = cart.map(item => {
            const latest = products.find(
                product => product.id === Number(item.id)
            );

            return latest
                ? { ...latest, quantity: item.quantity }
                : null;
        }).filter(Boolean);

        updateCart();
        displayProducts();
        setCatalogueStatus(products.length ? "success" : "empty",
            products.length ? "" : "No products are available in this demo catalogue right now.");

        if (typeof fcV3UpdateWishlistButtons === "function") {
            fcV3UpdateWishlistButtons();
        }

        console.log(
            "FreshCart V4.1: live catalogue loaded.",
            products.length,
            "products"
        );

    } catch (error) {
        console.error("FreshCart live catalogue error:", error);
        try {
            const fallbackResponse = await fetch("/products.json", {
                method: "GET",
                headers: { Accept: "application/json" },
                cache: "no-store"
            });
            const fallbackProducts = await fallbackResponse.json();
            if (!fallbackResponse.ok || !Array.isArray(fallbackProducts) || !fallbackProducts.length) {
                throw new Error("The bundled product catalogue is unavailable.");
            }
            products = fallbackProducts.filter(product => Number(product.is_active) === 1).map(product => ({
                ...product,
                id: Number(product.id),
                price: Number(product.price),
                stock: Number(product.stock)
            }));
            fcRefreshCategoryButtons();
            cart = cart.map(item => {
                const latest = products.find(product => product.id === Number(item.id));
                return latest ? { ...latest, quantity: item.quantity } : null;
            }).filter(Boolean);
            updateCart();
            displayProducts();
            setCatalogueStatus(products.length ? "warning" : "empty",
                products.length
                    ? "The live catalogue is temporarily unavailable. Showing the saved demo catalogue; stock may be outdated."
                    : "No products are available in the saved demo catalogue.");
        } catch (fallbackError) {
            console.error("FreshCart bundled catalogue error:", fallbackError);

            // Keep the small, bundled starter catalogue visible when both remote
            // sources fail. Previously the page retained these products in memory
            // but never rendered them, leaving a blank product area on mobile.
            if (Array.isArray(products) && products.length > 0) {
                fcRefreshCategoryButtons();
                cart = cart.map(item => {
                    const latest = products.find(product => product.id === Number(item.id));
                    return latest ? { ...latest, quantity: item.quantity } : item;
                });
                updateCart();
                displayProducts();
                setCatalogueStatus("warning",
                    "The live catalogue is temporarily unavailable. Showing the built-in demo preview; stock may be outdated.",
                    "Retry");
                return;
            }

            setCatalogueStatus("error",
                "We couldn’t load the live or saved catalogue. Please retry.",
                "Retry");
        }
    }
}
// END FRESHCART_V41_LIVE_CATALOGUE


function installV2Styles() {
    if ($("#freshcart-v2-styles")) return;

    const style = document.createElement("style");
    style.id = "freshcart-v2-styles";
    style.textContent = `
        .fc-toolbar {
            margin: 24px 0;
            display: grid;
            gap: 15px;
        }
        .fc-toolbar-top {
            display: flex;
            gap: 12px;
            flex-wrap: wrap;
        }
        .fc-search {
            flex: 1 1 220px;
            min-width: 0;
            padding: 14px 17px;
            border: 1px solid #deded5;
            border-radius: 12px;
            background: #fff;
            color: #222;
            font: inherit;
            outline: none;
        }
        .fc-search:focus {
            border-color: #477b52;
            box-shadow: 0 0 0 3px rgba(71,123,82,.12);
        }
        .fc-sort {
            min-width: 175px;
            padding: 12px;
            border: 1px solid #deded5;
            border-radius: 12px;
            background: #fff;
            color: #222;
            font: inherit;
        }
        .fc-categories {
            display: flex;
            gap: 9px;
            flex-wrap: wrap;
        }
        .fc-filter-row { display:flex; align-items:end; gap:10px; flex-wrap:wrap; }
        .fc-filter-field { display:grid; gap:5px; min-width:130px; color:#536052; font-size:12px; font-weight:600; }
        .fc-filter-field input, .fc-filter-field select { width:100%; min-height:42px; padding:9px 11px; border:1px solid #deded5; border-radius:10px; background:#fff; color:#222; font:inherit; font-size:14px; }
        .fc-price-fields { display:flex; gap:7px; }
        .fc-price-fields input { min-width:95px; }
        .fc-clear-filters { min-height:42px; padding:9px 14px; border:1px solid #dce3d8; border-radius:10px; background:#f6f8f4; color:#315e3b; font:inherit; cursor:pointer; }
        .fc-clear-filters:hover { background:#eaf0e7; }
        .fc-category {
            border: 1px solid #dce3d8;
            background: #fff;
            color: #365b3c;
            border-radius: 30px;
            padding: 9px 16px;
            cursor: pointer;
            font: inherit;
            transition: .2s;
        }
        .fc-category.active,
        .fc-category:hover {
            background: #315e3b;
            border-color: #315e3b;
            color: white;
        }
        .fc-result-count {
            color: #777;
            font-size: 13px;
        }
        .fc-no-results {
            grid-column: 1 / -1;
            text-align: center;
            padding: 45px 15px;
            color: #777;
        }
        .fc-toast {
            position: fixed;
            bottom: 25px;
            left: 50%;
            transform: translate(-50%, 20px);
            background: #244c31;
            color: white;
            padding: 13px 22px;
            border-radius: 30px;
            opacity: 0;
            pointer-events: none;
            transition: .25s;
            z-index: 99999;
            box-shadow: 0 8px 25px rgba(0,0,0,.18);
            font-size: 14px;
        }
        .fc-toast.visible {
            opacity: 1;
            transform: translate(-50%, 0);
        }
        @media(max-width:600px) {
            .fc-toolbar-top { flex-direction: column; }
            .fc-sort { width: 100%; }
            .fc-category { padding: 8px 13px; font-size: 13px; }
            .fc-filter-row { display:grid; grid-template-columns:1fr 1fr; }
            .fc-filter-field { min-width:0; }
            .fc-price-field { grid-column:1 / -1; }
            .fc-clear-filters { width:100%; }
        }
    `;
    document.head.appendChild(style);
}

function fcSyncSearchClear() {
    const input = $("#fc-search");
    const clear = $("#fc-search-clear");
    if (clear) clear.hidden = !input || !input.value;
}
let fcSearchSuggestionIndex = -1;
function fcCloseSearchSuggestions() {
    const panel = $("#fc-search-suggestions"), input = $("#fc-search");
    if (panel) {
        panel.hidden = true;
        panel.querySelectorAll("[data-suggestion-index]").forEach(option => {
            option.classList.remove("is-active");
            option.setAttribute("aria-selected", "false");
        });
    }
    if (input) {
        input.setAttribute("aria-expanded", "false");
        input.removeAttribute("aria-activedescendant");
    }
    fcSearchSuggestionIndex = -1;
}
function fcGetSearchSuggestions(query) {
    const clean = String(query || "").trim();
    if (!clean) {
        return [...products].sort((a, b) => {
            const rank = value => ({ BESTSELLER: 0, POPULAR: 1, "FRESH PICK": 2 }[String(value.tag || "").toUpperCase()] ?? 3);
            return rank(a) - rank(b) || String(a.name).localeCompare(String(b.name));
        }).slice(0, 5);
    }
    return window.FreshCartProductFilters.filterProducts(products, { searchTerm: clean }).slice(0, 6);
}
function fcRenderSearchSuggestions(query) {
    const panel = $("#fc-search-suggestions"), input = $("#fc-search");
    if (!panel || !input) return;
    const matches = fcGetSearchSuggestions(query);
    input.removeAttribute("aria-activedescendant");
    panel.textContent = "";
    const heading = document.createElement("div");
    heading.className = "fc-suggestion-heading";
    heading.textContent = String(query || "").trim() ? "MATCHING PRODUCTS" : "POPULAR PICKS";
    panel.appendChild(heading);
    if (!matches.length) {
        const empty = document.createElement("p");
        empty.className = "fc-suggestion-empty";
        empty.textContent = "No close matches yet. Try a product name or category.";
        panel.appendChild(empty);
    } else {
        matches.forEach((product, index) => {
            const option = document.createElement("button");
            option.type = "button";
            option.className = "fc-search-suggestion";
            option.setAttribute("role", "option");
            option.setAttribute("aria-selected", "false");
            option.dataset.suggestionIndex = String(index);
            option.id = "fc-search-option-" + index;
            option.dataset.productId = String(product.id);
            const copy = document.createElement("span");
            copy.className = "fc-suggestion-copy";
            const name = document.createElement("strong");
            name.textContent = String(product.name || "Product");
            const meta = document.createElement("small");
            meta.textContent = [product.category, product.unit].filter(Boolean).join(" · ");
            copy.append(name, meta);
            const price = document.createElement("span");
            price.className = "fc-suggestion-price";
            price.textContent = formatPrice(Number(product.price) || 0);
            option.append(copy, price);
            panel.appendChild(option);
        });
    }
    panel.hidden = false;
    input.setAttribute("aria-expanded", "true");
    fcSearchSuggestionIndex = -1;
}
function fcSetSearchSuggestionActive(nextIndex) {
    const panel = $("#fc-search-suggestions");
    if (!panel) return;
    const options = [...panel.querySelectorAll("[data-suggestion-index]")];
    if (!options.length) return;
    fcSearchSuggestionIndex = (nextIndex + options.length) % options.length;
    options.forEach((option, index) => {
        const active = index === fcSearchSuggestionIndex;
        option.classList.toggle("is-active", active);
        option.setAttribute("aria-selected", String(active));
    });
    options[fcSearchSuggestionIndex].scrollIntoView({ block: "nearest" });
}
function fcChooseSearchSuggestion(productId) {
    const product = products.find(item => Number(item.id) === Number(productId));
    if (!product) return;
    const input = $("#fc-search");
    input.value = String(product.name || "");
    searchTerm = input.value.trim().toLowerCase();
    document.body.classList.toggle("fc-product-search-active", Boolean(searchTerm));
    fcSyncSearchClear();
    fcCloseSearchSuggestions();
    displayProducts();
}
function fcSetFilterPanelOpen(open) {
    const panel = $("#fc-filter-panel"), toggle = $("#fc-filter-toggle"), backdrop = $("#fc-filter-backdrop");
    if (!panel || !toggle) return;
    const isMobile = window.matchMedia("(max-width: 600px)").matches;
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    document.body.classList.toggle("fc-filters-open", Boolean(open && isMobile));
    if (backdrop) backdrop.hidden = !open || !isMobile;
    if (isMobile && open) {
        panel.setAttribute("role", "dialog");
        panel.setAttribute("aria-modal", "true");
        const first = panel.querySelector("select, input, button");
        if (first) first.focus();
    } else {
        panel.setAttribute("role", "region");
        panel.removeAttribute("aria-modal");
        if (!open && isMobile) toggle.focus();
    }
}
function fcRenderActiveFilterChips() {
    const container = $("#fc-active-filters");
    if (!container) return;
    container.textContent = "";
    const active = [];
    if (searchTerm) active.push({ key: "search", label: "Search: " + $("#fc-search").value.trim() });
    if (activeCategory !== "All") active.push({ key: "category", label: activeCategory });
    if (minPrice !== "" || maxPrice !== "") active.push({
        key: "price", label: "Price: " + (minPrice !== "" ? "₹" + minPrice : "₹0") + " – " + (maxPrice !== "" ? "₹" + maxPrice : "Any")
    });
    if (stockFilter !== "all") active.push({ key: "stock", label: stockFilter === "in" ? "In stock" : "Out of stock" });
    if (tagFilter !== "all") active.push({ key: "tag", label: String(tagFilter).replace(/\b\w/g, letter => letter.toUpperCase()) });
    if (sortMode !== "featured") active.push({ key: "sort", label: "Sort: " + ({
        low: "Price low to high", high: "Price high to low", name: "Name A–Z", "name-desc": "Name Z–A"
    }[sortMode] || sortMode) });
    container.hidden = active.length === 0;
    if (!active.length) return;
    const label = document.createElement("span");
    label.className = "fc-active-label";
    label.textContent = "APPLIED";
    container.appendChild(label);
    active.forEach(item => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "fc-active-chip";
        chip.dataset.clearFilter = item.key;
        chip.setAttribute("aria-label", "Remove " + item.label + " filter");
        const text = document.createElement("span");
        text.textContent = item.label;
        const close = document.createElement("span");
        close.setAttribute("aria-hidden", "true");
        close.textContent = "×";
        chip.append(text, close);
        container.appendChild(chip);
    });
    const clear = document.createElement("button");
    clear.type = "button";
    clear.className = "fc-active-clear";
    clear.textContent = "Clear all";
    clear.addEventListener("click", resetProductFilters);
    container.appendChild(clear);
}
function fcClearSingleFilter(key) {
    if (key === "search") {
        searchTerm = ""; $("#fc-search").value = "";
        document.body.classList.remove("fc-product-search-active"); fcSyncSearchClear();
    } else if (key === "category") {
        activeCategory = "All"; fcRefreshCategoryButtons();
    } else if (key === "price") {
        minPrice = ""; maxPrice = ""; $("#fc-min-price").value = ""; $("#fc-max-price").value = "";
    } else if (key === "stock") {
        stockFilter = "all"; $("#fc-stock-filter").value = "all";
    } else if (key === "tag") {
        tagFilter = "all"; $("#fc-tag-filter").value = "all";
    } else if (key === "sort") {
        sortMode = "featured"; $("#fc-sort").value = "featured";
    }
    if (key === "category") document.querySelectorAll("#fc-categories .fc-category").forEach(item => {
        const active = item.dataset.category === "All";
        item.classList.toggle("active", active); item.setAttribute("aria-pressed", String(active));
    });
    displayProducts();
}
function fcApplyPricePreset(preset) {
    const ranges = { under100: ["", "100"], "100to250": ["100", "250"], "250to500": ["250", "500"], over500: ["500", ""] };
    const range = ranges[preset];
    if (!range) return;
    minPrice = range[0]; maxPrice = range[1];
    $("#fc-min-price").value = minPrice; $("#fc-max-price").value = maxPrice;
    fcValidatePriceRange(); displayProducts();
}
function fcValidatePriceRange() {
    const min = $("#fc-min-price"), max = $("#fc-max-price"), error = $("#fc-price-error");
    const invalid = minPrice !== "" && maxPrice !== "" && Number(minPrice) > Number(maxPrice);
    [min, max].forEach(input => input && input.setAttribute("aria-invalid", String(invalid)));
    if (error) {
        error.hidden = !invalid;
        error.textContent = invalid ? "Minimum price must not exceed maximum price." : "";
    }
    return !invalid;
}
function installToolbar() {
    if ($("#freshcart-toolbar")) return;
    const toolbar = document.createElement("section");
    toolbar.id = "freshcart-toolbar"; toolbar.className = "fc-toolbar";
    toolbar.setAttribute("aria-label", "Product discovery and filters");
    toolbar.innerHTML =
        '<div class="fc-toolbar-top"><div class="fc-search-block">' +
            '<label class="fc-search-shell" for="fc-search"><span class="fc-search-icon" aria-hidden="true">⌕</span>' +
            '<input class="fc-search" id="fc-search" type="search" placeholder="Search products, categories and more…" aria-label="Search products, categories or tags" autocomplete="off" enterkeyhint="search" role="combobox" aria-autocomplete="list" aria-controls="fc-search-suggestions" aria-expanded="false">' +
            '<button class="fc-search-clear" id="fc-search-clear" type="button" aria-label="Clear search" hidden>×</button><span class="fc-search-hint" aria-hidden="true">SEARCH</span></label>' +
            '<div class="fc-search-suggestions" id="fc-search-suggestions" role="listbox" aria-label="Product search suggestions" hidden></div>' +
            '<p class="fc-search-caption">Instant results · Explore by product, category or collection.</p></div>' +
            '<span class="fc-catalogue-mark"><span aria-hidden="true">✦</span> FRESH PICKS, EVERY DAY</span></div>' +
        '<div class="fc-toolbar-actions"><div class="fc-category-block"><span class="fc-toolbar-label">Browse categories</span>' +
            '<div class="fc-categories" id="fc-categories" role="group" aria-label="Filter products by category"></div></div>' +
            '<button type="button" class="fc-filter-toggle" id="fc-filter-toggle" aria-expanded="false" aria-controls="fc-filter-panel">' +
            '<span class="fc-filter-icon" aria-hidden="true">☷</span><span>Filters & sort</span><span class="fc-filter-count" id="fc-filter-count" hidden>0</span><span class="fc-filter-chevron" aria-hidden="true">⌄</span></button></div>' +
        '<div class="fc-active-filters" id="fc-active-filters" aria-label="Applied filters" hidden></div>' +
        '<button type="button" class="fc-filter-backdrop" id="fc-filter-backdrop" aria-label="Close filters" hidden></button>' +
        '<section class="fc-filter-panel" id="fc-filter-panel" aria-labelledby="fc-filter-title" role="region" hidden>' +
            '<div class="fc-filter-panel-head"><div><span class="fc-filter-kicker">PERSONALISE YOUR PICKS</span><h3 id="fc-filter-title">Refine your results</h3><p>Fine-tune the catalogue to find exactly what you need.</p></div>' +
            '<div class="fc-filter-head-actions"><button type="button" class="fc-clear-filters" id="fc-clear-filters">↺ <span>Clear all</span></button><button type="button" class="fc-filter-close" id="fc-filter-close" aria-label="Close filters">×</button></div></div>' +
            '<div class="fc-filter-row" role="group" aria-label="Product filters and sorting">' +
            '<label class="fc-filter-field" for="fc-sort"><span class="fc-filter-label">Sort by</span><select class="fc-sort" id="fc-sort">' +
            '<option value="featured">Recommended</option><option value="low">Price: Low to High</option><option value="high">Price: High to Low</option><option value="name">Name: A to Z</option><option value="name-desc">Name: Z to A</option></select></label>' +
            '<div class="fc-filter-field fc-price-field"><span class="fc-filter-label">Price range <small>(₹)</small></span><div class="fc-price-fields">' +
            '<label class="fc-price-input"><span class="sr-only">Minimum price</span><span aria-hidden="true">₹</span><input id="fc-min-price" type="number" min="0" step="1" inputmode="numeric" placeholder="Min" aria-label="Minimum price"></label>' +
            '<span class="fc-price-separator" aria-hidden="true">—</span><label class="fc-price-input"><span class="sr-only">Maximum price</span><span aria-hidden="true">₹</span><input id="fc-max-price" type="number" min="0" step="1" inputmode="numeric" placeholder="Max" aria-label="Maximum price"></label></div>' +
            '<div class="fc-price-presets" role="group" aria-label="Quick price ranges"><button type="button" data-price-preset="under100">Under ₹100</button><button type="button" data-price-preset="100to250">₹100–250</button><button type="button" data-price-preset="250to500">₹250–500</button><button type="button" data-price-preset="over500">₹500+</button></div>' +
            '<p class="fc-price-error" id="fc-price-error" role="alert" hidden></p></div>' +
            '<label class="fc-filter-field" for="fc-stock-filter"><span class="fc-filter-label">Availability</span><select id="fc-stock-filter"><option value="all">All products</option><option value="in">In stock</option><option value="out">Out of stock</option></select></label>' +
            '<label class="fc-filter-field" for="fc-tag-filter"><span class="fc-filter-label">Collection</span><select id="fc-tag-filter"><option value="all">All collections</option></select></label></div>' +
            '<div class="fc-filter-panel-foot"><span>Filters update your results instantly</span><button type="button" class="fc-filter-done" id="fc-filter-done">Show results <span id="fc-filter-result-count">→</span></button></div></section>' +
        '<div class="fc-results-bar"><div class="fc-results-title"><span class="fc-results-dot"></span><strong>Explore the catalogue</strong></div><div class="fc-result-count" id="fc-result-count" aria-live="polite"></div></div>';
    productGrid.parentNode.insertBefore(toolbar, productGrid);
    fcRefreshCategoryButtons();
    const searchInput = $("#fc-search");
    searchInput.addEventListener("input", event => {
        searchTerm = event.target.value.trim().toLowerCase();
        document.body.classList.toggle("fc-product-search-active", Boolean(searchTerm));
        fcSyncSearchClear(); fcRenderSearchSuggestions(event.target.value); displayProducts();
    });
    searchInput.addEventListener("focus", () => fcRenderSearchSuggestions(searchInput.value));
    searchInput.addEventListener("keydown", event => {
        if (event.key === "ArrowDown") {
            event.preventDefault();
            if ($("#fc-search-suggestions").hidden) fcRenderSearchSuggestions(searchInput.value);
            fcSetSearchSuggestionActive(fcSearchSuggestionIndex + 1);
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            if ($("#fc-search-suggestions").hidden) fcRenderSearchSuggestions(searchInput.value);
            fcSetSearchSuggestionActive(fcSearchSuggestionIndex < 0 ? 0 : fcSearchSuggestionIndex - 1);
        } else if (event.key === "Enter") {
            const active = $("#fc-search-suggestions:not([hidden]) [data-suggestion-index].is-active");
            if (active) { event.preventDefault(); fcChooseSearchSuggestion(active.dataset.productId); }
            else fcCloseSearchSuggestions();
        } else if (event.key === "Escape") fcCloseSearchSuggestions();
    });
    $("#fc-search-suggestions").addEventListener("mousedown", event => event.preventDefault());
    $("#fc-search-suggestions").addEventListener("click", event => {
        const option = event.target.closest("[data-product-id]");
        if (option) fcChooseSearchSuggestion(option.dataset.productId);
    });
    document.addEventListener("click", event => {
        if (!event.target.closest(".fc-search-block")) fcCloseSearchSuggestions();
        const chip = event.target.closest("#fc-active-filters [data-clear-filter]");
        if (chip) fcClearSingleFilter(chip.dataset.clearFilter);
    });
    $("#fc-search-clear").addEventListener("click", () => {
        searchInput.value = ""; searchTerm = "";
        document.body.classList.remove("fc-product-search-active");
        fcSyncSearchClear(); fcCloseSearchSuggestions(); displayProducts(); searchInput.focus();
    });
    $("#fc-sort").addEventListener("change", event => { sortMode = event.target.value; displayProducts(); });
    $("#fc-min-price").addEventListener("input", event => { minPrice = event.target.value; fcValidatePriceRange(); displayProducts(); });
    $("#fc-max-price").addEventListener("input", event => { maxPrice = event.target.value; fcValidatePriceRange(); displayProducts(); });
    $("#fc-filter-panel").addEventListener("click", event => {
        const preset = event.target.closest("[data-price-preset]");
        if (preset) fcApplyPricePreset(preset.dataset.pricePreset);
    });
    $("#fc-stock-filter").addEventListener("change", event => { stockFilter = event.target.value; displayProducts(); });
    $("#fc-tag-filter").addEventListener("change", event => { tagFilter = event.target.value; displayProducts(); });
    $("#fc-filter-toggle").addEventListener("click", () => fcSetFilterPanelOpen($("#fc-filter-toggle").getAttribute("aria-expanded") !== "true"));
    $("#fc-filter-close").addEventListener("click", () => fcSetFilterPanelOpen(false));
    $("#fc-filter-done").addEventListener("click", () => fcSetFilterPanelOpen(false));
    $("#fc-filter-backdrop").addEventListener("click", () => fcSetFilterPanelOpen(false));
    document.addEventListener("keydown", event => {
        if (event.key === "Escape" && !$("#fc-filter-panel").hidden) {
            fcSetFilterPanelOpen(false);
            return;
        }
        if (event.key === "Tab" && document.body.classList.contains("fc-filters-open")) {
            const focusable = [...$("#fc-filter-panel").querySelectorAll("button:not([disabled]), select:not([disabled]), input:not([disabled])")];
            if (!focusable.length) return;
            const first = focusable[0], last = focusable[focusable.length - 1];
            if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
            else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
        }
    });
    $("#fc-clear-filters").addEventListener("click", resetProductFilters);
    $("#fc-categories").addEventListener("click", event => {
        const button = event.target.closest("[data-category]");
        if (!button) return;
        activeCategory = button.dataset.category;
        document.querySelectorAll("#fc-categories .fc-category").forEach(item => {
            const active = item === button;
            item.classList.toggle("active", active); item.setAttribute("aria-pressed", String(active));
        });
        displayProducts();
    });
}
function fcUpdateFilterToggle() {
    const count = Number(activeCategory !== "All") + Number(Boolean(minPrice !== "" || maxPrice !== "")) +
        Number(stockFilter !== "all") + Number(tagFilter !== "all") + Number(sortMode !== "featured");
    const badge = $("#fc-filter-count");
    if (badge) { badge.textContent = String(count); badge.hidden = count === 0; }
}
function resetProductFilters() {
    activeCategory = "All"; searchTerm = ""; document.body.classList.remove("fc-product-search-active"); sortMode = "featured";
    minPrice = ""; maxPrice = ""; stockFilter = "all"; tagFilter = "all";
    if ($("#fc-search")) $("#fc-search").value = "";
    fcSyncSearchClear();
    if ($("#fc-sort")) $("#fc-sort").value = "featured";
    if ($("#fc-min-price")) $("#fc-min-price").value = "";
    if ($("#fc-max-price")) $("#fc-max-price").value = "";
    if ($("#fc-stock-filter")) $("#fc-stock-filter").value = "all";
    if ($("#fc-tag-filter")) $("#fc-tag-filter").value = "all";
    fcValidatePriceRange(); fcCloseSearchSuggestions(); fcUpdateFilterToggle();
    document.querySelectorAll("#fc-categories .fc-category").forEach(button => {
        const active = button.dataset.category === "All";
        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
    });
    displayProducts();
}

function refreshProductTagOptions() {
    const select = $("#fc-tag-filter");
    if (!select) return;
    const tags = [...new Set(products.map(product => String(product.tag || "").trim()).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b));
    if (tagFilter !== "all" && !tags.includes(tagFilter)) tagFilter = "all";
    const prettyTag = tag => ({
        BESTSELLER: "Best seller",
        EVERYDAY: "Everyday",
        "FRESH PICK": "Fresh pick",
        POPULAR: "Popular",
        SEASONAL: "Seasonal"
    })[tag.toUpperCase()] || tag.replace(/\b\w/g, letter => letter.toUpperCase());
    select.innerHTML = '<option value="all">All tags</option>' + tags.map(tag =>
        '<option value="' + tag.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;") +
        '">' + prettyTag(tag).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;") + '</option>'
    ).join("");
    select.value = tagFilter;
}

let toastTimeout;

function showToast(message) {
    let toast = $("#fc-toast");

    if (!toast) {
        toast = document.createElement("div");
        toast.id = "fc-toast";
        toast.className = "fc-toast";
        toast.setAttribute("role", "status");
        toast.setAttribute("aria-live", "polite");
        document.body.appendChild(toast);
    }

    toast.textContent = message;
    toast.classList.add("visible");

    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => toast.classList.remove("visible"), 1800);
}

function displayProducts() {
    refreshProductTagOptions();
    const filtered = window.FreshCartProductFilters.filterProducts(products, {
        activeCategory, searchTerm, sortMode, minPrice, maxPrice, stockFilter, tagFilter
    });
    $("#fc-result-count").textContent = "Showing " + filtered.length + " of " + products.length + " products";
    fcUpdateFilterToggle(); fcRenderActiveFilterChips();
    if ($("#fc-filter-result-count")) $("#fc-filter-result-count").textContent = filtered.length + " products";
    if (!filtered.length) {
        if (!products.length) {
            productGrid.innerHTML = '<div class="fc-no-results"><h3>No products available right now</h3><p>Please check back or retry the catalogue.</p></div>';
            return;
        }
        productGrid.innerHTML = '<div class="fc-no-results"><h3>No products found in this selection</h3>' +
            '<p>Try adjusting your search or filters.</p><button class="fc-category" id="fc-reset-search" type="button">Clear all filters</button></div>';
        return;
    }
    productGrid.innerHTML = filtered.map(product => {
        const id = Number(product.id);
        const name = fcEscapeHtml(product.name);
        const category = fcEscapeHtml(product.category);
        const unit = fcEscapeHtml(product.unit);
        const tag = fcEscapeHtml(product.tag || "FRESH PICK");
        const responsiveImage = fcResponsiveImageSource(
            product.image,
            [320, 480, 640, 800],
            "(max-width: 700px) 44vw, (max-width: 950px) 45vw, 22vw"
        );
        const image = responsiveImage.src;
        const responsiveImageAttributes = responsiveImage.srcset
            ? ' srcset="' + responsiveImage.srcset + '" sizes="' + fcEscapeHtml(responsiveImage.sizes) + '"'
            : "";
        const stock = Number(product.stock == null ? 100 : product.stock);
        const stockColor = stock <= 0 ? "#b42318" : stock <= 5 ? "#b54708" : "#26734d";
        const stockLabel = stock <= 0 ? "Out of stock" : stock <= 5 ? "Only " + stock + " left" : "In stock";
        return '<article class="product-card" data-product-detail="' + id + '">' +
            '<div class="product-image"><img src="' + image + '"' + responsiveImageAttributes + ' alt="' + name + '" loading="lazy" decoding="async" width="500" height="500">' +
            '<span class="product-tag">' + tag + '</span><button class="fc-wishlist-heart" type="button" data-wishlist-id="' + id + '" aria-label="Save ' + name + ' to wishlist" aria-pressed="false">♡</button></div>' +
            '<div class="product-info"><h3>' + name + '</h3><p>' + category + ' · ' + unit + '</p>' +
            '<div class="product-bottom"><span class="product-price">' + formatPrice(product.price) + '</span>' +
            '<span class="fc-stock-badge" style="display:inline-block;font-size:11px;font-weight:600;margin-top:6px;color:' + stockColor + '">' +
            stockLabel + '</span><button class="add-button" data-product-id="' + id + '" ' +
            (stock <= 0 ? "disabled" : "") + '>' + (stock <= 0 ? "Out of stock" : "+ Add") +
            '</button></div></div></article>';
    }).join("");
}

function addToCart(id) {    const product = products.find(p => p.id === id);    if (!product) return;    const stock = Number(product.stock);    if (!Number.isSafeInteger(stock) || stock <= 0) {        showToast(product.name + ' is currently out of stock');        return;    }    const existing = cart.find(item => item.id === id);    if (existing) {        if (existing.quantity >= stock) {            showToast('Only ' + stock + ' available for ' + product.name);            return;        }        existing.quantity++;    } else {        cart.push({...product, quantity: 1});    }    updateCart();    showToast(product.name + ' added to your bag');}function changeQuantity(id, amount) {    const item = cart.find(p => p.id === id);    if (!item) return;    if (amount > 0) {        const product = products.find(p => p.id === id);        if (!product) return;        const stock = Number(product.stock);        if (!Number.isSafeInteger(stock) || item.quantity >= stock) {            showToast('Only ' + stock + ' available for ' + product.name);            return;        }    }    item.quantity += amount;    if (item.quantity <= 0) {        cart = cart.filter(p => p.id !== id);    }    updateCart();}
function updateCart() {
    const count = cart.reduce((sum,item) => sum + item.quantity, 0);
    const total = cart.reduce((sum,item) => sum + item.price * item.quantity, 0);

    cartCount.textContent = count;
    cartTotal.textContent = formatPrice(total);

    try {
        localStorage.setItem("freshcartCart", JSON.stringify(cart));
    } catch (error) {
        console.warn("FreshCart could not persist the cart in this browser.", error);
        showToast("Your cart is available for this visit, but could not be saved on this device.");
    }

    if (!cart.length) {
        cartItems.innerHTML = '<div class="empty-cart"><h3>Your bag is empty</h3><p>Choose something fresh from the catalogue to get started.</p><button type="button" class="fc-empty-cart-shop">Explore products</button></div>';
        return;
    }

    cartItems.innerHTML = cart.map(item => {
        const id = Number(item.id);
        const name = fcEscapeHtml(item.name);
        const unit = fcEscapeHtml(item.unit);
        const image = fcSafeImageUrl(item.image);
        const quantity = Math.max(1, Math.floor(Number(item.quantity) || 1));
        const price = Number(item.price) || 0;
        return `
            <div class="cart-item">
                <img src="${image}" alt="${name}" width="65" height="65" loading="lazy" decoding="async">
                <div class="cart-item-info">
                    <strong>${name}</strong>
                    <small>${formatPrice(price)} · ${unit}</small>
                    <div class="quantity-controls">
                        <button data-action="minus" data-id="${id}" aria-label="Decrease quantity">−</button>
                        <span>${quantity}</span>
                        <button data-action="plus" data-id="${id}" aria-label="Increase quantity">+</button>
                    </div>
                </div>
                <strong>${formatPrice(price * quantity)}</strong>
            </div>
        `;
    }).join("");
}

productGrid.addEventListener("click", event => {
    if (event.target.closest("#fc-reset-search")) {
        resetProductFilters();
        return;
    }

    const button = event.target.closest("[data-product-id]");
    if (!button) return;

    addToCart(Number(button.dataset.productId));
});

function closeCartDrawer(restoreFocus = true) {
    cartOverlay.classList.remove("active");
    document.body.classList.remove("fc-cart-open");
    cartOverlay.setAttribute("aria-hidden", "true");
    cartButton.setAttribute("aria-expanded", "false");
    if (restoreFocus) cartButton.focus();
}

cartButton.addEventListener("click", () => {
    cartOverlay.classList.add("active");
    document.body.classList.add("fc-cart-open");
    cartOverlay.setAttribute("aria-hidden", "false");
    cartButton.setAttribute("aria-expanded", "true");
    closeCart.focus();
});

closeCart.addEventListener("click", () => closeCartDrawer());

cartOverlay.addEventListener("click", event => {
    if (event.target === cartOverlay) closeCartDrawer();
});

cartOverlay.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        event.preventDefault();
        closeCartDrawer();
        return;
    }
    if (event.key !== "Tab") return;
    const focusable = [...cartOverlay.querySelectorAll(
        'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )].filter(element => element.getClientRects().length);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
    }
});

cartItems.addEventListener("click", event => {
    if (event.target.closest(".fc-empty-cart-shop")) {
        closeCartDrawer(false);
        const productsSection = document.querySelector("#products");
        const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
        productsSection?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
        productsSection?.focus({ preventScroll: true });
        return;
    }
    const button = event.target.closest("[data-action]");
    if (!button) return;

    const id = Number(button.dataset.id);
    const amount = button.dataset.action === "plus" ? 1 : -1;

    changeQuantity(id, amount);
});

checkoutButton.addEventListener("click", () => {
    if (!cart.length) {
        alert("Your shopping bag is empty!");
        return;
    }

    sessionStorage.setItem(
        "freshcartCheckoutCart",
        JSON.stringify(cart)
    );

    window.location.href = "checkout.html";
});


document.querySelector(".category-grid")?.addEventListener("click", event => {
    const card = event.target.closest("[data-category-collection]");
    if (!card) return;

    event.preventDefault();
    activeCategory = card.dataset.categoryCollection;
    searchTerm = "";
    document.body.classList.remove("fc-product-search-active");

    const searchInput = $("#fc-search");
    if (searchInput) searchInput.value = "";

    document.querySelectorAll(".fc-category").forEach(button => {
        button.classList.toggle("active", button.dataset.category === activeCategory);
    });

    displayProducts();
    $("#product-grid")?.scrollIntoView({ behavior: "smooth", block: "start" });
});

installV2Styles();
installToolbar();
// The live catalogue loader renders once the API responds. If it fails, its
// bundled fallback path renders the starter products instead of rendering
// those products here and immediately replacing them with the live catalogue.
updateCart();

console.log("FreshCart V2 initialized successfully.");

// CE_HEADER_SEARCH_FIX
const headerSearchButton = document.querySelector(".search-button");

if (headerSearchButton) {
    headerSearchButton.addEventListener("click", () => {
        const searchInput = document.querySelector("#fc-search");

        if (!searchInput) {
            console.error("FreshCart search field was not found.");
            return;
        }

        searchInput.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });

        searchInput.focus();
        searchInput.classList.add("fc-search-highlight");
    });
}

// FRESHCART_V3_PRODUCT_EXPERIENCE

const fcV3Descriptions = {
    1: "Sweet, juicy strawberries selected for a fresh fruit experience.",
    2: "Bright and refreshing oranges, perfect for everyday enjoyment.",
    3: "Creamy avocados with a smooth texture and rich flavour.",
    4: "Crisp green apples with a refreshing bite.",
    5: "Delicious tropical mangoes, a seasonal fruit favourite.",
    6: "Fresh red grapes, naturally sweet and easy to enjoy.",
    7: "Everyday bananas, a convenient fruit for any time.",
    8: "Fresh pineapple with a vibrant tropical flavour."
};

function fcV3LoadWishlist() {
    try {
        const data = JSON.parse(localStorage.getItem("freshcartWishlist") || "[]");
        return Array.isArray(data)
            ? data.filter(id => products.some(p => p.id === Number(id))).map(Number)
            : [];
    } catch {
        return [];
    }
}

let fcV3Wishlist = fcV3LoadWishlist();
let fcV3DetailQuantity = 1;

function fcV3SaveWishlist() {
    localStorage.setItem("freshcartWishlist", JSON.stringify(fcV3Wishlist));
    fcV3UpdateWishlistButtons();
    fcV3UpdateWishlistCount();
}

function fcV3UpdateWishlistButtons() {
    document.querySelectorAll("[data-wishlist-id]").forEach(button => {
        const id = Number(button.dataset.wishlistId);
        const active = fcV3Wishlist.includes(id);

        const product = products.find(item => item.id === id);
        button.textContent = active ? "♥" : "♡";
        button.classList.toggle("active", active);
        button.setAttribute("aria-label", (active ? "Remove " : "Save ") + (product ? product.name : "product") + (active ? " from" : " to") + " wishlist");
        button.setAttribute("aria-pressed", String(active));
    });
}

function fcV3UpdateWishlistCount() {
    const button = document.querySelector("#fc-wishlist-open");
    if (button) {
        button.textContent = `♥ Wishlist (${fcV3Wishlist.length})`;
    }
}

function fcV3ToggleWishlist(id) {
    if (fcV3Wishlist.includes(id)) {
        fcV3Wishlist = fcV3Wishlist.filter(item => item !== id);
        showToast("Removed from wishlist");
    } else {
        fcV3Wishlist.push(id);
        showToast("Added to wishlist ♥");
    }

    fcV3SaveWishlist();

    if (document.querySelector("#fc-wishlist-modal.active")) {
        fcV3RenderWishlist();
    }
}

function fcV3InstallStyles() {
    if (document.querySelector("#fc-v3-styles")) return;

    const style = document.createElement("style");
    style.id = "fc-v3-styles";

    style.textContent = `
        .product-card {
            cursor: pointer;
            position: relative;
            transition: transform .25s, box-shadow .25s;
        }

        .product-card:hover {
            transform: translateY(-4px);
            box-shadow: 0 12px 30px rgba(0,0,0,.09);
        }

        .fc-wishlist-heart {
            position: absolute;
            top: 12px;
            right: 12px;
            z-index: 5;
            width: 39px;
            height: 39px;
            border: 0;
            border-radius: 50%;
            background: white;
            color: #355e3c;
            font-size: 23px;
            cursor: pointer;
            box-shadow: 0 3px 12px rgba(0,0,0,.12);
        }

        .fc-wishlist-heart.active {
            color: #d94b57;
        }

        .fc-v3-overlay {
            position: fixed;
            inset: 0;
            z-index: 100000;
            background: rgba(15,25,17,.65);
            display: none;
            align-items: center;
            justify-content: center;
            padding: 18px;
            backdrop-filter: blur(5px);
        }

        .fc-v3-overlay.active {
            display: flex;
            animation: fcV3Fade .2s ease;
        }

        .fc-v3-modal {
            position: relative;
            width: min(760px, 100%);
            max-height: 90vh;
            overflow-y: auto;
            background: #fff;
            color: #243b29;
            border-radius: 22px;
            padding: 26px;
            box-shadow: 0 25px 80px rgba(0,0,0,.25);
            animation: fcV3Enter .25s ease;
        }

        .fc-v3-close {
            position: absolute;
            top: 13px;
            right: 15px;
            width: 38px;
            height: 38px;
            border: 0;
            border-radius: 50%;
            background: #f0f2ed;
            color: #263d2b;
            font-size: 23px;
            cursor: pointer;
            z-index: 2;
        }

        .fc-v3-product-layout {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 27px;
            align-items: center;
        }

        .fc-v3-product-image {
            width: 100%;
            aspect-ratio: 1;
            object-fit: cover;
            border-radius: 17px;
            background: #f2f3ed;
        }

        .fc-v3-category {
            color: #638168;
            font-size: 13px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 1px;
        }

        .fc-v3-description {
            color: #727970;
            line-height: 1.7;
        }

        .fc-v3-price {
            font-size: 27px;
            font-weight: 800;
            margin: 16px 0;
            color: #315e3b;
        }

        .fc-v3-demo-label {
            display: inline-block;
            background: #edf4eb;
            color: #426a48;
            border-radius: 20px;
            padding: 7px 12px;
            font-size: 12px;
        }

        .fc-v3-quantity {
            display: flex;
            align-items: center;
            gap: 15px;
            margin: 20px 0;
        }

        .fc-v3-quantity button {
            width: 36px;
            height: 36px;
            border: 1px solid #dce3d8;
            border-radius: 9px;
            background: #fff;
            cursor: pointer;
            font-size: 19px;
        }

        .fc-v3-primary {
            width: 100%;
            border: 0;
            padding: 14px;
            border-radius: 12px;
            background: #315e3b;
            color: white;
            font-size: 15px;
            font-weight: 700;
            cursor: pointer;
            transition: .2s;
        }

        .fc-v3-primary:hover {
            background: #244b2e;
            transform: translateY(-1px);
        }

        .fc-v3-wishlist-list {
            display: grid;
            gap: 12px;
            margin-top: 20px;
        }

        .fc-v3-wishlist-item {
            display: flex;
            align-items: center;
            gap: 13px;
            padding: 11px;
            border: 1px solid #e9ece5;
            border-radius: 13px;
        }

        .fc-v3-wishlist-item img {
            width: 65px;
            height: 65px;
            object-fit: cover;
            border-radius: 10px;
        }

        .fc-v3-wishlist-info {
            flex: 1;
            min-width: 0;
        }

        .fc-v3-wishlist-info strong,
        .fc-v3-wishlist-info small {
            display: block;
        }

        .fc-v3-wishlist-info small {
            color: #6e786d;
            margin-top: 5px;
        }

        .fc-v3-remove {
            border: 0;
            background: #fff0ef;
            color: #b94747;
            border-radius: 9px;
            padding: 9px 11px;
            cursor: pointer;
        }

        .fc-v3-empty {
            text-align: center;
            padding: 35px 10px;
            color: #788074;
        }

        #fc-wishlist-open {
            border: 1px solid #dce3d8;
            background: white;
            color: #315e3b;
            border-radius: 12px;
            padding: 12px 16px;
            cursor: pointer;
            font: inherit;
            font-weight: 600;
        }

        @keyframes fcV3Fade {
            from { opacity: 0; }
            to { opacity: 1; }
        }

        @keyframes fcV3Enter {
            from { opacity: 0; transform: translateY(12px) scale(.98); }
            to { opacity: 1; transform: translateY(0) scale(1); }
        }

        @media(max-width:600px) {
            .fc-v3-modal { padding: 20px; }
            .fc-v3-product-layout { grid-template-columns: 1fr; gap: 16px; }
            .fc-v3-product-image { max-height: 230px; }
            .fc-v3-wishlist-item img { width: 52px; height: 52px; }
        }
    `;

    document.head.appendChild(style);
}

function fcV3CreateModals() {
    if (document.querySelector("#fc-product-modal")) return;

    document.body.insertAdjacentHTML("beforeend", `
        <div class="fc-v3-overlay" id="fc-product-modal">
            <section class="fc-v3-modal" role="dialog" aria-modal="true" aria-label="Product details">
                <button class="fc-v3-close" data-fc-close="fc-product-modal" aria-label="Close">×</button>
                <div id="fc-product-modal-content"></div>
            </section>
        </div>

        <div class="fc-v3-overlay" id="fc-wishlist-modal">
            <section class="fc-v3-modal" role="dialog" aria-modal="true" aria-label="Your wishlist">
                <button class="fc-v3-close" data-fc-close="fc-wishlist-modal" aria-label="Close">×</button>
                <h2>Your Wishlist ♥</h2>
                <p class="fc-v3-description">Your saved FreshCart favourites.</p>
                <div class="fc-v3-wishlist-list" id="fc-v3-wishlist-list"></div>
            </section>
        </div>
    `);
}

function fcV3OpenProduct(id) {
    const product = products.find(item => item.id === Number(id));
    if (!product) return;

    const stock = Math.max(0, Number(product.stock) || 0);
    const inCart = cart.find(item => item.id === product.id);
    const remaining = Math.max(0, stock - (inCart ? inCart.quantity : 0));
    fcV3DetailQuantity = remaining > 0 ? 1 : 0;

    const content = document.getElementById("fc-product-modal-content");
    const categoryText = String(product.category || "Fresh produce");
    const description = product.description || fcV3Descriptions[product.id] ||
        ("Fresh " + categoryText.toLowerCase() + " selected for your everyday kitchen.");
    const stockLabel = stock <= 0 ? "Out of stock" :
        remaining <= 0 ? "Available stock already in your cart" :
        stock <= 5 ? "Only " + stock + " left" : "In stock";

    content.innerHTML = `
        <div class="fc-v3-product-layout">
            <img class="fc-v3-product-image" src="${fcSafeImageUrl(product.image)}"
                alt="${fcEscapeHtml(product.name)}" width="640" height="480" loading="lazy" decoding="async">
            <div>
                <span class="fc-v3-category">${fcEscapeHtml(categoryText)}</span>
                <h2>${fcEscapeHtml(product.name)}</h2>
                <p class="fc-v3-description">${fcEscapeHtml(description)}</p>
                <span class="fc-v3-demo-label">${fcEscapeHtml(product.tag || "FRESH PICK")}</span>
                <div class="fc-v3-price">${formatPrice(product.price)}
                    <small style="font-size:13px;font-weight:400">/ ${fcEscapeHtml(product.unit)}</small>
                </div>
                <p style="margin:12px 0;color:${remaining <= 0 ? "#b42318" : stock <= 5 ? "#b54708" : "#26734d"};font-size:13px;font-weight:700">${stockLabel}</p>
                <div class="fc-v3-quantity">
                    <button type="button" id="fc-v3-minus" ${remaining <= 0 ? "disabled" : ""}>−</button>
                    <strong id="fc-v3-quantity-value">${fcV3DetailQuantity}</strong>
                    <button type="button" id="fc-v3-plus" ${remaining <= 1 ? "disabled" : ""}>+</button>
                </div>
                <button class="fc-v3-primary" id="fc-v3-add" ${remaining <= 0 ? "disabled" : ""}>${remaining <= 0 ? "Unavailable" : "Add to bag"}</button>
                <button class="fc-v3-primary" style="margin-top:9px;background:#edf3eb;color:#315e3b" id="fc-v3-favourite">${fcV3Wishlist.includes(product.id) ? "♥ Saved to wishlist" : "♡ Add to wishlist"}</button>
            </div>
        </div>`;

    document.getElementById("fc-product-modal").classList.add("active");
    const quantityValue = document.getElementById("fc-v3-quantity-value");
    const minus = document.getElementById("fc-v3-minus");
    const plus = document.getElementById("fc-v3-plus");
    const add = document.getElementById("fc-v3-add");

    minus.addEventListener("click", () => {
        fcV3DetailQuantity = Math.max(1, fcV3DetailQuantity - 1);
        quantityValue.textContent = fcV3DetailQuantity;
        plus.disabled = fcV3DetailQuantity >= remaining;
        minus.disabled = fcV3DetailQuantity <= 1;
    });
    plus.addEventListener("click", () => {
        fcV3DetailQuantity = Math.min(remaining, fcV3DetailQuantity + 1);
        quantityValue.textContent = fcV3DetailQuantity;
        plus.disabled = fcV3DetailQuantity >= remaining;
        minus.disabled = fcV3DetailQuantity <= 1;
    });
    add.addEventListener("click", () => {
        for (let i = 0; i < fcV3DetailQuantity; i++) addToCart(product.id);
        document.getElementById("fc-product-modal").classList.remove("active");
    });
    document.getElementById("fc-v3-favourite").addEventListener("click", () => {
        fcV3ToggleWishlist(product.id);
        document.getElementById("fc-v3-favourite").textContent =
            fcV3Wishlist.includes(product.id) ? "♥ Saved to wishlist" : "♡ Add to wishlist";
    });
}
function fcV3RenderWishlist() {
    const list = document.querySelector("#fc-v3-wishlist-list");
    if (!list) return;

    const saved = products.filter(product => fcV3Wishlist.includes(product.id));

    if (!saved.length) {
        list.innerHTML = `
            <div class="fc-v3-empty">
                <h3>Your wishlist is empty</h3>
                <p>Tap the heart on a fruit to save it here.</p>
            </div>
        `;
        return;
    }

    list.innerHTML = saved.map(product => `
        <div class="fc-v3-wishlist-item">
            <img src="${fcSafeImageUrl(product.image)}" alt="${fcEscapeHtml(product.name)}" width="500" height="500" loading="lazy" decoding="async">
            <div class="fc-v3-wishlist-info">
                <strong>${fcEscapeHtml(product.name)}</strong>
                <small>${formatPrice(product.price)} · ${fcEscapeHtml(product.unit)}</small>
            </div>
            <button class="fc-v3-remove" data-wishlist-remove="${Number(product.id)}">Remove</button>
        </div>
    `).join("");
}

function fcV3OpenWishlist() {
    fcV3RenderWishlist();
    document.querySelector("#fc-wishlist-modal").classList.add("active");
}

function fcV3InstallEvents() {
    if (document.querySelector("#fc-wishlist-open")) return;

    const toolbar = document.querySelector(".fc-toolbar-actions");

    if (toolbar) {
        const wishlistButton = document.createElement("button");
        wishlistButton.type = "button";
        wishlistButton.id = "fc-wishlist-open";
        wishlistButton.className = "fc-wishlist-action";
        wishlistButton.setAttribute("aria-label", "Open your wishlist");
        toolbar.appendChild(wishlistButton);
        wishlistButton.addEventListener("click", fcV3OpenWishlist);
    }

    productGrid.addEventListener("click", event => {
        const heart = event.target.closest("[data-wishlist-id]");

        if (heart) {
            event.preventDefault();
            event.stopPropagation();
            fcV3ToggleWishlist(Number(heart.dataset.wishlistId));
            return;
        }

        const card = event.target.closest("[data-product-detail]");

        if (card && !event.target.closest("[data-product-id]")) {
            fcV3OpenProduct(Number(card.dataset.productDetail));
        }
    });

    document.addEventListener("click", event => {
        const closeButton = event.target.closest("[data-fc-close]");

        if (closeButton) {
            document.getElementById(closeButton.dataset.fcClose)?.classList.remove("active");
            return;
        }

        const overlay = event.target.classList.contains("fc-v3-overlay")
            ? event.target
            : null;

        if (overlay) overlay.classList.remove("active");

        const removeButton = event.target.closest("[data-wishlist-remove]");

        if (removeButton) {
            fcV3ToggleWishlist(Number(removeButton.dataset.wishlistRemove));
            return;
        }
    });

    document.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            document.querySelectorAll(".fc-v3-overlay.active").forEach(modal => {
                modal.classList.remove("active");
            });
        }
    });

    const observer = new MutationObserver(() => {
        fcV3UpdateWishlistButtons();
    });

    observer.observe(productGrid, { childList: true });

    fcV3UpdateWishlistButtons();
    fcV3UpdateWishlistCount();
}

fcV3InstallStyles();
fcV3CreateModals();
fcV3InstallEvents();

console.log("FreshCart V3 Product Experience initialized.");
fcV41LoadProducts();

// FRESHCART_V42_CUSTOMER_AUTH
(() => {
    const navActions = document.querySelector(".nav-actions");

    if (!navActions) {
        console.error("FreshCart account UI: navbar not found.");
        return;
    }

    const style = document.createElement("style");
    style.id = "fc-v42-auth-styles";
    style.textContent = `
        .fc-auth-button {
            border: 1px solid #dce6da;
            background: #fff;
            color: #17432e;
            border-radius: 24px;
            padding: 11px 16px;
            font: 600 12px "DM Sans", sans-serif;
            cursor: pointer;
            transition: .2s ease;
            max-width: 145px;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .fc-auth-button:hover {
            background: #edf4e9;
            transform: translateY(-1px);
        }
        .fc-auth-overlay {
            display: none;
            position: fixed;
            inset: 0;
            z-index: 32000;
            background: rgba(12, 30, 20, .62);
            align-items: center;
            justify-content: center;
            padding: 18px;
            backdrop-filter: blur(5px);
        }
        .fc-auth-overlay.active { display: flex; }
        .fc-auth-card {
            width: 100%;
            max-width: 430px;
            max-height: 90vh;
            overflow-y: auto;
            background: #fffdf8;
            border-radius: 22px;
            padding: 30px;
            box-shadow: 0 24px 80px rgba(0,0,0,.2);
            position: relative;
            animation: fcAuthEnter .22s ease;
        }
        @keyframes fcAuthEnter {
            from { opacity: 0; transform: translateY(12px) scale(.98); }
            to { opacity: 1; transform: translateY(0) scale(1); }
        }
        .fc-auth-close {
            position: absolute;
            right: 17px;
            top: 14px;
            border: 0;
            background: transparent;
            font-size: 26px;
            color: #657267;
            cursor: pointer;
        }
        .fc-auth-card h2 {
            color: #17432e;
            font: 700 27px "Playfair Display", serif;
            margin: 4px 0 7px;
        }
        .fc-auth-subtitle {
            color: #788078;
            font-size: 13px;
            margin: 0 0 22px;
        }
        .fc-auth-form {
            display: grid;
            gap: 13px;
        }
        .fc-auth-form label {
            display: grid;
            gap: 6px;
            color: #455448;
            font-size: 12px;
            font-weight: 600;
        }
        .fc-auth-form input {
            box-sizing: border-box;
            width: 100%;
            border: 1px solid #dce4d9;
            border-radius: 10px;
            padding: 13px;
            background: white;
            color: #24382a;
            font: 14px "DM Sans", sans-serif;
            outline: none;
        }
        .fc-auth-form input:focus {
            border-color: #6c995d;
            box-shadow: 0 0 0 3px rgba(108,153,93,.12);
        }
        .fc-auth-submit, .fc-auth-logout {
            border: 0;
            border-radius: 24px;
            padding: 14px 18px;
            background: #17432e;
            color: white;
            font: 700 13px "DM Sans", sans-serif;
            cursor: pointer;
            margin-top: 5px;
        }
        .fc-auth-submit:disabled { opacity: .6; cursor: wait; }
        .fc-auth-switch {
            border: 0;
            background: transparent;
            color: #477a43;
            font: 600 12px "DM Sans", sans-serif;
            cursor: pointer;
            padding: 10px;
        }
        .fc-password-toggle {
            justify-self: start;
            padding: 2px 0 4px;
            min-height: 36px;
        }
        .fc-auth-password-hint {
            margin: -5px 0 2px;
            color: #68766b;
            font-size: 11px;
            line-height: 1.5;
        }
        .fc-auth-form input:focus-visible,
        .fc-auth-switch:focus-visible,
        .fc-auth-close:focus-visible,
        .fc-auth-submit:focus-visible {
            outline: 3px solid rgba(108,153,93,.45);
            outline-offset: 2px;
        }
        @media (prefers-reduced-motion: reduce) {
            .fc-auth-card { animation: none; }
        }
        .fc-auth-message {
            min-height: 18px;
            color: #a33c32;
            font-size: 12px;
            line-height: 1.5;
        }
        .fc-auth-message.success { color: #347445; }
        .fc-auth-signed {
            display: none;
            text-align: center;
            padding-top: 12px;
        }
        .fc-auth-avatar {
            width: 62px;
            height: 62px;
            margin: 0 auto 15px;
            border-radius: 50%;
            display: grid;
            place-items: center;
            background: #eaf2e5;
            color: #17432e;
            font-size: 25px;
        }
        .fc-auth-signed p {
            color: #788078;
            font-size: 13px;
            overflow-wrap: anywhere;
        }
        .fc-auth-logout {
            background: #f0eee8;
            color: #465448;
            width: 100%;
            margin-top: 18px;
        }
        @media (max-width: 700px) {
            .fc-auth-button { padding: 10px 12px; max-width: 100px; }
            .fc-auth-card { padding: 25px 20px; }
        }
        @media (max-width: 380px) {
            .fc-auth-button { font-size: 11px; padding: 9px; }
        }
    `;
    document.head.appendChild(style);

    const accountButton = document.createElement("button");
    accountButton.type = "button";
    accountButton.className = "fc-auth-button";
    accountButton.textContent = "Sign in";
    accountButton.setAttribute("aria-label", "Customer account");
    navActions.insertBefore(accountButton, navActions.querySelector(".cart-button"));

    const overlay = document.createElement("div");
    overlay.className = "fc-auth-overlay";
    overlay.id = "fc-auth-overlay";

    overlay.innerHTML = `
        <section class="fc-auth-card" role="dialog"
            aria-modal="true" aria-labelledby="fc-auth-title">
            <button type="button" class="fc-auth-close"
                id="fc-auth-close" aria-label="Close">&times;</button>

            <div id="fc-auth-forms">
                <h2 id="fc-auth-title">Welcome to FreshCart</h2>
                <p class="fc-auth-subtitle" id="fc-auth-subtitle">
                    Sign in to continue your fresh shopping experience.
                </p>

                <form class="fc-auth-form" id="fc-login-form">
                    <label>Email address
                        <input name="email" type="email"
                            maxlength="160" autocomplete="email" required>
                    </label>
                    <label>Password
                        <input name="password" id="fc-login-password" type="password"
                            autocomplete="current-password" required>
                    </label>
                    <button class="fc-auth-switch fc-password-toggle" type="button"
                        data-password-target="fc-login-password" aria-pressed="false">
                        Show password
                    </button>
                    <div class="fc-auth-message" id="fc-login-message"
                        role="status"></div>
                    <button class="fc-auth-submit" type="submit">
                        Sign in
                    </button>
                    <button class="fc-auth-switch" type="button"
                        id="fc-show-register">
                        New here? Create an account
                    </button>
                </form>

                <form class="fc-auth-form" id="fc-register-form"
                    style="display:none">
                    <label>Your name
                        <input name="name" type="text"
                            minlength="2" maxlength="80"
                            autocomplete="name" required>
                    </label>
                    <label>Email address
                        <input name="email" type="email"
                            maxlength="160" autocomplete="email" required>
                    </label>
                    <label>Password
                        <input name="password" id="fc-register-password" type="password"
                            minlength="10" maxlength="128"
                            autocomplete="new-password" required>
                    </label>
                    <button class="fc-auth-switch fc-password-toggle" type="button"
                        data-password-target="fc-register-password" aria-pressed="false">
                        Show password
                    </button>
                    <label>Confirm password
                        <input name="passwordConfirm" id="fc-register-password-confirm"
                            type="password" minlength="10" maxlength="128"
                            autocomplete="new-password" required>
                    </label>
                    <button class="fc-auth-switch fc-password-toggle" type="button"
                        data-password-target="fc-register-password-confirm" aria-pressed="false">
                        Show confirmation
                    </button>
                    <p class="fc-auth-password-hint" id="fc-password-hint"
                        role="status" aria-live="polite">
                        Use a memorable passphrase of at least 10 characters.
                    </p>
                    <div class="fc-auth-message" id="fc-register-message"
                        role="status"></div>
                    <button class="fc-auth-submit" type="submit">
                        Create account
                    </button>
                    <button class="fc-auth-switch" type="button"
                        id="fc-show-login">
                        Already registered? Sign in
                    </button>
                </form>
            </div>

            <div class="fc-auth-signed" id="fc-auth-signed">
                <div class="fc-auth-avatar">✓</div>
                <h2>You're signed in</h2>
                <p id="fc-auth-customer-name"></p>
                <p id="fc-auth-customer-email"></p>
                <button type="button" class="fc-auth-logout"
                    id="fc-auth-logout">Sign out</button>
            </div>
        </section>
    `;

    document.body.appendChild(overlay);

    const tokenKey = "freshcartAuthToken";
    let customer = null;

    const loginForm = document.getElementById("fc-login-form");
    const registerForm = document.getElementById("fc-register-form");
    const formsPanel = document.getElementById("fc-auth-forms");
    const signedPanel = document.getElementById("fc-auth-signed");

    // FreshCart customer order-history shortcut
    const myOrdersLink = document.createElement("a");
    myOrdersLink.id = "fc-my-orders-link";
    myOrdersLink.className = "fc-my-orders-link";
    myOrdersLink.href = "/#my-orders";
    myOrdersLink.textContent = "View my orders \u2192";

    const logoutButton = document.getElementById("fc-auth-logout");
    signedPanel.insertBefore(myOrdersLink, logoutButton);

    const myOrdersStyle = document.createElement("style");
    myOrdersStyle.textContent = `
        .fc-my-orders-link {
            display: block;
            width: 100%;
            box-sizing: border-box;
            margin: 20px 0 12px;
            padding: 14px 18px;
            border: 1px solid #d9c18a;
            border-radius: 24px;
            background: #202b22;
            color: #f5e6bd;
            font-weight: 700;
            font-size: 14px;
            text-align: center;
            text-decoration: none;
            transition: background .2s ease, transform .2s ease;
        }
        .fc-my-orders-link:hover {
            background: #314334;
            transform: translateY(-1px);
        }
    `;
    document.head.appendChild(myOrdersStyle);

    function setMode(mode) {
        const registering = mode === "register";

        loginForm.style.display = registering ? "none" : "grid";
        registerForm.style.display = registering ? "grid" : "none";

        document.getElementById("fc-auth-title").textContent =
            registering ? "Create your account" : "Welcome to FreshCart";

        document.getElementById("fc-auth-subtitle").textContent =
            registering
                ? "Join FreshCart for a simpler shopping experience."
                : "Sign in to continue your fresh shopping experience.";

        document.getElementById("fc-login-message").textContent = "";
        document.getElementById("fc-register-message").textContent = "";
    }

    function setMessage(id, message, success = false) {
        const element = document.getElementById(id);
        element.textContent = message;
        element.classList.toggle("success", success);
    }

    function renderAccount() {
        if (customer) {
            const firstName = String(customer.name || "Account").split(" ")[0];
            accountButton.textContent = "Hi, " + firstName;
            formsPanel.style.display = "none";
            signedPanel.style.display = "block";
            document.getElementById("fc-auth-customer-name").textContent =
                customer.name || "Customer";
            document.getElementById("fc-auth-customer-email").textContent =
                customer.email || "";
        } else {
            const hasSavedSession = Boolean(localStorage.getItem(tokenKey));
            accountButton.textContent = hasSavedSession
                ? (sessionRestoreFailed ? "Reconnect" : "Restoring…")
                : "Sign in";
            formsPanel.style.display = "block";
            signedPanel.style.display = "none";

            if (hasSavedSession) {
                setMessage(
                    "fc-login-message",
                    sessionRestoreFailed
                        ? "Connection issue. Your saved session is preserved. Reconnect to restore your account."
                        : "Restoring your saved session…",
                    !sessionRestoreFailed
                );
            }
        }
    }

    let openAccountManagerAfterRestore = false;

    function openAccountManager() {
        const managerButton = document.getElementById("fc-account-v9-open");
        if (!customer || !managerButton) return false;
        if (managerButton.getAttribute("aria-expanded") !== "true") {
            managerButton.click();
        }
        return true;
    }

    function openModal() {
        renderAccount();
        setMode("login");
        overlay.classList.add("active");

        // Signed-in customers should land on their actual account details,
        // not stop at the lightweight "You're signed in" confirmation.
        if (customer) {
            openAccountManagerAfterRestore = false;
            openAccountManager();
        } else {
            try {
                openAccountManagerAfterRestore = Boolean(localStorage.getItem(tokenKey));
            } catch (_) {
                openAccountManagerAfterRestore = false;
            }
        }
    }

    function closeModal() {
        openAccountManagerAfterRestore = false;
        overlay.classList.remove("active");
        // Explicitly notify the app shell that the signed-out auth dialog closed.
        // This avoids relying only on MutationObserver timing for screen recovery.
        window.dispatchEvent(new CustomEvent("freshcart:auth-closed"));
    }

    async function apiRequest(url, options = {}) {
        const response = await fetch(url, {
            ...options,
            headers: {
                Accept: "application/json",
                ...(options.body ? { "Content-Type": "application/json" } : {}),
                ...(options.headers || {})
            }
        });

        let payload;
        try {
            payload = await response.json();
        } catch {
            const error = new Error("The server returned an unreadable response.");
            error.status = response.status;
            throw error;
        }

        if (!response.ok || payload.success !== true) {
            const error = new Error(payload.error || "The request could not be completed.");
            error.status = response.status;
            throw error;
        }

        return payload;
    }

    function acceptSession(payload) {
        if (!payload.token || !payload.customer) {
            throw new Error("The server did not return a valid customer session.");
        }

        localStorage.setItem(tokenKey, payload.token);
        customer = payload.customer;
        renderAccount();
        closeModal();
    }

    loginForm.addEventListener("submit", async event => {
        event.preventDefault();

        if (!loginForm.reportValidity()) return;

        const submit = loginForm.querySelector(".fc-auth-submit");
        const data = Object.fromEntries(new FormData(loginForm).entries());
        data.email = String(data.email || "").trim().toLowerCase();

        submit.disabled = true;
        submit.textContent = "Signing in...";
        setMessage("fc-login-message", "");

        try {
            const result = await apiRequest("/api/auth/login", {
                method: "POST",
                body: JSON.stringify(data)
            });

            acceptSession(result);
        } catch (error) {
            setMessage("fc-login-message", error.message);
        } finally {
            submit.disabled = false;
            submit.textContent = "Sign in";
        }
    });

    registerForm.addEventListener("submit", async event => {
        event.preventDefault();

        if (!registerForm.reportValidity()) return;

        const submit = registerForm.querySelector(".fc-auth-submit");
        const data = Object.fromEntries(new FormData(registerForm).entries());
        data.name = String(data.name || "").trim();
        data.email = String(data.email || "").trim().toLowerCase();

        if (data.password !== data.passwordConfirm) {
            setMessage("fc-register-message", "The passwords do not match.");
            registerForm.elements.passwordConfirm.focus();
            return;
        }
        delete data.passwordConfirm;

        submit.disabled = true;
        submit.textContent = "Creating account...";
        setMessage("fc-register-message", "");

        try {
            const result = await apiRequest("/api/auth/register", {
                method: "POST",
                body: JSON.stringify(data)
            });

            acceptSession(result);
        } catch (error) {
            setMessage("fc-register-message", error.message);
        } finally {
            submit.disabled = false;
            submit.textContent = "Create account";
        }
    });

    // Accessible password visibility controls and live confirmation feedback.
    overlay.querySelectorAll("[data-password-target]").forEach(toggle => {
        toggle.addEventListener("click", () => {
            const field = document.getElementById(toggle.dataset.passwordTarget);
            if (!field) return;
            const reveal = field.type === "password";
            field.type = reveal ? "text" : "password";
            toggle.textContent = reveal
                ? (field.id === "fc-register-password-confirm" ? "Hide confirmation" : "Hide password")
                : (field.id === "fc-register-password-confirm" ? "Show confirmation" : "Show password");
            toggle.setAttribute("aria-pressed", String(reveal));
        });
    });

    registerForm.addEventListener("input", () => {
        const password = registerForm.elements.password.value;
        const hint = document.getElementById("fc-password-hint");
        if (!password) {
            hint.textContent = "Use a memorable passphrase of at least 10 characters.";
        } else if (password.length < 10) {
            hint.textContent = "Add " + (10 - password.length) + " more character(s) to meet the minimum length.";
        } else if (/^(.)\1+$/.test(password)) {
            hint.textContent = "Choose a less predictable passphrase.";
        } else {
            hint.textContent = "Password length looks good. Avoid reusing a password from another account.";
        }
    });

    document.getElementById("fc-show-register").addEventListener(
        "click", () => setMode("register")
    );

    document.getElementById("fc-show-login").addEventListener(
        "click", () => setMode("login")
    );

    document.getElementById("fc-auth-close").addEventListener(
        "click", closeModal
    );

    accountButton.addEventListener("click", openModal);

    overlay.addEventListener("click", event => {
        if (event.target === overlay) closeModal();
    });

    document.addEventListener("keydown", event => {
        if (event.key === "Escape") closeModal();
    });

    document.getElementById("fc-auth-logout").addEventListener("click", () => {
        // Keep Android background order notifications aligned with explicit sign-out.
        try {
            if (window.FreshCartNative && typeof window.FreshCartNative.clearAuthToken === "function") {
                window.FreshCartNative.clearAuthToken();
            }
        } catch (error) {
            console.warn("FreshCart native sign-out sync was unavailable.", error);
        }
        localStorage.removeItem(tokenKey);
        customer = null;
        loginForm.reset();
        registerForm.reset();
        renderAccount();
        setMode("login");
        closeModal();
    });

    let restoringSession = false;
    let sessionRestoreFailed = false;

    async function restoreSession() {
        if (restoringSession) return;

        const token = localStorage.getItem(tokenKey);

        if (!token) {
            customer = null;
            sessionRestoreFailed = false;
            renderAccount();
            return;
        }

        restoringSession = true;

        try {
            const result = await apiRequest("/api/auth/me", {
                method: "GET",
                headers: { Authorization: "Bearer " + token }
            });

            customer = result.customer;
            sessionRestoreFailed = false;
        } catch (error) {
            if (error.status === 401) {
                // Only a definitive authentication rejection invalidates the saved session.
                localStorage.removeItem(tokenKey);
                customer = null;
                sessionRestoreFailed = false;
                console.info("FreshCart session expired or rejected by the server.");
            } else {
                // Network errors, server errors and unreadable responses must not sign users out.
                sessionRestoreFailed = true;
                console.warn("FreshCart could not verify the saved session. It has been preserved.", error);
            }
        } finally {
            restoringSession = false;
            renderAccount();

            // If Account was opened while a saved session was still restoring,
            // continue into the manager only after the customer is confirmed.
            if (openAccountManagerAfterRestore) {
                openAccountManagerAfterRestore = false;
                if (customer) {
                    overlay.classList.add("active");
                    openAccountManager();
                }
            }
        }
    }

    // Retry a preserved session when the browser regains connectivity or focus.
    window.addEventListener("online", restoreSession);
    window.addEventListener("focus", restoreSession);
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") restoreSession();
    });

    renderAccount();
    restoreSession();

    console.log("FreshCart V4.2 customer authentication initialized.");
})();
// END FRESHCART_V42_CUSTOMER_AUTH


// Customer My Orders is initialized by customer-orders-v8.js on the storefront.



// TASK 20 — VIEW EVERYTHING OPENS THE FULL, UNFILTERED CATALOGUE
function fcOpenFullCatalogue() {
    // Start from the complete catalogue, not whichever filters were last selected.
    resetProductFilters();

    const grid = document.getElementById("product-grid");
    if (!grid) return;

    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    grid.scrollIntoView({
        behavior: reduceMotion ? "auto" : "smooth",
        block: "start"
    });
    document.getElementById("products")?.focus({ preventScroll: true });
}

const fcViewEverythingLink = document.querySelector(".categories-section .view-link");
if (fcViewEverythingLink) {
    fcViewEverythingLink.addEventListener("click", event => {
        event.preventDefault();
        fcOpenFullCatalogue();
    });
}
// END TASK 20 — VIEW EVERYTHING
