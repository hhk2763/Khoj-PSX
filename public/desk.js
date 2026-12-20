/* Khoj PSX paper desk: a broker-style practice screen with beginner explanations.
   Loaded before app.js. It uses state, escapeHtml, money, whole, signed, saveBook,
   setNav and selectedCompany from app.js at call time. */

const FEE_RATE = 0.0015;      // typical brokerage, varies by broker
const FEE_TAX = 0.15;         // sales tax charged on the brokerage
const TICK = 0.01;

const TIPS = {
  bid: ["Bid", "The highest price a buyer is offering right now. If you SELL with a market order, you usually get the bid."],
  ask: ["Ask (offer)", "The lowest price a seller will accept right now. If you BUY with a market order, you usually pay the ask."],
  spread: ["Spread", "The gap between the ask and the bid. A wide spread means fewer people are trading this share, so buying and then selling quickly costs you more."],
  bidVol: ["Bid volume", "How many shares buyers want at the best bid price."],
  askVol: ["Ask volume", "How many shares sellers are offering at the best ask price."],
  last: ["Last price", "The price of the most recent trade. It is history, not a promise: your own order may fill a little higher or lower."],
  change: ["Change", "How far the last price has moved from yesterday's close (LDCP), in rupees and percent."],
  ldcp: ["LDCP", "Last Day Closing Price: yesterday's closing price. Today's change and today's circuit breaker limits are worked out from it."],
  circuit: ["Circuit breaker", "PSX stops a share from trading above an upper limit or below a lower limit in one day (usually 10% or Rs 1 from LDCP, whichever is more). Orders priced outside this band are rejected."],
  dayRange: ["Day range", "The lowest and highest prices traded today."],
  week52: ["52-week range", "The lowest and highest prices over the past year. It shows how much this share can swing."],
  volume: ["Volume", "How many shares changed hands today. Higher volume usually means it is easier to buy or sell without moving the price."],
  ladder: ["Price ladder", "Where today's prices sit inside the circuit breaker band. The white tick is the last price. The amber tick is your order price."],
  buyingPower: ["Buying power", "The cash you can spend on new orders. In a real broker app, 'Ready' is cash you can use now and 'Future' adds money from sales that are still settling."],
  ready: ["Ready", "Cash you can spend right now. On this paper desk you start with Rs 100,000 of practice money."],
  holding: ["Holding", "How many shares of this company you own on the paper desk."],
  thisOrder: ["This order", "What the order on the ticket will cost (or bring in) including estimated broker fees."],
  side: ["Buy or sell", "Buy to own shares. Sell to turn shares you own back into cash. You cannot sell shares you do not own."],
  lb: ["LB Buy / LB Sell", "Some broker apps add 'LB' sides for leveraged or borrowed-share trading. The exact meaning depends on your broker and needs a special account. Beginners should skip them, so they are switched off here."],
  orderType: ["Order type", "Tells the market HOW to fill you. Limit and Market are the two you will use most. Pick one to see what it does."],
  limit: ["Limit order", "You set the most you will pay (buy) or the least you will accept (sell). It fills at that price or better, or waits until it can."],
  market: ["Market order", "Fills right away at the best price available. Fast, but you do not control the price, which matters when the spread is wide."],
  stop: ["Stop loss", "A safety order. You pick a trigger price. If the price falls to it, a sell order is sent to cap your loss. Brokers run these, so check how yours handles them."],
  fok: ["FOK (Fill or Kill)", "Fill the whole quantity right now at your price, or cancel the entire order. No partial fills and no waiting."],
  mit: ["MIT (Market if Touched)", "Waits until the price reaches your level, then becomes a market order. A buy MIT waits for a dip, a sell MIT waits for a rise."],
  qty: ["Quantity", "How many shares. Cost = quantity × price, plus fees."],
  price: ["Price", "For a limit order, your price. The red and green numbers above it are today's lower and upper circuit limits."],
  trigger: ["Trigger price", "The price that activates a stop loss or MIT order."],
  tick: ["Tick", "The smallest step a PSX price can move: Rs 0.01. Use + and − to move one tick."],
  pin: ["Trading PIN", "Real broker apps ask for a secret trading PIN before every order. Never share it with anyone, including 'support' callers. Practice orders here need no PIN."],
  fees: ["Estimated fees", "Brokers charge commission, often around 0.15% of the order value, plus sales tax on that commission and small CDC and NCCPL charges. Yours may differ."],
  mbo: ["MBO: market depth by order", "Lists each individual waiting order, one line per order, best price first."],
  mbp: ["MBP: market depth by price", "Groups waiting orders by price: total shares buyers want at each bid (blue) and sellers offer at each ask (pink). Broker apps show 5 or more levels."],
  aggBuyer: ["Aggregated buyers", "All waiting buy orders added up: total shares and their average price."],
  aggSeller: ["Aggregated sellers", "All waiting sell orders added up: total shares and their average price."],
  pending: ["Open orders", "Orders that have not filled yet. A limit order waits here until the price reaches it. Real orders expire at the end of the trading day."],
  avgCost: ["Average cost", "What you paid per share on average, fees included. Selling above it is a profit."],
  pnl: ["Unrealised profit or loss", "What you would gain or lose if you sold at the current bid. It only becomes real when you sell."],
  simulate: ["Practice market move", "Drag to pretend the price moves inside today's circuit band. Watch waiting orders fill and your profit or loss change. Nothing here is real."],
  hours: ["PSX trading hours", "Monday to Thursday 9:32 am to 3:30 pm. Friday 9:17 am to 12:00 pm and 2:32 pm to 4:30 pm (Pakistan time), after a short pre-open. Orders outside these hours wait for the next session."]
};

