const app = document.getElementById("app");
const state = {
  reader: null,
  symbol: (localStorage.getItem("khoj-symbol") || "PIBTL").toUpperCase(),
  companies: [],
  journey: JSON.parse(localStorage.getItem("khoj-journey") || localStorage.getItem("raah-journey") || "{}"),
  book: JSON.parse(localStorage.getItem("khoj-book") || localStorage.getItem("raah-book") || "null") || {
    cash: 100000,
    positions: {},
    fills: []
  }
};
state.book.fills = (state.book.fills || []).map((fill) => ({ symbol: fill.symbol || "PIBTL", ...fill }));

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[char]));
}
function money(value, digits = 2) {
  if (value == null || Number.isNaN(Number(value))) return "n/a";
  return Number(value).toLocaleString("en-PK", { maximumFractionDigits: digits, minimumFractionDigits: digits });
}
function whole(value) {
  if (value == null) return "n/a";
  return Math.round(value).toLocaleString("en-PK");
}
function signed(value) {
  if (value == null) return "n/a";
  const cls = value > 0 ? "pos" : value < 0 ? "neg" : "";
  return `<span class="${cls}">${value > 0 ? "+" : ""}${money(value)}%</span>`;
}
function saveJourney() { localStorage.setItem("khoj-journey", JSON.stringify(state.journey)); }
function saveBook() { localStorage.setItem("khoj-book", JSON.stringify(state.book)); }

function selectedCompany() {
  return state.companies.find((item) => item.symbol === state.symbol) || { symbol: state.symbol, name: state.symbol };
}

function renderPicker() {
  const filter = document.getElementById("company-filter");
  const select = document.getElementById("company-select");
  if (!filter || !select) return;
  const query = filter.value.trim().toLowerCase();
  const rows = state.companies.filter((item) => !query || item.symbol.toLowerCase().includes(query) || item.name.toLowerCase().includes(query));
  const visible = rows.some((item) => item.symbol === state.symbol) ? rows : [selectedCompany(), ...rows];
  select.innerHTML = visible.map((item) => `<option value="${item.symbol}" ${item.symbol === state.symbol ? "selected" : ""}>${item.symbol} · ${escapeHtml(item.name)}</option>`).join("");
}

function setSymbol(symbol) {
  const next = String(symbol || "PIBTL").toUpperCase();
  if (next === state.symbol && state.reader?.company?.symbol === next) {
    renderPicker();
    return;
  }
  state.symbol = next;
  state.reader = null;
  localStorage.setItem("khoj-symbol", next);
  renderPicker();
  route();
}

async function loadCompanies() {
  try {
    const res = await fetch("/api/companies");
    const rows = await res.json();
    state.companies = Array.isArray(rows) ? rows : [];
  } catch (_err) {
    state.companies = [
      { symbol: "PIBTL", name: "Pakistan International Bulk Terminal" },
      { symbol: "SYS", name: "Systems Limited" },
      { symbol: "MEBL", name: "Meezan Bank" }
    ];
  }
  if (!state.companies.some((item) => item.symbol === state.symbol)) state.symbol = "PIBTL";
  renderPicker();
}

