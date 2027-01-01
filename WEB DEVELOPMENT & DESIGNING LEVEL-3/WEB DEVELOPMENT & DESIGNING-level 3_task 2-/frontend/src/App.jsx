import React, { useCallback, useEffect, useMemo, useState } from "react";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4000/api";
const PHOTO =
  "https://images.unsplash.com/photo-1579751626657-72bc17010498?auto=format&fit=crop&w=1800&q=85";
const PIZZA_PHOTOS = [
  "https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=900&q=82",
  "https://images.unsplash.com/photo-1571407970349-bc81e7e96d47?auto=format&fit=crop&w=900&q=82",
  "https://images.unsplash.com/photo-1604382355076-af4b0eb60143?auto=format&fit=crop&w=900&q=82",
  "https://images.unsplash.com/photo-1593560708920-61dd98c46a4e?auto=format&fit=crop&w=900&q=82",
  "https://images.unsplash.com/photo-1579751626657-72bc17010498?auto=format&fit=crop&w=900&q=82",
  "https://images.unsplash.com/photo-1571407970349-bc81e7e96d47?auto=format&fit=crop&w=900&q=82",
];
const STATUS_LABELS = {
  awaiting_payment: "Awaiting payment",
  received: "Order received",
  in_kitchen: "In the kitchen",
  sent_for_delivery: "On its way",
  delivered: "Delivered",
};
const DEFAULT_SELECTIONS = {
  baseId: "hand-stretched",
  sauceId: "san-marzano",
  cheeseId: "fior-di-latte",
  sizeId: "regular",
  toppingIds: [],
};

// Keep API errors visible in the UI and send cookies for role-scoped sessions.
async function request(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...options.headers },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(
      body.error || body.message || "Something went wrong. Please try again.",
    );
  return body;
}

// Format backend prices consistently as Indian rupees.
function money(paise) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format((paise || 0) / 100);
}

