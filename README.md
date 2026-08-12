# CryptoGlance: Live Crypto Dashboard & Portfolio

**Real-time cryptocurrency prices, portfolio tracking, price alerts, and market intelligence — all in Chrome's side panel. 100% private, free CoinGecko API, no account required.**

## Features

### 📊 Real-Time Watchlist
- Live prices from CoinGecko, auto-refreshing every 2 minutes
- 10 popular coins pre-loaded (BTC, ETH, SOL, ADA, DOGE, XRP, DOT, LINK, AVAX, MATIC)
- Sort by market cap, price, 24h change, name, or volume
- 7-day sparkline mini-charts on every coin
- Tap any coin for detailed stats, charts, and market data

### 💼 Portfolio Tracker
- Add unlimited holdings with amounts and optional buy prices
- Real-time total portfolio value calculation
- Profit/loss tracking per holding and overall
- Automatic P&L percentage calculation

### 🔔 Price Alerts
- Set "above" or "below" price targets for any coin
- 24-hour percentage change alerts (up or down)
- Desktop notifications when alerts trigger
- Persistent alerts — survive browser restarts

### 📈 Market Overview
- Global crypto market cap, 24h volume, and daily change
- Active cryptocurrency count
- Market dominance chart (BTC, ETH, and top coins)
- Trending coins list powered by CoinGecko

### 🔍 Coin Search
- Search 10,000+ cryptocurrencies by name or ticker
- Instant results with thumbnail and market cap rank
- One-click add to watchlist
- Right-click any text on a page to look up on CryptoGlance

### ⚙️ Customizable
- 10 display currencies (USD, EUR, GBP, JPY, INR, AUD, CAD, CHF, CNY, KRW)
- Light, dark, and system theme modes
- Toggle sparkline charts on/off
- Percentage or absolute price change display
- Sortable watchlist with persistent preferences

### 🔒 Privacy First
- All data stored locally in Chrome storage
- No accounts, no sign-ups, no tracking
- No personal data sent anywhere
- Only outbound request: CoinGecko's free public API for price data
- No analytics, no telemetry, no fingerprinting

## Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl+Shift+K` / `⌘+Shift+K` | Open CryptoGlance side panel |
| `Ctrl+Shift+R` / `⌘+Shift+R` | Refresh prices |

## Installation

### From Chrome Web Store
1. Visit the [CryptoGlance listing](https://chrome.google.com/webstore) on the Chrome Web Store
2. Click "Add to Chrome"
3. Pin the extension to your toolbar for quick access

### Manual Installation (Developer Mode)
1. Download or clone this repository
2. Open `chrome://extensions/` in Chrome
3. Enable "Developer mode" (toggle in top-right)
4. Click "Load unpacked" and select the `cryptoglance/` directory
5. Pin the CryptoGlance icon to your toolbar

## Usage

1. **Click the CryptoGlance icon** in the toolbar (or press `Ctrl+Shift+K`) to open the side panel
2. **Browse your watchlist** — 10 popular coins are pre-loaded
3. **Add coins** — Go to Search, find any coin, click the star (★)
4. **Track your portfolio** — Go to Portfolio → Add Holding
5. **Set alerts** — Go to Alerts → New Alert
6. **View market data** — Go to Market for global stats and trending coins
7. **Customize** — Click the gear icon (⚙) for currency, theme, and display options

## Data Sources

- **CoinGecko API v3** (free, no API key required)
  - Price data, market caps, volumes, sparklines
  - Global market overview
  - Trending coins
  - Coin search and details
  - Historical price charts

## Technical Details

- **Manifest V3** — Modern Chrome extension architecture
- **Service Worker** — Background price polling and alert checking
- **Side Panel API** — Persistent dashboard alongside your browsing
- **chrome.storage.local** — All data persisted locally
- **chrome.alarms** — Periodic price updates and alert monitoring
- **chrome.notifications** — Desktop alert notifications
- **Canvas API** — Chart rendering with gradient fills
- **SVG Sparklines** — Lightweight inline charts

## Privacy Policy

CryptoGlance collects no personal data. All watchlist, portfolio, and settings data is stored locally on your device using Chrome's storage API. The only network requests are to CoinGecko's public API to fetch cryptocurrency prices and market data. No data is ever sent to our servers. Read the full [privacy policy](https://ssrishabh96.github.io/chrome-extensions/privacy/cryptoglance.html).

## Changelog

See [CHANGELOG.md](CHANGELOG.md) for version history.

## License

MIT License — Copyright 2026
