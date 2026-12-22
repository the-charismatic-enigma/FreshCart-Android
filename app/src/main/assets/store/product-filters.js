(function (root, factory) {
    const api = factory();
    if (typeof module === "object" && module.exports) module.exports = api;
    if (root) root.FreshCartProductFilters = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
    "use strict";
    const categoryGroups = {
        "Fresh Fruits": ["Berries", "Citrus", "Exotic", "Apples", "Tropical"],
        "Vegetables": ["Vegetables"],
        "Healthy Greens": ["Healthy Greens", "Greens"]
    };
    const searchSynonyms = {
        veg: ["vegetable", "vegetables"], veggies: ["vegetable", "vegetables"],
        vegetable: ["vegetable", "vegetables"], vegetables: ["vegetable", "vegetables"],
        fruit: ["fruit", "fruits", "berries", "citrus", "exotic", "apples", "tropical"], fruits: ["fruit", "fruits", "berries", "citrus", "exotic", "apples", "tropical"],
        berry: ["berry", "berries"], berries: ["berry", "berries"],
        orange: ["orange", "citrus"], oranges: ["orange", "citrus"],
        greens: ["green", "greens", "leafy"], leafy: ["leafy", "greens"]
    };
    function normalize(value) {
        return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase();
    }
    function filterProducts(products, options = {}) {
        const query = normalize(options.searchTerm).trim();
        const terms = query.split(/\s+/).filter(Boolean);
        const min = options.minPrice === "" || options.minPrice == null ? null : Number(options.minPrice);
        const max = options.maxPrice === "" || options.maxPrice == null ? null : Number(options.maxPrice);
        if ((min !== null && (!Number.isFinite(min) || min < 0)) ||
            (max !== null && (!Number.isFinite(max) || max < 0)) ||
            (min !== null && max !== null && min > max)) return [];
        const selectedCategories = categoryGroups[options.activeCategory];
        const result = (Array.isArray(products) ? products : []).filter(product => {
            if (!product) return false;
            const category = String(product.category || "");
            const matchesCategory = !options.activeCategory || options.activeCategory === "All" ||
                (selectedCategories ? selectedCategories.includes(category) : category === options.activeCategory);
            const searchable = normalize([product.name, product.category, product.tag, product.unit, product.description].join(" "));
            const matchesSearch = terms.every(term => (searchSynonyms[term] || [term]).some(alias => searchable.includes(alias)));
            const price = Number(product.price);
            const matchesPrice = Number.isFinite(price) && (min === null || price >= min) && (max === null || price <= max);
            const stock = Number(product.stock == null ? 0 : product.stock);
            const matchesStock = options.stockFilter === "in" ? stock > 0 :
                options.stockFilter === "out" ? stock <= 0 : true;
            const tag = normalize(product.tag);
            const matchesTag = !options.tagFilter || options.tagFilter === "all" || tag === normalize(options.tagFilter);
            return matchesCategory && matchesSearch && matchesPrice && matchesStock && matchesTag;
        });
        if (options.sortMode === "low") result.sort((a, b) => Number(a.price) - Number(b.price));
        else if (options.sortMode === "high") result.sort((a, b) => Number(b.price) - Number(a.price));
        else if (options.sortMode === "name") result.sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
        else if (options.sortMode === "name-desc") result.sort((a, b) => String(b.name || "").localeCompare(String(a.name || "")));
        return result;
    }
    return { filterProducts };
});