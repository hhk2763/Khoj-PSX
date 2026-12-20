const { rowValue } = require("./parse");
const { filingFor } = require("./companies");
const llm = require("./llm");

const TOP_LINE_LABELS = ["Sales", "Total Income", "Revenue", "Turnover", "Mark-up Earned"];

function topLine(table, period) {
  for (const label of TOP_LINE_LABELS) {
    const value = rowValue(table, label, period);
    if (value != null) return { label, value };
  }
  return { label: TOP_LINE_LABELS.find((label) => (table.rows || []).some((row) => row.label.toLowerCase() === label.toLowerCase())) || "Sales", value: null };
}

function pct(part, whole) {
  if (part == null || !whole) return null;
  return (part / whole) * 100;
}

function fmtNum(value, digits = 2) {
  if (value == null || Number.isNaN(value)) return "n/a";
  return Number(value).toLocaleString("en-PK", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits
  });
}

function fmtInt(value) {
  if (value == null) return "n/a";
  return Math.round(value).toLocaleString("en-PK");
}

function latestPeriods(company) {
  return {
    annual: company.financials.annual.headers[0] || null,
    priorAnnual: company.financials.annual.headers[1] || null,
    quarter: company.financials.quarterly.headers[0] || null,
    priorQuarter: company.financials.quarterly.headers[1] || null
  };
}

function series(company, tableName, label) {
  const table = company.financials[tableName];
  return (table.headers || []).map((period) => ({
    period,
    value: rowValue(table, label, period)
  }));
}