const ORDER_TYPES = {
  limit: { label: "Limit", tip: "limit", needsPrice: true },
  market: { label: "Market", tip: "market", needsPrice: false },
  stop: { label: "Stop Loss", tip: "stop", needsPrice: true, trigger: true },
  fok: { label: "FOK", tip: "fok", needsPrice: true },
  mit: { label: "MIT", tip: "mit", needsPrice: true, trigger: true }
};

const desk = {
  side: "buy",
  type: "limit",
  qty: 100,
  price: null,
  sim: null,          // simulated last price, or null for the real quote
  company: null,
  beginner: localStorage.getItem("khoj-beginner") !== "off",
  symbolLoaded: null
};

function tip(key, text = "?") {
  const t = TIPS[key];
  if (!t) return "";
  return `<button type="button" class="tip${text.length > 1 ? " wide" : ""}" data-tip="${key}" aria-label="What is ${escapeHtml(t[0])}?">${text}</button>`;
}
function explain(text) {
  return `<p class="explain">${text}</p>`;
}
function rs(v) { return v == null ? "—" : "Rs " + money(v); }
function roundTick(v) { return Math.round(v / TICK) * TICK; }

function parseRange(text) {
  const nums = String(text || "").replace(/,/g, "").match(/-?\d+(?:\.\d+)?/g);
  if (!nums || nums.length < 2) return null;
  return { lo: Number(nums[0]), hi: Number(nums[1]) };
}

function band(company) {
  const parsed = parseRange(company.quote.circuit);
  if (parsed) return parsed;
  const ref = company.quote.ldcp || company.price;
  const move = Math.max(ref * 0.1, 1);
  return { lo: roundTick(ref - move), hi: roundTick(ref + move) };
}

/* The quote the desk trades against: the real one, or the practice move. */
function quote() {
  const c = desk.company;
  const q = c.quote;
  if (desk.sim != null) {
    const last = desk.sim;
    return { last, bid: roundTick(last - TICK), ask: roundTick(last + TICK), bidVol: 5000, askVol: 5000, simulated: true, live: false };
  }
  const live = q.bid > 0 && q.ask > 0;
  return {
    last: c.price,
    bid: live ? q.bid : c.price,
    ask: live ? q.ask : c.price,
    bidVol: live ? q.bidVolume : null,
    askVol: live ? q.askVolume : null,
    simulated: false,
    live
  };
}

function fees(value) { return value * FEE_RATE * (1 + FEE_TAX); }

function position() {
  return state.book.positions[state.symbol] || { qty: 0, cost: 0 };
}

function saveBeginner() { localStorage.setItem("khoj-beginner", desk.beginner ? "on" : "off"); }

/* ---------- order maths ---------- */

function ticket() {
  const q = quote();
  const type = ORDER_TYPES[desk.type];
  const qty = Math.max(0, Math.floor(Number(desk.qty) || 0));
  const price = type.needsPrice ? Number(desk.price) : null;
  const est = desk.type === "market" ? (desk.side === "buy" ? q.ask : q.bid) : price;
  const value = est ? qty * est : 0;
  const fee = fees(value);
  const total = desk.side === "buy" ? value + fee : value - fee;
  return { q, type, qty, price, est, value, fee, total };
}

function validate(t) {
  const b = band(desk.company);
  const pos = position();
  if (!t.qty || t.qty < 1) return "Enter how many shares, a whole number of at least 1.";
  if (t.type.needsPrice) {
    if (!t.price || t.price <= 0) return `Enter a ${t.type.trigger ? "trigger" : ""} price.`;
    if (t.price < b.lo || t.price > b.hi) return `Rs ${money(t.price)} is outside today's circuit breaker (Rs ${money(b.lo)} to Rs ${money(b.hi)}). PSX would reject this order.`;
  }
  if (desk.side === "buy") {
    const worst = desk.type === "market" ? t.qty * b.hi : t.value;
    const need = worst + fees(worst);
    if (need > state.book.cash) {
      return desk.type === "market"
        ? `Not enough cash. For a market buy, PSX checks your cash against the upper circuit price (Rs ${money(b.hi)}), so you need ${rs(need)}.`
        : `Not enough cash: this order needs ${rs(need)} and you have ${rs(state.book.cash)}.`;
    }
  } else {
    const reserved = (state.book.orders || []).filter((o) => o.symbol === state.symbol && o.side === "sell").reduce((s, o) => s + o.qty, 0);
    if (t.qty > pos.qty - reserved) return `You can sell at most ${Math.max(0, pos.qty - reserved)} shares of ${state.symbol}${reserved ? ` (${reserved} are already in waiting sell orders)` : ""}.`;
  }
  return null;
}

/* Would an order fill at quote q? Returns the fill price or null. */
function matchPrice(order, q) {
  const buy = order.side === "buy";
  if (order.type === "market") return buy ? q.ask : q.bid;
  if (order.type === "limit" || order.type === "fok") {
    if (buy && order.price >= q.ask) return q.ask;
    if (!buy && order.price <= q.bid) return q.bid;
    return null;
  }
  if (order.type === "stop") {
    if (buy && q.last >= order.price) return q.ask;
    if (!buy && q.last <= order.price) return q.bid;
    return null;
  }
  if (order.type === "mit") {
    if (buy && q.last <= order.price) return q.ask;
    if (!buy && q.last >= order.price) return q.bid;
    return null;
  }
  return null;
}

