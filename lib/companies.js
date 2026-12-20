const fs = require("fs");
const path = require("path");

const catalog = JSON.parse(
  fs.readFileSync(path.join(__dirname, "..", "data", "companies.json"), "utf8")
);

function listCompanies() {
  return catalog.companies;
}

function peersFor(sector, symbol) {
  const listed = catalog.peers[sector] || [];
  return [...new Set([symbol, ...listed])];
}

function filingFor(symbol) {
  const key = String(symbol || "").toUpperCase();
  const file = key === "PIBTL"
    ? path.join(__dirname, "..", "data", "pibtl-filing.json")
    : path.join(__dirname, "..", "data", "filings", `${key}.json`);
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

module.exports = { listCompanies, peersFor, filingFor, defaultSymbol: catalog.default };
