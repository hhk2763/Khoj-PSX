const fs = require("fs");
const path = require("path");
const { parseCompanyHtml } = require("./parse");

const CACHE_MS = 5 * 60 * 1000;
const cache = new Map();

const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml"
};

async function fetchHtml(url) {
  const response = await fetch(url, { headers: HEADERS });
  if (!response.ok) {
    throw new Error(`PSX returned ${response.status} for ${url}`);
  }
  return response.text();
}

function fallbackHtml(symbol) {
  if (symbol !== "PIBTL") return null;
  const file = path.join(__dirname, "..", "data", "fallback-pibtl.html");
  if (!fs.existsSync(file)) return null;
  return fs.readFileSync(file, "utf8");
}

async function getCompany(symbol) {
  const key = String(symbol || "PIBTL").toUpperCase();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;

  let html;
  let live = true;
  let error = null;
  try {
    html = await fetchHtml(`https://dps.psx.com.pk/company/${encodeURIComponent(key)}`);
  } catch (err) {
    error = err.message;
    html = fallbackHtml(key);
    live = false;
    if (!html) throw err;
  }

  const company = parseCompanyHtml(html, key);
  if (!company.name && !company.price) {
    throw new Error(`No PSX company record found for ${key}`);
  }

  const value = {
    ...company,
    fetchedAt: new Date().toISOString(),
    live,
    fetchError: error
  };
  cache.set(key, { at: Date.now(), value });
  return value;
}

module.exports = { getCompany };