async function loadReader(symbol = state.symbol) {
  const res = await fetch(`/api/reader/${symbol}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Could not load PSX data");
  if (symbol === state.symbol) state.reader = data;
  return data;
}

function setNav(name) {
  document.querySelectorAll("nav a").forEach((a) => a.classList.toggle("active", a.dataset.nav === name));
}

function home() {
  setNav("home");
  app.innerHTML = `
    <section class="hero">
      <div class="kicker">Hackathon MVP · Democratizing PSX investing</div>
      <h1>From a first PSX question to a filing you can actually read.</h1>
      <p class="lede">Khoj PSX joins two products from the brief: a guided investment journey for new investors, and an AI statement reader that turns a chosen company’s public PSX page into plain-language notes with citations. PIBTL also includes the September 2026 results extract.</p>
      <div class="actions">
        <a class="btn" href="#/journey">Start the journey</a>
        <a class="btn secondary" href="#/architecture">See the architecture</a>
      </div>
    </section>
    <section class="spotlight section">
      <div class="spotlight-copy">
        <div class="kicker">Main feature · AI statement reader</div>
        <h2>Read any PSX company in 30 seconds.</h2>
        <p>Pick a company in the bar above and the reader turns its public PSX page into a plain-language brief, a health score, red-flag alerts, and a peer P/E table. Then ask it questions in plain English. Every answer links back to its source.</p>
        <a class="btn amber big" href="#/reader">Open the statement reader for ${escapeHtml(state.symbol)}</a>
      </div>
      <ul class="spotlight-list">
        <li><strong>30-second summary</strong><span>What the latest numbers say, written by the language model</span></li>
        <li><strong>Health score</strong><span>Profit, margins, cash flow, leverage and P/E in one reading aid</span></li>
        <li><strong>Red-flag alerts</strong><span>What deserves a second look, with citations</span></li>
        <li><strong>Ask the report</strong><span>Plain-English answers about sales, debt, cash and dividends</span></li>
      </ul>
    </section>
    <section class="grid three section">
      <article class="card"><div class="kicker">Problem</div><h3>Intimidating onboarding</h3><p>Broker screens, CDC steps, and market jargon stop curious savers before a first order.</p></article>
      <article class="card"><div class="kicker">Problem</div><h3>Dense filings</h3><p>Results arrive as PDFs. Revenue, debt, and cash flow sit several pages in.</p></article>
      <article class="card"><div class="kicker">Problem</div><h3>Herd-driven tips</h3><p>Social tips replace a look at sales, margins, and peer P/E.</p></article>
    </section>
    <section class="grid two section">
      <article class="card">
        <div class="kicker">Also in Khoj PSX</div>
        <h2>Guided PSX journey</h2>
        <p>Goal profiling against KSE-100 style sectors, short lessons on dividends and ETFs, paper trading, then a rehearsed first order.</p>
      </article>
      <article class="card">
        <div class="kicker">Also in Khoj PSX</div>
        <h2>Paper desk</h2>
        <p>Practice buying and selling with Rs 100,000 of virtual cash at the latest PSX price. Nothing here places a real order.</p>
      </article>
    </section>
  `;
}

function journey() {
  setNav("journey");
  const step = state.journey.step || 1;
  app.innerHTML = `
    <section class="hero">
      <div class="kicker">Pillar 01 · Entry and confidence</div>
      <h1>Zero to first trade in four steps</h1>
      <p class="lede">Practice on ${escapeHtml(state.symbol)}’s latest PSX quote. Paper fills stay in this browser. Nothing here places a real order.</p>
      <div class="steps">
        ${[
          [1, "Goal", "Profile"],
          [2, "Learn", "Notes"],
          [3, "Paper", "Practice"],
          [4, "Order", "Checklist"]
        ].map(([n, title, detail]) => `<button data-step="${n}" class="${n === step ? "active" : ""}"><span>0${n}</span><div><strong>${title}</strong><small>${detail}</small></div></button>`).join("")}
      </div>
      <div id="journey-body" class="journey-panel"></div>
    </section>
  `;
  document.querySelectorAll(".steps button").forEach((btn) => {
    btn.onclick = () => { state.journey.step = Number(btn.dataset.step); saveJourney(); journey(); };
  });
  renderStep(step);
}

function renderStep(step) {
  const body = document.getElementById("journey-body");
  if (step === 1) {
    body.innerHTML = `
      <h2>Goal profiling</h2>
      <p>Match risk appetite to sectors that commonly sit inside the KSE-100 conversation. This is a learning map, not a stock tip.</p>
      <div class="choice">
        <label><input type="radio" name="risk" value="careful" ${state.journey.risk === "careful" ? "checked" : ""}/><div><strong>Careful</strong><span>I care more about not losing money than about a fast gain. Prefer steadier cash businesses and broad exposure.</span></div></label>
        <label><input type="radio" name="risk" value="balanced" ${state.journey.risk === "balanced" ? "checked" : ""}/><div><strong>Balanced</strong><span>I can sit through a down year if the business still earns.</span></div></label>
        <label><input type="radio" name="risk" value="bold" ${state.journey.risk === "bold" ? "checked" : ""}/><div><strong>Bold</strong><span>I accept large price swings, including a 30% fall.</span></div></label>
      </div>
      <div class="actions"><button class="btn" id="save-risk">Save profile</button></div>
      <div id="risk-out" class="section"></div>
    `;
    document.getElementById("save-risk").onclick = () => {
      const picked = document.querySelector("input[name=risk]:checked");
      if (!picked) return;
      state.journey.risk = picked.value;
      state.journey.step = 2;
      saveJourney();
      journey();
    };
    if (state.journey.risk) showRisk();
  }
  if (step === 2) {
    body.innerHTML = `
      <h2>Interactive learning</h2>
      <div class="grid two lesson-grid">
        <article class="card"><h3>Dividends</h3><p>A cash dividend is a share of profit paid to shareholders. It is not guaranteed. ${state.symbol === "PIBTL" ? "PIBTL’s 27 Oct 2026 results marked cash dividend, bonus, and right shares as nil." : `Check ${escapeHtml(state.symbol)}’s latest results announcement before expecting a payout.`}</p></article>
        <article class="card"><h3>ETFs</h3><p>An exchange-traded fund holds a basket. One purchase can spread company-specific risk that a single name such as ${escapeHtml(state.symbol)} cannot.</p></article>
        <article class="card"><h3>LDCP and circuit breakers</h3><p>LDCP is the last day’s closing price. Circuit breakers cap how far a share may move in a session. ${escapeHtml(state.symbol)}’s quote page shows both.</p></article>
        <article class="card"><h3>P/E in one line</h3><p>P/E is price divided by earnings per share. ${escapeHtml(state.symbol)}’s DPS page shows trailing P/E from unconsolidated financials. Compare it with sector peers before treating it as cheap.</p></article>
      </div>
      <div class="actions"><button class="btn" id="learned">I have read these four notes</button></div>
    `;
    document.getElementById("learned").onclick = () => {
      state.journey.learned = true;
      state.journey.step = 3;
      saveJourney();
      journey();
    };
  }
  if (step === 3) {
    body.innerHTML = `<h2>Paper trading</h2><p>Use the paper desk to buy or sell ${escapeHtml(state.symbol)} with virtual cash at the latest DPS price.</p><div class="actions"><a class="btn" href="#/trade">Open paper desk</a></div>`;
  }
  if (step === 4) {
    body.innerHTML = `
      <h2>Guided first order</h2>
      <p>A real order needs a broker and a CDC account. Rehearse the ticket here, then take the same checklist to a licensed broker.</p>
      <ol class="order-list">
        <li>Confirm you are using money you can leave invested.</li>
        <li>Read the latest ${escapeHtml(state.symbol)} quote: price, LDCP, and circuit breaker.</li>
        <li>Open the statement reader and check profit, margin, debt, and cash.</li>
        <li>Choose a quantity whose cost fits the cash you planned to use.</li>
        <li>Place the live order only in your broker’s app, during market hours.</li>
      </ol>
      <div class="actions"><a class="btn" href="#/reader">Review ${escapeHtml(state.symbol)} first</a><a class="btn secondary" href="#/trade">Rehearse on the paper desk</a></div>
    `;
  }
}

function showRisk() {
  const map = {
    careful: "Learning map: broad exposure, dividend-paying large companies, and a smaller single-stock sleeve. A single company can swing hard, so it stays outside a careful first allocation.",
    balanced: `Learning map: a core of larger KSE-100 sectors, plus one researched company. ${state.symbol} can be studied here after the quote, profit, and peer P/E are read.`,
    bold: `Learning map: cyclical and price-volatile sectors can fit a bold profile only after the filing is read. ${state.symbol} is a study case, not a recommendation.`
  };
  const out = document.getElementById("risk-out");
  if (out) out.innerHTML = `<article class="card"><strong>${state.journey.risk[0].toUpperCase()}${state.journey.risk.slice(1)} profile</strong><p>${map[state.journey.risk]}</p></article>`;
}

function bars(series, label) {
  const values = series.map((item) => item.value).filter((v) => v != null);
  if (!values.length) return `<p class="muted">This line was not published on the DPS financials panel.</p>`;
  const max = Math.max(...values.map((v) => Math.abs(v)), 1);
  return `<div class="bars">${series.map((item) => `
    <div class="bar-row"><span>${item.period}</span><div class="bar"><i style="width:${item.value == null ? 0 : Math.max(4, Math.abs(item.value) / max * 100)}%"></i></div><span class="num">${item.value == null ? "n/a" : whole(item.value)}</span></div>
  `).join("")}</div><p class="muted">${label}</p>`;
}

async function reader() {
  setNav("reader");
  app.innerHTML = `<section class="card loading">Reading ${escapeHtml(state.symbol)} from dps.psx.com.pk and asking the language model…</section>`;
  try {
    const requested = state.symbol;
    const data = state.reader?.company?.symbol === requested ? state.reader : await loadReader(requested);
    if (requested !== state.symbol) return;
    const { company, reader: note } = data;
    const h = note.highlights;
    const topLabel = h.salesLabel || "Sales";
    app.innerHTML = `
      <section class="hero reader-hero">
        <div class="kicker">AI statement reader · Main feature</div>
        <h1>${company.symbol} statement reader</h1>
        <p class="lede">${escapeHtml(company.name)} · ${escapeHtml(company.sector)} · quote as of ${escapeHtml(company.asOf)}. Source: <a href="${company.sourceUrl}" target="_blank" rel="noreferrer">dps.psx.com.pk/company/${escapeHtml(company.symbol)}</a>${company.live ? "" : " · showing the cached portal snapshot because the live fetch failed"}.</p>
        <div class="grid four section">
          <div class="stat"><span>Last price</span><strong>Rs ${money(company.price)}</strong>${signed(company.changePercent)}</div>
          <div class="stat"><span>P/E TTM</span><strong>${company.quote.pe == null ? "N/A" : money(company.quote.pe)}</strong><span class="muted">DPS, unconsolidated</span></div>
          <div class="stat"><span>FY ${h.annualPeriod || ""} EPS</span><strong>${money(h.eps)}</strong><span class="muted">${escapeHtml(topLabel)} Rs ${whole(h.sales)}k</span></div>
          <div class="stat"><span>Derived ROE</span><strong>${h.roe == null ? "n/a" : money(h.roe) + "%"}</strong><span class="muted">Filing equity</span></div>
        </div>
      </section>
      <section class="grid two section">
        <article class="card">
          <div class="kicker">LLM 30-second summary</div>
          <h2>What the latest numbers say</h2>
          <p class="muted">${note.llm?.configured ? `Written by ${escapeHtml(note.llm.provider)} · ${escapeHtml(note.llm.model)} from the ${escapeHtml(company.symbol)} fact pack.` : escapeHtml(note.llm?.message || "LLM key is not configured.")}</p>
          ${note.summary.map((line) => `<p>${escapeHtml(line)}</p>`).join("")}
        </article>
        <article class="card" style="display:grid;place-items:center;text-align:center">
          <div class="kicker">Visual health score</div>
          <div class="score" style="--score:${note.healthScore}"><span>${note.healthScore}</span></div>
          <h3>${note.healthLabel}</h3>
          <p class="muted">Built from published profit, margins, sales trend, cash flow, leverage, and P/E. A score is a reading aid, not a rating to trade on.</p>
        </article>
      </section>
      <section class="grid two section">
        <article class="card"><h3>Annual ${escapeHtml(topLabel.toLowerCase())}, Rs thousand</h3>${bars(note.charts.annualSales, "DPS annual financials")}</article>
        <article class="card"><h3>Annual profit after tax, Rs thousand</h3>${bars(note.charts.annualProfit, "DPS annual financials")}</article>
      </section>
      <section class="card section">
        <div class="kicker">Automated red-flag alerts</div>
        <h2>What deserves a second look</h2>
        <div class="grid">${note.flags.map((flag) => `
          <article class="flag ${flag.level}"><strong>${flag.title}</strong><p>${flag.detail}</p><span class="cite">${flag.cite}</span></article>
        `).join("")}</div>
      </section>
      <section class="card section">
        <div class="kicker">Peer benchmarking · ${escapeHtml(company.sector || "Sector")}</div>
        <h2>P/E against sector rivals</h2>
        <p class="muted">P/E and price come from each company’s DPS page. ROE is filled only when equity was taken from a filing extract. Other companies do not publish ROE on the quote page.</p>
        <table>
          <thead><tr><th>Symbol</th><th>Company</th><th class="num">Price</th><th class="num">P/E</th><th class="num">Net margin</th><th class="num">ROE</th><th class="num">YTD</th></tr></thead>
          <tbody>
            ${note.peers.map((peer) => `<tr>
              <td><a href="${peer.sourceUrl}" target="_blank" rel="noreferrer">${peer.symbol}</a></td>
              <td>${escapeHtml(peer.name || "")}</td>
              <td class="num">${money(peer.price)}</td>
              <td class="num">${peer.pe == null ? "N/A" : money(peer.pe)}</td>
              <td class="num">${peer.netMargin == null ? "n/a" : money(peer.netMargin) + "%"}</td>
              <td class="num">${peer.roe == null ? "—" : money(peer.roe) + "%"}</td>
              <td class="num">${peer.ytdChange == null ? "n/a" : money(peer.ytdChange) + "%"}</td>
            </tr>`).join("")}
          </tbody>
        </table>
      </section>
      <section class="grid two section">
        <article class="card">
          <div class="kicker">Ask the report · LLM</div>
          <h2>Plain-English Q&A</h2>
          <div class="chat" id="chat"></div>
          <form class="ask" id="ask-form">
            <input id="question" placeholder="Ask about sales, debt, cash, P/E, dividend…" />
            <button class="btn" type="submit">Ask</button>
          </form>
        </article>
        <article class="card">
          <div class="kicker">Filing extracts</div>
          <h2>${note.filing ? escapeHtml(note.filing.incomeStatement.period) : "Filing extract"}</h2>
          ${note.filing ? `
            <p>Revenue Rs ${whole(note.filing.incomeStatement.revenue.current)} thousand. Net profit Rs ${whole(note.filing.incomeStatement.netProfit.current)} thousand. EPS ${money(note.filing.incomeStatement.eps.current)}.</p>
            <p>Cash Rs ${whole(note.filing.balanceSheet.cashAndBank.current)} thousand. Equity Rs ${whole(note.filing.balanceSheet.totalEquity.current)} thousand. Operating cash flow Rs ${whole(note.filing.cashFlow.operatingCashFlow.current)} thousand.</p>
            <p><a href="${note.filing.source.pdf}" target="_blank" rel="noreferrer">Open results PDF</a> · <a href="${note.filing.source.quarterlyReportPdf}" target="_blank" rel="noreferrer">Quarterly report</a></p>
          ` : `<p>No filing extract is attached for ${escapeHtml(company.symbol)}. Debt, cash, and cash flow stay blank until a results extract is added. The DPS page still supplies price, profit, EPS, and margins.</p>`}
          <p class="muted">${note.disclaimer}</p>
        </article>
      </section>
    `;
    const form = document.getElementById("ask-form");
    form.onsubmit = async (event) => {
      event.preventDefault();
      const question = document.getElementById("question").value.trim();
      if (!question) return;
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbol: state.symbol, question })
      });
      const reply = await res.json();
      const chat = document.getElementById("chat");
      chat.insertAdjacentHTML("beforeend", `<div class="bubble"><strong>You</strong><p>${escapeHtml(question)}</p></div>
        <div class="bubble"><strong>${escapeHtml(reply.llm?.provider || "Reader")}</strong><p>${escapeHtml(reply.answer || reply.error)}</p>${(reply.citations || []).map((c) => `<a class="cite" href="${c.url}" target="_blank" rel="noreferrer">${escapeHtml(c.label)}</a>`).join("")}</div>`);
      document.getElementById("question").value = "";
    };
  } catch (err) {
    app.innerHTML = `<section class="card error">${err.message}</section>`;
  }
}

async function trade() {
  setNav("trade");
  app.innerHTML = `<section class="card loading">Loading the ${escapeHtml(state.symbol)} quote…</section>`;
  try {
    const requested = state.symbol;
    const data = state.reader?.company?.symbol === requested ? state.reader : await loadReader(requested);
    if (requested !== state.symbol) return;
    const company = data.company;
    const held = state.book.positions[state.symbol] || { qty: 0, cost: 0 };
    const market = held.qty * company.price;
    app.innerHTML = `
      <section class="hero">
        <div class="kicker">Paper desk · risk-free practice</div>
        <h1>Rehearse a ${escapeHtml(company.symbol)} order</h1>
        <p class="lede">Fills use the latest DPS last price of Rs ${money(company.price)}. Virtual cash starts at Rs 100,000. This is not a broker.</p>
        <div class="grid four section">
          <div class="stat"><span>Cash</span><strong>Rs ${money(state.book.cash)}</strong></div>
          <div class="stat"><span>Shares held</span><strong>${held.qty}</strong></div>
          <div class="stat"><span>Market value</span><strong>Rs ${money(market)}</strong></div>
          <div class="stat"><span>LDCP</span><strong>Rs ${money(company.quote.ldcp)}</strong></div>
        </div>
        <form class="grid two section" id="trade-form">
          <label>Side
            <select id="side"><option value="buy">Buy</option><option value="sell">Sell</option></select>
          </label>
          <label>Quantity
            <input id="qty" type="number" min="1" step="1" value="100" />
          </label>
          <button class="btn" type="submit">Place paper order</button>
        </form>
        <p id="trade-msg" class="muted"></p>
      </section>
      <section class="card section">
        <h2>Paper fills</h2>
        <table>
          <thead><tr><th>Time</th><th>Symbol</th><th>Side</th><th class="num">Qty</th><th class="num">Price</th><th class="num">Value</th></tr></thead>
          <tbody>
            ${state.book.fills.slice().reverse().map((fill) => `<tr><td>${escapeHtml(fill.time)}</td><td>${escapeHtml(fill.symbol || "PIBTL")}</td><td>${escapeHtml(fill.side)}</td><td class="num">${fill.qty}</td><td class="num">${money(fill.price)}</td><td class="num">${money(fill.qty * fill.price)}</td></tr>`).join("") || `<tr><td colspan="6">No paper fills yet.</td></tr>`}
          </tbody>
        </table>
      </section>
    `;
    document.getElementById("trade-form").onsubmit = (event) => {
      event.preventDefault();
      const side = document.getElementById("side").value;
      const qty = Number(document.getElementById("qty").value);
      const msg = document.getElementById("trade-msg");
      if (!qty || qty < 1) { msg.textContent = "Enter a whole share quantity."; return; }
      const value = qty * company.price;
      const pos = state.book.positions[state.symbol] || { qty: 0, cost: 0 };
      if (side === "buy") {
        if (value > state.book.cash) { msg.textContent = "Not enough virtual cash."; return; }
        state.book.cash -= value;
        pos.qty += qty;
        pos.cost += value;
      } else {
        if (qty > pos.qty) { msg.textContent = "You do not hold that many paper shares."; return; }
        state.book.cash += value;
        pos.cost = pos.qty ? pos.cost * ((pos.qty - qty) / pos.qty) : 0;
        pos.qty -= qty;
      }
      state.book.positions[state.symbol] = pos;
      state.book.fills.push({ time: new Date().toLocaleString(), symbol: state.symbol, side, qty, price: company.price });
      saveBook();
      trade();
    };
  } catch (err) {
    app.innerHTML = `<section class="card error">${err.message}</section>`;
  }
}

function architecture() {
  setNav("architecture");
  app.innerHTML = `
    <section class="hero">
      <div class="kicker">High-level diagram</div>
      <h1>How the pieces work together</h1>
      <p class="lede">A browser app talks to a local Khoj PSX server. The server reads the selected company’s public PSX page, attaches a filing extract when one is stored, and returns a cited reading. The journey and paper desk use that same quote.</p>
      <div class="diagram section">
        <div class="lane"><h3>Investor</h3><div class="nodes"><div class="node"><strong>Web app</strong>Journey, reader, paper desk, architecture</div></div></div>
        <div class="arrow">asks for a symbol, a lesson, or a question</div>
        <div class="lane"><h3>Khoj PSX server</h3><div class="nodes">
          <div class="node"><strong>API</strong>/api/company, /api/reader, /api/ask</div>
          <div class="node"><strong>Journey rules</strong>Risk profile to sector map</div>
          <div class="node"><strong>Paper ledger</strong>Virtual cash and fills in the browser</div>
        </div></div>
        <div class="arrow">fetches and parses public pages</div>
        <div class="lane"><h3>Inputs</h3><div class="nodes">
          <div class="node"><strong>PSX DPS</strong>dps.psx.com.pk/company/${escapeHtml(state.symbol)} quote, profile, financials, ratios, announcements</div>
          <div class="node"><strong>Peer pages</strong>Other companies in the same DPS sector, when a peer list is stored</div>
          <div class="node"><strong>Filing vault</strong>PIBTL September 2026 results extract. Other symbols use the DPS page until a filing is added</div>
        </div></div>
        <div class="arrow">normalizes numbers and citations</div>
        <div class="lane"><h3>Reader engine</h3><div class="nodes">
          <div class="node"><strong>Parser</strong>HTML tables to structured quote and financials</div>
          <div class="node"><strong>Fact pack</strong>Quote, financials, filing, flags, peers</div>
          <div class="node"><strong>LLM API</strong>Writes the brief and answers questions from those facts</div>
          <div class="node"><strong>Red flags</strong>Margins, debt, cash flow, payout, price drawdown</div>
          <div class="node"><strong>Citations</strong>Every answer points back to DPS or the filing PDF</div>
        </div></div>
        <div class="arrow">returns plain language plus source links</div>
        <div class="lane"><h3>Fallback</h3><div class="nodes"><div class="node"><strong>Cached PIBTL snapshot</strong>Used only if the live portal fetch fails, and labeled as cached</div></div></div>
      </div>
    </section>
  `;
}

async function route() {
  const hash = location.hash.replace(/^#/, "") || "/";
  if (hash.startsWith("/journey")) return journey();
  if (hash.startsWith("/reader")) return reader();
  if (hash.startsWith("/trade")) return trade();
  if (hash.startsWith("/architecture")) return architecture();
  return home();
}

window.addEventListener("hashchange", route);
function openReader(symbol) {
  if (location.hash.replace(/^#/, "").startsWith("/reader")) return setSymbol(symbol);
  const next = String(symbol || state.symbol).toUpperCase();
  if (next !== state.symbol) { state.symbol = next; state.reader = null; localStorage.setItem("khoj-symbol", next); }
  renderPicker();
  location.hash = "#/reader";
}
function onHome() {
  const hash = location.hash.replace(/^#/, "");
  return !hash || hash === "/";
}
const filterInput = document.getElementById("company-filter");
filterInput.addEventListener("input", renderPicker);
filterInput.addEventListener("keydown", (event) => {
  if (event.key !== "Enter") return;
  event.preventDefault();
  const query = filterInput.value.trim().toLowerCase();
  const match = !query ? selectedCompany()
    : state.companies.find((item) => item.symbol.toLowerCase() === query)
      || state.companies.find((item) => item.symbol.toLowerCase().includes(query) || item.name.toLowerCase().includes(query));
  if (!match) return;
  filterInput.value = "";
  openReader(match.symbol);
});
document.getElementById("company-select").addEventListener("change", (event) => {
  if (onHome()) openReader(event.target.value);
  else setSymbol(event.target.value);
});
loadCompanies().then(route);
