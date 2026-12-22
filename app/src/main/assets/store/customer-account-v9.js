(() => {
    "use strict";

    const tokenKey = "freshcartAuthToken";
    const signedPanel = document.getElementById("fc-auth-signed");
    if (!signedPanel || document.getElementById("fc-account-v9-open")) return;

    const token = () => {
        try { return localStorage.getItem(tokenKey); }
        catch (error) { return null; }
    };
    const request = async (url, options = {}) => {
        const response = await fetch(url, {
            ...options,
            headers: {
                "Content-Type": "application/json",
                "Authorization": "Bearer " + (token() || ""),
                ...(options.headers || {})
            },
            cache: "no-store"
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || data.success === false) {
            throw new Error(data.error || data.message || "Request failed. Please try again.");
        }
        return data;
    };

    const openButton = document.createElement("button");
    openButton.type = "button";
    openButton.id = "fc-account-v9-open";
    openButton.className = "fc-account-v9-open";
    openButton.textContent = "Account settings";

    const panel = document.createElement("section");
    panel.id = "fc-account-v9";
    panel.className = "fc-account-v9";
    panel.hidden = true;
    panel.innerHTML = `
        <div class="fc-v9-heading">
            <div><span class="fc-v9-kicker">YOUR ACCOUNT</span><h3>Account settings</h3><p>Manage your profile and saved delivery details in one place.</p></div>
            <button type="button" class="fc-v9-close" aria-label="Close account manager">×</button>
        </div>
        <p class="fc-v9-message" role="status" aria-live="polite"></p>
        <form class="fc-v9-profile">
            <label>Full name<input name="name" minlength="2" maxlength="80" autocomplete="name" required></label>
            <label>Email address<input name="email" type="email" readonly autocomplete="email"></label>
            <button type="submit">Save profile</button>
        </form>
        <div class="fc-v9-address-heading"><div><span class="fc-v9-kicker">DELIVERY DETAILS</span><h4>Saved addresses</h4></div><span class="fc-v9-count"></span></div>
        <div class="fc-v9-address-list" aria-live="polite"></div>
        <form class="fc-v9-address-form">
            <div class="fc-v9-form-heading"><span class="fc-v9-form-icon" aria-hidden="true">＋</span><div><h4 class="fc-v9-form-title">Add a new address</h4><p>Your address is saved privately to this demo account.</p></div></div>
            <div class="fc-v9-fields">
                <label>Address label<input name="label" placeholder="Home, Work..." maxlength="30" value="Home" required></label>
                <label>Recipient name<input name="recipient_name" minlength="2" maxlength="80" autocomplete="name" required></label>
                <label>10-digit phone<input name="phone" type="tel" inputmode="numeric" pattern="[0-9]{10}" maxlength="10" autocomplete="tel" required></label>
                <label>6-digit PIN code<input name="pincode" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="postal-code" required></label>
                <label class="fc-v9-wide">House / Street / Area<input name="line1" minlength="5" maxlength="180" autocomplete="street-address" required></label>
                <label class="fc-v9-wide">City / Town<input name="city" minlength="2" maxlength="80" autocomplete="address-level2" required></label>
            </div>
            <label class="fc-v9-default"><input type="checkbox" name="is_default"> Make this my default address</label>
            <div class="fc-v9-form-actions">
                <button type="submit" class="fc-v9-save-address">Save address</button>
                <button type="button" class="fc-v9-cancel-edit" hidden>Cancel edit</button>
            </div>
        </form>
        <section class="fc-v9-session" aria-label="Account session">
            <div><span class="fc-v9-kicker">ACCOUNT SESSION</span><h4>Signed in to FreshCart</h4><p>Sign out safely on this device. Your saved profile, addresses and order history remain on your demo account.</p></div>
            <button type="button" class="fc-v9-signout">Sign out</button>
        </section>
    `;

    const logout = document.getElementById("fc-auth-logout");
    if (logout && logout.parentNode === signedPanel) signedPanel.insertBefore(openButton, logout);
    else signedPanel.appendChild(openButton);
    // Keep the manager outside the signed-in panel so it remains visible while the session is restoring.
    const managerHost = document.querySelector(".fc-auth-card") || signedPanel;
    managerHost.appendChild(panel);

    const message = panel.querySelector(".fc-v9-message");
    const profileForm = panel.querySelector(".fc-v9-profile");
    const addressForm = panel.querySelector(".fc-v9-address-form");
    const addressList = panel.querySelector(".fc-v9-address-list");
    const count = panel.querySelector(".fc-v9-count");
    const formTitle = panel.querySelector(".fc-v9-form-title");
    const saveButton = panel.querySelector(".fc-v9-save-address");
    const cancelButton = panel.querySelector(".fc-v9-cancel-edit");
    const settingsSignOut = panel.querySelector(".fc-v9-signout");
    let addresses = [];
    let editingId = null;
    let busy = false;

    function notify(text, error = false) {
        message.textContent = text;
        message.classList.toggle("is-error", error);
        message.classList.toggle("is-success", !error);
    }

    function setBusy(value) {
        busy = value;
        panel.setAttribute("aria-busy", String(value));
        saveButton.disabled = value;
        profileForm.querySelector('button[type="submit"]').disabled = value;
        addressList.querySelectorAll("button").forEach(button => button.disabled = value);
    }

    function resetAddressForm() {
        editingId = null;
        addressForm.reset();
        addressForm.elements.label.value = "Home";
        formTitle.textContent = "Add a new address";
        saveButton.textContent = "Save address";
        cancelButton.hidden = true;
    }

    function actionButton(label, action, id, extraClass = "") {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = label;
        button.dataset.action = action;
        button.dataset.id = String(id);
        if (extraClass) button.className = extraClass;
        return button;
    }

    function renderAddresses() {
        addressList.textContent = "";
        count.textContent = addresses.length + (addresses.length === 1 ? " address" : " addresses");

        if (!addresses.length) {
            const empty = document.createElement("div");
            empty.className = "fc-v9-empty";
            empty.innerHTML = '<span aria-hidden="true">⌂</span><strong>No saved addresses yet</strong><p>Add your first address below. You can choose it directly during checkout.</p>';
            addressList.appendChild(empty);
            return;
        }

        addresses.forEach(address => {
            const card = document.createElement("article");
            card.className = "fc-v9-address-card" + (address.is_default ? " is-default" : "");
            const top = document.createElement("div");
            top.className = "fc-v9-address-top";
            const identity = document.createElement("div");
            identity.className = "fc-v9-address-identity";
            const glyph = document.createElement("span");
            glyph.className = "fc-v9-address-glyph";
            glyph.setAttribute("aria-hidden", "true");
            glyph.textContent = String(address.label || "A").toLowerCase().startsWith("work") ? "▦" : "⌂";
            const labelWrap = document.createElement("div");
            const label = document.createElement("strong");
            label.textContent = address.label || "Address";
            const recipient = document.createElement("small");
            recipient.textContent = address.recipient_name || "";
            labelWrap.append(label, recipient);
            identity.append(glyph, labelWrap);
            top.appendChild(identity);
            if (address.is_default) {
                const badge = document.createElement("span");
                badge.className = "fc-v9-default-badge";
                badge.textContent = "DEFAULT";
                top.appendChild(badge);
            }

            const details = document.createElement("p");
            details.className = "fc-v9-address-details";
            details.textContent = [address.line1, address.city + " – " + address.pincode, address.phone].filter(Boolean).join("\n");
            const actions = document.createElement("div");
            actions.className = "fc-v9-address-actions";
            actions.appendChild(actionButton("Edit", "edit", address.id));
            if (!address.is_default) actions.appendChild(actionButton("Make default", "default", address.id));
            actions.appendChild(actionButton("Delete", "delete", address.id, "fc-v9-delete"));
            card.append(top, details, actions);
            addressList.appendChild(card);
        });
    }

    async function refreshAddresses() {
        const data = await request("/api/customer/addresses");
        addresses = Array.isArray(data.addresses) ? data.addresses : [];
        renderAddresses();
    }

    async function loadAccount() {
        if (!token()) {
            notify("Please sign in again to manage your account.", true);
            return;
        }
        setBusy(true);
        notify("Loading your saved details…");
        try {
            const [profile] = await Promise.all([request("/api/auth/me"), refreshAddresses()]);
            profileForm.elements.name.value = profile.customer.name || "";
            profileForm.elements.email.value = profile.customer.email || "";
            notify("Your saved details are up to date.");
        } catch (error) {
            notify(error.message, true);
        } finally {
            setBusy(false);
        }
    }

    openButton.setAttribute("aria-controls", "fc-account-v9");
    openButton.setAttribute("aria-expanded", "false");
    panel.setAttribute("aria-hidden", "true");

    function setManagerOpen(isOpen, options = {}) {
        const body = document.body;
        const navs = document.querySelectorAll(".fc-app-bottom-nav");
        if (isOpen) panel.dataset.fcReturnScreen = body.dataset.fcAppScreen || "home";
        panel.hidden = !isOpen;
        panel.setAttribute("aria-hidden", String(!isOpen));
        openButton.setAttribute("aria-expanded", String(isOpen));
        body.classList.toggle("fc-address-manager-open", isOpen);
        navs.forEach(nav => {
            nav.inert = isOpen;
            nav.setAttribute("aria-hidden", String(isOpen));
        });
        if (!isOpen && body.classList.contains("fc-app-experience-v2")) {
            const saved = panel.dataset.fcReturnScreen || "home";
            const screen = ["home", "shop", "orders", "story"].includes(saved) ? saved : "home";
            body.dataset.fcAppScreen = screen;
            body.classList.remove("fc-account-open", "fc-cart-open", "fc-address-manager-open");
            navs.forEach(nav => {
                nav.inert = false;
                nav.setAttribute("aria-hidden", "false");
                nav.style.removeProperty("visibility");
                nav.style.removeProperty("pointer-events");
            });
            window.dispatchEvent(new CustomEvent("freshcart:screen-restored", { detail: { screen } }));
            // The account manager is nested inside the customer-auth modal. Close
            // that parent modal too, otherwise it remains over the storefront and
            // makes the recovered screen and bottom navigation appear unavailable.
            const authOverlay = document.getElementById("fc-auth-overlay");
            if (options.closeAuthDialog !== false && authOverlay && authOverlay.classList.contains("active")) {
                const authClose = document.getElementById("fc-auth-close");
                if (authClose) authClose.click();
                else authOverlay.classList.remove("active");
            }
        }
    }

    openButton.addEventListener("click", async () => {
        const shouldOpen = panel.hidden;
        setManagerOpen(shouldOpen);
        if (shouldOpen) await loadAccount();
    });
    panel.querySelector(".fc-v9-close").addEventListener("click", () => setManagerOpen(false));

    // Reset the nested manager in the capture phase before the parent auth
    // dialog removes its active class. This makes the top-right × deterministic
    // even on slower mobile browsers where MutationObserver timing can lag.
    const authCloseButton = document.getElementById("fc-auth-close");
    if (authCloseButton) {
        authCloseButton.addEventListener("click", () => {
            if (!panel.hidden) setManagerOpen(false, { closeAuthDialog: false });
        }, true);
    }
    settingsSignOut.addEventListener("click", () => { if (logout) logout.click(); });
    document.addEventListener("keydown", event => {
        if (event.key === "Escape" && !panel.hidden) setManagerOpen(false);
    });

    // Keep the nested address manager in sync whenever its parent auth dialog
    // is dismissed (top close button, backdrop, Escape, or sign-out). The
    // observer runs after the auth class changes, so setManagerOpen(false)
    // can restore the app screen and navigation without recursively closing
    // an already-closed dialog.
    const authOverlay = document.getElementById("fc-auth-overlay");
    if (authOverlay && typeof MutationObserver === "function") {
        const authOverlayStateObserver = new MutationObserver(() => {
            if (!authOverlay.classList.contains("active") && !panel.hidden) {
                setManagerOpen(false);
            }
        });
        authOverlayStateObserver.observe(authOverlay, {
            attributes: true,
            attributeFilter: ["class"]
        });
    }

    profileForm.addEventListener("submit", async event => {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        try {
            const result = await request("/api/customer/profile", {
                method: "PATCH",
                body: JSON.stringify({ name: profileForm.elements.name.value.trim() })
            });
            profileForm.elements.name.value = result.customer.name;
            notify("Profile updated successfully.");
        } catch (error) {
            notify(error.message, true);
        } finally {
            setBusy(false);
        }
    });

    addressForm.addEventListener("submit", async event => {
        event.preventDefault();
        if (busy || !addressForm.reportValidity()) return;
        const fields = Object.fromEntries(new FormData(addressForm).entries());
        const payload = {
            label: fields.label.trim(), recipient_name: fields.recipient_name.trim(),
            phone: fields.phone.trim(), pincode: fields.pincode.trim(),
            line1: fields.line1.trim(), city: fields.city.trim(),
            is_default: addressForm.elements.is_default.checked
        };
        setBusy(true);
        saveButton.textContent = editingId ? "Updating…" : "Saving…";
        try {
            if (editingId) {
                await request("/api/customer/addresses/" + editingId, { method: "PATCH", body: JSON.stringify(payload) });
                notify("Address updated successfully.");
            } else {
                await request("/api/customer/addresses", { method: "POST", body: JSON.stringify(payload) });
                notify("Address saved successfully.");
            }
            resetAddressForm();
            await refreshAddresses();
        } catch (error) {
            notify(error.message, true);
        } finally {
            setBusy(false);
            saveButton.textContent = editingId ? "Update address" : "Save address";
        }
    });

    cancelButton.addEventListener("click", resetAddressForm);
    addressList.addEventListener("click", async event => {
        const button = event.target.closest("button[data-action]");
        if (!button || busy) return;
        const id = Number(button.dataset.id);
        const address = addresses.find(item => Number(item.id) === id);
        if (!address) return;

        if (button.dataset.action === "edit") {
            editingId = id;
            ["label", "recipient_name", "phone", "pincode", "line1", "city"].forEach(key => {
                addressForm.elements[key].value = address[key] || "";
            });
            addressForm.elements.is_default.checked = Boolean(address.is_default);
            formTitle.textContent = "Edit saved address";
            saveButton.textContent = "Update address";
            cancelButton.hidden = false;
            addressForm.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "nearest" });
            addressForm.elements.label.focus();
            return;
        }

        if (button.dataset.action === "delete" && !window.confirm("Delete this saved address?")) return;
        setBusy(true);
        try {
            if (button.dataset.action === "delete") {
                await request("/api/customer/addresses/" + id, { method: "DELETE" });
                notify("Address deleted. Your remaining default address has been kept in place.");
                if (editingId === id) resetAddressForm();
            } else if (button.dataset.action === "default") {
                await request("/api/customer/addresses/" + id + "/default", { method: "PATCH" });
                notify("Default delivery address updated.");
            }
            await refreshAddresses();
        } catch (error) {
            notify(error.message, true);
        } finally {
            setBusy(false);
        }
    });

    console.log("FreshCart Customer Address Management V9 initialized.");
})();