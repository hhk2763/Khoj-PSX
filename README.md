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
copy .env.example .env
```

Put one key in `.env`, for example `GROQ_API_KEY=...`, then:

```bash
npm start
```

Open http://localhost:3780

The statement summary and ask-the-report answers are written by the LLM API. The model receives only the parsed PSX quote, financials, peer table, and PIBTL filing extract.

## High-level flow

Investor UI → Khoj PSX API → PSX DPS company pages and filing PDFs → parser → fact pack → LLM API → cited summary and Q&A.

If the live portal request fails, the server uses a cached PIBTL snapshot and labels it as cached.

## Disclaimer

Educational use of public PSX pages. Not investment advice, and not a live order-routing system. Commercial reuse of PSX market data needs a PSX data license.
