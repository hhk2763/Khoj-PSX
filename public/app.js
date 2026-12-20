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
        <p>Goal profiling against KSE-100 style sectors, short lessons on dividends and ETFs, paper trading, how to open a real account online with StocksPK, then a rehearsed first order.</p>
      </article>
      <article class="card">
        <div class="kicker">Also in Khoj PSX</div>
        <h2>Paper desk</h2>
        <p>A practice copy of the trading screen Pakistani brokers use, with a plain-English tip on every box, a guided tour, and Rs 100,000 of virtual cash at the latest PSX price. Nothing here places a real order.</p>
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
      <h1>Zero to first trade in five steps</h1>
      <p class="lede">Practice on ${escapeHtml(state.symbol)}’s latest PSX quote. Paper fills stay in this browser. Nothing here places a real order.</p>
      <div class="steps">
        ${[
          [1, "Goal", "Profile"],
          [2, "Learn", "Notes"],
          [3, "Paper", "Practice"],
          [4, "Account", "Open online"],
          [5, "Order", "Checklist"]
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
  if (step === 4) renderAccountStep(body);
  if (step === 5) {
    body.innerHTML = `
      <h2>Guided first order</h2>
      <p>Your broker account and CDC sub-account are ready. Rehearse the ticket here, then place the real order only in your broker’s app.</p>
      <ol class="order-list">
        <li>Confirm you are using money you can leave invested.</li>
        <li>Read the latest ${escapeHtml(state.symbol)} quote: price, LDCP, and circuit breaker.</li>
        <li>Open the statement reader and check profit, margin, debt, and cash.</li>
        <li>Choose a quantity whose cost fits the cash you planned to use.</li>
        <li>Place the live order only in your broker’s app, during market hours.</li>
        <li>Match the CDC SMS or email for the trade against your broker’s trade confirmation.</li>
      </ol>
      <article class="card section">
        <h3>What a trade costs</h3>
        <p>Each buy or sell carries your broker’s commission plus small exchange, CDC, NCCPL and SECP charges and taxes. Rates differ by broker, so ask for the broker’s rate card before your first order. When you sell at a profit, capital gains tax is worked out and collected through NCCPL, not paid by you separately.</p>
      </article>
      <div class="actions"><a class="btn" href="#/reader">Review ${escapeHtml(state.symbol)} first</a><a class="btn secondary" href="#/trade">Rehearse on the paper desk</a></div>
    `;
  }
}

/* Step 4: opening a real account. Facts last checked 20 Dec 2026 against the
   sources listed in ACCOUNT_SOURCES. Re-check them when rules change. */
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
    ["phone", "A mobile number and email that you control"],
    ["income", "Proof of income or source of money (normal account only, not Sahulat)"]
  ],
  abroad: [
    ["rda", "An active Roshan Digital Account"],
    ["nicop", "Your CNIC or NICOP and passport"],
    ["email", "An email you check, for the CDC account package"]
  ]
};

function extLink(label, url) {
  return `<a class="src" href="${url}" target="_blank" rel="noopener">${escapeHtml(label)}</a>`;
}