function fill(order, price) {
  const value = order.qty * price;
  const fee = fees(value);
  const pos = state.book.positions[order.symbol] || { qty: 0, cost: 0 };
  if (order.side === "buy") {
    if (value + fee > state.book.cash) return { ok: false, why: "not enough cash when it triggered" };
    state.book.cash -= value + fee;
    pos.cost += value + fee;
    pos.qty += order.qty;
  } else {
    if (order.qty > pos.qty) return { ok: false, why: "you no longer hold enough shares" };
    const costOut = pos.qty ? pos.cost * (order.qty / pos.qty) : 0;
    state.book.cash += value - fee;
    pos.cost -= costOut;
    pos.qty -= order.qty;
    order.realised = value - fee - costOut;
  }
  state.book.positions[order.symbol] = pos;
  state.book.fills.push({
    time: new Date().toLocaleString(),
    symbol: order.symbol,
    side: order.side,
    type: order.type,
    qty: order.qty,
    price,
    fee,
    realised: order.realised ?? null,
    simulated: !!order.simulated
  });
  return { ok: true };
}

function checkWaiting() {
  const q = quote();
  const notes = [];
  const keep = [];
  for (const order of state.book.orders || []) {
    if (order.symbol !== state.symbol) { keep.push(order); continue; }
    const price = matchPrice(order, q);
    if (price == null) { keep.push(order); continue; }
    const res = fill({ ...order, simulated: q.simulated }, price);
    notes.push(res.ok
      ? `Your waiting ${ORDER_TYPES[order.type].label} ${order.side} of ${order.qty} ${order.symbol} filled at Rs ${money(price)}.`
      : `Your waiting ${order.side} of ${order.qty} ${order.symbol} was cancelled: ${res.why}.`);
  }
  state.book.orders = keep;
  if (notes.length) saveBook();
  return notes;
}

/* ---------- rendering ---------- */

