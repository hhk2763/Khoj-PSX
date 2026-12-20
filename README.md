<div align="center">

# Khoj PSX

**Read any Pakistan Stock Exchange company in 30 seconds, then take your first trade with confidence.**

An AI statement reader, a guided first-investor journey, and a broker-style practice desk, built on public PSX data.<br/>Built for the <em>PSX Retail Empowerment &amp; AI Statement Reader</em> hackathon brief.

[**Live demo → khoj-psx.vercel.app**](https://khoj-psx.vercel.app)

![Node 18+](https://img.shields.io/badge/node-18%2B-2f6f4f)
![Express](https://img.shields.io/badge/server-Express-1f2937)
![No build step](https://img.shields.io/badge/frontend-vanilla%20JS-f2b630)
![Deploy: Vercel](https://img.shields.io/badge/deploy-Vercel%20Hobby-000000)

![Khoj PSX home page](docs/screenshots/home.jpg)

</div>

## Why Khoj PSX

Most Pakistanis have never bought a share. The obstacles are real: company filings are long PDFs, broker apps are dense screens full of jargon, and it is not obvious how to open an account at all. Khoj PSX ("khoj" means search or discovery in Urdu) removes those three obstacles in one place:

| The obstacle | What Khoj PSX does |
| --- | --- |
| "I can't read a financial statement." | The **AI Statement reader** turns any company's PSX page and latest filing into a plain-language brief with citations. |
| "I don't know how to start." | The **Journey** walks a new investor from opening an account online to placing a first real order. |
| "Broker apps scare me." | The **Paper desk** copies the layout of Pakistani broker apps and explains every box, with virtual cash. |

## Features

### 1. AI Statement reader (main feature)

![Statement reader for PIBTL](docs/screenshots/statement-reader.jpg)

Pick any listed company from the search bar and Khoj PSX reads its public [PSX Data Portal](https://dps.psx.com.pk) page for you.

- **30-second summary.** A short brief of what the latest numbers say, written by a language model from parsed facts only.
- **Health score.** One 0 to 100 reading aid built from profit, margins, sales trend, cash flow, leverage and P/E.
- **Red-flag alerts.** Shrinking margins, rising debt, negative operating cash flow, skipped payouts and steep price falls, each with a citation.
- **Peer comparison.** P/E, net margin, EPS and year-to-date change against companies in the same sector.
- **Ask the report.** Plain-English questions answered from the company's own figures, with sources linked.
- **Grounded, not guessed.** The model only sees the parsed quote, financials, peer table and filing extract, never the open web.
- **Bring your own key.** If the site's own LLM key is missing or rate-limited, a visitor can paste a free Groq, Gemini, OpenRouter or OpenAI key. It stays in their browser and is sent only with their own requests.

### 2. Journey: from zero to your first real trade

![Journey, step 1: open your account](docs/screenshots/journey.jpg)

A four-step path with progress saved in the browser.

1. **Open account.** Online through **StocksPK**, SECP's official account-opening app, with a side-by-side comparison of **Sahulat** and normal accounts, a document checklist, and broker-safety tips. Overseas Pakistanis get the **Roshan Digital Account** route, and people not ready for shares are pointed to SBP's **InvestPak**. Every rule links to its SECP, PSX or SBP source.
2. **Learn.** Four short notes on dividends, ETFs, LDCP and circuit breakers, and P/E, using the selected company as the example.
3. **Practise.** Hands off to the Paper desk.
4. **First order.** A pre-trade checklist to run before placing a real order in a broker's app.

### 3. Paper desk: a broker-style practice screen

![Paper desk](docs/screenshots/paper-desk.jpg)

A dark trading screen modelled on Pakistani broker apps, priced from the real PSX quote.

- Bid in blue, ask in pink, last price, LDCP, day range and circuit limits on a price ladder.
- **Limit, Market, Stop Loss, FOK and MIT** orders, each explained in one line as you choose it.
- **MBO and MBP** market-depth panels, buying power, estimated fees and an order review step.
- A "practice a market move" slider that fills waiting orders the way a real exchange would.
- **Beginner explanations** on every field, plus a **"Show me around"** guided tour on first visit.
- Paper portfolio, open orders and trade history, starting from Rs 100,000 of virtual cash.

## How it works

```mermaid
flowchart LR
    U[Investor in the browser] --> A[Khoj PSX API<br/>Express]
    A --> P[PSX Data Portal<br/>company pages + filing PDFs]
    P --> X[Parser<br/>quote, financials, ratios, peers]
    X --> F[Fact pack + rule-based<br/>health score and red flags]
    F --> L[LLM<br/>Groq / Gemini / OpenRouter / OpenAI]
    L --> U
```

- If the live portal request fails, the server falls back to a cached PIBTL snapshot and labels it as cached.
- Red flags and the health score come from deterministic rules; the language model only writes the summary and answers.
- There is no database: the server is stateless, and journey progress and the paper portfolio live in the visitor's browser.

### Tech stack

| Layer | Choice |
| --- | --- |
| Server | Node.js 18+, Express, Cheerio for parsing PSX pages |
| Frontend | Vanilla HTML, CSS and JavaScript, no build step |
| AI | Any OpenAI-compatible chat API (Groq by default) |
| Hosting | Vercel Hobby (server as one function, `public/` on the CDN) |

### Project layout

```
server.js          Express app and API routes
lib/psx.js         Fetches PSX Data Portal pages
lib/parse.js       Turns portal HTML into quote, financials and ratios
lib/analyst.js     Health score, red flags, peer table, fact pack
lib/llm.js         LLM provider selection and bring-your-own-key handling
lib/companies.js   Company list used by the search bar
data/              Company list, cached PIBTL page and filing extract
public/            The web app (app.js: home, reader, journey; desk.js: paper desk)
```

### API

| Method | Route | Returns |
| --- | --- | --- |
| GET | `/api/health` | Server status and which LLM provider is configured |
| GET | `/api/companies` | The company list for the search bar |
| GET | `/api/company/:symbol` | Parsed quote, financials and ratios for one company |
| GET | `/api/reader/:symbol` | Full reader: summary, health score, red flags and peers |
| POST | `/api/ask` | Answer to `{ symbol, question }`, with citations |

## Run it locally

```bash
git clone https://github.com/hhk2763/Khoj-PSX.git
cd Khoj-PSX
npm install
cp .env.example .env   # Windows: copy .env.example .env
```

Add one LLM key to `.env`. Groq has a free tier at [console.groq.com/keys](https://console.groq.com/keys).

```bash
GROQ_API_KEY=your_key_here
```

Then start the server and open [http://localhost:3780](http://localhost:3780).

```bash
npm start
```

`OPENAI_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, or a custom `LLM_API_KEY` with `LLM_BASE_URL` also work, and `LLM_MODEL` overrides the default model. See [`.env.example`](.env.example).

## Deploy free on Vercel

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fhhk2763%2FKhoj-PSX&project-name=khoj-psx&repository-name=khoj-psx&env=GROQ_API_KEY&envDescription=One%20LLM%20key%20for%20the%20statement%20reader.%20Groq%20has%20a%20free%20tier.&envLink=https%3A%2F%2Fconsole.groq.com%2Fkeys)

1. Click the button and sign in to Vercel with GitHub. The Hobby plan needs no card.
2. Vercel copies this repo into your GitHub account. Paste your `GROQ_API_KEY` when asked, then click **Deploy**.
3. Open `/api/health` on the new URL to check the server and key, then open a few companies to confirm the PSX portal answers from Vercel's servers.

No build settings are needed. The Hobby plan is for non-commercial use, so move to a paid plan before charging users.

## Disclaimer

Khoj PSX is an educational project built on public PSX pages. It is **not investment advice** and **not a brokerage**: the Paper desk never places real orders. Commercial reuse of PSX market data requires a data license from PSX.
