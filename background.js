/**
 * CryptoGlance — Background Service Worker
 * Handles: price polling via CoinGecko API, price alerts, notifications,
 * context menus, onboarding, and side panel lifecycle.
 * 
 * API: CoinGecko v3 (free, no key required)
 * Rate limit: ~10-30 calls/min without key
 */

// ============================================================
// Constants
// ============================================================
const COINGECKO_BASE = 'https://api.coingecko.com/api/v3';
const ALARM_PRICE_POLL = 'cryptoglance-price-poll';
const ALARM_ALERT_CHECK = 'cryptoglance-alert-check';
const POLL_INTERVAL_MINUTES = 2;
const ALERT_CHECK_INTERVAL_MINUTES = 3;

const DEFAULT_WATCHLIST = [
  'bitcoin', 'ethereum', 'solana', 'cardano', 'dogecoin',
  'ripple', 'polkadot', 'chainlink', 'avalanche-2', 'polygon-pos'
];

const DEFAULT_CURRENCY = 'usd';

const CURRENCY_SYMBOLS = {
  usd: '$', eur: '€', gbp: '£', jpy: '¥', inr: '₹',
  aud: 'A$', cad: 'C$', chf: 'Fr', cny: '¥', krw: '₩'
};

// ============================================================
// Installation & Onboarding
// ============================================================
chrome.runtime.onInstalled.addListener(async (details) => {
  if (details.reason === 'install') {
    // Set defaults
    await chrome.storage.local.set({
      cryptoglance_watchlist: DEFAULT_WATCHLIST,
      cryptoglance_currency: DEFAULT_CURRENCY,
      cryptoglance_alerts: [],
      cryptoglance_portfolio: [],
      cryptoglance_settings: {
        pollInterval: POLL_INTERVAL_MINUTES,
        notificationsEnabled: true,
        theme: 'system',
        sparklineEnabled: true,
        changeFormat: 'percent',
        sortBy: 'market_cap',
        sortDir: 'desc'
      },
      cryptoglance_cache: {},
      cryptoglance_global_cache: {},
      cryptoglance_trending_cache: {}
    });

    // Open onboarding
    chrome.tabs.create({
      url: chrome.runtime.getURL('onboarding.html')
    });

    // Track install
    await chrome.storage.local.set({
      cryptoglance_engagement: {
        installDate: new Date().toISOString(),
        totalOpens: 0,
        totalRefreshes: 0,
        totalAlertsFired: 0,
        totalSearches: 0,
        totalPortfolioEdits: 0,
        totalCoinViews: 0,
        sessionsPerDay: {},
        featureUsage: {
          tab_watchlist: 0, tab_portfolio: 0, tab_market: 0,
          tab_alerts: 0, tab_search: 0, tab_settings: 0,
          add_coin: 0, remove_coin: 0, create_alert: 0,
          delete_alert: 0, add_holding: 0, remove_holding: 0,
          change_currency: 0, toggle_theme: 0, sort_change: 0,
          sparkline_click: 0, coin_detail: 0, refresh: 0,
          copy_price: 0, share_coin: 0
        },
        streaks: { current: 0, longest: 0, lastActiveDate: null },
        milestones: {
          first_refresh: false, first_alert: false,
          first_portfolio: false, first_search: false,
          ten_refreshes: false, power_user: false,
          week_streak: false, alert_triggered: false
        }
      }
    });
  }

  // Create context menu
  chrome.contextMenus.create({
    id: 'cryptoglance-lookup',
    title: 'Look up "%s" on CryptoGlance',
    contexts: ['selection']
  });

  chrome.contextMenus.create({
    id: 'cryptoglance-open',
    title: 'Open CryptoGlance Dashboard',
    contexts: ['action']
  });

  // Set up alarms
  chrome.alarms.create(ALARM_PRICE_POLL, {
    delayInMinutes: 0.1,
    periodInMinutes: POLL_INTERVAL_MINUTES
  });

  chrome.alarms.create(ALARM_ALERT_CHECK, {
    delayInMinutes: 0.5,
    periodInMinutes: ALERT_CHECK_INTERVAL_MINUTES
  });
});

// ============================================================
// Side Panel Behavior
// ============================================================
chrome.action.onClicked.addListener(async (tab) => {
  await chrome.sidePanel.open({ windowId: tab.windowId });
});

