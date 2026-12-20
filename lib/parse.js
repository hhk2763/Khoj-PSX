const cheerio = require("cheerio");

function text($el) {
  return $el.text().replace(/\s+/g, " ").trim();
}

function parseNumber(value) {
  if (value == null) return null;
  const raw = String(value).replace(/,/g, "").trim();
  if (!raw || raw === "-" || /^n\/?a$/i.test(raw)) return null;
  const wrappedNegative = /^\(.*\)$/.test(raw) && !/%/.test(raw);
  const match = raw.replace(/[()%]/g, "").match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const num = Number(match[0]);
  if (!Number.isFinite(num)) return null;
  return wrappedNegative ? -Math.abs(num) : num;
}

function statsMap($, root) {
  const map = {};
  root.find(".stats_item").each((_, el) => {
    const label = text($(el).find(".stats_label"));
    const value = text($(el).find(".stats_value"));
    if (label) map[label] = value;
  });
  return map;
}

function parseTable($, table) {
  const headers = [];
  table.find("thead th").each((_, th) => headers.push(text($(th))));
  const rows = [];
  table.find("tbody tr").each((_, tr) => {
    const cells = [];
    $(tr).find("td").each((__, td) => cells.push(text($(td))));
    if (!cells.length) return;
    const record = { label: cells[0], values: {} };
    headers.slice(1).forEach((header, i) => {
      record.values[header] = parseNumber(cells[i + 1]);
      record.raw = record.raw || {};
      record.raw[header] = cells[i + 1] || "";
    });
    rows.push(record);
  });
  return { headers: headers.slice(1), rows };
}

function parseAnnouncements($) {
  const groups = [];
  $("#announcements .tabs__panel").each((_, panel) => {
    const name = $(panel).attr("data-name") || "Announcements";
    const items = [];
    $(panel).find("tbody tr").each((__, tr) => {
      const cells = $(tr).find("td");
      if (cells.length < 2) return;
      const pdf = $(tr).find('a[href$=".pdf"]').attr("href");
      items.push({
        date: text($(cells[0])),
        title: text($(cells[1])),
        pdf: pdf ? new URL(pdf, "https://dps.psx.com.pk").href : null
      });
    });
    groups.push({ name, items });
  });
  return groups;
}

function parseCompanyHtml(html, symbol) {
  const $ = cheerio.load(html);
  const reg = $('#statsTab .tabs__panel[data-name="REG"]');
  const stats = statsMap($, reg.length ? reg : $("#quote"));
  const equityStats = statsMap($, $("#equity"));

  const annualTable = $('#financials .tabs__panel[data-name="Annual"] table').first();
  const quarterlyTable = $('#financials .tabs__panel[data-name="Quarterly"] table').first();
  const ratiosTable = $("#ratios table").first();

  const people = [];
  $("#profile .profile__item--people tbody tr").each((_, tr) => {
    const cells = $(tr).find("td");
    if (cells.length >= 2) people.push({ name: text($(cells[0])), role: text($(cells[1])) });
  });

  const priceText = text($(".quote__close"));
  const changeValue = text($(".quote__change .change__value"));
  const changePercent = text($(".quote__change .change__percent"));
  const changeDown = $(".quote__price .quote__change").hasClass("change__text--neg");

  return {
    symbol: text($(".pageHeader__title")) || symbol,
    name: text($(".quote__name")),
    sector: text($(".quote__sector")),
    asOf: text($(".quote__date")).replace(/^\^\s*/, "").replace(/^As of\s*/i, ""),
    price: parseNumber(priceText),
    change: (() => {
      const value = parseNumber(changeValue);
      if (value == null) return null;
      return changeDown ? -Math.abs(value) : value;
    })(),
    changePercent: (() => {
      const value = parseNumber(changePercent);
      if (value == null) return null;
      return changeDown ? -Math.abs(value) : Math.abs(value);
    })(),
    sourceUrl: `https://dps.psx.com.pk/company/${symbol}`,
    quote: {
      open: parseNumber(stats.Open),
      high: parseNumber(stats.High),
      low: parseNumber(stats.Low),
      volume: parseNumber(stats.Volume),
      ldcp: parseNumber(stats.LDCP),
      pe: parseNumber(stats["P/E Ratio (TTM) **"]),
      yearChange: parseNumber(stats["1-Year Change * ^"]),
      ytdChange: parseNumber(stats["YTD Change * ^"]),
      circuit: stats["CIRCUIT BREAKER"] || "",
      dayRange: stats["DAY RANGE"] || "",
      week52: stats["52-WEEK RANGE ^"] || "",
      varPct: parseNumber(stats.VAR),
      haircut: parseNumber(stats.HAIRCUT),
      bid: parseNumber(stats["Bid Price"]),
      bidVolume: parseNumber(stats["Bid Volume"]),
      ask: parseNumber(stats["Ask Price"]),
      askVolume: parseNumber(stats["Ask Volume"]),
      trades: parseNumber(stats["Total Trades"])
    },
    profile: {
      description: text($("#profile .profile__item--decription p")),
      address: text($("#profile .item__head:contains('ADDRESS')").next("p")),
      website: text($("#profile a[href*='http']").first()),
      registrar: text($("#profile .item__head:contains('REGISTRAR')").next("p")),
      auditor: text($("#profile .item__head:contains('AUDITOR')").next("p")),
      fiscalYearEnd: text($("#profile .item__head:contains('Fiscal Year End')").next("p")),
      people
    },
    equity: {
      marketCap000: parseNumber(equityStats["Market Cap (000's)"] || equityStats["Market Cap (000' s)"]),
      shares: parseNumber(equityStats.Shares),
      faceValue: parseNumber(equityStats["Face Value"]),
      freeFloatShares: parseNumber(Object.keys(equityStats).includes("Free Float") ? equityStats["Free Float"] : null),
      freeFloatPct: parseNumber(
        $("#equity .stats_item")
          .filter((_, el) => /%/.test(text($(el).find(".stats_value"))))
          .find(".stats_value")
          .first()
          .text()
      )
    },
    financials: {
      unit: "Figures in thousands, except EPS",
      annual: annualTable.length ? parseTable($, annualTable) : { headers: [], rows: [] },
      quarterly: quarterlyTable.length ? parseTable($, quarterlyTable) : { headers: [], rows: [] }
    },
    ratios: ratiosTable.length ? parseTable($, ratiosTable) : { headers: [], rows: [] },
    announcements: parseAnnouncements($)
  };
}

function rowValue(table, label, period) {
  const row = (table.rows || []).find((item) => item.label.toLowerCase() === label.toLowerCase());
  if (!row) return null;
  if (period) return row.values[period] ?? null;
  const first = table.headers[0];
  return first ? row.values[first] ?? null : null;
}

module.exports = { parseCompanyHtml, parseNumber, rowValue };
