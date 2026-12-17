/*
 * BazarBaa — business logic.
 * Only pure functions: calculations and validation.
 * No HTML, no DOM, no network code in this file.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api; // Node.js (tests)
  } else {
    root.BazarLogic = api; // Browser
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var CATEGORIES = ["Meat", "Dairy"];
  var EXPENSIVE_RATIO = 1.3; // 30% above the average
  var MAX_TEXT_LENGTH = 60;

  /** Round a number to 2 decimal places. */
  function round2(value) {
    return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
  }

  /** Turn user input ("1,5", " 2 ", 3) into a number, or NaN. */
  function toNumber(value) {
    if (typeof value === "number") return value;
    if (typeof value !== "string") return NaN;
    var cleaned = value.trim().replace(",", ".");
    if (cleaned === "") return NaN;
    return Number(cleaned);
  }

  /** Trim and collapse spaces: "  osh   bazaar " -> "osh bazaar". */
  function cleanText(value) {
    return String(value == null ? "" : value).trim().replace(/\s+/g, " ");
  }

  /** Key used to group the same product written in different cases. */
  function productKey(name) {
    return cleanText(name).toLowerCase();
  }

  /** Price per kilogram = total price / weight. Returns null if impossible. */
  function calcPricePerKg(total, weight) {
    var t = toNumber(total);
    var w = toNumber(weight);
    if (!isFinite(t) || !isFinite(w) || w <= 0 || t <= 0) return null;
    return round2(t / w);
  }

  /**
   * Validate the form values.
   * Returns { valid: boolean, errors: { field: message } }.
   */
  function validateEntry(input) {
    var data = input || {};
    var errors = {};
    var product = cleanText(data.product);
    var bazaar = cleanText(data.bazaar);
    var weight = toNumber(data.weight);
    var total = toNumber(data.total);

    if (!product) errors.product = "Product name is required.";
    else if (product.length > MAX_TEXT_LENGTH)
      errors.product = "Product name must be " + MAX_TEXT_LENGTH + " characters or less.";

    if (CATEGORIES.indexOf(data.category) === -1)
      errors.category = "Choose a category: Meat or Dairy.";

    if (!bazaar) errors.bazaar = "Bazaar name is required.";
    else if (bazaar.length > MAX_TEXT_LENGTH)
      errors.bazaar = "Bazaar name must be " + MAX_TEXT_LENGTH + " characters or less.";

    if (!isFinite(weight)) errors.weight = "Weight must be a number.";
    else if (weight <= 0) errors.weight = "Weight must be greater than zero.";

    if (!isFinite(total)) errors.total = "Total price must be a number.";
    else if (total <= 0) errors.total = "Total price must be greater than zero.";

    return { valid: Object.keys(errors).length === 0, errors: errors };
  }

  /**
   * Build a clean record ready to be saved.
   * Throws an Error if the input is not valid, so bad data is never saved.
   */
  function buildEntry(input) {
    var check = validateEntry(input);
    if (!check.valid) {
      var error = new Error("Invalid entry");
      error.errors = check.errors;
      throw error;
    }
    var weight = round2(toNumber(input.weight));
    var total = round2(toNumber(input.total));
    return {
      product: cleanText(input.product),
      category: input.category,
      bazaar: cleanText(input.bazaar),
      weight: weight,
      total: total,
      price_per_kg: calcPricePerKg(total, weight)
    };
  }

  /** Average of a list of numbers (0 for an empty list). */
  function average(numbers) {
    if (!numbers || numbers.length === 0) return 0;
    var sum = 0;
    for (var i = 0; i < numbers.length; i++) sum += Number(numbers[i]);
    return round2(sum / numbers.length);
  }

  /** Average price per kg for every product: { productKey: average }. */
  function averageByProduct(entries) {
    var groups = {};
    (entries || []).forEach(function (entry) {
      var key = productKey(entry.product);
      if (!groups[key]) groups[key] = [];
      groups[key].push(Number(entry.price_per_kg));
    });
    var result = {};
    Object.keys(groups).forEach(function (key) {
      result[key] = average(groups[key]);
    });
    return result;
  }

  /**
   * Cheapest bazaar for every product.
   * A bazaar's price is the average price per kg of that product there.
   * Returns { productKey: { bazaar, price } }.
   */
  function cheapestBazaarByProduct(entries) {
    var groups = {};
    (entries || []).forEach(function (entry) {
      var key = productKey(entry.product);
      var bazaarKey = cleanText(entry.bazaar).toLowerCase();
      if (!groups[key]) groups[key] = {};
      if (!groups[key][bazaarKey])
        groups[key][bazaarKey] = { name: cleanText(entry.bazaar), prices: [] };
      groups[key][bazaarKey].prices.push(Number(entry.price_per_kg));
    });
    var result = {};
    Object.keys(groups).forEach(function (key) {
      var best = null;
      Object.keys(groups[key]).forEach(function (bazaarKey) {
        var bazaar = groups[key][bazaarKey];
        var price = average(bazaar.prices);
        if (best === null || price < best.price) best = { bazaar: bazaar.name, price: price };
      });
      result[key] = best;
    });
    return result;
  }

  /** True when the price is more than 30% above the average price. */
  function isTooExpensive(pricePerKg, averagePrice) {
    var price = Number(pricePerKg);
    var avg = Number(averagePrice);
    if (!isFinite(price) || !isFinite(avg) || avg <= 0) return false;
    return price > round2(avg * EXPENSIVE_RATIO);
  }

  /** Summary per product, sorted by name. */
  function getProductStats(entries) {
    var averages = averageByProduct(entries);
    var cheapest = cheapestBazaarByProduct(entries);
    var info = {};
    (entries || []).forEach(function (entry) {
      var key = productKey(entry.product);
      if (!info[key]) info[key] = { name: cleanText(entry.product), category: entry.category, count: 0 };
      info[key].count += 1;
    });
    return Object.keys(info)
      .map(function (key) {
        return {
          key: key,
          product: info[key].name,
          category: info[key].category,
          count: info[key].count,
          average: averages[key],
          cheapestBazaar: cheapest[key].bazaar,
          cheapestPrice: cheapest[key].price
        };
      })
      .sort(function (a, b) {
        return a.product.localeCompare(b.product);
      });
  }

  /** Add "average" and "tooExpensive" to every entry. */
  function markEntries(entries) {
    var averages = averageByProduct(entries);
    return (entries || []).map(function (entry) {
      var avg = averages[productKey(entry.product)];
      var copy = {};
      Object.keys(entry).forEach(function (k) {
        copy[k] = entry[k];
      });
      copy.average = avg;
      copy.tooExpensive = isTooExpensive(entry.price_per_kg, avg);
      return copy;
    });
  }

  /** Filter entries by category ("All", "Meat", "Dairy") and search text. */
  function filterEntries(entries, category, search) {
    var text = cleanText(search).toLowerCase();
    return (entries || []).filter(function (entry) {
      var categoryOk = !category || category === "All" || entry.category === category;
      var textOk =
        !text ||
        cleanText(entry.product).toLowerCase().indexOf(text) !== -1 ||
        cleanText(entry.bazaar).toLowerCase().indexOf(text) !== -1;
      return categoryOk && textOk;
    });
  }

  /** Newest first. */
  function sortNewestFirst(entries) {
    return (entries || []).slice().sort(function (a, b) {
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }

  /** 1234.5 -> "1,234.50" */
  function formatMoney(value) {
    var number = Number(value);
    if (!isFinite(number)) return "—";
    var parts = round2(number).toFixed(2).split(".");
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return parts.join(".");
  }

  /**
   * Safety check: a Supabase service_role key must never be used in the browser.
   * Returns true if the key is a service_role / secret key.
   */
  function isForbiddenKey(key) {
    var value = String(key || "").trim();
    if (!value) return false;
    if (value.indexOf("sb_secret_") === 0) return true;
    var parts = value.split(".");
    if (parts.length !== 3) return false;
    try {
      var base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
      while (base64.length % 4) base64 += "=";
      var json =
        typeof atob === "function" ? atob(base64) : Buffer.from(base64, "base64").toString("utf8");
      return JSON.parse(json).role === "service_role";
    } catch (e) {
      return false;
    }
  }

  return {
    CATEGORIES: CATEGORIES,
    EXPENSIVE_RATIO: EXPENSIVE_RATIO,
    MAX_TEXT_LENGTH: MAX_TEXT_LENGTH,
    round2: round2,
    toNumber: toNumber,
    cleanText: cleanText,
    productKey: productKey,
    calcPricePerKg: calcPricePerKg,
    validateEntry: validateEntry,
    buildEntry: buildEntry,
    average: average,
    averageByProduct: averageByProduct,
    cheapestBazaarByProduct: cheapestBazaarByProduct,
    isTooExpensive: isTooExpensive,
    getProductStats: getProductStats,
    markEntries: markEntries,
    filterEntries: filterEntries,
    sortNewestFirst: sortNewestFirst,
    formatMoney: formatMoney,
    isForbiddenKey: isForbiddenKey
  };
});
