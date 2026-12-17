/*
 * BazarBaa — interface and data loading.
 * All calculations and checks live in logic.js (window.BazarLogic).
 */
(function () {
  "use strict";

  /* ------------------------------------------------------------------
   * SUPABASE SETTINGS
   * Paste your Project URL and the PUBLIC anon / publishable key here.
   * NEVER paste the service_role (secret) key — the app refuses to use it.
   * While both values are empty the site works in demo mode.
   * ------------------------------------------------------------------ */
  var SUPABASE_URL = "";
  var SUPABASE_ANON_KEY = "";
  var TABLE = "prices";

  var Logic = window.BazarLogic;
  var DEMO_STORAGE_KEY = "bazarbaa_demo_prices_v1";

  var state = {
    status: "loading", // loading | ready | error
    errorMessage: "",
    entries: [],
    category: "All",
    search: "",
    saving: false
  };

  var el = {};
  var toastTimer = null;

  /* ---------- helpers ---------- */

  function $(id) {
    return document.getElementById(id);
  }

  /** Create an element safely (text is never inserted as HTML). */
  function h(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function formatDate(value) {
    var date = new Date(value);
    if (isNaN(date.getTime())) return "";
    return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  }

  /* ---------- data layer ---------- */

  function getMode() {
    var url = SUPABASE_URL.trim();
    var key = SUPABASE_ANON_KEY.trim();
    if (!url || !key) return "demo";
    if (Logic.isForbiddenKey(key)) return "forbidden";
    return "supabase";
  }

  function demoSeed() {
    var day = 24 * 60 * 60 * 1000;
    var now = Date.now();
    var rows = [
      ["Beef", "Meat", "Osh Bazaar", 2, 1200],
      ["Beef", "Meat", "Dordoi Bazaar", 1.5, 930],
      ["Beef", "Meat", "Alamedin Bazaar", 1, 640],
      ["Beef", "Meat", "Ortosay Bazaar", 1, 1000],
      ["Lamb", "Meat", "Osh Bazaar", 1, 700],
      ["Lamb", "Meat", "Ortosay Bazaar", 2, 1480],
      ["Chicken", "Meat", "Alamedin Bazaar", 2, 580],
      ["Chicken", "Meat", "Dordoi Bazaar", 1.5, 465],
      ["Milk", "Dairy", "Osh Bazaar", 3, 210],
      ["Milk", "Dairy", "Alamedin Bazaar", 2, 150],
      ["Milk", "Dairy", "Ortosay Bazaar", 1, 80],
      ["Cheese", "Dairy", "Dordoi Bazaar", 0.5, 260],
      ["Cheese", "Dairy", "Osh Bazaar", 1, 560]
    ];
    return rows.map(function (row, index) {
      var entry = Logic.buildEntry({
        product: row[0], category: row[1], bazaar: row[2], weight: row[3], total: row[4]
      });
      entry.id = "demo-" + (index + 1);
      entry.created_at = new Date(now - (index + 1) * day).toISOString();
      return entry;
    });
  }

  function readDemo() {
    try {
      var raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) { /* storage is not available — use memory only */ }
    return null;
  }

  function writeDemo(rows) {
    try {
      window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(rows));
    } catch (e) { /* ignore */ }
  }

  var demoMemory = null;

  function wait(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function supabaseRequest(path, options) {
    var key = SUPABASE_ANON_KEY.trim();
    var settings = options || {};
    settings.headers = Object.assign(
      { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" },
      settings.headers || {}
    );
    return fetch(SUPABASE_URL.trim().replace(/\/+$/, "") + "/rest/v1/" + path, settings).catch(function () {
      throw new Error("Cannot reach the database. Check your internet connection and the Supabase URL.");
    }).then(function (response) {
      return response.text().then(function (text) {
        var body = null;
        try { body = text ? JSON.parse(text) : null; } catch (e) { body = null; }
        if (!response.ok) {
          throw new Error((body && body.message) || "The database answered with error " + response.status + ".");
        }
        return body;
      });
    });
  }

  function fetchEntries() {
    var mode = getMode();
    if (mode === "forbidden") {
      return Promise.reject(new Error("A service_role key was detected. Use only the public anon key in app.js."));
    }
    if (mode === "supabase") {
      return supabaseRequest(TABLE + "?select=*&order=created_at.desc").then(function (rows) {
        return Array.isArray(rows) ? rows : [];
      });
    }
    return wait(500).then(function () {
      if (!demoMemory) demoMemory = readDemo() || demoSeed();
      return demoMemory.slice();
    });
  }

  function saveEntry(entry) {
    var mode = getMode();
    if (mode === "forbidden") {
      return Promise.reject(new Error("A service_role key was detected. Use only the public anon key in app.js."));
    }
    if (mode === "supabase") {
      return supabaseRequest(TABLE, {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify(entry)
      }).then(function (rows) {
        return Array.isArray(rows) && rows[0] ? rows[0] : entry;
      });
    }
    return wait(400).then(function () {
      if (!demoMemory) demoMemory = readDemo() || demoSeed();
      var saved = Object.assign({}, entry, {
        id: "demo-" + Date.now(),
        created_at: new Date().toISOString()
      });
      demoMemory = [saved].concat(demoMemory);
      writeDemo(demoMemory);
      return saved;
    });
  }

  /* ---------- rendering ---------- */

  function renderBadge() {
    var mode = getMode();
    el.badge.className = "badge " + (mode === "supabase" ? "badge-live" : mode === "forbidden" ? "badge-danger" : "badge-soft");
    el.badge.textContent = mode === "supabase" ? "Supabase connected" : mode === "forbidden" ? "Wrong key" : "Demo data";
  }

  function stateBox(kind, icon, title, text, buttonLabel, onClick) {
    var box = h("div", "state" + (kind === "error" ? " state-error" : ""));
    box.appendChild(h("div", "state-icon", icon));
    box.appendChild(h("h3", "", title));
    box.appendChild(h("p", "", text));
    if (buttonLabel) {
      var button = h("button", "btn btn-ghost btn-small", buttonLabel);
      button.type = "button";
      button.addEventListener("click", onClick);
      box.appendChild(button);
    }
    return box;
  }

  function renderSkeletons(container, count) {
    clear(container);
    for (var i = 0; i < count; i++) {
      var s = h("div", "skeleton");
      s.setAttribute("aria-hidden", "true");
      container.appendChild(s);
    }
    container.appendChild(h("p", "visually-hidden", "Loading prices…"));
  }

  function renderSummary() {
    var bazaars = {};
    var products = {};
    state.entries.forEach(function (entry) {
      bazaars[Logic.cleanText(entry.bazaar).toLowerCase()] = entry.bazaar;
      products[Logic.productKey(entry.product)] = entry.product;
    });
    el.sumEntries.textContent = state.entries.length;
    el.sumProducts.textContent = Object.keys(products).length;
    el.sumBazaars.textContent = Object.keys(bazaars).length;

    fillDatalist(el.productList, products);
    fillDatalist(el.bazaarList, bazaars);
  }

  function fillDatalist(list, map) {
    clear(list);
    Object.keys(map).sort().forEach(function (key) {
      var option = document.createElement("option");
      option.value = map[key];
      list.appendChild(option);
    });
  }

  function renderStats() {
    if (state.status === "loading") return renderSkeletons(el.stats, 3);
    clear(el.stats);
    if (state.status === "error") {
      el.stats.appendChild(stateBox("error", "!", "Averages are not available", "Prices could not be loaded."));
      return;
    }
    var stats = Logic.getProductStats(state.entries);
    if (stats.length === 0) {
      el.stats.appendChild(stateBox("empty", "∅", "No averages yet", "Add the first price to see the average."));
      return;
    }
    stats.forEach(function (item) {
      var card = h("article", "stat");
      var top = h("div", "stat-top");
      top.appendChild(h("h3", "", item.product));
      top.appendChild(h("span", "badge " + (item.category === "Dairy" ? "badge-dairy" : "badge-meat"), item.category));
      card.appendChild(top);

      card.appendChild(h("p", "stat-label", "Average price"));
      var value = h("p", "stat-value", Logic.formatMoney(item.average) + " ");
      value.appendChild(h("small", "", "KGS/kg"));
      card.appendChild(value);
      card.appendChild(h("p", "muted", item.count + (item.count === 1 ? " price" : " prices")));

      var cheapest = h("div", "stat-cheapest");
      cheapest.appendChild(h("p", "stat-label", "Cheapest bazaar"));
      cheapest.appendChild(h("strong", "", item.cheapestBazaar));
      cheapest.appendChild(h("span", "", Logic.formatMoney(item.cheapestPrice) + " KGS/kg"));
      card.appendChild(cheapest);

      el.stats.appendChild(card);
    });
  }

  function renderList() {
    if (state.status === "loading") {
      el.listCount.textContent = "Loading…";
      return renderSkeletons(el.list, 4);
    }
    clear(el.list);
    if (state.status === "error") {
      el.listCount.textContent = "Something went wrong";
      el.list.appendChild(
        stateBox("error", "!", "Could not load prices", state.errorMessage || "Please try again.", "Try again", loadEntries)
      );
      return;
    }
    if (state.entries.length === 0) {
      el.listCount.textContent = "0 prices";
      el.list.appendChild(
        stateBox("empty", "∅", "No prices yet", "Be the first one — add a price using the form.", "Add a price", focusForm)
      );
      return;
    }

    var marked = Logic.sortNewestFirst(Logic.markEntries(state.entries));
    var visible = Logic.filterEntries(marked, state.category, state.search);
    el.listCount.textContent = "Showing " + visible.length + " of " + state.entries.length + (state.entries.length === 1 ? " price" : " prices");

    if (visible.length === 0) {
      el.list.appendChild(
        stateBox("empty", "?", "Nothing found", "No prices match your filter.", "Reset filter", resetFilters)
      );
      return;
    }

    visible.forEach(function (entry) {
      var item = h("article", "price-item" + (entry.tooExpensive ? " is-expensive" : ""));

      var main = h("div", "price-main");
      var title = h("div", "price-title");
      title.appendChild(h("h3", "", entry.product));
      title.appendChild(h("span", "badge " + (entry.category === "Dairy" ? "badge-dairy" : "badge-meat"), entry.category));
      main.appendChild(title);

      var meta = h("p", "price-meta");
      meta.appendChild(h("b", "", entry.bazaar));
      meta.appendChild(document.createTextNode(
        " · " + Logic.round2(entry.weight) + " kg for " + Logic.formatMoney(entry.total) + " KGS" +
        (formatDate(entry.created_at) ? " · " + formatDate(entry.created_at) : "")
      ));
      main.appendChild(meta);
      item.appendChild(main);

      var side = h("div", "price-side");
      side.appendChild(h("div", "price-value", Logic.formatMoney(entry.price_per_kg)));
      side.appendChild(h("div", "price-unit", "KGS per kg"));
      item.appendChild(side);

      if (entry.tooExpensive) {
        var warning = h("div", "price-warning");
        warning.appendChild(h("span", "badge badge-danger", "Too expensive"));
        warning.appendChild(h("span", "", "More than 30% above the average of " + Logic.formatMoney(entry.average) + " KGS/kg."));
        item.appendChild(warning);
      }

      el.list.appendChild(item);
    });
  }

  function renderAll() {
    renderBadge();
    renderSummary();
    renderStats();
    renderList();
    el.refresh.disabled = state.status === "loading";
  }

  /* ---------- form ---------- */

  var FIELDS = ["product", "category", "bazaar", "weight", "total"];

  function readForm() {
    return {
      product: el.form.product.value,
      category: el.form.category.value,
      bazaar: el.form.bazaar.value,
      weight: el.form.weight.value,
      total: el.form.total.value
    };
  }

  function showFieldErrors(errors) {
    FIELDS.forEach(function (name) {
      var input = el.form[name];
      var message = $("error-" + name);
      if (errors[name]) {
        input.classList.add("is-invalid");
        input.setAttribute("aria-invalid", "true");
        input.setAttribute("aria-describedby", "error-" + name);
        message.textContent = errors[name];
        message.hidden = false;
      } else {
        input.classList.remove("is-invalid");
        input.removeAttribute("aria-invalid");
        input.removeAttribute("aria-describedby");
        message.textContent = "";
        message.hidden = true;
      }
    });
  }

  function showAlert(kind, text) {
    if (!text) {
      el.alert.hidden = true;
      el.alert.textContent = "";
      return;
    }
    el.alert.className = "alert " + (kind === "success" ? "alert-success" : "alert-error");
    el.alert.textContent = text;
    el.alert.hidden = false;
  }

  function updatePerKg() {
    var value = Logic.calcPricePerKg(el.form.total.value, el.form.weight.value);
    el.perKg.textContent = value === null ? "—" : Logic.formatMoney(value) + " KGS";
  }

  function setSaving(saving) {
    state.saving = saving;
    el.submit.disabled = saving;
    el.clear.disabled = saving;
    clear(el.submit);
    if (saving) {
      var spinner = h("span", "spinner");
      spinner.setAttribute("aria-hidden", "true");
      el.submit.appendChild(spinner);
      el.submit.appendChild(document.createTextNode("Saving…"));
    } else {
      el.submit.textContent = "Publish price";
    }
  }

  function resetForm() {
    el.form.reset();
    showFieldErrors({});
    updatePerKg();
  }

  function onSubmit(event) {
    event.preventDefault();
    if (state.saving) return;

    var input = readForm();
    var check = Logic.validateEntry(input);
    showFieldErrors(check.errors);

    if (!check.valid) {
      showAlert("error", "Please fix the errors below. The price was not saved.");
      var firstInvalid = FIELDS.filter(function (name) { return check.errors[name]; })[0];
      el.form[firstInvalid].focus();
      return;
    }

    var entry = Logic.buildEntry(input);
    showAlert(null);
    setSaving(true);

    saveEntry(entry)
      .then(function (saved) {
        state.entries = [saved].concat(state.entries);
        if (state.status !== "ready") state.status = "ready";
        resetForm();
        renderAll();
        var message = "Saved: " + saved.product + " — " + Logic.formatMoney(saved.price_per_kg) + " KGS per kg.";
        showAlert("success", message);
        showToast(message, false);
      })
      .catch(function (error) {
        var message = "Could not save the price. " + (error && error.message ? error.message : "Please try again.");
        showAlert("error", message);
        showToast("Saving failed", true);
      })
      .then(function () {
        setSaving(false);
      });
  }

  /* ---------- actions ---------- */

  function showToast(text, isError) {
    clearTimeout(toastTimer);
    el.toast.textContent = text;
    el.toast.className = "toast" + (isError ? " is-error" : "");
    el.toast.hidden = false;
    toastTimer = setTimeout(function () { el.toast.hidden = true; }, 3500);
  }

  function focusForm() {
    $("add-price").scrollIntoView({ behavior: "smooth", block: "start" });
    el.form.product.focus({ preventScroll: true });
  }

  function setCategory(category) {
    state.category = category;
    Array.prototype.forEach.call(el.chips, function (chip) {
      var active = chip.getAttribute("data-category") === category;
      chip.classList.toggle("is-active", active);
      chip.setAttribute("aria-pressed", active ? "true" : "false");
    });
    renderList();
  }

  function resetFilters() {
    state.search = "";
    el.search.value = "";
    setCategory("All");
  }

  function loadEntries() {
    state.status = "loading";
    state.errorMessage = "";
    renderAll();
    return fetchEntries()
      .then(function (rows) {
        state.entries = rows;
        state.status = "ready";
      })
      .catch(function (error) {
        state.entries = [];
        state.status = "error";
        state.errorMessage = error && error.message ? error.message : "Check your internet connection and try again.";
      })
      .then(renderAll);
  }

  /* ---------- start ---------- */

  function init() {
    el.form = $("price-form");
    el.alert = $("form-alert");
    el.perKg = $("per-kg-value");
    el.submit = $("submit-btn");
    el.clear = $("clear-btn");
    el.refresh = $("refresh-btn");
    el.stats = $("stats");
    el.list = $("list");
    el.listCount = $("list-count");
    el.search = $("search");
    el.badge = $("connection-badge");
    el.toast = $("toast");
    el.sumEntries = $("sum-entries");
    el.sumProducts = $("sum-products");
    el.sumBazaars = $("sum-bazaars");
    el.productList = $("product-list");
    el.bazaarList = $("bazaar-list");
    el.chips = document.querySelectorAll(".chip");

    el.form.addEventListener("submit", onSubmit);
    el.form.weight.addEventListener("input", updatePerKg);
    el.form.total.addEventListener("input", updatePerKg);
    el.clear.addEventListener("click", function () {
      resetForm();
      showAlert(null);
      el.form.product.focus();
    });
    el.refresh.addEventListener("click", function () {
      loadEntries().then(function () {
        if (state.status === "ready") showToast("Prices updated", false);
      });
    });
    el.search.addEventListener("input", function () {
      state.search = el.search.value;
      renderList();
    });
    Array.prototype.forEach.call(el.chips, function (chip) {
      chip.addEventListener("click", function () {
        setCategory(chip.getAttribute("data-category"));
      });
    });

    loadEntries();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