// ============================================================
// Alarm Handlers
// ============================================================
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === ALARM_PRICE_POLL) {
    await pollPrices();
  } else if (alarm.name === ALARM_ALERT_CHECK) {
    await checkAlerts();
  }
});

// ============================================================
// Context Menu Handlers
// ============================================================
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === 'cryptoglance-lookup' && info.selectionText) {
    // Store the search query and open side panel
    await chrome.storage.local.set({
      cryptoglance_pending_search: info.selectionText.trim()
    });
    await chrome.sidePanel.open({ windowId: tab.windowId });
  } else if (info.menuItemId === 'cryptoglance-open') {
    await chrome.sidePanel.open({ windowId: tab.windowId });
  }
});

// ============================================================
// Command (Keyboard Shortcut) Handlers
// ============================================================
chrome.commands.onCommand.addListener(async (command) => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) return;

  if (command === 'open-cryptoglance') {
    await chrome.sidePanel.open({ windowId: tab.windowId });
  } else if (command === 'refresh-prices') {
    await pollPrices();
    // Notify side panel to refresh UI
    chrome.runtime.sendMessage({ type: 'PRICES_UPDATED' }).catch(() => {});
  }
});

// ============================================================
// Message Handler (from side panel)
// ============================================================
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'FETCH_PRICES') {
    pollPrices().then(() => sendResponse({ success: true })).catch(e => sendResponse({ error: e.message }));
    return true;
  }
  if (message.type === 'SEARCH_COINS') {
    searchCoins(message.query).then(results => sendResponse({ results })).catch(e => sendResponse({ error: e.message }));
    return true;
  }
  if (message.type === 'FETCH_COIN_DETAIL') {
    fetchCoinDetail(message.coinId).then(data => sendResponse({ data })).catch(e => sendResponse({ error: e.message }));
    return true;
  }
  if (message.type === 'FETCH_GLOBAL') {
    fetchGlobalData().then(data => sendResponse({ data })).catch(e => sendResponse({ error: e.message }));
    return true;
  }
  if (message.type === 'FETCH_TRENDING') {
    fetchTrending().then(data => sendResponse({ data })).catch(e => sendResponse({ error: e.message }));
    return true;
  }
  if (message.type === 'FETCH_CHART') {
    fetchChart(message.coinId, message.days).then(data => sendResponse({ data })).catch(e => sendResponse({ error: e.message }));
    return true;
  }
  return false;
});

// ============================================================
// API Functions
// ============================================================

/**
 * Poll prices for all watchlist coins
 */
async function pollPrices() {
  try {
    const data = await chrome.storage.local.get(['cryptoglance_watchlist', 'cryptoglance_currency', 'cryptoglance_settings']);
    const watchlist = data.cryptoglance_watchlist || DEFAULT_WATCHLIST;
    const currency = data.cryptoglance_currency || DEFAULT_CURRENCY;
    const settings = data.cryptoglance_settings || {};

    if (watchlist.length === 0) return;

    const ids = watchlist.join(',');
    const url = `${COINGECKO_BASE}/coins/markets?vs_currency=${currency}&ids=${ids}&order=market_cap_desc&per_page=250&page=1&sparkline=${settings.sparklineEnabled !== false}&price_change_percentage=1h,24h,7d`;

    const response = await fetchWithRetry(url);
    if (!response.ok) {
      console.warn('[CryptoGlance] Price poll failed:', response.status);
      return;
    }

    const coins = await response.json();
    const cache = {};
    for (const coin of coins) {
      cache[coin.id] = {
        id: coin.id,
        symbol: coin.symbol,
        name: coin.name,
        image: coin.image,
        current_price: coin.current_price,
        market_cap: coin.market_cap,
        market_cap_rank: coin.market_cap_rank,
        total_volume: coin.total_volume,
        high_24h: coin.high_24h,
        low_24h: coin.low_24h,
        price_change_24h: coin.price_change_24h,
        price_change_percentage_24h: coin.price_change_percentage_24h,
        price_change_percentage_1h_in_currency: coin.price_change_percentage_1h_in_currency,
        price_change_percentage_7d_in_currency: coin.price_change_percentage_7d_in_currency,
        circulating_supply: coin.circulating_supply,
        total_supply: coin.total_supply,
        max_supply: coin.max_supply,
        ath: coin.ath,
        ath_change_percentage: coin.ath_change_percentage,
        ath_date: coin.ath_date,
        atl: coin.atl,
        atl_change_percentage: coin.atl_change_percentage,
        sparkline_in_7d: coin.sparkline_in_7d,
        last_updated: coin.last_updated
      };
    }

    await chrome.storage.local.set({
      cryptoglance_cache: cache,
      cryptoglance_last_poll: Date.now()
    });

    // Notify side panel
    chrome.runtime.sendMessage({ type: 'PRICES_UPDATED' }).catch(() => {});
  } catch (err) {
    console.error('[CryptoGlance] pollPrices error:', err);
  }
}