function renderAccountStep(body) {
  const where = state.journey.where || "";
  const docs = state.journey.docs || {};
  const pakistan = `
    <article class="card section highlight">
      <div class="kicker">Recommended · new in Dec 2026</div>
      <h3>Open your account with StocksPK</h3>
      <p>StocksPK is the official app SECP launched on 10 December 2026 with PSX, CDC and NCCPL. You do your KYC once, then apply to one or more brokers from the same app, with no paperwork. CDC says this cuts account opening from days to minutes.</p>
      <ol class="order-list">
        <li>Install StocksPK from your phone’s app store. SECP has warned about fake apps copying real names, so check it is the official SECP app before you sign up.</li>
        <li>Create your digital profile and finish KYC with your CNIC.</li>
        <li>Pick the account type (Sahulat or normal, see below) and apply to one or more licensed brokers.</li>
        <li>Upload any documents the broker asks for and track the application in the app.</li>
        <li>The broker opens your trading account and a CDC sub-account, where your shares are held. You also get a UIN, your ID with NCCPL, the clearing company.</li>
        <li>Send money only from your own bank account to the broker’s company account. Then trade in the broker’s app.</li>
      </ol>
    </article>
    <div class="grid two section account-types">
      <article class="card">
        <h3>Sahulat account</h3>
        <p>Made for first-time investors. Only your CNIC is needed, with no salary slip or bank statement. You can invest up to Rs3 million, can hold Sahulat accounts with more than one broker (one per broker), and cannot use margin or borrowing. You can switch to a normal account later.</p>
      </article>
      <article class="card">
        <h3>Normal account</h3>
        <p>The full account, with the Standardized Account Opening Form. The broker asks about your income and source of money. No investment cap, and margin products are allowed. Most beginners do not need these on day one.</p>
      </article>
    </div>
    <p class="muted section">StocksPK not working for you? Most brokers also open accounts online on their own websites. ${extLink("PSX lists brokers that offer online opening", "https://www.psx.com.pk/psx/online-accounts-opening")}.</p>
    ${state.journey.risk === "careful" ? `<article class="card section"><h3>Not ready for shares yet?</h3><p>InvestPak, the State Bank’s app launched in July 2026, lets you put money into government securities from Rs5,000, with no branch visit. It is a steadier first step that fits a careful profile. ${extLink("investpak.sbp.org.pk", "https://investpak.sbp.org.pk")}</p></article>` : ""}
  `;
  const abroad = `
    <article class="card section highlight">
      <div class="kicker">For overseas Pakistanis</div>
      <h3>Roshan Digital Account, then Roshan Equity Investment</h3>
      <ol class="order-list">
        <li>Open a Roshan Digital Account with a participating Pakistani bank, or log in to the one you have.</li>
        <li>Choose the Roshan Equity Investment option in the bank’s portal or app.</li>
        <li>Pick a broker from the bank’s list and accept the terms.</li>
        <li>CDC emails an account package within about 24 hours: your broker account, UIN, custody account and CDC web login.</li>
        <li>Move money from your Roshan Digital Account to the CDC account, then start trading.</li>
      </ol>
    </article>
  `;
  const list = ACCOUNT_DOCS[where] || [];
  body.innerHTML = `
    <h2>Open your real account</h2>
    <p>To buy real shares you need a licensed broker and a CDC sub-account where your shares are kept in your name. This step shows the official way to open one online.</p>
    <div class="choice">
      <label><input type="radio" name="where" value="pakistan" ${where === "pakistan" ? "checked" : ""}/><div><strong>I live in Pakistan</strong><span>Open through StocksPK, SECP’s new app, or directly with a broker.</span></div></label>
      <label><input type="radio" name="where" value="abroad" ${where === "abroad" ? "checked" : ""}/><div><strong>I live abroad</strong><span>Invest through a Roshan Digital Account.</span></div></label>
    </div>
    ${where === "pakistan" ? pakistan : where === "abroad" ? abroad : ""}
    ${list.length ? `
      <article class="card section">
        <h3>Keep these ready</h3>
        <div class="doc-list">
          ${list.map(([id, label]) => `<label><input type="checkbox" data-doc="${id}" ${docs[id] ? "checked" : ""}/> ${escapeHtml(label)}</label>`).join("")}
        </div>
      </article>
      <div class="grid two section">
        <article class="card">
          <h3>Check your broker before you pay</h3>
          <ul class="order-list">
            <li>Find the broker on ${extLink("PSX’s list of licensed brokers", "https://www.psx.com.pk/psx/resources-and-tools/TREC-Holders")}.</li>
            <li>Pay only into the broker’s company account, never to a person.</li>
            <li>Ignore WhatsApp or Telegram groups and apps that promise fixed profits. SECP has ${extLink("warned about fake apps", "https://www.secp.gov.pk/wp-content/uploads/2025/12/Press-Release-SECP-Warns-Public-against-Fraudulent-Trading-Platforms-Impersonating-Licensed-Brokers.pdf")} that copy real brokers’ names.</li>
          </ul>
        </article>
        <article class="card">
          <h3>After your account opens</h3>
          <ul class="order-list">
            <li>CDC sends you an SMS or email for every movement of your shares. Match each one with your broker’s trade confirmation.</li>
            <li>Keep the periodic statements from your broker and from CDC.</li>
            <li>If something looks wrong, complain to the broker first, then to ${extLink("SECP", "https://secp.gov.pk/for-investors/complaints/")}.</li>
          </ul>
        </article>
      </div>
      <div class="actions"><button class="btn" id="account-done">My account is open, next step</button><a class="btn secondary" href="#/trade">Keep practising first</a></div>
    ` : ""}
    <details class="sources section">
      <summary>Sources · last checked ${ACCOUNT_CHECKED}</summary>
      <p class="muted">Rules and limits change. Check these official pages before you rely on a number here.</p>
      <ul>${ACCOUNT_SOURCES.map(([label, url]) => `<li>${extLink(label, url)}</li>`).join("")}</ul>
    </details>
  `;
  body.querySelectorAll("input[name=where]").forEach((input) => {
    input.onchange = () => { state.journey.where = input.value; saveJourney(); renderAccountStep(body); };
  });
  body.querySelectorAll("input[data-doc]").forEach((input) => {
    input.onchange = () => {
      state.journey.docs = { ...(state.journey.docs || {}), [input.dataset.doc]: input.checked };
      saveJourney();
    };
  });
  const done = body.querySelector("#account-done");
  if (done) done.onclick = () => { state.journey.account = true; state.journey.step = 5; saveJourney(); journey(); };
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
