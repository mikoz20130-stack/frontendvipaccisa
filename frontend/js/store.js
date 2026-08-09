(() => {
  "use strict";

  const state = {
    products: [],
    cart: JSON.parse(localStorage.getItem("vip_cart") || "[]"),
    locations: {},
    deliveryFee: 75,
    deliveryEstimate: "2-4 days",
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const fmt = (n) => `${Number(n).toLocaleString()} EGP`;

  function saveCart() {
    localStorage.setItem("vip_cart", JSON.stringify(state.cart));
    renderCart();
  }

  function showToast(msg) {
    const toast = $("#toast");
    toast.textContent = msg;
    toast.classList.add("show");
    setTimeout(() => toast.classList.remove("show"), 3400);
  }

  // ------------------------------------------------------------------
  // Fetch data
  // ------------------------------------------------------------------
  async function loadProducts() {
    const res = await fetch("/api/products");
    state.products = await res.json();
    pruneStaleCartItems();
    renderGrids();
  }

  // Removes cart entries whose product no longer exists/isn't visible
  // (e.g. after a server restart regenerated product IDs, or the item
  // was unlisted) so checkout never gets sent a stale product id.
  function pruneStaleCartItems() {
    const validIds = new Set(state.products.map((p) => p.id));
    const before = state.cart.length;
    state.cart = state.cart.filter((i) => validIds.has(i.productId));
    if (state.cart.length !== before) saveCart();
  }

  async function loadSettings() {
    const res = await fetch("/api/settings");
    const settings = await res.json();
    if (settings.instagramUrl) {
      $("#instagramLink").href = settings.instagramUrl;
      $("#instagramLinkFooter").href = settings.instagramUrl;
    }
    if (settings.storeName) {
      document.title = `${settings.storeName} — Handmade Beaded & String Bracelets`;
    }
    if (settings.deliveryFee != null) state.deliveryFee = settings.deliveryFee;
    if (settings.deliveryEstimate) state.deliveryEstimate = settings.deliveryEstimate;
    renderCart();
  }

  async function loadLocations() {
    const res = await fetch("/api/locations");
    state.locations = await res.json();
    const provinceSelect = $("#provinceSelect");
    Object.keys(state.locations).forEach((province) => {
      const opt = document.createElement("option");
      opt.value = province;
      opt.textContent = province;
      provinceSelect.appendChild(opt);
    });
  }

  // ------------------------------------------------------------------
  // Rendering
  // ------------------------------------------------------------------
  function productCard(p) {
    const onSale = p.discountPrice != null && p.discountPrice < p.price;
    return `
      <div class="product-card" data-id="${p.id}">
        <div class="product-media">
          <div class="badge-row">
            ${p.bestSeller ? '<span class="badge best">Best Seller</span>' : ""}
            ${p.newArrival ? '<span class="badge new">New</span>' : ""}
            ${onSale ? '<span class="badge sale">Sale</span>' : ""}
          </div>
          <img src="${p.image}" alt="${p.name}" loading="lazy" />
        </div>
        <div class="product-info">
          <h3>${p.name}</h3>
          <div class="price-row">
            <span class="price-now">${fmt(onSale ? p.discountPrice : p.price)}</span>
            ${onSale ? `<span class="price-was">${fmt(p.price)}</span>` : ""}
          </div>
          <button class="add-to-cart" data-id="${p.id}">Add to Bag</button>
        </div>
      </div>`;
  }

  function renderGrids() {
    const products = state.products;
    const bestSellers = products.filter((p) => p.bestSeller);
    const newArrivals = products.filter((p) => p.newArrival);

    $("#bestSellerGrid").innerHTML =
      bestSellers.map(productCard).join("") ||
      '<div class="empty-state">Best sellers coming soon.</div>';
    $("#newArrivalGrid").innerHTML =
      newArrivals.map(productCard).join("") ||
      '<div class="empty-state">New arrivals coming soon.</div>';

    renderAllGrid("all");
  }

  function renderAllGrid(filter) {
    let list = state.products;
    if (filter === "bestSeller") list = list.filter((p) => p.bestSeller);
    if (filter === "newArrival") list = list.filter((p) => p.newArrival);
    if (filter === "sale")
      list = list.filter((p) => p.discountPrice != null && p.discountPrice < p.price);

    $("#allProductGrid").innerHTML =
      list.map(productCard).join("") ||
      '<div class="empty-state">No bracelets match this filter yet.</div>';
  }

  $$(".filter-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      $$(".filter-chip").forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      renderAllGrid(chip.dataset.filter);
    });
  });

  document.addEventListener("click", (e) => {
    const btn = e.target.closest(".add-to-cart");
    if (!btn) return;
    addToCart(btn.dataset.id, btn);
  });

  // ------------------------------------------------------------------
  // Cart
  // ------------------------------------------------------------------
  function addToCart(productId, sourceBtn) {
    const product = state.products.find((p) => p.id === productId);
    if (!product) return;
    const existing = state.cart.find((i) => i.productId === productId);
    if (existing) existing.quantity += 1;
    else state.cart.push({ productId, quantity: 1 });
    saveCart();
    if (sourceBtn) {
      const card = sourceBtn.closest(".product-card");
      const img = card ? card.querySelector(".product-media img") : null;
      if (img) flyToCart(img);
      else bumpCart();
    } else {
      bumpCart();
    }
  }

  // Animates a clone of the product image flying from the card to the
  // cart icon, then bumps the cart icon on arrival. Purely visual —
  // never opens the cart drawer.
  function flyToCart(imgEl) {
    const cartIcon = $("#cartBtn");
    if (!imgEl || !cartIcon) return;

    const startRect = imgEl.getBoundingClientRect();
    const endRect = cartIcon.getBoundingClientRect();

    const flying = imgEl.cloneNode(true);
    flying.className = "flying-cart-item";
    flying.style.left = `${startRect.left}px`;
    flying.style.top = `${startRect.top}px`;
    flying.style.width = `${startRect.width}px`;
    flying.style.height = `${startRect.height}px`;
    flying.style.opacity = "1";
    document.body.appendChild(flying);

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        flying.style.left = `${endRect.left + endRect.width / 2 - 10}px`;
        flying.style.top = `${endRect.top + endRect.height / 2 - 10}px`;
        flying.style.width = "20px";
        flying.style.height = "20px";
        flying.style.opacity = "0.3";
        flying.style.borderRadius = "50%";
      });
    });

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      flying.remove();
      bumpCart();
    };
    flying.addEventListener("transitionend", cleanup, { once: true });
    setTimeout(cleanup, 1400); // fallback in case transitionend doesn't fire
  }

  function bumpCart() {
    const cartIcon = $("#cartBtn");
    cartIcon.classList.remove("cart-bump");
    // force reflow so the animation can re-trigger on rapid adds
    void cartIcon.offsetWidth;
    cartIcon.classList.add("cart-bump");
  }

  function cartLineTotal(item, product) {
    const unit = product.discountPrice != null ? product.discountPrice : product.price;
    return unit * item.quantity;
  }

  function renderCart() {
    const items = state.cart
      .map((item) => {
        const product = state.products.find((p) => p.id === item.productId);
        return product ? { item, product } : null;
      })
      .filter(Boolean);

    $("#cartCount").textContent = items.reduce((sum, { item }) => sum + item.quantity, 0);

    if (items.length === 0) {
      $("#cartItems").innerHTML = '<div class="empty-state">Your bag is empty.</div>';
    } else {
      $("#cartItems").innerHTML = items
        .map(
          ({ item, product }) => `
        <div class="cart-item" data-id="${item.productId}">
          <img src="${product.image}" alt="${product.name}" />
          <div class="cart-item-info">
            <h4>${product.name}</h4>
            <div class="qty-row">
              <button class="qty-btn" data-action="dec">−</button>
              <span>${item.quantity}</span>
              <button class="qty-btn" data-action="inc">+</button>
              <button class="remove-item" data-action="remove">Remove</button>
            </div>
          </div>
        </div>`
        )
        .join("");
    }

    const subtotal = items.reduce((sum, { item, product }) => sum + cartLineTotal(item, product), 0);
    const delivery = items.length > 0 ? state.deliveryFee : 0;
    $("#cartSubtotal").textContent = fmt(subtotal);
    $("#cartDelivery").textContent = fmt(delivery);
    $("#cartTotal").textContent = fmt(subtotal + delivery);
  }

  $("#cartItems").addEventListener("click", (e) => {
    const row = e.target.closest(".cart-item");
    if (!row) return;
    const action = e.target.dataset.action;
    const id = row.dataset.id;
    const item = state.cart.find((i) => i.productId === id);
    if (!item) return;
    if (action === "inc") item.quantity += 1;
    if (action === "dec") item.quantity = Math.max(1, item.quantity - 1);
    if (action === "remove") state.cart = state.cart.filter((i) => i.productId !== id);
    saveCart();
  });

  function openDrawer() {
    $("#cartDrawer").classList.add("open");
    $("#overlay").classList.add("open");
  }
  function closeDrawer() {
    $("#cartDrawer").classList.remove("open");
    $("#overlay").classList.remove("open");
  }
  $("#cartBtn").addEventListener("click", openDrawer);
  $("#closeDrawer").addEventListener("click", closeDrawer);
  $("#overlay").addEventListener("click", () => {
    closeDrawer();
    closeCheckout();
  });

  // ------------------------------------------------------------------
  // Location dependent dropdowns
  // ------------------------------------------------------------------
  $("#provinceSelect").addEventListener("change", (e) => {
    const citySelect = $("#citySelect");
    citySelect.innerHTML = "";
    const cities = state.locations[e.target.value] || [];
    if (cities.length === 0) {
      citySelect.innerHTML = '<option value="">Select province first</option>';
      return;
    }
    citySelect.innerHTML =
      '<option value="">Select city</option>' +
      cities.map((c) => `<option value="${c}">${c}</option>`).join("");
  });

  // ------------------------------------------------------------------
  // Checkout flow
  // ------------------------------------------------------------------
  let checkoutData = {};

  function openCheckout() {
    if (state.cart.length === 0) {
      showToast("Your bag is empty");
      return;
    }
    closeDrawer();
    $("#checkoutOverlay").classList.add("open");
    goToStep(1);
  }
  function closeCheckout() {
    $("#checkoutOverlay").classList.remove("open");
  }
  $("#checkoutBtn").addEventListener("click", openCheckout);
  $("#closeCheckout").addEventListener("click", closeCheckout);

  function goToStep(n) {
    $$(".step-dot").forEach((d) => d.classList.toggle("active", Number(d.dataset.step) <= n));
    $("#checkoutStep1").style.display = n === 1 ? "block" : "none";
    $("#checkoutStep2").style.display = n === 2 ? "block" : "none";
    $("#checkoutStep3").style.display = n === 3 ? "block" : "none";
    $("#checkoutConfirmation").style.display = n === 4 ? "block" : "none";
    $("#modalTitle").textContent =
      n === 4 ? "Order Confirmed" : `Checkout — Step ${n} of 3`;
  }

  $("#checkoutStep1").addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    checkoutData = { ...checkoutData, ...Object.fromEntries(fd.entries()) };
    goToStep(2);
  });

  $$(".payment-option").forEach((opt) => {
    opt.addEventListener("click", () => {
      $$(".payment-option").forEach((o) => o.classList.remove("selected"));
      opt.classList.add("selected");
      $(`input[value="${opt.dataset.method}"]`, opt).checked = true;

      $("#instapayInstructions").classList.toggle("show", opt.dataset.method === "instapay");
      $("#teldaInstructions").classList.toggle("show", opt.dataset.method === "telda");
      $("#uploadBox").classList.toggle(
        "show",
        opt.dataset.method === "instapay" || opt.dataset.method === "telda"
      );
    });
  });

  $("#backToStep1").addEventListener("click", () => goToStep(1));
  $("#backToStep2").addEventListener("click", () => goToStep(2));

  $("#checkoutStep2").addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    checkoutData.paymentMethod = fd.get("paymentMethod");
    if (!checkoutData.paymentMethod) {
      showToast("Please select a payment method");
      return;
    }
    if (
      (checkoutData.paymentMethod === "instapay" || checkoutData.paymentMethod === "telda") &&
      !$("#paymentProofInput").files[0]
    ) {
      showToast("Please upload your payment screenshot");
      return;
    }
    renderReview();
    goToStep(3);
  });

  function renderReview() {
    const items = state.cart
      .map((item) => {
        const product = state.products.find((p) => p.id === item.productId);
        return product ? { item, product } : null;
      })
      .filter(Boolean);
    const subtotal = items.reduce((sum, { item, product }) => sum + cartLineTotal(item, product), 0);
    const total = subtotal + state.deliveryFee;

    const lines = items
      .map(
        ({ item, product }) =>
          `<div class="cart-item"><img src="${product.image}" alt="${product.name}" /><div class="cart-item-info"><h4>${product.name} × ${item.quantity}</h4><span>${fmt(cartLineTotal(item, product))}</span></div></div>`
      )
      .join("");

    $("#reviewSummary").innerHTML = `
      <div style="margin-bottom:18px">${lines}</div>
      <div class="total-row small"><span>Subtotal</span><span>${fmt(subtotal)}</span></div>
      <div class="total-row small"><span>Delivery (${state.deliveryEstimate})</span><span>${fmt(state.deliveryFee)}</span></div>
      <div class="total-row"><span>Total</span><span>${fmt(total)}</span></div>
      <div style="color:var(--smoke);font-size:0.85rem;margin-top:14px;line-height:1.6">
        <strong style="color:var(--ivory-dim)">${checkoutData.fullName}</strong><br/>
        ${checkoutData.phone}<br/>
        ${checkoutData.buildingNumber}, ${checkoutData.street}, ${checkoutData.area}<br/>
        ${checkoutData.city}, ${checkoutData.province}<br/>
        Payment: ${checkoutData.paymentMethod.toUpperCase()}
      </div>`;
  }

  $("#placeOrderBtn").addEventListener("click", async () => {
    const btn = $("#placeOrderBtn");
    btn.textContent = "Placing Order…";
    btn.disabled = true;
    try {
      pruneStaleCartItems();
      const items = state.cart
        .filter((i) => state.products.some((p) => p.id === i.productId))
        .map((i) => ({ productId: i.productId, quantity: i.quantity }));

      if (items.length === 0) {
        throw new Error("Your bag is empty — please add an item and try again.");
      }

      const fd = new FormData();
      Object.entries(checkoutData).forEach(([k, v]) => fd.append(k, v));
      fd.append("items", JSON.stringify(items));
      const proofFile = $("#paymentProofInput").files[0];
      if (proofFile) fd.append("paymentProof", proofFile);

      const res = await fetch("/api/orders", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not place order");

      $("#orderNumberDisplay").textContent = data.orderNumber;
      state.cart = [];
      saveCart();
      goToStep(4);
    } catch (err) {
      showToast(err.message);
    } finally {
      btn.textContent = "Place Order";
      btn.disabled = false;
    }
  });

  $("#closeConfirmation").addEventListener("click", () => {
    closeCheckout();
    checkoutData = {};
    $("#checkoutStep1").reset();
    $("#checkoutStep2").reset();
    $$(".payment-option").forEach((o) => o.classList.remove("selected"));
    $("#instapayInstructions").classList.remove("show");
    $("#teldaInstructions").classList.remove("show");
    $("#uploadBox").classList.remove("show");
  });

  // ------------------------------------------------------------------
  // Init
  // ------------------------------------------------------------------
  $("#year").textContent = new Date().getFullYear();
  loadSettings();
  loadLocations();
  loadProducts();
  renderCart();
})();
