# Crypto Bubble Chart

## Live Demo

**[https://ad-crypto-bubble-chart-177513339835.vercel.app](https://ad-crypto-bubble-chart-177513339835.vercel.app)**


Interactive force-directed bubble visualization of the top 100 cryptocurrencies by market cap.

## Features

- **Live data** from CoinGecko — auto-refreshes every 90 seconds
- **Bubble size** = market capitalization (log-scaled)
- **Bubble color** = 24h or 7d price performance (red → neutral → green)
- **Force-directed layout** — bubbles pack organically, no overlaps
- **Hover tooltips** — instant price, change %, and market cap
- **Click for detail panel** — full stats: ATH, volume, supply, highs/lows
- **Search/highlight** — type to isolate coins by name or symbol
- **Mobile touch** support

## APIs Used

- [CoinGecko](https://www.coingecko.com/en/api) — free public API, no key required

## Tech

Pure vanilla JS + Canvas API — no framework, no chart library, no build step.

## Deployment

Static site — deploy anywhere (Vercel, Netlify, GitHub Pages).