/**
 * Search coins by query
 */
async function searchCoins(query) {
  if (!query || query.length < 1) return [];
  const url = `${COINGECKO_BASE}/search?query=${encodeURIComponent(query)}`;
  const response = await fetchWithRetry(url);
  if (!response.ok) return [];
  const data = await response.json();
  return (data.coins || []).slice(0, 20).map(c => ({
    id: c.id,
    name: c.name,
    symbol: c.symbol,
    market_cap_rank: c.market_cap_rank,
    thumb: c.thumb,
    large: c.large
  }));
}

/**
 * Fetch detailed coin data
 */
async function fetchCoinDetail(coinId) {
  const url = `${COINGECKO_BASE}/coins/${coinId}?localization=false&tickers=false&community_data=false&developer_data=false&sparkline=true`;
  const response = await fetchWithRetry(url);
  if (!response.ok) return null;
  return await response.json();
}

/**
 * Fetch global market data
 */
async function fetchGlobalData() {
  const url = `${COINGECKO_BASE}/global`;
  const response = await fetchWithRetry(url);
  if (!response.ok) return null;
  const result = await response.json();
  const gd = result.data;
  const globalData = {
    active_cryptocurrencies: gd.active_cryptocurrencies,
    markets: gd.markets,
    total_market_cap: gd.total_market_cap,
    total_volume: gd.total_volume,
    market_cap_percentage: gd.market_cap_percentage,
    market_cap_change_percentage_24h_usd: gd.market_cap_change_percentage_24h_usd,
    updated_at: gd.updated_at
  };
  await chrome.storage.local.set({ cryptoglance_global_cache: globalData });
  return globalData;
}

/**
 * Fetch trending coins
 */
async function fetchTrending() {
  const url = `${COINGECKO_BASE}/search/trending`;
  const response = await fetchWithRetry(url);
  if (!response.ok) return null;
  const data = await response.json();
  const trending = (data.coins || []).map(c => ({
    id: c.item.id,
    name: c.item.name,
    symbol: c.item.symbol,
    market_cap_rank: c.item.market_cap_rank,
    thumb: c.item.thumb,
    score: c.item.score,
    price_btc: c.item.price_btc
  }));
  await chrome.storage.local.set({ cryptoglance_trending_cache: trending });
  return trending;
}

/**
 * Fetch price chart data
 */
async function fetchChart(coinId, days = 7) {
  const data = await chrome.storage.local.get('cryptoglance_currency');
  const currency = data.cryptoglance_currency || DEFAULT_CURRENCY;
  const url = `${COINGECKO_BASE}/coins/${coinId}/market_chart?vs_currency=${currency}&days=${days}&precision=2`;
  const response = await fetchWithRetry(url);
  if (!response.ok) return null;
  return await response.json();
}