export default function App() {
  const [menu, setMenu] = useState(null);
  const [session, setSession] = useState({ role: null, user: null });
  const [page, setPage] = useState("home");
  const [authMode, setAuthMode] = useState("login");
  const [authRole, setAuthRole] = useState("user");
  const [authForm, setAuthForm] = useState({
    name: "",
    email: "",
    password: "",
  });
  const [authMessage, setAuthMessage] = useState("");
  const [passwordResetToken, setPasswordResetToken] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [cart, setCart] = useState([]);
  const [orders, setOrders] = useState([]);
  const [checkout, setCheckout] = useState(null);
  const [builderPizza, setBuilderPizza] = useState("");
  const [builderOptions, setBuilderOptions] = useState(DEFAULT_SELECTIONS);
  const [comboId, setComboId] = useState("");
  const [comboPizzas, setComboPizzas] = useState([]);
  const [comboDrinks, setComboDrinks] = useState([]);
  const [partyCount, setPartyCount] = useState(4);
  const [partyPizzas, setPartyPizzas] = useState([]);
  const [partyDrinks, setPartyDrinks] = useState([]);
  const [adminData, setAdminData] = useState({ inventory: [], orders: [] });

  // Load the trusted catalog and restore either customer or admin cookie sessions.
  useEffect(() => {
    Promise.all([request("/menu"), request("/auth/me")])
      .then(([catalog, auth]) => {
        setMenu(catalog);
        setSession(auth);
        if (auth.role) setPage(auth.role === "admin" ? "admin" : "shop");
        if (catalog.pizzas.length) setBuilderPizza(catalog.pizzas[0].id);
        if (catalog.combos.length) setComboId(catalog.combos[0].id);
      })
      .catch((loadError) => setError(loadError.message));
  }, []);

  // Process one-time email and password links returned by the backend.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const verificationToken = params.get("verify");
    const resetToken = params.get("reset");
    if (verificationToken) {
      setBusy(true);
      request("/auth/verify-email", {
        method: "POST",
        body: JSON.stringify({ token: verificationToken }),
      })
        .then((result) => {
          setAuthMode("login");
          setAuthMessage(result.message);
          setPage("auth");
        })
        .catch((linkError) => setError(linkError.message))
        .finally(() => setBusy(false));
    } else if (resetToken) {
      setAuthMode("reset");
      setPasswordResetToken(resetToken);
      setAuthForm((form) => ({ ...form, password: "" }));
      setPage("auth");
    }
    if (verificationToken || resetToken)
      window.history.replaceState({}, "", window.location.pathname);
  }, []);

  // Poll customer orders for live status changes and refresh admin operations data.
  const refreshOrders = useCallback(async () => {
    if (session.role === "user") {
      const result = await request("/orders/mine");
      setOrders(result.orders);
    } else if (session.role === "admin") {
      const [inventory, orderResult] = await Promise.all([
        request("/admin/inventory"),
        request("/admin/orders"),
      ]);
      setAdminData({ inventory: inventory.items, orders: orderResult.orders });
    }
  }, [session.role]);

  useEffect(() => {
    if (!session.role) return undefined;
    refreshOrders().catch((refreshError) => setError(refreshError.message));
    const timer = window.setInterval(() => {
      refreshOrders().catch((refreshError) => setError(refreshError.message));
    }, 8000);
    return () => window.clearInterval(timer);
  }, [session.role, refreshOrders]);

  const cartTotal = useMemo(
    () =>
      cart.reduce((total, item) => total + (item.displayPricePaise || 0), 0),
    [cart],
  );
  const activeCombo = menu?.combos.find((item) => item.id === comboId);

  // Add a fully selected single pizza to the order summary.
  function addPizzaToCart(event) {
    event.preventDefault();
    const pizza = menu.pizzas.find((item) => item.id === builderPizza);
    const base = menu.bases.find((item) => item.id === builderOptions.baseId);
    const sauce = menu.sauces.find(
      (item) => item.id === builderOptions.sauceId,
    );
    const cheese = menu.cheeses.find(
      (item) => item.id === builderOptions.cheeseId,
    );
    const size = menu.sizes.find((item) => item.id === builderOptions.sizeId);
    const toppingsPrice = builderOptions.toppingIds.reduce(
      (sum, id) => sum + menu.toppings.find((item) => item.id === id).price,
      0,
    );
    const price = Math.round(
      (pizza.price + base.price + sauce.price + cheese.price + toppingsPrice) *
        size.multiplier *
        100,
    );
    setCart((items) => [
      ...items,
      {
        id: crypto.randomUUID(),
        line: { kind: "pizza", pizzaId: pizza.id, ...builderOptions },
        label: `${size.name} ${pizza.name}`,
        displayPricePaise: price,
      },
    ]);
    setError("");
  }

  // Add either a fixed combo or a four-to-eight pizza party pack to the cart.
  function addPackageToCart(kind) {
    const isParty = kind === "party";
    const chosenPizzas = isParty ? partyPizzas : comboPizzas;
    const chosenDrinks = isParty ? partyDrinks : comboDrinks;
    const offer = isParty ? null : activeCombo;
    if (
      isParty &&
      (chosenPizzas.length !== Number(partyCount) ||
        chosenPizzas.some((id) => !id) ||
        !chosenDrinks.length)
    ) {
      setError(
        "Choose a pizza for every party pack slot and at least one beverage.",
      );
      return;
    }
    if (
      !isParty &&
      (!offer ||
        chosenPizzas.length !== offer.pizzaCount ||
        chosenPizzas.some((id) => !id) ||
        chosenDrinks.length !== offer.beverageCount ||
        chosenDrinks.some((id) => !id))
    ) {
      setError("Choose each pizza and beverage included in this combo.");
      return;
    }
    const pizzaCost = chosenPizzas.reduce(
      (sum, id) => sum + menu.pizzas.find((item) => item.id === id).price,
      0,
    );
    const drinkCost = chosenDrinks.reduce(
      (sum, id) => sum + menu.beverages.find((item) => item.id === id).price,
      0,
    );
    const total = pizzaCost + drinkCost;
    const percent = isParty ? 15 : offer.discountPercent;
    const line = isParty
      ? { kind: "party", pizzaIds: chosenPizzas, beverageIds: chosenDrinks }
      : {
          kind: "combo",
          comboId: offer.id,
          pizzaIds: chosenPizzas,
          beverageIds: chosenDrinks,
        };
    setCart((items) => [
      ...items,
      {
        id: crypto.randomUUID(),
        line,
        label: isParty ? `Party pack · ${partyCount} pizzas` : offer.name,
        displayPricePaise: total * 100 - Math.round(total * percent),
      },
    ]);
    setError("");
  }

  // Create an order using the backend price and launch the selected test payment flow.
  async function beginCheckout() {
    if (!session.user) {
      setAuthRole("user");
      setAuthMode("login");
      setPage("auth");
      setError("Sign in to place your order.");
      return;
    }
    if (!cart.length) return;
    setBusy(true);
    setError("");
    try {
      const result = await request("/orders", {
        method: "POST",
        body: JSON.stringify({ lines: cart.map((item) => item.line) }),
      });
      if (result.paymentMode === "mock") {
        setCheckout({ order: result.order, mode: "mock" });
      } else {
        await launchRazorpay(result);
      }
    } catch (checkoutError) {
      setError(checkoutError.message);
    } finally {
      setBusy(false);
    }
  }

  // Load Razorpay checkout only for configured test credentials and verify its signature server-side.
  async function launchRazorpay(result) {
    const scriptReady = await new Promise((resolve) => {
      if (window.Razorpay) return resolve(true);
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
    if (!scriptReady)
      throw new Error(
        "Razorpay Checkout could not load. Check your network and try again.",
      );
    const checkoutWindow = new window.Razorpay({
      key: result.razorpay.keyId,
      amount: result.razorpay.amount,
      currency: result.razorpay.currency,
      name: "Firecrust",
      description: `Order ${result.order.orderNumber}`,
      order_id: result.razorpay.id,
      handler: async (payment) => {
        try {
          await request(`/orders/${result.order.id}/confirm-payment`, {
            method: "POST",
            body: JSON.stringify(payment),
          });
          setCart([]);
          await refreshOrders();
          setPage("shop");
        } catch (paymentError) {
          setError(paymentError.message);
        }
      },
      theme: { color: "#e65d35" },
    });
    checkoutWindow.open();
  }

  // Confirm the explicit local mock success action and update stock/status on the backend.
  async function confirmMockPayment() {
    setBusy(true);
    try {
      await request(`/orders/${checkout.order.id}/confirm-payment`, {
        method: "POST",
        body: JSON.stringify({ success: true }),
      });
      setCheckout(null);
      setCart([]);
      await refreshOrders();
      setPage("shop");
    } catch (paymentError) {
      setError(paymentError.message);
    } finally {
      setBusy(false);
    }
  }

  // Handle account form submissions while keeping errors and confirmation feedback accessible.
  async function submitAuth(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setAuthMessage("");
    try {
      if (authMode === "forgot") {
        const result = await request("/auth/forgot-password", {
          method: "POST",
          body: JSON.stringify({ email: authForm.email }),
        });
        setAuthMessage(result.message);
      } else if (authMode === "reset") {
        const result = await request("/auth/reset-password", {
          method: "POST",
          body: JSON.stringify({
            token: passwordResetToken,
            password: authForm.password,
          }),
        });
        setAuthMessage(result.message);
        setPasswordResetToken("");
        setAuthMode("login");
      } else {
        const route =
          authRole === "admin"
            ? "/auth/admin-login"
            : authMode === "register"
              ? "/auth/register"
              : "/auth/login";
        const result = await request(route, {
          method: "POST",
          body: JSON.stringify(authForm),
        });
        if (authMode === "register") {
          setAuthMode("login");
          setAuthMessage(result.message);
        } else {
          setSession({ role: authRole, user: result.user });
          setPage(authRole === "admin" ? "admin" : "shop");
          setAuthForm({ name: "", email: "", password: "" });
        }
      }
    } catch (authError) {
      setError(authError.message);
    } finally {
      setBusy(false);
    }
  }

  // Sign out by clearing the server-managed role cookies.
  async function logout() {
    try {
      await request("/auth/logout", { method: "POST" });
      setSession({ role: null, user: null });
      setOrders([]);
      setAdminData({ inventory: [], orders: [] });
      setPage("home");
    } catch (logoutError) {
      setError(logoutError.message);
    }
  }

  // Admin mutations are sent to guarded endpoints and followed by a fresh dashboard read.
  async function updateOrderStatus(orderId, status) {
    try {
      await request(`/admin/orders/${orderId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await refreshOrders();
    } catch (adminError) {
      setError(adminError.message);
    }
  }

  async function saveInventory(event, item) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    try {
      await request(`/admin/inventory/${item.key}`, {
        method: "PATCH",
        body: JSON.stringify({
          quantity: Number(fields.get("quantity")),
          lowStockThreshold: Number(fields.get("threshold")),
        }),
      });
      await refreshOrders();
    } catch (adminError) {
      setError(adminError.message);
    }
  }

  if (!menu)
    return (
      <main className="loading-screen">
        <span className="brand-mark">F</span>
        <p>{error || "Warming up the oven…"}</p>
      </main>
    );

  return (
    <div className="app-shell">
      {/* Header keeps the shop, customer, and separate admin entry points easy to reach. */}
      <header className="site-header">
        <a
          className="wordmark"
          href="#"
          onClick={(event) => {
            event.preventDefault();
            setPage(
              session.role === "admin"
                ? "admin"
                : session.role
                  ? "shop"
                  : "home",
            );
          }}
        >
          <span className="brand-mark">F</span>
          <span>
            firecrust<small>SLICE OUTSIDE THE LINES</small>
          </span>
        </a>
        <nav className="main-nav" aria-label="Main navigation">
          <a href="#menu" onClick={() => setPage("home")}>
            Our menu
          </a>
          <a href="#offers" onClick={() => setPage("home")}>
            Share & save
          </a>
          {session.role === "user" && (
            <button className="nav-link" onClick={() => setPage("shop")}>
              My orders
            </button>
          )}
          {session.role === "admin" && (
            <button className="nav-link" onClick={() => setPage("admin")}>
              Operations
            </button>
          )}
        </nav>
        <div className="header-actions">
          {/* Header cart shortcut jumps directly to the live order summary. */}
          {(page === "home" || page === "shop") && (
            <a className="cart-shortcut" href="#cart" aria-label={`Open cart with ${cart.length} items`}>
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4 8h16l-1.2 12H5.2L4 8Z" />
                <path d="M9 9V6a3 3 0 0 1 6 0v3" />
              </svg>
              <span>Cart</span>
              <strong className="cart-shortcut-count">{cart.length}</strong>
            </a>
          )}
          {session.user ? (
            <>
              <span className="welcome-user">
                Hey, {session.user.name.split(" ")[0]}
              </span>
              <button
                className="button button-dark button-small"
                onClick={logout}
              >
                Sign out
              </button>
            </>
          ) : (
            <>
              <button
                className="text-button"
                onClick={() => {
                  setAuthRole("admin");
                  setAuthMode("login");
                  setPage("auth");
                }}
              >
                Admin
              </button>
              <button
                className="button button-dark button-small"
                onClick={() => {
                  setAuthRole("user");
                  setAuthMode("login");
                  setPage("auth");
                }}
              >
                Sign in
              </button>
            </>
          )}
        </div>
      </header>

      {/* Animated house-special ticker adds a playful, original shopfront detail. */}
      {(page === "home" || page === "shop") && (
        <div className="ticker-strip" aria-label="Firecrust house specials">
          <span className="ticker-lead">TONIGHT'S PLOT TWIST</span>
          <div className="ticker-window" aria-hidden="true">
            <div className="ticker-track">
              <span>THE DUO NIGHT</span><b>✳</b>
              <span>THREE PIZZAS. ZERO SMALL TALK.</span><b>✳</b>
              <span>PARTY PACKS UP TO EIGHT</span><b>✳</b>
              <span>THE DUO NIGHT</span><b>✳</b>
              <span>THREE PIZZAS. ZERO SMALL TALK.</span><b>✳</b>
              <span>PARTY PACKS UP TO EIGHT</span><b>✳</b>
            </div>
          </div>
          <span className="sr-only">The Duo Night, trio combos, and party packs for up to eight pizzas.</span>
        </div>
      )}

      {error && (
        <div className="alert alert-error" role="alert">
          <span>{error}</span>
          <button aria-label="Dismiss error" onClick={() => setError("")}>
            ×
          </button>
        </div>
      )}

      {/* Landing hero introduces the brand and sends customers directly to pizza ordering. */}
      {(page === "home" || page === "shop") && (
        <>
          <section
            className="hero"
            style={{ "--hero-image": `url("${PHOTO}")` }}
          >
            <div className="hero-content">
              <span className="eyebrow">
                <i /> DOUGH RESTS 24 HOURS · OVEN RUNS HOT
              </span>
              <h1>
                Good crust.
                <br />
                <em>Good chaos.</em>
              </h1>
              <p>
                Slow-rise dough, bold little specials, and toppings with a point
                of view. Made in small batches; shared like you mean it.
              </p>
              <a className="button button-orange" href="#menu">
                Pick your slice <span>↗</span>
              </a>
              <div className="hero-footnote">
                <span>✳</span> 24 HOUR DOUGH · 480° STONE · ZERO SHORTCUTS
              </div>
            </div>
            <div className="hero-stamp">
              <span>
                SMALL
                <br />
                BATCH
                <br />
                <strong>BIG FEELING</strong>
              </span>
              <b>✹</b>
            </div>
          </section>

          {/* Menu section presents catalog items and the individual pizza builder. */}
          <section className="section menu-section" id="menu">
            <div className="section-heading">
              <div>
                <span className="eyebrow eyebrow-dark">THE SLICE INDEX · VOL. 01</span>
                <h2>
                  A line-up
                  <br />
                  worth <em>the napkin.</em>
                </h2>
              </div>
              <p>
                Six house favourites with their own point of view. All built on
                our slow dough and finished at full flame.
              </p>
            </div>
            <div className="pizza-grid">
              {menu.pizzas.map((pizza, index) => (
                <article className="pizza-card" key={pizza.id}>
                  <div className={`pizza-art pizza-art-${index % 4}`}>
                    <img
                      src={PIZZA_PHOTOS[index % PIZZA_PHOTOS.length]}
                      alt={`${pizza.name}, fresh from the oven`}
                      loading="lazy"
                    />
                    <span className="pizza-index">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span className="pizza-price">
                      {money(pizza.price * 100)}
                    </span>
                  </div>
                  <div className="pizza-card-copy">
                    <h3>{pizza.name}</h3>
                    <p>{pizza.description}</p>
                    <span className="small-note">HOUSE-FIRED · MADE TO ORDER</span>
                  </div>
                </article>
              ))}
            </div>
            <form className="builder-panel" onSubmit={addPizzaToCart}>
              <div className="builder-intro">
                <span className="builder-icon">✳</span>
                <div>
                  <span className="eyebrow eyebrow-dark">YOUR IDEA, OUR OVEN</span>
                  <h3>Build a little legend</h3>
                  <p>Choose the base notes. Add your own plot twist.</p>
                </div>
              </div>
              <div className="builder-fields">
                <label>
                  Pizza
                  <select
                    value={builderPizza}
                    onChange={(event) => setBuilderPizza(event.target.value)}
                  >
                    {menu.pizzas.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Size
                  <select
                    value={builderOptions.sizeId}
                    onChange={(event) =>
                      setBuilderOptions({
                        ...builderOptions,
                        sizeId: event.target.value,
                      })
                    }
                  >
                    {menu.sizes.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                        {item.multiplier > 1 ? " (+25%)" : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Crust
                  <select
                    value={builderOptions.baseId}
                    onChange={(event) =>
                      setBuilderOptions({
                        ...builderOptions,
                        baseId: event.target.value,
                      })
                    }
                  >
                    {menu.bases.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                        {item.price ? ` (+${money(item.price * 100)})` : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Sauce
                  <select
                    value={builderOptions.sauceId}
                    onChange={(event) =>
                      setBuilderOptions({
                        ...builderOptions,
                        sauceId: event.target.value,
                      })
                    }
                  >
                    {menu.sauces.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                        {item.price ? ` (+${money(item.price * 100)})` : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Cheese
                  <select
                    value={builderOptions.cheeseId}
                    onChange={(event) =>
                      setBuilderOptions({
                        ...builderOptions,
                        cheeseId: event.target.value,
                      })
                    }
                  >
                    {menu.cheeses.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                        {item.price ? ` (+${money(item.price * 100)})` : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="builder-toppings">
                  Add toppings{" "}
                  <select
                    multiple
                    value={builderOptions.toppingIds}
                    onChange={(event) =>
                      setBuilderOptions({
                        ...builderOptions,
                        toppingIds: Array.from(
                          event.target.selectedOptions,
                          (option) => option.value,
                        ),
                      })
                    }
                  >
                    {menu.toppings.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} (+{money(item.price * 100)})
                      </option>
                    ))}
                  </select>
                  <small>Hold Ctrl (Windows) or ⌘ (Mac) for multiple.</small>
                </label>
              </div>
              <button className="button button-dark" type="submit">
                Add your pizza <span>＋</span>
              </button>
            </form>
          </section>

          {/* Combo and party offers support curated meals and build-your-own group packs. */}
          <section className="offers-section" id="offers">
            <div className="section offers-inner">
              <div className="section-heading offers-heading">
                <div>
                  <span className="eyebrow">BETTER TOGETHER</span>
                  <h2>
                    More slices.
                    <br />
                    <em>Less planning.</em>
                  </h2>
                </div>
                <p>
                  Pick a duo, a trio, or a table full of people who all said they
                  were not that hungry.
                </p>
              </div>
              <div className="combo-grid">
                {menu.combos.map((combo, index) => (
                  <button
                    className={`combo-card combo-card-${index}`}
                    key={combo.id}
                    onClick={() => {
                      setComboId(combo.id);
                      setComboPizzas([]);
                      setComboDrinks([]);
                      document
                        .getElementById("combo-builder")
                        ?.scrollIntoView({ behavior: "smooth" });
                    }}
                  >
                    <span className="combo-number">0{index + 1}</span>
                    <span className="combo-promo">
                      {combo.discountPercent}% OFF
                    </span>
                    <h3>{combo.name}</h3>
                    <p>{combo.description}</p>
                    <span className="combo-link">
                      Build this combo <b>↗</b>
                    </span>
                  </button>
                ))}
              </div>
              <div className="package-builders">
                <div className="package-card" id="combo-builder">
                  <span className="eyebrow eyebrow-dark">THE SET MENU</span>
                  <h3>Pick a combo</h3>
                  <label>
                    Offer
                    <select
                      value={comboId}
                      onChange={(event) => {
                        setComboId(event.target.value);
                        setComboPizzas([]);
                        setComboDrinks([]);
                      }}
                    >
                      {menu.combos.map((combo) => (
                        <option key={combo.id} value={combo.id}>
                          {combo.name} · {combo.pizzaCount} pizza
                          {combo.pizzaCount > 1 ? "s" : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                  {activeCombo && (
                    <>
                      <div className="selection-list">
                        {Array.from(
                          { length: activeCombo.pizzaCount },
                          (_, index) => (
                            <label key={`pizza-${index}`}>
                              Pizza {index + 1}
                              <select
                                value={comboPizzas[index] || ""}
                                onChange={(event) =>
                                  setComboPizzas((items) => {
                                    const next = [...items];
                                    next[index] = event.target.value;
                                    return next;
                                  })
                                }
                              >
                                <option value="">Choose pizza</option>
                                {menu.pizzas.map((pizza) => (
                                  <option key={pizza.id} value={pizza.id}>
                                    {pizza.name}
                                  </option>
                                ))}
                              </select>
                            </label>
                          ),
                        )}
                      </div>
                      <div className="selection-list">
                        {Array.from(
                          { length: activeCombo.beverageCount },
                          (_, index) => (
                            <label key={`drink-${index}`}>
                              Drink {index + 1}
                              <select
                                value={comboDrinks[index] || ""}
                                onChange={(event) =>
                                  setComboDrinks((items) => {
                                    const next = [...items];
                                    next[index] = event.target.value;
                                    return next;
                                  })
                                }
                              >
                                <option value="">Choose beverage</option>
                                {menu.beverages.map((drink) => (
                                  <option key={drink.id} value={drink.id}>
                                    {drink.name}
                                  </option>
                                ))}
                              </select>
                            </label>
                          ),
                        )}
                      </div>
                    </>
                  )}
                  <button
                    className="button button-orange"
                    onClick={() => addPackageToCart("combo")}
                  >
                    Add combo <span>＋</span>
                  </button>
                </div>
                <div className="package-card party-card">
                  <span className="eyebrow eyebrow-dark">THE BIG ONE</span>
                  <h3>Party pack</h3>
                  <p>
                    Four to eight pizzas, plus a mix of drinks your whole crew
                    will actually want.
                  </p>
                  <label>
                    Number of pizzas
                    <select
                      value={partyCount}
                      onChange={(event) => {
                        const count = Number(event.target.value);
                        setPartyCount(count);
                        setPartyPizzas((items) => items.slice(0, count));
                      }}
                    >
                      {[4, 5, 6, 7, 8].map((count) => (
                        <option key={count} value={count}>
                          {count} pizzas
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="selection-list">
                    {Array.from({ length: Number(partyCount) }, (_, index) => (
                      <label key={`party-pizza-${index}`}>
                        Pizza {index + 1}
                        <select
                          value={partyPizzas[index] || ""}
                          onChange={(event) =>
                            setPartyPizzas((items) => {
                              const next = [...items];
                              next[index] = event.target.value;
                              return next;
                            })
                          }
                        >
                          <option value="">Choose pizza</option>
                          {menu.pizzas.map((pizza) => (
                            <option key={pizza.id} value={pizza.id}>
                              {pizza.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    ))}
                  </div>
                  <fieldset className="drink-choices">
                    <legend>
                      Choose your beverages <span>(pick more than one)</span>
                    </legend>
                    {menu.beverages.map((drink) => (
                      <label key={drink.id}>
                        <input
                          type="checkbox"
                          checked={partyDrinks.includes(drink.id)}
                          onChange={() =>
                            setPartyDrinks((items) =>
                              items.includes(drink.id)
                                ? items.filter((id) => id !== drink.id)
                                : [...items, drink.id],
                            )
                          }
                        />
                        {drink.name}
                        <small>{money(drink.price * 100)}</small>
                      </label>
                    ))}
                  </fieldset>
                  <button
                    className="button button-dark"
                    onClick={() => addPackageToCart("party")}
                  >
                    Build party pack <span>＋</span>
                  </button>
                  <small className="discount-note">
                    15% off your complete party pack
                  </small>
                </div>
              </div>
            </div>
          </section>

          {/* Customer dashboard displays the order summary and status progress updates. */}
          <section className="section order-section" id="my-orders">
            <div className="order-column">
              <div className="section-heading order-heading">
                <div>
                  <span className="eyebrow eyebrow-dark">
                    {session.role === "user"
                      ? "YOUR EVENING, SORTED"
                      : "READY WHEN YOU ARE"}
                  </span>
                  <h2>
                    {session.role === "user" ? (
                      "Your orders."
                    ) : (
                      <>
                        Good things are
                        <br />
                        <em>on the menu.</em>
                      </>
                    )}
                  </h2>
                </div>
              </div>
              {session.role === "user" && orders.length > 0 && (
                <div className="customer-orders">
                  {orders.map((order) => (
                    <article className="customer-order" key={order.id}>
                      <div className="customer-order-top">
                        <div>
                          <span className="small-note">
                            {order.orderNumber}
                          </span>
                          <h3>{money(order.amountPaise)}</h3>
                        </div>
                        <span className={`status-pill status-${order.status}`}>
                          {STATUS_LABELS[order.status]}
                        </span>
                      </div>
                      <p>
                        {order.lines
                          .map(
                            (line) =>
                              `${line.name} · ${money(line.unitPricePaise)}`,
                          )
                          .join(" / ")}
                      </p>
                      <div className="status-track">
                        {[
                          "received",
                          "in_kitchen",
                          "sent_for_delivery",
                          "delivered",
                        ].map((status, index) => (
                          <span
                            className={
                              [
                                "received",
                                "in_kitchen",
                                "sent_for_delivery",
                                "delivered",
                              ].indexOf(order.status) >= index
                                ? "track-done"
                                : ""
                            }
                            key={status}
                          >
                            <i />
                            {STATUS_LABELS[status]}
                          </span>
                        ))}
                      </div>
                    </article>
                  ))}
                </div>
              )}
              {session.role === "user" && orders.length === 0 && (
                <p className="empty-orders">
                  Your first Firecrust moment is just a few clicks away.
                </p>
              )}
            </div>
            <aside className="cart-card" id="cart" aria-labelledby="cart-title">
              <div className="cart-top">
                <span className="eyebrow eyebrow-dark">THE GOOD STUFF</span>
                <span className="cart-count">{cart.length}</span>
              </div>
              <h3 id="cart-title">Your order</h3>
              {cart.length === 0 ? (
                <p className="cart-empty">A little something for the table?</p>
              ) : (
                <div className="cart-lines">
                  {cart.map((item) => (
                    <div className="cart-line" key={item.id}>
                      <div>
                        <strong>{item.label}</strong>
                        <button
                          onClick={() =>
                            setCart((items) =>
                              items.filter((entry) => entry.id !== item.id),
                            )
                          }
                        >
                          Remove
                        </button>
                      </div>
                      <span>{money(item.displayPricePaise)}</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="cart-total">
                <span>Estimated total</span>
                <strong>{money(cartTotal)}</strong>
              </div>
              <button
                className="button button-orange button-full"
                onClick={beginCheckout}
                disabled={!cart.length || busy}
              >
                {busy ? "One moment…" : "Continue to payment"} <span>→</span>
              </button>
              <small className="cart-caption">
                Secure checkout · Freshly made · Always worth it
              </small>
            </aside>
          </section>
          <footer className="site-footer">
            <a className="wordmark wordmark-footer" href="#">
              <span className="brand-mark">F</span>
              <span>
                firecrust<small>SLICE OUTSIDE THE LINES</small>
              </span>
            </a>
            <span>Made for nights that turn into stories.</span>
            <span>© {new Date().getFullYear()} Firecrust Kitchen</span>
          </footer>
        </>
      )}

      {/* Customer account forms cover registration, sign-in, verification, and password recovery. */}
      {page === "auth" && (
        <main className="auth-page">
          <div
            className="auth-photo"
            style={{ "--hero-image": `url("${PHOTO}")` }}
          >
            <span className="eyebrow">PULL UP A CHAIR</span>
            <h2>
              Good food.
              <br />
              <em>Better company.</em>
            </h2>
            <p>Sign in, get comfortable, and let us bring the good stuff.</p>
          </div>
          <section className="auth-card">
            <button className="back-link" onClick={() => setPage("home")}>
              ← Back to the menu
            </button>
            <span className="eyebrow eyebrow-dark">
              {authRole === "admin" ? "TEAM ACCESS" : "YOUR TABLE IS WAITING"}
            </span>
            <h1>
              {authMode === "register"
                ? "Make it official."
                : authMode === "forgot"
                  ? "Forgot password?"
                  : authMode === "reset"
                    ? "A fresh start."
                    : "Come on in."}
            </h1>
            <p className="auth-subtitle">
              {authRole === "admin"
                ? "Firecrust team sign-in."
                : "One account for all the good stuff."}
            </p>
            {authMessage && (
              <div className="alert alert-success" role="status">
                {authMessage}
              </div>
            )}
            <form onSubmit={submitAuth}>
              {authMode === "register" && (
                <label>
                  Your name
                  <input
                    required
                    maxLength="80"
                    autoComplete="name"
                    value={authForm.name}
                    onChange={(event) =>
                      setAuthForm({ ...authForm, name: event.target.value })
                    }
                  />
                </label>
              )}
              {authMode !== "reset" && (
                <label>
                  Email address
                  <input
                    required
                    type="email"
                    autoComplete="email"
                    value={authForm.email}
                    onChange={(event) =>
                      setAuthForm({ ...authForm, email: event.target.value })
                    }
                  />
                </label>
              )}
              {["login", "register", "reset"].includes(authMode) && (
                <label>
                  Password
                  <input
                    required
                    type="password"
                    minLength={authMode === "login" ? 1 : 8}
                    pattern={
                      authMode === "login" ? undefined : "(?=.*\\d).{8,}"
                    }
                    title={
                      authMode === "login"
                        ? undefined
                        : "Use at least 8 characters and include one number."
                    }
                    autoComplete={
                      authMode === "login" ? "current-password" : "new-password"
                    }
                    value={authForm.password}
                    onChange={(event) =>
                      setAuthForm({ ...authForm, password: event.target.value })
                    }
                  />
                  {authMode !== "login" && (
                    <small>At least 8 characters and one number.</small>
                  )}
                </label>
              )}
              <button
                className="button button-orange button-full"
                disabled={busy}
              >
                {busy
                  ? "Please wait…"
                  : authMode === "register"
                    ? "Create account"
                    : authMode === "forgot"
                      ? "Send reset link"
                      : authMode === "reset"
                        ? "Update password"
                        : authRole === "admin"
                          ? "Team sign in"
                          : "Sign in"}{" "}
                <span>→</span>
              </button>
            </form>
            {authRole === "user" && authMode === "login" && (
              <button
                className="text-button auth-helper"
                onClick={() => {
                  setAuthMode("forgot");
                  setAuthMessage("");
                }}
              >
                Forgot your password?
              </button>
            )}
            {authRole === "user" && ["forgot", "reset"].includes(authMode) && (
              <button
                className="role-switch"
                onClick={() => {
                  setAuthMode("login");
                  setError("");
                  setAuthMessage("");
                }}
              >
                ← Back to sign in
              </button>
            )}
            {authRole === "user" &&
              ["login", "register"].includes(authMode) && (
                <p className="auth-switch">
                  {authMode === "login"
                    ? "New around here?"
                    : "Already have an account?"}{" "}
                  <button
                    onClick={() => {
                      setAuthMode(authMode === "login" ? "register" : "login");
                      setAuthMessage("");
                    }}
                  >
                    {authMode === "login" ? "Create an account" : "Sign in"}
                  </button>
                </p>
              )}
            <button
              className="role-switch"
              onClick={() => {
                setAuthRole(authRole === "admin" ? "user" : "admin");
                setAuthMode("login");
                setError("");
              }}
            >
              {authRole === "admin"
                ? "← Customer sign in"
                : "Firecrust team? Admin sign in →"}
            </button>
          </section>
        </main>
      )}

      {/* Protected admin dashboard provides inventory controls and kitchen order progression. */}
      {page === "admin" && session.role === "admin" && (
        <main className="admin-page">
          <div className="admin-heading">
            <div>
              <span className="eyebrow eyebrow-dark">FIRECRUST OPERATIONS</span>
              <h1>
                Behind the <em>good stuff.</em>
              </h1>
              <p>Stock, kitchen flow, and every order in one place.</p>
            </div>
            <span className="admin-tag">TEAM DASHBOARD</span>
          </div>
          <section className="admin-section">
            <div className="admin-section-heading">
              <div>
                <span className="eyebrow eyebrow-dark">THE PANTRY</span>
                <h2>Inventory</h2>
              </div>
              <span>Alerts send when stock dips below your threshold.</span>
            </div>
            <div className="inventory-grid">
              {adminData.inventory.map((item) => (
                <form
                  className={`inventory-card ${item.quantity < item.lowStockThreshold ? "inventory-low" : ""}`}
                  key={item.key}
                  onSubmit={(event) => saveInventory(event, item)}
                >
                  <div>
                    <span className="inventory-dot" />
                    <h3>{item.label}</h3>
                  </div>
                  <strong>
                    {item.quantity}
                    <small> units</small>
                  </strong>
                  {item.quantity < item.lowStockThreshold && (
                    <span className="low-stock-label">LOW STOCK</span>
                  )}
                  <label>
                    Available quantity
                    <input
                      name="quantity"
                      type="number"
                      min="0"
                      step="1"
                      defaultValue={item.quantity}
                      required
                    />
                  </label>
                  <label>
                    Alert below
                    <input
                      name="threshold"
                      type="number"
                      min="0"
                      step="1"
                      defaultValue={item.lowStockThreshold}
                      required
                    />
                  </label>
                  <button className="button button-dark button-small">
                    Save stock
                  </button>
                </form>
              ))}
            </div>
          </section>
          <section className="admin-section">
            <div className="admin-section-heading">
              <div>
                <span className="eyebrow eyebrow-dark">FROM THE OVEN</span>
                <h2>Order board</h2>
              </div>
              <span>
                {adminData.orders.length} paid orders · refreshes every 8
                seconds
              </span>
            </div>
            {adminData.orders.length === 0 ? (
              <p className="empty-orders">
                No paid orders just yet. The first one is on its way.
              </p>
            ) : (
              <div className="admin-orders">
                {adminData.orders.map((order) => (
                  <article className="admin-order" key={order.id}>
                    <div className="admin-order-title">
                      <div>
                        <span className="small-note">{order.orderNumber}</span>
                        <h3>
                          {order.customer?.name || "Customer"}{" "}
                          <small>· {order.customer?.email}</small>
                        </h3>
                      </div>
                      <strong>{money(order.amountPaise)}</strong>
                    </div>
                    <p>
                      {order.lines
                        .map((line) => `${line.name} (${line.quantity})`)
                        .join(" · ")}
                    </p>
                    <div className="admin-order-controls">
                      <span className={`status-pill status-${order.status}`}>
                        {STATUS_LABELS[order.status]}
                      </span>
                      {order.status !== "delivered" && (
                        <button
                          className="button button-orange button-small"
                          onClick={() =>
                            updateOrderStatus(
                              order.id,
                              {
                                received: "in_kitchen",
                                in_kitchen: "sent_for_delivery",
                                sent_for_delivery: "delivered",
                              }[order.status],
                            )
                          }
                        >
                          Move to{" "}
                          {
                            STATUS_LABELS[
                              {
                                received: "in_kitchen",
                                in_kitchen: "sent_for_delivery",
                                sent_for_delivery: "delivered",
                              }[order.status]
                            ]
                          }{" "}
                          →
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </main>
      )}

      {/* Mock mode presents an explicit test-success control rather than imitating live payment. */}
      {checkout?.mode === "mock" && (
        <div className="modal-backdrop" role="presentation">
          <section
            className="payment-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="payment-title"
          >
            <button
              className="modal-close"
              aria-label="Close"
              onClick={() => setCheckout(null)}
            >
              ×
            </button>
            <span className="payment-icon">✓</span>
            <span className="eyebrow eyebrow-dark">LOCAL TEST CHECKOUT</span>
            <h2 id="payment-title">That’s a good-looking order.</h2>
            <p>
              Order <strong>{checkout.order.orderNumber}</strong> ·{" "}
              {money(checkout.order.amountPaise)}
            </p>
            <p className="payment-note">
              This is a mock payment. No money will be charged.
            </p>
            <button
              className="button button-orange button-full"
              onClick={confirmMockPayment}
              disabled={busy}
            >
              {busy ? "Confirming…" : "Success — confirm test order"}{" "}
              <span>→</span>
            </button>
            <button
              className="cancel-payment"
              onClick={() => setCheckout(null)}
            >
              Not now
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