async function loadDeskQuote(force) {
  if (!force && desk.company && desk.company.symbol === state.symbol) return desk.company;
  if (!force && state.reader?.company?.symbol === state.symbol) return (desk.company = state.reader.company);
  const res = await fetch(`/api/company/${encodeURIComponent(state.symbol)}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Could not load the PSX quote");
  desk.company = data;
  return data;
}

async function trade() {
  setNav("trade");
  state.book.orders = state.book.orders || [];
  if (!desk.company || desk.company.symbol !== state.symbol) {
    app.innerHTML = `<section class="card loading">Loading the ${escapeHtml(state.symbol)} quote from PSX…</section>`;
  }
  try {
    const requested = state.symbol;
    await loadDeskQuote(false);
    if (requested !== state.symbol) return;
    if (desk.symbolLoaded !== state.symbol) {
      desk.symbolLoaded = state.symbol;
      desk.sim = null;
      desk.price = roundTick(desk.company.price);
    }
    renderDesk(checkWaiting());
    if (!localStorage.getItem("khoj-tour-seen")) setTimeout(() => startTour(), 400);
  } catch (err) {
    app.innerHTML = `<section class="card error">${escapeHtml(err.message)}</section>`;
  }
}

function renderDesk(notes = []) {
  const c = desk.company;
  const q = quote();
  const b = band(c);
  const pos = position();
  const t = ticket();
  const type = ORDER_TYPES[desk.type];
  const day = parseRange(c.quote.dayRange) || { lo: c.quote.low, hi: c.quote.high };
  const chg = c.change;
  const chgPct = c.changePercent;
  const pnl = pos.qty ? pos.qty * q.bid - pos.cost : null;
  const orders = (state.book.orders || []);
  const pct = (v) => Math.min(100, Math.max(0, ((v - b.lo) / (b.hi - b.lo)) * 100));
  const spread = q.ask - q.bid;

  app.innerHTML = `
  <section class="desk ${desk.beginner ? "beginner" : ""}">
    <div class="desk-top">
      <div>
        <div class="desk-kicker">Paper desk · practice money, real PSX quote</div>
        <h1 class="desk-sym">REG ${escapeHtml(c.symbol)} <small>${escapeHtml(c.name || "")}</small></h1>
        <div class="desk-meta">${escapeHtml(c.sector || "")} · quote as of ${escapeHtml(c.asOf || "")}${c.live === false ? " · cached snapshot" : ""}</div>
      </div>
      <div class="desk-tools">
        <label class="switch"><input type="checkbox" id="beginner" ${desk.beginner ? "checked" : ""}/><span></span> Beginner explanations</label>
        <button class="dbtn ghost" id="tour-btn" type="button">Show me around</button>
        <button class="dbtn ghost" id="refresh-btn" type="button">Refresh quote</button>
      </div>
    </div>
    ${desk.beginner ? `<div class="desk-intro">New to PSX? This screen copies the layout of the trading apps Pakistani brokers use. Tap any <span class="tip demo">?</span> to learn what a box means, or press <strong>Show me around</strong> for a guided tour. Every order here is practice: no real money moves.</div>` : ""}
    ${notes.map((n) => `<div class="desk-note ok">${escapeHtml(n)}</div>`).join("")}

    <div class="desk-quote" data-tour="quote">
      <div class="bidask">
        <div class="bid"><span class="lbl">Bid ${tip("bid")}</span><strong>${money(q.bid)}</strong><span class="vol">${q.bidVol == null ? "—" : whole(q.bidVol)} ${tip("bidVol")}</span></div>
        <div class="mid">
          <span class="lbl">Last ${tip("last")}</span>
          <strong>${money(q.last)}</strong>
          <span>${q.simulated ? `<em class="simtag">practice move</em>` : `${chg == null ? "" : `<span class="${chg >= 0 ? "pos" : "neg"}">${chg > 0 ? "+" : ""}${money(chg)}</span>`} ${chgPct == null ? "" : signed(chgPct)} ${tip("change")}`}</span>
        </div>
        <div class="ask"><span class="lbl">Ask ${tip("ask")}</span><strong>${money(q.ask)}</strong><span class="vol">${q.askVol == null ? "—" : whole(q.askVol)} ${tip("askVol")}</span></div>
      </div>
      ${!q.live && !q.simulated ? explain(`PSX shows no live bid or ask right now (the market is probably closed ${tip("hours")}), so practice orders use the last price, Rs ${money(c.price)}, for both.`) : ""}
      ${q.live && !q.simulated ? explain(`Spread ${tip("spread")}: Rs ${money(spread)}. Buying now costs about Rs ${money(q.ask)} a share, selling gets about Rs ${money(q.bid)}.`) : ""}

      <div class="ladder" data-tour="ladder">
        <div class="ladder-head"><span>Today's price ladder ${tip("ladder")}</span><span class="muted">Circuit ${tip("circuit")} Rs ${money(b.lo)} – Rs ${money(b.hi)}</span></div>
        <div class="ladder-bar">
          ${day.lo != null && day.hi != null ? `<i class="range" style="left:${pct(day.lo)}%;width:${Math.max(1, pct(day.hi) - pct(day.lo))}%"></i>` : ""}
          ${c.quote.ldcp ? `<b class="mark ldcp" style="left:${pct(c.quote.ldcp)}%" title="LDCP"></b>` : ""}
          <b class="mark last" style="left:${pct(q.last)}%" title="Last"></b>
          ${type.needsPrice && t.price ? `<b class="mark mine" style="left:${pct(t.price)}%" title="Your price"></b>` : ""}
        </div>
        <div class="ladder-foot"><span class="neg">${money(b.lo)}</span><span>Day ${tip("dayRange")} ${escapeHtml(c.quote.dayRange || "—")} · LDCP ${tip("ldcp")} ${money(c.quote.ldcp)} · Vol ${tip("volume")} ${whole(c.quote.volume)}</span><span class="pos">${money(b.hi)}</span></div>
        <div class="legend"><span><i class="k-range"></i>today's range</span><span><i class="k-last"></i>last</span><span><i class="k-ldcp"></i>LDCP</span>${type.needsPrice ? `<span><i class="k-mine"></i>your price</span>` : ""}</div>
      </div>
    </div>

    <div class="desk-bp" data-tour="bp">
      <div class="bp-icon">₨</div>
      <div class="bp-rows">
        <div class="bp-title">Buying power ${tip("buyingPower")}</div>
        <div><span>Ready ${tip("ready")}</span><strong class="pos">${money(state.book.cash)}</strong></div>
        <div><span>Holding ${tip("holding")}</span><strong>${whole(pos.qty)} sh</strong></div>
        <div><span>This order ${tip("thisOrder")}</span><strong id="this-order">${t.est ? money(t.total) : "0.00"}</strong></div>
      </div>
      <div class="bp-sides">
        <button type="button" class="side-btn buy ${desk.side === "buy" ? "on" : ""}" data-side="buy">Buy</button>
        <button type="button" class="side-btn sell ${desk.side === "sell" ? "on" : ""}" data-side="sell">Sell</button>
      </div>
    </div>

    <div class="desk-main">
      <form class="ticket ${desk.side}" id="ticket" data-tour="ticket" autocomplete="off">
        <div class="field">
          <label>Symbol</label>
          <div class="fake-select">${escapeHtml(c.symbol)}<small>change it in the bar above</small></div>
        </div>
        <div class="field">
          <label for="t-side">Side ${tip("side")} ${tip("lb", "LB?")}</label>
          <select id="t-side">
            <option value="buy" ${desk.side === "buy" ? "selected" : ""}>Buy</option>
            <option disabled>LB Buy (not for beginners)</option>
            <option value="sell" ${desk.side === "sell" ? "selected" : ""}>Sell</option>
            <option disabled>LB Sell (not for beginners)</option>
          </select>
        </div>
        <div class="field" data-tour="type">
          <label>Order type ${tip("orderType")}</label>
          <div class="types">
            ${Object.entries(ORDER_TYPES).map(([k, o]) => `<button type="button" class="type ${desk.type === k ? "on" : ""}" data-type="${k}">${o.label}</button>`).join("")}
          </div>
          <div class="type-help"><strong>${type.label} ${tip(type.tip)}</strong> ${typeSentence(t)}</div>
        </div>
        <div class="field">
          <label for="t-qty">Quantity ${tip("qty")}</label>
          <div class="stepper">
            <button type="button" data-step="qty" data-dir="-1" aria-label="Fewer shares">−</button>
            <input id="t-qty" type="number" min="1" step="1" inputmode="numeric" value="${escapeHtml(desk.qty)}" />
            <button type="button" data-step="qty" data-dir="1" aria-label="More shares">+</button>
          </div>
          <div class="chips">${[10, 50, 100, 500, 1000].map((n) => `<button type="button" class="chip" data-qty="${n}">${n}</button>`).join("")}<button type="button" class="chip" data-qty="max">Max</button></div>
        </div>
        ${type.needsPrice ? `
        <div class="field">
          <label for="t-price">${type.trigger ? `Trigger price ${tip("trigger")}` : `Price ${tip("price")}`} ${tip("tick")}</label>
          <div class="limits"><span class="neg" title="Lower circuit">${money(b.lo)}</span><span class="pos" title="Upper circuit">${money(b.hi)}</span></div>
          <div class="stepper">
            <button type="button" data-step="price" data-dir="-1" aria-label="Lower price by one tick">−</button>
            <input id="t-price" type="number" step="0.01" inputmode="decimal" value="${t.price ? t.price.toFixed(2) : ""}" />
            <button type="button" data-step="price" data-dir="1" aria-label="Raise price by one tick">+</button>
          </div>
          <div class="chips"><button type="button" class="chip" data-price="bid">Bid ${money(q.bid)}</button><button type="button" class="chip" data-price="last">Last ${money(q.last)}</button><button type="button" class="chip" data-price="ask">Ask ${money(q.ask)}</button></div>
        </div>` : ""}
        <div class="field">
          <label>PIN ${tip("pin")}</label>
          <div class="fake-select pin">Not needed for practice</div>
        </div>
        <div class="summary" id="summary">${summaryText(t)}</div>
        <p class="desk-error" id="t-error" role="alert"></p>
        <button class="go ${desk.side}" type="submit">Review ${desk.side === "buy" ? "Buy" : "Sell"} order</button>
      </form>

      <div class="depth" data-tour="depth">
        <div class="depth-h">MBO – Market depth by order ${tip("mbo")}</div>
        ${depthTable(q, "order")}
        <div class="depth-h">MBP – Market depth by price ${tip("mbp")}</div>
        ${depthTable(q, "price")}
        ${explain(`The public PSX page only shares the best bid and ask, so Khoj shows one level. A broker app fills all the rows. Blue rows are buyers, pink rows are sellers. If the pink side is much bigger, more people want to sell than buy.`)}
        <div class="agg">
          <div><div class="agg-h buyer">Aggregated buyer ${tip("aggBuyer")}</div><div><span>Volume</span><strong>${q.bidVol == null ? "—" : whole(q.bidVol)}</strong></div><div><span>Avg price</span><strong>${money(q.bid)}</strong></div></div>
          <div><div class="agg-h seller">Aggregated seller ${tip("aggSeller")}</div><div><span>Volume</span><strong>${q.askVol == null ? "—" : whole(q.askVol)}</strong></div><div><span>Avg price</span><strong>${money(q.ask)}</strong></div></div>
        </div>
      </div>
    </div>

    <div class="desk-sim" data-tour="sim">
      <div class="sim-h"><strong>Practice a market move ${tip("simulate")}</strong>${q.simulated ? `<button type="button" class="dbtn ghost" id="sim-reset">Back to real quote</button>` : ""}</div>
      <input type="range" id="sim" min="${b.lo}" max="${b.hi}" step="0.01" value="${q.last}" aria-label="Practice price" />
      <div class="sim-foot"><span class="neg">${money(b.lo)} lower circuit</span><span>Practice price <strong id="sim-val">Rs ${money(q.last)}</strong></span><span class="pos">upper circuit ${money(b.hi)}</span></div>
      ${explain("Place a limit buy below the price or a stop loss under it, then drag this slider. Waiting orders fill when the price reaches them, just like on a real exchange.")}
    </div>
  </section>

  <section class="desk-lower">
    <div class="dcard" data-tour="portfolio">
      <h2>My paper portfolio</h2>
      <div class="pstats">
        <div><span>Cash ${tip("ready")}</span><strong>${rs(state.book.cash)}</strong></div>
        <div><span>${escapeHtml(state.symbol)} shares</span><strong>${whole(pos.qty)}</strong></div>
        <div><span>Average cost ${tip("avgCost")}</span><strong>${pos.qty ? rs(pos.cost / pos.qty) : "—"}</strong></div>
        <div><span>Profit / loss ${tip("pnl")}</span><strong class="${pnl > 0 ? "pos" : pnl < 0 ? "neg" : ""}">${pnl == null ? "—" : (pnl > 0 ? "+" : "") + rs(pnl)}</strong></div>
      </div>
      ${holdingsTable()}
      <button type="button" class="dbtn ghost small" id="reset-book">Reset paper account to Rs 100,000</button>
    </div>
    <div class="dcard">
      <h2>Open orders ${tip("pending")}</h2>
      <table class="dtable">
        <thead><tr><th>Symbol</th><th>Side</th><th>Type</th><th class="num">Qty</th><th class="num">Price</th><th></th></tr></thead>
        <tbody>${orders.length ? orders.map((o, i) => `<tr><td>${escapeHtml(o.symbol)}</td><td class="${o.side === "buy" ? "buytxt" : "selltxt"}">${o.side}</td><td>${ORDER_TYPES[o.type].label}</td><td class="num">${whole(o.qty)}</td><td class="num">${money(o.price)}</td><td><button type="button" class="dbtn ghost small" data-cancel="${i}">Cancel</button></td></tr>`).join("") : `<tr><td colspan="6" class="muted">No waiting orders.</td></tr>`}</tbody>
      </table>
      <h2 class="mt">Trade history</h2>
      <table class="dtable">
        <thead><tr><th>Time</th><th>Symbol</th><th>Side</th><th class="num">Qty</th><th class="num">Price</th><th class="num">Fees</th></tr></thead>
        <tbody>${state.book.fills.slice().reverse().slice(0, 25).map((f) => `<tr><td>${escapeHtml(f.time)}${f.simulated ? ` <em class="simtag">practice move</em>` : ""}</td><td>${escapeHtml(f.symbol)}</td><td class="${f.side === "buy" ? "buytxt" : "selltxt"}">${escapeHtml(f.side)}</td><td class="num">${whole(f.qty)}</td><td class="num">${money(f.price)}</td><td class="num">${f.fee == null ? "—" : money(f.fee)}</td></tr>`).join("") || `<tr><td colspan="6" class="muted">No trades yet. Place your first practice order above.</td></tr>`}</tbody>
      </table>
    </div>
  </section>
  <div id="tip-pop" class="tip-pop" role="tooltip" hidden></div>
  <div id="confirm" class="modal" hidden></div>
  <div id="tour" class="tour" hidden></div>
  `;
  bindDesk();
}

function depthTable(q, kind) {
  const rows = [0, 1, 2, 3, 4].map((i) => {
    if (i === 0 && (q.live || q.simulated)) {
      return kind === "order"
        ? `<tr><td class="b">1</td><td class="b num">${whole(q.bidVol)}</td><td class="b num">${money(q.bid)}</td><td class="s num">${money(q.ask)}</td><td class="s num">${whole(q.askVol)}</td><td class="s">1</td></tr>`
        : `<tr><td class="b">—</td><td class="b num">${whole(q.bidVol)}</td><td class="b num">${money(q.bid)}</td><td class="s num">${money(q.ask)}</td><td class="s num">${whole(q.askVol)}</td><td class="s">—</td></tr>`;
    }
    return `<tr><td class="b">--</td><td class="b num">--</td><td class="b num">--</td><td class="s num">--</td><td class="s num">--</td><td class="s">--</td></tr>`;
  }).join("");
  const head = kind === "order"
    ? `<tr><th class="b">#</th><th class="b num">Bid vol</th><th class="b num">Bid</th><th class="s num">Ask</th><th class="s num">Ask vol</th><th class="s">#</th></tr>`
    : `<tr><th class="b">Orders</th><th class="b num">Bid vol</th><th class="b num">Bid</th><th class="s num">Ask</th><th class="s num">Ask vol</th><th class="s">Orders</th></tr>`;
  return `<table class="depth-t"><thead>${head}</thead><tbody>${rows}</tbody></table>`;
}

function holdingsTable() {
  const rows = Object.entries(state.book.positions).filter(([, p]) => p.qty > 0);
  if (!rows.length) return `<p class="muted">You hold no paper shares yet.</p>`;
  return `<table class="dtable"><thead><tr><th>Symbol</th><th class="num">Shares</th><th class="num">Avg cost</th><th class="num">Invested</th></tr></thead><tbody>${rows.map(([s, p]) => `<tr><td>${escapeHtml(s)}</td><td class="num">${whole(p.qty)}</td><td class="num">${money(p.cost / p.qty)}</td><td class="num">${money(p.cost)}</td></tr>`).join("")}</tbody></table>`;
}

function typeSentence(t) {
  const sym = escapeHtml(state.symbol);
  const buy = desk.side === "buy";
  const p = t.price ? `Rs ${money(t.price)}` : "your price";
  switch (desk.type) {
    case "limit": return buy
      ? `Buy only at ${p} or cheaper. If no one sells that low, your order waits in the queue.`
      : `Sell only at ${p} or higher. If no buyer pays that much, your order waits.`;
    case "market": return buy
      ? `Buy now at whatever sellers ask (about Rs ${money(t.q.ask)}). Fast, but the price is not guaranteed.`
      : `Sell now at whatever buyers bid (about Rs ${money(t.q.bid)}). Fast, but the price is not guaranteed.`;
    case "stop": return buy
      ? `If ${sym} rises to ${p}, a buy is sent at market. Used to catch a breakout or cover a short.`
      : `If ${sym} falls to ${p}, your shares are sold at market to cap the loss.`;
    case "fok": return `All ${whole(t.qty)} shares at ${p} or better right now, or the whole order is cancelled.`;
    case "mit": return buy
      ? `Waits for ${sym} to dip to ${p}, then buys at market.`
      : `Waits for ${sym} to rise to ${p}, then sells at market.`;
  }
  return "";
}

function summaryText(t) {
  if (!t.qty || !t.est) return "Fill in quantity and price to see what this order costs.";
  const buy = desk.side === "buy";
  const verb = buy ? "buy" : "sell";
  const left = buy ? state.book.cash - t.total : state.book.cash + t.total;
  const approx = desk.type === "market" || ORDER_TYPES[desk.type].trigger ? "about " : "";
  return `You are about to <strong>${verb} ${whole(t.qty)} ${escapeHtml(state.symbol)}</strong> at ${approx}Rs ${money(t.est)}.
    <div class="sum-grid">
      <span>Shares × price</span><b>${rs(t.value)}</b>
      <span>Estimated fees ${tip("fees")}</span><b>${rs(t.fee)}</b>
      <span>${buy ? "Total you pay" : "You receive"}</span><b class="${buy ? "" : "pos"}">${rs(t.total)}</b>
      <span>Cash after</span><b>${rs(left)}</b>
    </div>`;
}

function refreshTicket() {
  const t = ticket();
  const s = document.getElementById("summary");
  if (s) s.innerHTML = summaryText(t);
  const th = document.getElementById("this-order");
  if (th) th.textContent = t.est ? money(t.total) : "0.00";
  const help = document.querySelector(".type-help");
  if (help) help.innerHTML = `<strong>${ORDER_TYPES[desk.type].label} ${tip(ORDER_TYPES[desk.type].tip)}</strong> ${typeSentence(t)}`;
  const mine = document.querySelector(".mark.mine");
  if (mine && t.price) {
    const b = band(desk.company);
    mine.style.left = Math.min(100, Math.max(0, ((t.price - b.lo) / (b.hi - b.lo)) * 100)) + "%";
  }
  const err = document.getElementById("t-error");
  if (err) err.textContent = "";
}

function bindDesk() {
  document.getElementById("beginner").onchange = (e) => { desk.beginner = e.target.checked; saveBeginner(); renderDesk(); };
  document.getElementById("tour-btn").onclick = () => startTour();
  document.getElementById("refresh-btn").onclick = async (e) => {
    e.target.textContent = "Refreshing…";
    try { await loadDeskQuote(true); desk.sim = null; renderDesk(checkWaiting()); }
    catch (err) { e.target.textContent = "Refresh failed"; }
  };
  document.querySelectorAll("[data-side]").forEach((btn) => {
    btn.onclick = () => { desk.side = btn.dataset.side; renderDesk(); };
  });
  document.getElementById("t-side").onchange = (e) => { desk.side = e.target.value; renderDesk(); };
  document.querySelectorAll("[data-type]").forEach((btn) => {
    btn.onclick = () => {
      desk.type = btn.dataset.type;
      const q = quote();
      if (ORDER_TYPES[desk.type].needsPrice && !desk.price) desk.price = q.last;
      if (desk.type === "stop") desk.price = roundTick(q.last * (desk.side === "buy" ? 1.03 : 0.95));
      if (desk.type === "mit") desk.price = roundTick(q.last * (desk.side === "buy" ? 0.97 : 1.03));
      renderDesk();
    };
  });
  const qty = document.getElementById("t-qty");
  qty.oninput = () => { desk.qty = qty.value; refreshTicket(); };
  const price = document.getElementById("t-price");
  if (price) price.oninput = () => { desk.price = Number(price.value); refreshTicket(); };
  document.querySelectorAll("[data-step]").forEach((btn) => {
    btn.onclick = () => {
      const dir = Number(btn.dataset.dir);
      if (btn.dataset.step === "qty") {
        desk.qty = Math.max(1, Math.floor(Number(desk.qty) || 0) + dir * (Number(desk.qty) >= 100 ? 10 : 1));
        qty.value = desk.qty;
      } else {
        desk.price = Math.max(TICK, roundTick((Number(desk.price) || quote().last) + dir * TICK));
        price.value = desk.price.toFixed(2);
      }
      refreshTicket();
    };
  });
  document.querySelectorAll("[data-qty]").forEach((btn) => {
    btn.onclick = () => {
      if (btn.dataset.qty === "max") {
        const t = ticket();
        const per = (t.est || quote().last) * (1 + FEE_RATE * (1 + FEE_TAX));
        desk.qty = desk.side === "buy" ? Math.max(1, Math.floor(state.book.cash / per)) : Math.max(1, position().qty);
      } else desk.qty = Number(btn.dataset.qty);
      qty.value = desk.qty;
      refreshTicket();
    };
  });
  document.querySelectorAll("[data-price]").forEach((btn) => {
    btn.onclick = () => {
      const q = quote();
      desk.price = q[btn.dataset.price];
      price.value = Number(desk.price).toFixed(2);
      refreshTicket();
    };
  });
  document.getElementById("ticket").onsubmit = (e) => {
    e.preventDefault();
    const t = ticket();
    const problem = validate(t);
    if (problem) { document.getElementById("t-error").textContent = problem; return; }
    confirmOrder(t);
  };
  const sim = document.getElementById("sim");
  sim.oninput = () => { document.getElementById("sim-val").textContent = "Rs " + money(Number(sim.value)); };
  sim.onchange = () => { desk.sim = roundTick(Number(sim.value)); renderDesk(checkWaiting()); };
  const simReset = document.getElementById("sim-reset");
  if (simReset) simReset.onclick = () => { desk.sim = null; renderDesk(checkWaiting()); };
  document.querySelectorAll("[data-cancel]").forEach((btn) => {
    btn.onclick = () => { state.book.orders.splice(Number(btn.dataset.cancel), 1); saveBook(); renderDesk(); };
  });
  document.getElementById("reset-book").onclick = (e) => {
    if (e.target.dataset.armed) {
      state.book = { cash: 100000, positions: {}, fills: [], orders: [] };
      saveBook();
      renderDesk([`Paper account reset to Rs 100,000.`]);
    } else {
      e.target.dataset.armed = "1";
      e.target.textContent = "Click again to wipe all paper trades";
    }
  };
  bindTips();
}

/* ---------- confirmation ---------- */

function confirmOrder(t) {
  const box = document.getElementById("confirm");
  const buy = desk.side === "buy";
  const q = t.q;
  const order = { symbol: state.symbol, side: desk.side, type: desk.type, qty: t.qty, price: t.type.needsPrice ? t.price : null };
  const now = matchPrice({ ...order, price: order.price ?? 0 }, q);
  let outcome;
  if (desk.type === "market") outcome = `It should fill straight away at about Rs ${money(now)}.`;
  else if (desk.type === "fok") {
    const vol = buy ? q.askVol : q.bidVol;
    outcome = now == null ? `The best ${buy ? "ask" : "bid"} is Rs ${money(buy ? q.ask : q.bid)}, so this FOK cannot fill now and will be cancelled.`
      : vol != null && vol < t.qty ? `Only ${whole(vol)} shares are on offer at the best price, so this FOK would be cancelled.`
      : `It can fill in full right now at Rs ${money(now)}.`;
  } else if (now != null) outcome = `The price already allows it, so it should fill straight away at Rs ${money(now)}.`;
  else outcome = `It will wait in Open orders until ${state.symbol} ${desk.type === "limit" ? (buy ? `drops to Rs ${money(t.price)}` : `rises to Rs ${money(t.price)}`) : `reaches Rs ${money(t.price)}`}. Try the practice slider to see it happen.`;

  box.innerHTML = `
    <div class="modal-card ${desk.side}" role="dialog" aria-modal="true" aria-labelledby="cf-h">
      <h3 id="cf-h">Confirm practice ${buy ? "buy" : "sell"}</h3>
      <dl>
        <dt>Company</dt><dd>${escapeHtml(state.symbol)}</dd>
        <dt>Side</dt><dd class="${buy ? "buytxt" : "selltxt"}">${buy ? "Buy" : "Sell"}</dd>
        <dt>Order type</dt><dd>${t.type.label}</dd>
        <dt>Quantity</dt><dd>${whole(t.qty)} shares</dd>
        ${t.type.needsPrice ? `<dt>${t.type.trigger ? "Trigger" : "Price"}</dt><dd>Rs ${money(t.price)}</dd>` : ""}
        <dt>Estimated ${buy ? "cost" : "proceeds"}</dt><dd>${rs(t.total)} incl. ${rs(t.fee)} fees</dd>
      </dl>
      <p class="outcome">${outcome}</p>
      ${desk.beginner ? `<p class="explain">In a real app this is the moment to double-check the symbol, side and quantity. A wrong tap on a real order cannot be undone once it fills.</p>` : ""}
      <div class="modal-actions">
        <button type="button" class="dbtn ghost" id="cf-no">Edit order</button>
        <button type="button" class="go ${desk.side}" id="cf-yes">Place practice ${buy ? "buy" : "sell"}</button>
      </div>
    </div>`;
  box.hidden = false;
  const close = () => { box.hidden = true; document.removeEventListener("keydown", onKey); };
  const onKey = (e) => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", onKey);
  box.onclick = (e) => { if (e.target === box) close(); };
  document.getElementById("cf-no").onclick = close;
  document.getElementById("cf-yes").onclick = () => {
    close();
    const notes = [];
    if (now != null) {
      const vol = buy ? q.askVol : q.bidVol;
      if (desk.type === "fok" && vol != null && vol < t.qty) notes.push(`FOK cancelled: not enough shares at your price.`);
      else {
        const res = fill({ ...order, simulated: q.simulated }, now);
        notes.push(res.ok ? `Done. ${buy ? "Bought" : "Sold"} ${whole(t.qty)} ${state.symbol} at Rs ${money(now)}.` : `Order failed: ${res.why}.`);
      }
    } else if (desk.type === "fok") {
      notes.push(`FOK cancelled: no one is ${buy ? "selling" : "buying"} at Rs ${money(t.price)} right now.`);
    } else {
      state.book.orders.push(order);
      notes.push(`Order placed. It is waiting in Open orders below.`);
    }
    saveBook();
    renderDesk(notes);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  document.getElementById("cf-yes").focus();
}

/* ---------- tooltips ---------- */

let tipFor = null;
function bindTips() {
  const pop = document.getElementById("tip-pop");
  const show = (btn) => {
    const t = TIPS[btn.dataset.tip];
    if (!t) return;
    tipFor = btn;
    pop.innerHTML = `<strong>${escapeHtml(t[0])}</strong><span>${escapeHtml(t[1])}</span>`;
    pop.hidden = false;
    const r = btn.getBoundingClientRect();
    const w = Math.min(300, window.innerWidth - 24);
    pop.style.width = w + "px";
    let left = r.left + r.width / 2 - w / 2 + window.scrollX;
    left = Math.max(12 + window.scrollX, Math.min(left, window.scrollX + window.innerWidth - w - 12));
    const below = r.bottom + 8 + pop.offsetHeight < window.innerHeight;
    pop.style.left = left + "px";
    pop.style.top = (below ? r.bottom + 8 : r.top - pop.offsetHeight - 8) + window.scrollY + "px";
  };
  const hide = () => { pop.hidden = true; tipFor = null; };
  app.onmouseover = (e) => { const b = e.target.closest(".tip[data-tip]"); if (b) show(b); };
  app.onmouseout = (e) => { const b = e.target.closest(".tip[data-tip]"); if (b && b === tipFor && !b.matches(":focus")) hide(); };
  app.onfocusin = (e) => { const b = e.target.closest(".tip[data-tip]"); if (b) show(b); };
  app.onfocusout = (e) => { if (e.target.closest(".tip[data-tip]")) hide(); };
  app.onclick = (e) => {
    const b = e.target.closest(".tip[data-tip]");
    if (b) { e.preventDefault(); e.stopPropagation(); if (tipFor === b && !pop.hidden) hide(); else show(b); return; }
    if (!e.target.closest(".tip-pop")) hide();
  };
  window.onkeydown = (e) => { if (e.key === "Escape") hide(); };
}

/* ---------- guided tour ---------- */

const TOUR = [
  ["quote", "1. The live quote", "Bid is what buyers offer, Ask is what sellers want, and Last is the most recent trade. In broker apps the bid is blue and the ask is pink."],
  ["ladder", "2. Today's limits", "A share cannot trade outside its circuit breaker band in one day. The bar shows where today's price sits inside it."],
  ["bp", "3. Buying power", "How much practice cash you have, how many shares you hold, and what the order on the ticket will cost. Pick Buy or Sell here."],
  ["ticket", "4. The order ticket", "Choose the side, order type, quantity and price, just like in a broker app. The box at the bottom says in plain words what will happen."],
  ["type", "5. Order types", "Start with Limit: you control the price. Market fills fast at any price. Stop Loss protects you from a big fall. Tap each one to read what it does."],
  ["depth", "6. Market depth", "Shows who is waiting to buy (blue) and sell (pink) at each price. Lots of sellers stacked up can mean the price may slip."],
  ["sim", "7. Practise a price move", "Drag this to pretend the price moves and see your waiting orders fill. It is the safest way to learn how limit and stop orders behave."],
  ["portfolio", "8. Your portfolio", "Your practice shares, average cost and profit or loss. Fees are included, so you see the real cost of trading often."]
];

function startTour(i = 0) {
  localStorage.setItem("khoj-tour-seen", "1");
  const box = document.getElementById("tour");
  if (!box) return;
  document.querySelectorAll(".tour-focus").forEach((el) => el.classList.remove("tour-focus"));
  if (i < 0 || i >= TOUR.length) { box.hidden = true; return; }
  const [key, title, text] = TOUR[i];
  const el = document.querySelector(`[data-tour="${key}"]`);
  if (!el) return startTour(i + 1);
  el.classList.add("tour-focus");
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  box.innerHTML = `<div class="tour-card" role="dialog" aria-label="Guided tour"><div class="tour-count">${i + 1} of ${TOUR.length}</div><h3>${escapeHtml(title)}</h3><p>${escapeHtml(text)}</p>
    <div class="modal-actions"><button type="button" class="dbtn ghost" id="tour-skip">Close tour</button>${i ? `<button type="button" class="dbtn ghost" id="tour-back">Back</button>` : ""}<button type="button" class="go buy" id="tour-next">${i === TOUR.length - 1 ? "Finish" : "Next"}</button></div></div>`;
  box.hidden = false;
  document.getElementById("tour-skip").onclick = () => startTour(-1);
  document.getElementById("tour-next").onclick = () => startTour(i + 1);
  const back = document.getElementById("tour-back");
  if (back) back.onclick = () => startTour(i - 1);
}
