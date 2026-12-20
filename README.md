# Khoj PSX — PSX Retail Empowerment and AI Statement Reader

Hackathon MVP for the brief **PSX Retail Empowerment & AI Statement Reader**.

Khoj PSX is a two-part demo:

1. **Guided PSX investment journey** — goal profiling, short lessons, paper trading, and a rehearsed first order.
2. **AI financial statement reader** — 30-second summary, red-flag alerts, transport-peer comparison, and ask-the-report Q&A with citations.

The required input is the public PIBTL page:

https://dps.psx.com.pk/company/PIBTL

The reader also opens the September 30, 2026 results PDF linked from that page, because debt, cash, and cash flow are not on the DPS financials panel.

## Run

```bash
npm install
cp .env.example .env   # Windows: copy .env.example .env
```

Put one key in `.env`, for example `GROQ_API_KEY=...`, then:

```bash
npm start
```

Open http://localhost:3780

The statement summary and ask-the-report answers are written by the LLM API. The model receives only the parsed PSX quote, financials, peer table, and PIBTL filing extract.

## Deploy free on Vercel

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fhhk2763%2FKhoj-PSX&project-name=khoj-psx&repository-name=khoj-psx&env=GROQ_API_KEY&envDescription=One%20LLM%20key%20for%20the%20statement%20reader.%20Groq%20has%20a%20free%20tier.&envLink=https%3A%2F%2Fconsole.groq.com%2Fkeys)

1. Click the button and sign in to Vercel with GitHub. No card is needed on the Hobby plan.
2. Vercel copies this repo into your GitHub account. Paste your `GROQ_API_KEY` when asked, then click **Deploy**.
3. Open `/api/health` on the new URL to check the server and LLM key, then open a few companies besides PIBTL to confirm the PSX portal answers from Vercel's servers.

Vercel runs `server.js` as one function and serves `public/` from its CDN, so no build settings are needed. The Hobby plan is for non-commercial use; move to a paid plan before charging users.

## High-level flow

Investor UI → Khoj PSX API → PSX DPS company pages and filing PDFs → parser → fact pack → LLM API → cited summary and Q&A.

If the live portal request fails, the server uses a cached PIBTL snapshot and labels it as cached.

## Disclaimer

Educational use of public PSX pages. Not investment advice, and not a live order-routing system. Commercial reuse of PSX market data needs a PSX data license.