function buildReader(company, peers) {
  const periods = latestPeriods(company);
  const filing = filingFor(company.symbol);
  const annualTop = topLine(company.financials.annual, periods.annual);
  const priorTop = topLine(company.financials.annual, periods.priorAnnual);
  const quarterTop = topLine(company.financials.quarterly, periods.quarter);
  const salesLabel = annualTop.label;
  const sales = annualTop.value;
  const salesPrior = priorTop.value;
  const pat = rowValue(company.financials.annual, "Profit after Taxation", periods.annual);
  const patPrior = rowValue(company.financials.annual, "Profit after Taxation", periods.priorAnnual);
  const eps = rowValue(company.financials.annual, "EPS", periods.annual);
  const qSales = quarterTop.value;
  const qPat = rowValue(company.financials.quarterly, "Profit after Taxation", periods.quarter);
  const qEps = rowValue(company.financials.quarterly, "EPS", periods.quarter);
  const gross = rowValue(company.ratios, "Gross Profit Margin (%)", periods.annual);
  const net = rowValue(company.ratios, "Net Profit Margin (%)", periods.annual);
  const netPrior = rowValue(company.ratios, "Net Profit Margin (%)", periods.priorAnnual);

  const useFiling = Boolean(filing);
  const debtNow = useFiling
    ? filing.balanceSheet.longTermFinancing.current +
      filing.balanceSheet.currentMaturityOfLongTermFinancing.current
    : null;
  const debtPrior = useFiling
    ? filing.balanceSheet.longTermFinancing.prior +
      filing.balanceSheet.currentMaturityOfLongTermFinancing.prior
    : null;
  const equity = useFiling ? filing.balanceSheet.totalEquity.prior : null;
  const roe = useFiling && pat != null && equity ? (pat / equity) * 100 : null;
  const debtToEquity = useFiling && debtNow != null && filing.balanceSheet.totalEquity.current
    ? (debtNow / filing.balanceSheet.totalEquity.current) * 100
    : null;

  const salesGrowth = sales != null && salesPrior ? ((sales - salesPrior) / Math.abs(salesPrior)) * 100 : null;
  const qMargin = pct(qPat, qSales);

  const summary = [
    `${company.name} (${company.symbol}) last traded at Rs ${fmtNum(company.price)} on the PSX quote page, ${company.changePercent >= 0 ? "up" : "down"} ${fmtNum(Math.abs(company.changePercent || 0))}% on the session.`,
    periods.annual
      ? `For FY ${periods.annual}, DPS reports ${salesLabel.toLowerCase()} of Rs ${fmtInt(sales)} thousand, profit after tax of Rs ${fmtInt(pat)} thousand, and EPS of ${fmtNum(eps)}.`
      : "Annual sales, profit, and EPS were not published on the DPS financials panel.",
    periods.quarter
      ? `The latest quarter on DPS, ${periods.quarter}, shows ${quarterTop.label.toLowerCase()} of Rs ${fmtInt(qSales)} thousand, profit of Rs ${fmtInt(qPat)} thousand, and EPS of ${fmtNum(qEps)}.`
      : null,
    salesGrowth != null
      ? `Annual ${salesLabel.toLowerCase()} ${salesGrowth >= 0 ? "rose" : "fell"} ${fmtNum(Math.abs(salesGrowth))}% versus FY ${periods.priorAnnual}.`
      : null,
    net != null
      ? `Net profit margin is ${fmtNum(net)}% in FY ${periods.annual}, against ${fmtNum(netPrior)}% in FY ${periods.priorAnnual}.`
      : null
  ].filter(Boolean);

  const flags = [];

  if (patPrior != null && patPrior < 0 && pat > 0) {
    flags.push({
      level: "watch",
      title: "Earnings only recently turned positive",
      detail: `FY ${periods.priorAnnual} profit after tax was Rs ${fmtInt(patPrior)} thousand. FY ${periods.annual} recovered to Rs ${fmtInt(pat)} thousand. One good year does not erase the earlier loss.`,
      cite: `DPS financials, annual profit after taxation, ${company.sourceUrl}`
    });
  }

  if (net != null && netPrior != null && net < netPrior) {
    flags.push({
      level: "alert",
      title: "Net margin shrank",
      detail: `Net margin moved from ${fmtNum(netPrior)}% to ${fmtNum(net)}%.`,
      cite: `DPS ratios, ${company.sourceUrl}`
    });
  } else if (qMargin != null && periods.quarter) {
    const priorQMargin = pct(
      rowValue(company.financials.quarterly, "Profit after Taxation", periods.priorQuarter),
      topLine(company.financials.quarterly, periods.priorQuarter).value
    );
    if (priorQMargin != null && qMargin + 1 < priorQMargin) {
      flags.push({
        level: "watch",
        title: "Latest quarter margin is below the previous quarter",
        detail: `${periods.quarter} net margin is about ${fmtNum(qMargin)}%, versus ${fmtNum(priorQMargin)}% in ${periods.priorQuarter}.`,
        cite: `DPS quarterly financials, ${company.sourceUrl}`
      });
    }
  }

  if (useFiling) {
    const debtChange = ((debtNow - debtPrior) / debtPrior) * 100;
    flags.push({
      level: debtChange > 5 ? "alert" : "clear",
      title: debtChange > 5 ? "Interest-bearing debt rose" : "Interest-bearing debt is broadly flat",
      detail: `Long-term financing plus its current maturity was Rs ${fmtInt(debtNow)} thousand at 30 Sep 2026, versus Rs ${fmtInt(debtPrior)} thousand at 30 Jun 2026 (${fmtNum(debtChange)}%). Debt to equity is about ${fmtNum(debtToEquity)}%.`,
      cite: `${filing.source.title}, statement of financial position, ${filing.source.pdf}`
    });

    const cashChange = filing.balanceSheet.cashAndBank.current - filing.balanceSheet.cashAndBank.prior;
    const ocf = filing.cashFlow.operatingCashFlow.current;
    flags.push({
      level: ocf < 0 ? "alert" : "clear",
      title: ocf < 0 ? "Operating cash flow is negative" : "Operating cash flow covers the quarter",
      detail: `Cash from operating activities was Rs ${fmtInt(ocf)} thousand in the September 2026 quarter. Cash and bank balances were Rs ${fmtInt(filing.balanceSheet.cashAndBank.current)} thousand, ${cashChange >= 0 ? "up" : "down"} Rs ${fmtInt(Math.abs(cashChange))} thousand from 30 Jun 2026.`,
      cite: `${filing.source.title}, cash flow statement, ${filing.source.pdf}`
    });

    flags.push({
      level: "watch",
      title: "No payout was declared with these results",
      detail: `${(filing.notes || []).find((note) => /dividend/i.test(note)) || "The attached results extract does not show a payout."}`,
      cite: `${filing.source.pdf}`
    });
  } else {
    flags.push({
      level: "watch",
      title: "Debt and cash-flow lines are not on the DPS snapshot",
      detail: "The company page publishes profit, EPS, and margins. Rising debt and cash-flow gaps need the results PDF linked in announcements.",
      cite: company.sourceUrl
    });
  }

  if (company.quote.ytdChange != null && company.quote.ytdChange <= -20) {
    flags.push({
      level: "watch",
      title: "Share price is far below the start of the year",
      detail: `YTD change is ${fmtNum(company.quote.ytdChange)}% and the 52-week range is ${company.quote.week52}. A lower price can reflect risk, not a bargain. This is not a buy or sell signal.`,
      cite: `DPS quote, ${company.sourceUrl}`
    });
  }

  const healthParts = [];
  if (pat != null) healthParts.push(pat > 0 ? 18 : 4);
  if (patPrior != null && patPrior < 0) healthParts.push(4);
  if (net != null) healthParts.push(net >= 15 ? 16 : net >= 5 ? 10 : 3);
  if (salesGrowth != null) healthParts.push(salesGrowth > 0 ? 12 : 4);
  if (useFiling) {
    healthParts.push(filing.cashFlow.operatingCashFlow.current > 0 ? 14 : 3);
    healthParts.push(debtToEquity != null && debtToEquity < 40 ? 12 : 5);
  }
  if (company.quote.pe != null && company.quote.pe > 0 && company.quote.pe < 15) healthParts.push(8);
  else if (company.quote.pe != null) healthParts.push(4);
  if (company.quote.ytdChange != null && company.quote.ytdChange <= -20) healthParts.push(0);
  else healthParts.push(8);
  const healthScore = Math.max(0, Math.min(100, healthParts.reduce((a, b) => a + b, 0)));

  const peerRows = (peers || []).map((peer) => ({
    symbol: peer.symbol,
    name: peer.name,
    price: peer.price,
    pe: peer.quote.pe,
    netMargin: rowValue(peer.ratios, "Net Profit Margin (%)", peer.ratios.headers[0]),
    eps: rowValue(peer.financials.annual, "EPS", peer.financials.annual.headers[0]),
    ytdChange: peer.quote.ytdChange,
    roe: peer.symbol === company.symbol ? roe : null,
    sourceUrl: peer.sourceUrl
  }));

  return {
    symbol: company.symbol,
    generatedAt: new Date().toISOString(),
    healthScore,
    healthLabel: healthScore >= 75 ? "Steady" : healthScore >= 55 ? "Mixed" : "Fragile",
    summary,
    highlights: {
      price: company.price,
      pe: company.quote.pe,
      annualPeriod: periods.annual,
      salesLabel,
      sales,
      profit: pat,
      eps,
      quarterPeriod: periods.quarter,
      quarterSales: qSales,
      quarterProfit: qPat,
      quarterEps: qEps,
      grossMargin: gross,
      netMargin: net,
      roe,
      roeMethod: useFiling
        ? `Derived: FY ${periods.annual} profit after tax from DPS divided by total equity at 30 Jun 2026 from the September 2026 results filing.`
        : "ROE needs equity from the filing. The DPS quote page publishes P/E, not ROE.",
      debtToEquity
    },
    flags,
    peers: peerRows,
    charts: {
      annualSales: series(company, "annual", salesLabel),
      annualProfit: series(company, "annual", "Profit after Taxation"),
      quarterlySales: series(company, "quarterly", quarterTop.label),
      quarterlyProfit: series(company, "quarterly", "Profit after Taxation")
    },
    filing: useFiling ? filing : null,
    citations: [
      { label: "PSX company quote, profile, financials, ratios", url: company.sourceUrl },
      ...(useFiling
        ? [
            { label: filing.source.title, url: filing.source.pdf },
            { label: "Quarterly report", url: filing.source.quarterlyReportPdf }
          ]
        : [])
    ],
    disclaimer:
      "Educational reading of public PSX data. Not investment advice, not a recommendation, and not a live broker order."
  };
}

