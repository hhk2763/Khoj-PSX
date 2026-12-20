const app = document.getElementById("app");
const state = {
  reader: null,
  symbol: (localStorage.getItem("khoj-symbol") || "PIBTL").toUpperCase(),
  companies: [],
  journey: JSON.parse(localStorage.getItem("khoj-journey") || localStorage.getItem("raah-journey") || "{}"),
  book: JSON.parse(localStorage.getItem("khoj-book") || localStorage.getItem("raah-book") || "null") || {
    cash: 100000,
    positions: {},
    fills: [],
    orders: []
  }
};
state.book.orders = state.book.orders || [];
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

/* Bring your own AI key. The key lives only in this browser (session by
   default, or this device if the visitor ticks "remember"). It is sent with
   reader requests in headers and used only when the site's own key fails. */
const LLM_STORE = "khoj-own-llm";
const LLM_CHOICES = [
  { id: "groq", label: "Groq (free key)", url: "https://console.groq.com/keys" },
  { id: "gemini", label: "Google Gemini (free key)", url: "https://aistudio.google.com/apikey" },
  { id: "openrouter", label: "OpenRouter", url: "https://openrouter.ai/keys" },
  { id: "openai", label: "OpenAI", url: "https://platform.openai.com/api-keys" }
];
function ownLlm() {
  try {
    return JSON.parse(sessionStorage.getItem(LLM_STORE) || localStorage.getItem(LLM_STORE) || "null");
  } catch (_err) {
    return null;
  }
}
function saveOwnLlm(value, remember) {
  sessionStorage.removeItem(LLM_STORE);
  localStorage.removeItem(LLM_STORE);
  if (!value) return;
  (remember ? localStorage : sessionStorage).setItem(LLM_STORE, JSON.stringify(value));
}
function llmHeaders() {
  const own = ownLlm();
  if (!own?.key) return {};
  const headers = { "X-LLM-Provider": own.provider, "X-LLM-Key": own.key };
  if (own.model) headers["X-LLM-Model"] = own.model;
  return headers;
}
function llmCredit(info) {
  if (!info?.configured || info.error) return "";
  const who = info.source === "visitor" ? `your ${escapeHtml(info.provider)} key` : escapeHtml(info.provider);
  return `Written by ${who} · ${escapeHtml(info.model)}${info.fallback ? " (the site's key was busy, so your key was used)" : ""}`;
}
function keyPanel(open, reason) {
  const own = ownLlm();
  const remembered = Boolean(localStorage.getItem(LLM_STORE));
  return `
    <details class="byok" id="byok" ${open ? "open" : ""}>
      <summary>${own?.key ? `Using your own ${escapeHtml(((LLM_CHOICES.find((c) => c.id === own.provider) || {}).label || own.provider).replace(" (free key)", ""))} key as a backup` : "Use your own AI key as a backup"}</summary>
      ${reason ? `<p class="byok-reason">${escapeHtml(reason)}</p>` : ""}
      <p class="muted">Khoj PSX uses its own AI key first. If that key is busy or out of quota, the reader switches to yours. Your key stays in this browser and is passed through to the provider only for your requests. The server never saves or logs it.</p>
      <form id="byok-form" class="byok-form">
        <label>Provider
          <select id="byok-provider">${LLM_CHOICES.map((c) => `<option value="${c.id}" ${own?.provider === c.id ? "selected" : ""}>${c.label}</option>`).join("")}</select>
        </label>
        <label>API key
          <input id="byok-key" type="password" autocomplete="off" spellcheck="false" placeholder="${own?.key ? "Saved. Paste a new key to replace it" : "Paste your key"}" />
        </label>
        <label><span>Model <small class="muted">(optional)</small></span>
          <input id="byok-model" autocomplete="off" spellcheck="false" value="${escapeHtml(own?.model || "")}" placeholder="Leave blank for the default" />
        </label>
        <label class="byok-remember"><input id="byok-remember" type="checkbox" ${remembered ? "checked" : ""} /> Remember on this device</label>
        <div class="byok-actions">
          <button class="btn" type="submit">Save and retry</button>
          ${own?.key ? `<button class="btn secondary" type="button" id="byok-clear">Remove my key</button>` : ""}
          <a class="byok-get" id="byok-get" href="https://console.groq.com/keys" target="_blank" rel="noreferrer">Get a free key</a>
        </div>
      </form>
    </details>`;
}
function wireKeyPanel(onSaved) {
  const form = document.getElementById("byok-form");
  if (!form) return;
  const providerSelect = document.getElementById("byok-provider");
  const getLink = document.getElementById("byok-get");
  const syncLink = () => {
    const choice = LLM_CHOICES.find((c) => c.id === providerSelect.value);
    getLink.href = choice.url;
    getLink.textContent = `Get a ${choice.label.includes("free") ? "free " : ""}${choice.label.replace(/ \(free key\)/, "")} key`;
  };
  providerSelect.addEventListener("change", syncLink);
  syncLink();
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const own = ownLlm();
    const typed = document.getElementById("byok-key").value.trim();
    const provider = providerSelect.value;
    const key = typed || (own?.provider === provider ? own.key : "");
    if (!key) {
      document.getElementById("byok-key").focus();
      return;
    }
    const model = document.getElementById("byok-model").value.trim();
    saveOwnLlm({ provider, key, model }, document.getElementById("byok-remember").checked);
    onSaved();
  });
  const clear = document.getElementById("byok-clear");
  if (clear) clear.addEventListener("click", () => { saveOwnLlm(null); onSaved(); });
}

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
  const res = await fetch(`/api/reader/${symbol}`, { headers: llmHeaders() });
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
    <section class="hero home-hero">
      <div class="kicker">Hackathon MVP · Democratizing PSX investing</div>
      <h1 class="hero-title">From a first PSX question to a filing you can actually read.</h1>
      <p class="lede hero-lede">Your first look at any PSX company, made simple. The AI statement reader explains the numbers, flags the risks and answers your questions. A guided journey and paper desk help you practice before you invest real money.</p>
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
        <p>Open a real account online with StocksPK, learn four basics, practise with virtual cash, then place your first order with a checklist.</p>
      </article>
      <article class="card">
        <div class="kicker">Also in Khoj PSX</div>
        <h2>Paper desk</h2>
        <p>A practice copy of the trading screen Pakistani brokers use, with a plain-English tip on every box, a guided tour, and Rs 100,000 of virtual cash at the latest PSX price. Nothing here places a real order.</p>
      </article>
    </section>
  `;
}

/* Journey: open a real account first, then learn, practise and place a first
   order. Account facts last checked 20 Dec 2026 against ACCOUNT_SOURCES.
   Re-check them when rules change. */
const ACCOUNT_CHECKED = "20 Dec 2026";
const ACCOUNT_SOURCES = [
  ["SECP: StocksPK launch (10 Dec 2026)", "https://www.secp.gov.pk/media-center/event-gallery/stockspk-launched-to-simplify-stock-market-access-and-expand-investor-participation/"],
  ["SECP: Sahulat limit raised to Rs3 million (14 Mar 2026)", "https://www.secp.gov.pk/wp-content/uploads/2026/03/Press-Release-March-14-SECP-Eases-Stock-Market-Access-for-Small-Investors.pdf"],
  ["PSX: Sahulat Account", "https://www.psx.com.pk/psx/resources-and-tools/investors/sahulat-account"],
  ["PSX: Online account opening and broker list", "https://www.psx.com.pk/psx/online-accounts-opening"],
  ["PSX: Standardized Account Opening Form", "https://www.psx.com.pk/psx/resources-and-tools/brokerage-firms/account-opening-forms"],
  ["PSX: Roshan Equity Investment", "https://psx.com.pk/psx/resources-and-tools/investors/rda-roshan-equity-investment-nrps"],
  ["PSX: Licensed brokers (TREC holders)", "https://www.psx.com.pk/psx/resources-and-tools/TREC-Holders"],
  ["SECP: warning on fake trading apps", "https://www.secp.gov.pk/wp-content/uploads/2025/12/Press-Release-SECP-Warns-Public-against-Fraudulent-Trading-Platforms-Impersonating-Licensed-Brokers.pdf"],
  ["SECP: how to lodge a complaint", "https://secp.gov.pk/for-investors/complaints/"],
  ["SBP: InvestPak", "https://investpak.sbp.org.pk"]
];
const ACCOUNT_DOCS = {
  pakistan: [
    ["cnic", "Your valid CNIC"],
    ["bank", "A bank account in your own name"],
    ["phone", "A mobile number and email you control"],
    ["income", "Proof of income (normal account only)"]
  ],
  abroad: [
    ["rda", "An active Roshan Digital Account"],
    ["nicop", "Your CNIC or NICOP and passport"],
    ["email", "An email you check, for the CDC package"]
  ]
};
const ACCOUNT_STEPS = {
  pakistan: [
    ["Install StocksPK", "Get SECP’s official app from your phone’s app store. Fake apps copy real names, so check it is the SECP app before you sign up."],
    ["Do your KYC once", "Create your digital profile and verify yourself with your CNIC. No paper forms."],
    ["Pick an account type and brokers", "Choose Sahulat or normal (compare them below), then apply to one or more licensed brokers from the app."],
    ["Track your application", "Upload anything a broker asks for and follow the status in the app."],
    ["Your account opens", "The broker opens your trading account and a CDC sub-account, where your shares are held in your name. You also get a UIN, your ID with NCCPL, the clearing company."],
    ["Add money and trade", "Send money only from your own bank account to the broker’s company account, then trade in the broker’s app."]
  ],
  abroad: [
    ["Open a Roshan Digital Account", "Open one with a participating Pakistani bank, or log in to the one you have."],
    ["Choose Roshan Equity Investment", "Select it in the bank’s portal or app, pick a broker from the bank’s list and accept the terms."],
    ["Get your CDC package", "CDC emails your broker account, UIN, custody account and CDC web login, usually within 24 hours."],
    ["Add money and trade", "Move money from your Roshan Digital Account to the CDC account, then start trading."]
  ]
};
const JOURNEY_STEPS = [
  [1, "Open account", "Online, via StocksPK", "account"],
  [2, "Learn", "Four short notes", "learned"],
  [3, "Practise", "Paper desk", "practised"],
  [4, "First order", "Checklist", "ordered"]
];

function extLink(label, url) {
  return `<a class="src" href="${url}" target="_blank" rel="noopener">${escapeHtml(label)}</a>`;
}

function journey() {
  setNav("journey");
  let step = Number(state.journey.step) || 1;
  if (step < 1 || step > JOURNEY_STEPS.length || state.journey.v !== 2) {
    // Older saves used a five-step layout that started with a goal profile.
    state.journey = { v: 2, step: 1, where: state.journey.where, docs: state.journey.docs };
    step = 1;
    saveJourney();
  }
  const doneCount = JOURNEY_STEPS.filter(([, , , key]) => state.journey[key]).length;
  app.innerHTML = `
    <section class="hero journey-hero">
      <div class="kicker">Journey</div>
      <h1>From zero to your first real trade</h1>
      <p class="lede">Open a real account online, learn the basics, practise with virtual cash, then place your first order with a checklist.</p>
      <div class="progress-line"><span style="width:${(doneCount / JOURNEY_STEPS.length) * 100}%"></span></div>
      <p class="muted progress-label">${doneCount} of ${JOURNEY_STEPS.length} steps done</p>
      <div class="steps">
        ${JOURNEY_STEPS.map(([n, title, detail, key]) => `<button data-step="${n}" class="${n === step ? "active" : ""} ${state.journey[key] ? "done" : ""}"><span>${state.journey[key] ? "✓" : n}</span><div><strong>${title}</strong><small>${detail}</small></div></button>`).join("")}
      </div>
    </section>
    <section id="journey-body" class="journey-panel"></section>
  `;
  document.querySelectorAll(".steps button").forEach((btn) => {
    btn.onclick = () => goStep(Number(btn.dataset.step));
  });
  renderStep(step);
}

function goStep(n, mark) {
  if (mark) state.journey[mark] = true;
  state.journey.step = n;
  saveJourney();
  journey();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderStep(step) {
  const body = document.getElementById("journey-body");
  if (step === 1) return renderAccountStep(body);
  if (step === 2) {
    body.innerHTML = `
      <div class="step-head"><span class="step-num">02</span><div><h2>Learn the basics</h2><p class="muted">Four ideas you will see on every PSX screen.</p></div></div>
      <div class="grid lesson-grid">
        <article class="card lesson"><div class="lesson-icon">Rs</div><h3>Dividends</h3><p>A cash dividend is a share of profit paid to shareholders. It is not guaranteed. ${state.symbol === "PIBTL" ? "PIBTL’s 27 Oct 2026 results marked cash dividend, bonus, and right shares as nil." : `Check ${escapeHtml(state.symbol)}’s latest results announcement before expecting a payout.`}</p></article>
        <article class="card lesson"><div class="lesson-icon">▦</div><h3>ETFs</h3><p>An exchange-traded fund holds a basket. One purchase can spread company-specific risk that a single name such as ${escapeHtml(state.symbol)} cannot.</p></article>
        <article class="card lesson"><div class="lesson-icon">⇅</div><h3>LDCP and circuit breakers</h3><p>LDCP is the last day’s closing price. Circuit breakers cap how far a share may move in a session. ${escapeHtml(state.symbol)}’s quote page shows both.</p></article>
        <article class="card lesson"><div class="lesson-icon">÷</div><h3>P/E in one line</h3><p>P/E is price divided by earnings per share. ${escapeHtml(state.symbol)}’s DPS page shows trailing P/E from unconsolidated financials. Compare it with sector peers before treating it as cheap.</p></article>
      </div>
      <div class="actions"><button class="btn" id="learned">I have read these, next step</button></div>
    `;
    document.getElementById("learned").onclick = () => goStep(3, "learned");
  }
  if (step === 3) {
    body.innerHTML = `
      <div class="step-head"><span class="step-num">03</span><div><h2>Practise with virtual cash</h2><p class="muted">The paper desk copies the screen Pakistani brokers use. Nothing there places a real order.</p></div></div>
      <div class="grid three section">
        <article class="card stat"><strong>Rs 100,000</strong><span>virtual cash to start</span></article>
        <article class="card stat"><strong>Live price</strong><span>${escapeHtml(state.symbol)} at the latest PSX quote</span></article>
        <article class="card stat"><strong>Tips on every box</strong><span>Bid, Ask, LDCP, order types</span></article>
      </div>
      <div class="actions"><a class="btn" id="open-desk" href="#/trade">Open paper desk</a><button class="btn secondary" id="practised">I have practised, next step</button></div>
    `;
    document.getElementById("open-desk").onclick = () => { state.journey.practised = true; saveJourney(); };
    document.getElementById("practised").onclick = () => goStep(4, "practised");
  }
  if (step === 4) {
    body.innerHTML = `
      <div class="step-head"><span class="step-num">04</span><div><h2>Your first real order</h2><p class="muted">Go through this list, then place the order only in your broker’s app.</p></div></div>
      <ol class="check-list section">
        <li>Confirm you are using money you can leave invested.</li>
        <li>Read the latest ${escapeHtml(state.symbol)} quote: price, LDCP, and circuit breaker.</li>
        <li>Open the statement reader and check profit, margin, debt, and cash.</li>
        <li>Choose a quantity whose cost fits the cash you planned to use.</li>
        <li>Place the live order only in your broker’s app, during market hours.</li>
        <li>Match the CDC SMS or email for the trade against your broker’s trade confirmation.</li>
      </ol>
      <article class="card section note-card">
        <h3>What a trade costs</h3>
        <p>Each buy or sell carries your broker’s commission plus small exchange, CDC, NCCPL and SECP charges and taxes. Rates differ by broker, so ask for the rate card before your first order. When you sell at a profit, capital gains tax is worked out and collected through NCCPL.</p>
      </article>
      <div class="actions"><a class="btn" href="#/reader">Review ${escapeHtml(state.symbol)} first</a><a class="btn secondary" href="#/trade">Rehearse on the paper desk</a><button class="btn secondary" id="ordered">${state.journey.ordered ? "Done ✓" : "Mark journey complete"}</button></div>
    `;
    document.getElementById("ordered").onclick = () => goStep(4, "ordered");
  }
}

function renderAccountStep(body) {
  const where = state.journey.where === "abroad" ? "abroad" : "pakistan";
  const docs = state.journey.docs || {};
  const list = ACCOUNT_DOCS[where];
  const ready = list.filter(([id]) => docs[id]).length;
  const steps = ACCOUNT_STEPS[where];
  const intro = where === "pakistan"
    ? `<div class="badge-row"><span class="badge">Official · SECP</span><span class="badge soft">New · 10 Dec 2026</span><span class="badge soft">Paperless</span></div>
       <h2>Open your account with StocksPK</h2>
       <p>StocksPK is the app SECP launched with PSX, CDC and NCCPL. You do your KYC once and apply to one or more brokers from the same app. CDC says this cuts account opening from days to minutes.</p>`
    : `<div class="badge-row"><span class="badge">For overseas Pakistanis</span><span class="badge soft">Roshan Digital Account</span></div>
       <h2>Invest through Roshan Equity Investment</h2>
       <p>If you live abroad, your Roshan Digital Account is the door to PSX. The bank, CDC and your broker set up the rest online.</p>`;
  body.innerHTML = `
    <div class="step-head"><span class="step-num">01</span><div><h2>Open your real account</h2><p class="muted">To buy real shares you need a licensed broker and a CDC sub-account where your shares are kept in your name.</p></div></div>
    <div class="segmented" role="tablist">
      <button data-where="pakistan" class="${where === "pakistan" ? "on" : ""}">I live in Pakistan</button>
      <button data-where="abroad" class="${where === "abroad" ? "on" : ""}">I live abroad</button>
    </div>
    <div class="account-top section">
      <article class="card feature">
        ${intro}
        <ol class="timeline">
          ${steps.map(([title, text], i) => `<li><span class="dot">${i + 1}</span><div><strong>${escapeHtml(title)}</strong><p>${escapeHtml(text)}</p></div></li>`).join("")}
        </ol>
      </article>
      <aside class="card ready-card">
        <h3>Keep these ready</h3>
        <div class="meter"><span style="width:${(ready / list.length) * 100}%"></span></div>
        <p class="muted small">${ready} of ${list.length} ready</p>
        <div class="doc-list">
          ${list.map(([id, label]) => `<label><input type="checkbox" data-doc="${id}" ${docs[id] ? "checked" : ""}/> ${escapeHtml(label)}</label>`).join("")}
        </div>
      </aside>
    </div>
    ${where === "pakistan" ? `
      <article class="card section">
        <h3>Which account should I pick?</h3>
        <div class="table-wrap">
          <table class="compare">
            <thead><tr><th></th><th>Sahulat <span class="badge">Best to start</span></th><th>Normal</th></tr></thead>
            <tbody>
              <tr><th>Made for</th><td>First-time investors</td><td>Experienced investors</td></tr>
              <tr><th>Documents</th><td>CNIC only, no salary slip or bank statement</td><td>Full account form with income and source of money</td></tr>
              <tr><th>How much</th><td>Up to Rs3 million</td><td>No cap</td></tr>
              <tr><th>Margin or borrowing</th><td>Not allowed</td><td>Allowed</td></tr>
              <tr><th>More than one broker</th><td>Yes, one Sahulat account per broker</td><td>Yes</td></tr>
              <tr><th>Switch later</th><td>Upgrade to normal any time</td><td>n/a</td></tr>
            </tbody>
          </table>
        </div>
        <p class="muted small">StocksPK not working for you? Most brokers also open accounts online on their own websites. ${extLink("PSX lists brokers that offer online opening", "https://www.psx.com.pk/psx/online-accounts-opening")}.</p>
      </article>` : ""}
    <div class="grid three section info-cards">
      <article class="card warn">
        <h3>Check your broker before you pay</h3>
        <ul>
          <li>Find it on ${extLink("PSX’s licensed broker list", "https://www.psx.com.pk/psx/resources-and-tools/TREC-Holders")}.</li>
          <li>Pay only into the broker’s company account, never a person.</li>
          <li>Ignore groups and apps that promise fixed profits. SECP has ${extLink("warned about fake apps", "https://www.secp.gov.pk/wp-content/uploads/2025/12/Press-Release-SECP-Warns-Public-against-Fraudulent-Trading-Platforms-Impersonating-Licensed-Brokers.pdf")}.</li>
        </ul>
      </article>
      <article class="card">
        <h3>After your account opens</h3>
        <ul>
          <li>CDC sends an SMS or email for every movement of your shares. Match each with your broker’s confirmation.</li>
          <li>Keep the statements from your broker and CDC.</li>
          <li>Something wrong? Complain to the broker first, then to ${extLink("SECP", "https://secp.gov.pk/for-investors/complaints/")}.</li>
        </ul>
      </article>
      <article class="card calm">
        <h3>Not ready for shares yet?</h3>
        <p>InvestPak, the State Bank’s app from July 2026, lets you put money into government securities from Rs5,000 with no branch visit. It is a steadier place to start. ${extLink("investpak.sbp.org.pk", "https://investpak.sbp.org.pk")}</p>
      </article>
    </div>
    <div class="actions"><button class="btn" id="account-done">${state.journey.account ? "Account open ✓ · next step" : "My account is open, next step"}</button><button class="btn secondary" id="account-later">I will open it later, start learning</button></div>
    <details class="sources section">
      <summary>Sources · last checked ${ACCOUNT_CHECKED}</summary>
      <p class="muted small">Rules and limits change. Check these official pages before you rely on a number here.</p>
      <ul>${ACCOUNT_SOURCES.map(([label, url]) => `<li>${extLink(label, url)}</li>`).join("")}</ul>
    </details>
  `;
  body.querySelectorAll("[data-where]").forEach((btn) => {
    btn.onclick = () => { state.journey.where = btn.dataset.where; saveJourney(); renderAccountStep(body); };
  });
  body.querySelectorAll("input[data-doc]").forEach((input) => {
    input.onchange = () => {
      state.journey.docs = { ...(state.journey.docs || {}), [input.dataset.doc]: input.checked };
      saveJourney();
      renderAccountStep(body);
    };
  });
  body.querySelector("#account-done").onclick = () => goStep(2, "account");
  body.querySelector("#account-later").onclick = () => goStep(2);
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
          ${llmCredit(note.llm) ? `<p class="muted">${llmCredit(note.llm)} from the ${escapeHtml(company.symbol)} fact pack.</p>` : ""}
          ${note.summary.map((line) => `<p>${escapeHtml(line)}</p>`).join("")}
          ${keyPanel(Boolean(note.llm?.needsKey))}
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
        headers: { "Content-Type": "application/json", ...llmHeaders() },
        body: JSON.stringify({ symbol: state.symbol, question })
      });
      const reply = await res.json();
      const chat = document.getElementById("chat");
      const who = reply.llm?.source === "visitor" ? `${reply.llm.provider} · your key` : reply.llm?.provider || "Reader";
      chat.insertAdjacentHTML("beforeend", `<div class="bubble"><strong>You</strong><p>${escapeHtml(question)}</p></div>
        <div class="bubble"><strong>${escapeHtml(who)}</strong><p>${escapeHtml(reply.answer || reply.error)}</p>${(reply.citations || []).map((c) => `<a class="cite" href="${c.url}" target="_blank" rel="noreferrer">${escapeHtml(c.label)}</a>`).join("")}</div>`);
      document.getElementById("question").value = "";
      if (reply.needsKey || reply.llm?.needsKey) {
        const panel = document.getElementById("byok");
        if (panel) { panel.open = true; panel.scrollIntoView({ behavior: "smooth", block: "center" }); }
      }
    };
    wireKeyPanel(() => { state.reader = null; reader(); });
  } catch (err) {
    app.innerHTML = `<section class="card error">${err.message}</section>`;
  }
}

/* trade() lives in desk.js */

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
          <div class="node"><strong>Journey</strong>Account opening guide, lessons, first-order checklist</div>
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
