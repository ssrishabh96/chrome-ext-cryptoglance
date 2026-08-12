# Privacy Policy — CryptoGlance

**Last Updated:** August 8, 2026

## Summary

CryptoGlance does **not** collect, store, or transmit any personal data. All your watchlist, portfolio, alert, and settings data stays on your device.

## Data Storage

All data is stored locally on your device using Chrome's `chrome.storage.local` API:

- **Watchlist:** The cryptocurrency IDs you choose to track
- **Portfolio:** Coin amounts and optional buy prices you enter manually
- **Price Alerts:** Alert conditions you create
- **Settings:** Your display preferences (currency, theme, sort order)
- **Engagement Data:** Local-only usage metrics (feature adoption, session counts) — never transmitted

## Network Requests

CryptoGlance makes requests **only** to the CoinGecko public API (`api.coingecko.com`) to fetch:

- Cryptocurrency market prices and data
- Global market statistics
- Trending coin lists
- Coin search results
- Historical price charts

No personal data, device identifiers, or browsing history is included in these requests.

## What We Do NOT Do

- ❌ We do NOT collect personal information
- ❌ We do NOT track your browsing history
- ❌ We do NOT use analytics or tracking services
- ❌ We do NOT share any data with third parties
- ❌ We do NOT use cookies or fingerprinting
- ❌ We do NOT require sign-up or accounts
- ❌ We do NOT sell or monetize user data

## Permissions Explained

| Permission | Purpose |
|-----------|---------|
| `storage` | Save your watchlist, portfolio, and settings locally |
| `sidePanel` | Display the dashboard in Chrome's side panel |
| `alarms` | Schedule periodic price refreshes and alert checks |
| `notifications` | Send desktop alerts when price targets are hit |
| `contextMenus` | Add "Look up on CryptoGlance" to right-click menu |

## Third-Party Services

- **CoinGecko API** — Used solely for cryptocurrency market data. Their privacy policy: https://www.coingecko.com/en/privacy

## Data Deletion

Uninstalling the extension automatically removes all locally stored data. You can also clear data manually via Chrome's extension settings.

## Contact

For privacy questions, open an issue at: https://github.com/ssrishabh96/chrome-extensions/issues

## Changes

We will update this policy if our practices change. The "Last Updated" date above reflects the most recent revision.