// ============================================================
// Alert Checking
// ============================================================
async function checkAlerts() {
  try {
    const data = await chrome.storage.local.get([
      'cryptoglance_alerts', 'cryptoglance_cache', 'cryptoglance_settings', 'cryptoglance_currency'
    ]);
    const alerts = data.cryptoglance_alerts || [];
    const cache = data.cryptoglance_cache || {};
    const settings = data.cryptoglance_settings || {};
    const currency = data.cryptoglance_currency || DEFAULT_CURRENCY;
    const symbol = CURRENCY_SYMBOLS[currency] || '$';

    if (!settings.notificationsEnabled || alerts.length === 0) return;

    const triggered = [];

    for (const alert of alerts) {
      if (alert.triggered) continue;
      const coinData = cache[alert.coinId];
      if (!coinData || coinData.current_price === null || coinData.current_price === undefined) continue;

      const price = coinData.current_price;
      let shouldFire = false;

      if (alert.type === 'above' && price >= alert.targetPrice) {
        shouldFire = true;
      } else if (alert.type === 'below' && price <= alert.targetPrice) {
        shouldFire = true;
      } else if (alert.type === 'percent_change') {
        const change = coinData.price_change_percentage_24h || 0;
        if (alert.direction === 'up' && change >= alert.targetPercent) shouldFire = true;
        if (alert.direction === 'down' && change <= -alert.targetPercent) shouldFire = true;
      }

      if (shouldFire) {
        alert.triggered = true;
        alert.triggeredAt = new Date().toISOString();
        triggered.push({ alert, coinData });
      }
    }

    if (triggered.length > 0) {
      await chrome.storage.local.set({ cryptoglance_alerts: alerts });

      for (const { alert, coinData } of triggered) {
        const dirLabel = alert.type === 'above' ? '📈 Above' :
                         alert.type === 'below' ? '📉 Below' :
                         alert.direction === 'up' ? '📈 Up' : '📉 Down';

        const body = alert.type === 'percent_change'
          ? `${coinData.name} (${coinData.symbol.toUpperCase()}) 24h change: ${coinData.price_change_percentage_24h?.toFixed(2)}% — target was ${alert.targetPercent}%`
          : `${coinData.name} (${coinData.symbol.toUpperCase()}) hit ${symbol}${formatNumber(coinData.current_price)} — target: ${symbol}${formatNumber(alert.targetPrice)}`;

        chrome.notifications.create(`alert-${alert.id}`, {
          type: 'basic',
          iconUrl: 'icons/icon128.png',
          title: `${dirLabel} Alert: ${coinData.symbol.toUpperCase()}`,
          message: body,
          priority: 2
        });
      }

      // Update engagement
      const engagement = (await chrome.storage.local.get('cryptoglance_engagement')).cryptoglance_engagement;
      if (engagement) {
        engagement.totalAlertsFired += triggered.length;
        engagement.milestones.alert_triggered = true;
        await chrome.storage.local.set({ cryptoglance_engagement: engagement });
      }

      chrome.runtime.sendMessage({ type: 'ALERTS_TRIGGERED', alerts: triggered }).catch(() => {});
    }
  } catch (err) {
    console.error('[CryptoGlance] checkAlerts error:', err);
  }
}

// ============================================================
// Utility Functions
// ============================================================

/**
 * Fetch with retry and exponential backoff
 */
async function fetchWithRetry(url, retries = 3, delay = 1000) {
  for (let i = 0; i < retries; i++) {
    try {
      const response = await fetch(url, {
        headers: { 'Accept': 'application/json' }
      });
      if (response.status === 429) {
        // Rate limited — wait and retry
        const waitTime = delay * Math.pow(2, i) + Math.random() * 500;
        await new Promise(r => setTimeout(r, waitTime));
        continue;
      }
      return response;
    } catch (err) {
      if (i === retries - 1) throw err;
      await new Promise(r => setTimeout(r, delay * Math.pow(2, i)));
    }
  }
  throw new Error('Fetch failed after retries');
}

/**
 * Format a number for display
 */
function formatNumber(num) {
  if (num === null || num === undefined) return '—';
  if (num >= 1e12) return (num / 1e12).toFixed(2) + 'T';
  if (num >= 1e9) return (num / 1e9).toFixed(2) + 'B';
  if (num >= 1e6) return (num / 1e6).toFixed(2) + 'M';
  if (num >= 1e3) return (num / 1e3).toFixed(2) + 'K';
  if (num >= 1) return num.toFixed(2);
  if (num >= 0.01) return num.toFixed(4);
  return num.toFixed(8);
}

// ============================================================
// Notification Click Handler
// ============================================================
chrome.notifications.onClicked.addListener(async (notificationId) => {
  if (notificationId.startsWith('alert-')) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab) {
      await chrome.sidePanel.open({ windowId: tab.windowId });
    }
  }
});