function factPack(company, reader) {
  return {
    company: {
      symbol: company.symbol,
      name: company.name,
      sector: company.sector,
      asOf: company.asOf,
      price: company.price,
      changePercent: company.changePercent,
      quote: company.quote,
      profile: company.profile,
      equity: company.equity,
      financials: company.financials,
      ratios: company.ratios,
      sourceUrl: company.sourceUrl
    },
    highlights: reader.highlights,
    flags: reader.flags,
    peers: reader.peers,
    filing: reader.filing,
    citations: reader.citations.map((item, index) => ({ id: `c${index + 1}`, ...item })),
    rules: [
      "Use only these facts. Do not invent numbers, dividends, ratings, or news.",
      "Write for a first-time Pakistani retail investor in plain English.",
      "This is education, not a buy, sell, or hold recommendation.",
      "If a figure is missing, say it is not in the supplied PSX facts."
    ]
  };
}

function resolveCitations(reader, ids) {
  const catalog = reader.citations.map((item, index) => ({ id: `c${index + 1}`, ...item }));
  const picked = catalog.filter((item) => (ids || []).includes(item.id));
  return picked.length ? picked : catalog.slice(0, 2);
}

async function writeBrief(company, reader) {
  const status = llm.status();
  if (!status.configured) {
    return {
      summary: [
        "The language model is not configured yet. Add an LLM API key to .env so Khoj PSX can write this brief from the selected company facts."
      ],
      llm: status
    };
  }
  const result = await llm.complete([
    {
      role: "system",
      content:
        "You write a 30-second financial brief for Khoj PSX. Return JSON only: {\"summary\":[\"paragraph\",\"paragraph\",\"paragraph\"]}. Each paragraph must use figures from the fact pack and stay under 45 words."
    },
    {
      role: "user",
      content: JSON.stringify(factPack(company, reader))
    }
  ]);
  const summary = Array.isArray(result.data.summary)
    ? result.data.summary.map((line) => String(line).trim()).filter(Boolean).slice(0, 4)
    : [];
  if (!summary.length) throw new Error("The LLM returned an empty brief.");
  return {
    summary,
    llm: { configured: true, provider: result.provider, model: result.model, message: null }
  };
}

