const express = require("express");
const path = require("path");
const { getCompany } = require("./lib/psx");
const { buildReader, answerWithLlm, writeBrief } = require("./lib/analyst");
const { listCompanies, peersFor, defaultSymbol } = require("./lib/companies");
const llm = require("./lib/llm");

const app = express();
const PORT = process.env.PORT || 3780;

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    service: "khoj-psx",
    source: "https://dps.psx.com.pk/company/" + defaultSymbol,
    companies: listCompanies().map((item) => item.symbol),
    llm: llm.status()
  });
});

app.get("/api/companies", (_req, res) => {
  res.json(listCompanies());
});

app.get("/api/company/:symbol", async (req, res) => {
  try {
    const company = await getCompany(req.params.symbol);
    res.json(company);
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

async function loadPeers(company) {
  const unique = peersFor(company.sector, company.symbol);
  const peers = [];
  for (const symbol of unique) {
    try {
      peers.push(await getCompany(symbol));
    } catch (_err) {
      // Skip a peer that the portal does not return.
    }
  }
  return peers;
}

app.get("/api/reader/:symbol", async (req, res) => {
  try {
    const company = await getCompany(req.params.symbol);
    const peers = await loadPeers(company);
    const reader = buildReader(company, peers);
    try {
      const brief = await writeBrief(company, reader, llm.userProviderFrom(req));
      reader.summary = brief.summary;
      reader.llm = brief.llm;
    } catch (err) {
      reader.llm = { configured: true, error: err.message, needsKey: Boolean(err.needsKey) };
      reader.summary = [`The AI brief could not be written: ${err.message}`];
    }
    res.json({ company, reader });
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.post("/api/ask", async (req, res) => {
  try {
    const symbol = String(req.body.symbol || defaultSymbol).toUpperCase();
    const company = await getCompany(symbol);
    const peers = await loadPeers(company);
    const reader = buildReader(company, peers);
    res.json(await answerWithLlm(company, reader, req.body.question, llm.userProviderFrom(req)));
  } catch (err) {
    res.status(502).json({ error: err.message, needsKey: Boolean(err.needsKey) });
  }
});

app.listen(PORT, () => {
  console.log(`Khoj PSX is running at http://localhost:${PORT}`);
});