async function answerWithLlm(company, reader, question) {
  const status = llm.status();
  if (!status.configured) {
    return {
      answer: status.message,
      citations: [],
      grounded: false,
      llm: status
    };
  }
  const result = await llm.complete([
    {
      role: "system",
      content:
        "You answer questions about one PSX company for Khoj PSX. Return JSON only: {\"answer\":\"plain English answer\",\"citationIds\":[\"c1\"]}. Use only the fact pack. The latest quarter is highlights.quarterPeriod, and its top line, profit, and EPS are highlights.quarterSales, highlights.quarterProfit, and highlights.quarterEps. If the user asks about the latest or most recent quarter, use that period. If a filing is attached, use its period labels when the user names that filing. Name the period you used. If the facts cannot answer, say so. Do not give a buy or sell instruction."
    },
    {
      role: "user",
      content: JSON.stringify({ question, facts: factPack(company, reader) })
    }
  ]);
  const answer = String(result.data.answer || "").trim();
  if (!answer) throw new Error("The LLM returned an empty answer.");
  return {
    answer,
    citations: resolveCitations(reader, result.data.citationIds),
    grounded: true,
    llm: { configured: true, provider: result.provider, model: result.model }
  };
}

function answerQuestion(company, reader, question) {
  const q = String(question || "").toLowerCase();
  const h = reader.highlights;
  const cite = (label, url) => ({ label, url });

  const rules = [
    {
      keys: ["revenue", "sales", " آمدنی", "sale"],
      answer: () =>
        `${company.symbol} sales were Rs ${fmtInt(h.sales)} thousand in FY ${h.annualPeriod}. The latest DPS quarter, ${h.quarterPeriod}, shows sales of Rs ${fmtInt(h.quarterSales)} thousand.`,
      cites: [cite("DPS financials", company.sourceUrl)]
    },
    {
      keys: ["profit", "pat", "earnings", "نفع"],
      answer: () =>
        `Profit after tax was Rs ${fmtInt(h.profit)} thousand in FY ${h.annualPeriod}, and Rs ${fmtInt(h.quarterProfit)} thousand in ${h.quarterPeriod}.`,
      cites: [cite("DPS financials", company.sourceUrl)]
    },
    {
      keys: ["eps", "earning per"],
      answer: () =>
        `EPS was ${fmtNum(h.eps)} in FY ${h.annualPeriod} and ${fmtNum(h.quarterEps)} in ${h.quarterPeriod}.`,
      cites: [cite("DPS financials", company.sourceUrl)]
    },
    {
      keys: ["p/e", "pe ", " pe", "price to earnings", "valuation"],
      answer: () =>
        `DPS shows a trailing P/E of ${h.pe == null ? "N/A" : fmtNum(h.pe)} for ${company.symbol}, based on unconsolidated financials. P/E is the share price divided by earnings per share. A lower P/E is not automatically cheaper or safer.`,
      cites: [cite("DPS quote, P/E Ratio (TTM)", company.sourceUrl)]
    },
    {
      keys: ["margin", "gross", "net profit margin"],
      answer: () =>
        `FY ${h.annualPeriod} gross margin is ${fmtNum(h.grossMargin)}% and net margin is ${fmtNum(h.netMargin)}%.`,
      cites: [cite("DPS ratios", company.sourceUrl)]
    },
    {
      keys: ["roe", "return on equity"],
      answer: () =>
        h.roe == null
          ? reader.highlights.roeMethod
          : `Derived ROE is about ${fmtNum(h.roe)}%. ${h.roeMethod}`,
      cites: [
        cite("DPS annual profit", company.sourceUrl),
        ...(reader.filing ? [cite("Equity on the results filing", reader.filing.source.pdf)] : [])
      ]
    },
    {
      keys: ["debt", "loan", "borrowing", "leverage", "financing"],
      answer: () => {
        if (!reader.filing) return "The DPS page does not publish borrowings. Open the latest results PDF from announcements.";
        const bs = reader.filing.balanceSheet;
        const debt = bs.longTermFinancing.current + bs.currentMaturityOfLongTermFinancing.current;
        return `At 30 Sep 2026, long-term financing was Rs ${fmtInt(bs.longTermFinancing.current)} thousand and the current maturity was Rs ${fmtInt(bs.currentMaturityOfLongTermFinancing.current)} thousand, about Rs ${fmtInt(debt)} thousand together. Debt to equity is about ${fmtNum(h.debtToEquity)}%.`;
      },
      cites: reader.filing
        ? [cite(reader.filing.source.title, reader.filing.source.pdf)]
        : [cite("DPS company page", company.sourceUrl)]
    },
    {
      keys: ["cash", "cash flow", "liquidity"],
      answer: () => {
        if (!reader.filing) return "Cash and cash-flow figures are not on the DPS financials panel. Use the results PDF.";
        return `Cash and bank balances were Rs ${fmtInt(reader.filing.balanceSheet.cashAndBank.current)} thousand at 30 Sep 2026. Operating cash flow for the quarter was Rs ${fmtInt(reader.filing.cashFlow.operatingCashFlow.current)} thousand.`;
      },
      cites: reader.filing
        ? [cite(reader.filing.source.title, reader.filing.source.pdf)]
        : [cite("DPS company page", company.sourceUrl)]
    },
    {
      keys: ["dividend", "payout", "bonus"],
      answer: () =>
        reader.filing
          ? "The September 2026 results announcement marks cash dividend, bonus shares, and right shares as nil. The DPS payouts section for this company is empty."
          : "Check the payouts section and the latest results announcement on the DPS company page.",
      cites: reader.filing
        ? [cite(reader.filing.source.title, reader.filing.source.pdf)]
        : [cite("DPS company page", company.sourceUrl)]
    },
    {
      keys: ["price", "quote", "share", "trade"],
      answer: () =>
        `${company.symbol} is quoted at Rs ${fmtNum(company.price)}, change ${fmtNum(company.change)} (${fmtNum(company.changePercent)}%). LDCP is Rs ${fmtNum(company.quote.ldcp)}. 52-week range: ${company.quote.week52}. As of ${company.asOf}.`,
      cites: [cite("DPS quote", company.sourceUrl)]
    },
    {
      keys: ["ceo", "who", "management", "chair"],
      answer: () => {
        const people = company.profile.people.map((p) => `${p.name}, ${p.role}`).join("; ");
        return people || "Key people were not listed on the DPS profile.";
      },
      cites: [cite("DPS company profile", company.sourceUrl)]
    },
    {
      keys: ["business", "what does", "company do", "terminal", "port"],
      answer: () => company.profile.description || "No business description was published.",
      cites: [cite("DPS company profile", company.sourceUrl)]
    },
    {
      keys: ["risk", "red flag", "flag", "concern"],
      answer: () => reader.flags.map((flag) => `${flag.title}: ${flag.detail}`).join(" "),
      cites: reader.citations
    },
    {
      keys: ["peer", "competitor", "sector", "compare"],
      answer: () =>
        reader.peers
          .map((peer) => `${peer.symbol} P/E ${peer.pe == null ? "N/A" : fmtNum(peer.pe)}, price Rs ${fmtNum(peer.price)}`)
          .join(". ") + ". ROE is shown only where equity was taken from a filing.",
      cites: reader.peers.map((peer) => cite(`${peer.symbol} DPS page`, peer.sourceUrl))
    },
    {
      keys: ["shariah", "halal", "islamic"],
      answer: () =>
        "PIBTL has filed Shariah disclosures on DPS, including a 27 Nov 2026 submission. This demo does not treat a disclosure filing as a KMI membership certificate. Check the PSX Shariah portal before relying on a compliance label.",
      cites: [cite("DPS announcements", company.sourceUrl), cite("PSX Shariah portal", "https://dps.psx.com.pk/shariah")]
    }
  ];

  const hits = rules.filter((rule) => rule.keys.some((key) => q.includes(key.trim())));
  if (!hits.length) {
    return {
      answer:
        "I can answer from the loaded PSX page and filing only. Try sales, profit, EPS, P/E, margin, ROE, debt, cash flow, dividend, price, peers, or red flags.",
      citations: [cite("DPS company page", company.sourceUrl)],
      grounded: true
    };
  }

  const citations = [];
  hits.forEach((hit) => {
    hit.cites.forEach((item) => {
      if (!citations.some((seen) => seen.url === item.url && seen.label === item.label)) citations.push(item);
    });
  });
  return { answer: hits.map((hit) => hit.answer()).join(" "), citations, grounded: true };
}

module.exports = { buildReader, answerQuestion, answerWithLlm, writeBrief };
