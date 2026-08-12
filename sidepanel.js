/**
 * CryptoGlance — Side Panel Application
 * Main UI controller for the cryptocurrency dashboard.
 * Handles: watchlist, portfolio, market overview, alerts, search,
 * settings, coin details, sparkline charts, and theme management.
 *
 * All data stored locally via chrome.storage.local.
 * Prices fetched from CoinGecko (free, no API key).
 */

// ============================================================
// Constants & State
// ============================================================
const CURRENCY_SYMBOLS = {
  usd: '$', eur: '€', gbp: '£', jpy: '¥', inr: '₹',
  aud: 'A$', cad: 'C$', chf: 'Fr', cny: '¥', krw: '₩'
};

const DOMINANCE_COLORS = [
  '#f7931a', // BTC orange
  '#627eea', // ETH blue
  '#26a17b', // USDT green
  '#f0b90b', // BNB yellow
  '#8247e5', // SOL purple
  '#e84142', // USDC red
  '#3b82f6', // XRP blue
  '#9aa0a6'  // Other gray
];

let state = {
  cache: {},
  watchlist: [],
  portfolio: [],
  alerts: [],
  currency: 'usd',
  settings: {},
  globalData: null,
  trending: null,
  activeTab: 'watchlist',
  sortBy: 'market_cap',
  sortDir: 'desc',
  searchDebounce: null,
  holdingSearchDebounce: null,
  alertSearchDebounce: null,
  detailChartInstance: null
};

// ============================================================
// Initialization
// ============================================================
document.addEventListener('DOMContentLoaded', async () => {
  await loadState();
  applyTheme();
  initTabs();
  initSort();
  initSettings();
  initSearch();
  initHoldingModal();
  initAlertModal();
  initRefresh();
  initModals();
  renderWatchlist();
  updateLastUpdated();
  checkPendingSearch();

  // Track open
  if (window.EngagementTracker) {
    window.EngagementTracker.trackOpen();
  }
});

// Listen for background updates
chrome.runtime.onMessage.addListener((message) => {
  if (message.type === 'PRICES_UPDATED') {
    loadCache().then(() => {
      renderWatchlist();
      renderPortfolio();
      updateLastUpdated();
    });
  }
  if (message.type === 'ALERTS_TRIGGERED') {
    loadAlerts().then(() => renderAlerts());
  }
});

// ============================================================
// State Management
// ============================================================
async function loadState() {
  const data = await chrome.storage.local.get([
    'cryptoglance_cache', 'cryptoglance_watchlist', 'cryptoglance_portfolio',
    'cryptoglance_alerts', 'cryptoglance_currency', 'cryptoglance_settings',
    'cryptoglance_global_cache', 'cryptoglance_trending_cache', 'cryptoglance_last_poll'
  ]);

  state.cache = data.cryptoglance_cache || {};
  state.watchlist = data.cryptoglance_watchlist || [];
  state.portfolio = data.cryptoglance_portfolio || [];
  state.alerts = data.cryptoglance_alerts || [];
  state.currency = data.cryptoglance_currency || 'usd';
  state.settings = data.cryptoglance_settings || {};
  state.globalData = data.cryptoglance_global_cache || null;
  state.trending = data.cryptoglance_trending_cache || null;
  state.sortBy = state.settings.sortBy || 'market_cap';
  state.sortDir = state.settings.sortDir || 'desc';

  // Set connection status
  const dot = document.getElementById('connection-status');
  if (Object.keys(state.cache).length > 0) {
    dot.className = 'status-dot status-connected';
    dot.title = 'Connected';
  }
}

async function loadCache() {
  const data = await chrome.storage.local.get(['cryptoglance_cache', 'cryptoglance_last_poll']);
  state.cache = data.cryptoglance_cache || {};
}

async function loadAlerts() {
  const data = await chrome.storage.local.get('cryptoglance_alerts');
  state.alerts = data.cryptoglance_alerts || [];
}

// ============================================================
// Theme Management
// ============================================================
function applyTheme() {
  const theme = state.settings.theme || 'system';
  if (theme === 'system') {
    document.documentElement.removeAttribute('data-theme');
  } else {
    document.documentElement.setAttribute('data-theme', theme);
  }
}

// ============================================================
// Tab Navigation
// ============================================================
function initTabs() {
  const tabs = document.querySelectorAll('.tab-btn');
  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const tabName = tab.dataset.tab;
      switchTab(tabName);

      // Track feature usage
      if (window.EngagementTracker) {
        window.EngagementTracker.trackFeature(`tab_${tabName}`);
      }
    });
  });
}

function switchTab(tabName) {
  state.activeTab = tabName;

  // Update tab buttons
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
    btn.setAttribute('aria-selected', btn.dataset.tab === tabName);
  });

  // Update panels
  document.querySelectorAll('.tab-panel').forEach(panel => {
    panel.classList.toggle('active', panel.id === `panel-${tabName}`);
  });

  // Lazy-load tab content
  if (tabName === 'market') loadMarketData();
  if (tabName === 'alerts') renderAlerts();
  if (tabName === 'portfolio') renderPortfolio();
  if (tabName === 'search') document.getElementById('search-input').focus();
}

// ============================================================
// Sort Controls
// ============================================================
function initSort() {
  const sortSelect = document.getElementById('sort-select');
  const sortDirBtn = document.getElementById('sort-dir-btn');

  sortSelect.value = state.sortBy;
  sortDirBtn.classList.toggle('asc', state.sortDir === 'asc');

  sortSelect.addEventListener('change', () => {
    state.sortBy = sortSelect.value;
    saveSettings();
    renderWatchlist();
    if (window.EngagementTracker) window.EngagementTracker.trackFeature('sort_change');
  });

  sortDirBtn.addEventListener('click', () => {
    state.sortDir = state.sortDir === 'desc' ? 'asc' : 'desc';
    sortDirBtn.classList.toggle('asc', state.sortDir === 'asc');
    saveSettings();
    renderWatchlist();
  });
}

// ============================================================
// Refresh Button
// ============================================================
function initRefresh() {
  const btn = document.getElementById('btn-refresh');
  btn.addEventListener('click', async () => {
    btn.classList.add('spinning');
    try {
      await chrome.runtime.sendMessage({ type: 'FETCH_PRICES' });
      await new Promise(r => setTimeout(r, 1500));
      await loadCache();
      renderWatchlist();
      renderPortfolio();
      updateLastUpdated();
      showToast('Prices refreshed');
    } catch (e) {
      showToast('Refresh failed — try again', 'error');
    } finally {
      btn.classList.remove('spinning');
    }

    if (window.EngagementTracker) window.EngagementTracker.trackFeature('refresh');
  });
}

// ============================================================
// Last Updated
// ============================================================
function updateLastUpdated() {
  const el = document.getElementById('last-updated-text');
  const dot = document.getElementById('connection-status');
  const anyCoin = Object.values(state.cache)[0];

  if (anyCoin?.last_updated) {
    const d = new Date(anyCoin.last_updated);
    el.textContent = `Updated ${formatTimeAgo(d)}`;
    dot.className = 'status-dot status-connected';
    dot.title = 'Live';
  } else {
    el.textContent = 'Waiting for data…';
  }
}

function formatTimeAgo(date) {
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return date.toLocaleDateString();
}

// ============================================================
// Watchlist Rendering
// ============================================================
function renderWatchlist() {
  const container = document.getElementById('watchlist-container');

  if (state.watchlist.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.3">
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
        </svg>
        <p>No coins in watchlist</p>
        <p class="empty-hint">Search for coins and add them to your watchlist</p>
      </div>`;
    return;
  }

  // Sort coins
  const coins = state.watchlist
    .map(id => state.cache[id])
    .filter(Boolean)
    .sort((a, b) => {
      const valA = a[state.sortBy] ?? 0;
      const valB = b[state.sortBy] ?? 0;
      if (typeof valA === 'string') {
        return state.sortDir === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
      return state.sortDir === 'asc' ? valA - valB : valB - valA;
    });

  // Add any watchlist coins not yet in cache
  const uncached = state.watchlist.filter(id => !state.cache[id]);

  container.innerHTML = coins.map(coin => renderCoinCard(coin)).join('') +
    uncached.map(id => `
      <div class="coin-card" role="listitem">
        <div class="coin-icon-placeholder">${id.substring(0, 2)}</div>
        <div class="coin-name-row"><span class="coin-name">${id}</span></div>
        <div class="coin-price" style="color: var(--text-tertiary)">Loading…</div>
        <div class="coin-meta-row"></div>
        <div></div>
      </div>
    `).join('');

  // Attach click handlers
  container.querySelectorAll('.coin-card[data-coin-id]').forEach(card => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('.coin-action-btn')) return;
      openCoinDetail(card.dataset.coinId);
    });
  });

  // Render sparklines
  if (state.settings.sparklineEnabled !== false) {
    container.querySelectorAll('.coin-sparkline[data-prices]').forEach(el => {
      renderSparklineSVG(el, JSON.parse(el.dataset.prices));
    });
  }

  // Watchlist remove buttons
  container.querySelectorAll('.watchlist-remove-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      removeFromWatchlist(btn.dataset.coinId);
    });
  });
}

function renderCoinCard(coin) {
  const sym = CURRENCY_SYMBOLS[state.currency] || '$';
  const change24h = coin.price_change_percentage_24h;
  const changeClass = change24h >= 0 ? 'up' : 'down';
  const changeSign = change24h >= 0 ? '+' : '';
  const changeText = state.settings.changeFormat === 'absolute'
    ? `${changeSign}${sym}${formatCompact(Math.abs(coin.price_change_24h || 0))}`
    : `${changeSign}${(change24h || 0).toFixed(2)}%`;

  const sparklineData = coin.sparkline_in_7d?.price;
  const sparklineAttr = sparklineData ? `data-prices='${JSON.stringify(sparklineData.slice(-24))}'` : '';

  return `
    <div class="coin-card" role="listitem" data-coin-id="${coin.id}">
      ${coin.image
        ? `<img class="coin-icon" src="${coin.image}" alt="${coin.name}" loading="lazy">`
        : `<div class="coin-icon-placeholder">${coin.symbol?.substring(0, 2) || '?'}</div>`
      }
      <div class="coin-name-row">
        <span class="coin-name">${coin.name}</span>
        <span class="coin-symbol">${coin.symbol}</span>
        ${coin.market_cap_rank ? `<span class="coin-rank">#${coin.market_cap_rank}</span>` : ''}
      </div>
      <div class="coin-price">${sym}${formatPrice(coin.current_price)}</div>
      <div class="coin-meta-row">
        <span class="coin-change ${changeClass}">${changeText}</span>
        <span class="coin-volume">Vol: ${sym}${formatCompact(coin.total_volume)}</span>
      </div>
      <div class="coin-actions" style="grid-column: 3; grid-row: 2; justify-self: end; display: flex; align-items: center; gap: 4px;">
        ${sparklineData && state.settings.sparklineEnabled !== false
          ? `<div class="coin-sparkline" ${sparklineAttr}></div>`
          : ''
        }
        <button class="coin-action-btn watchlist-remove-btn" data-coin-id="${coin.id}" title="Remove from watchlist" aria-label="Remove ${coin.name} from watchlist">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2">
            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
          </svg>
        </button>
      </div>
    </div>`;
}

// ============================================================
// Sparkline SVG Renderer
// ============================================================
function renderSparklineSVG(container, prices) {
  if (!prices || prices.length < 2) return;

  const width = 60;
  const height = 20;
  const padding = 1;

  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const range = max - min || 1;

  const points = prices.map((p, i) => {
    const x = padding + (i / (prices.length - 1)) * (width - padding * 2);
    const y = padding + (1 - (p - min) / range) * (height - padding * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');

  const isUp = prices[prices.length - 1] >= prices[0];
  const color = isUp ? 'var(--chart-up)' : 'var(--chart-down)';

  container.innerHTML = `
    <svg class="sparkline-svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <polyline fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" points="${points}"/>
    </svg>`;
}

// ============================================================
// Watchlist Management
// ============================================================
async function addToWatchlist(coinId) {
  if (state.watchlist.includes(coinId)) return;
  state.watchlist.push(coinId);
  await chrome.storage.local.set({ cryptoglance_watchlist: state.watchlist });

  // Trigger price fetch for new coin
  chrome.runtime.sendMessage({ type: 'FETCH_PRICES' }).catch(() => {});

  renderWatchlist();
  showToast('Added to watchlist');

  if (window.EngagementTracker) window.EngagementTracker.trackFeature('add_coin');
}

async function removeFromWatchlist(coinId) {
  state.watchlist = state.watchlist.filter(id => id !== coinId);
  await chrome.storage.local.set({ cryptoglance_watchlist: state.watchlist });
  renderWatchlist();
  showToast('Removed from watchlist');

  if (window.EngagementTracker) window.EngagementTracker.trackFeature('remove_coin');
}

function isInWatchlist(coinId) {
  return state.watchlist.includes(coinId);
}

// ============================================================
// Portfolio Rendering
// ============================================================
function renderPortfolio() {
  const container = document.getElementById('portfolio-container');
  const totalEl = document.getElementById('portfolio-total-value');
  const changeEl = document.getElementById('portfolio-total-change');
  const sym = CURRENCY_SYMBOLS[state.currency] || '$';

  if (state.portfolio.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.3">
          <rect x="2" y="7" width="20" height="14" rx="2" ry="2"/>
          <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>
        </svg>
        <p>No holdings yet</p>
        <p class="empty-hint">Click "Add Holding" to track your crypto portfolio</p>
      </div>`;
    totalEl.textContent = `${sym}0.00`;
    changeEl.textContent = '—';
    changeEl.className = 'portfolio-change';
    return;
  }

  let totalValue = 0;
  let totalCost = 0;
  const holdingCards = [];

  for (const holding of state.portfolio) {
    const coin = state.cache[holding.coinId];
    const price = coin?.current_price || 0;
    const value = price * holding.amount;
    const cost = holding.buyPrice ? holding.buyPrice * holding.amount : null;
    const pnl = cost !== null ? value - cost : null;
    const pnlPercent = cost && cost > 0 ? ((pnl / cost) * 100) : null;

    totalValue += value;
    if (cost !== null) totalCost += cost;

    holdingCards.push(`
      <div class="holding-card" data-holding-id="${holding.id}">
        ${coin?.image
          ? `<img class="coin-icon" src="${coin.image}" alt="${coin?.name || holding.coinId}" loading="lazy">`
          : `<div class="coin-icon-placeholder">${holding.coinId.substring(0, 2)}</div>`
        }
        <div>
          <div class="coin-name-row">
            <span class="coin-name">${coin?.name || holding.coinId}</span>
            <span class="coin-symbol">${coin?.symbol || ''}</span>
          </div>
          <div class="holding-details">
            <span class="holding-amount">${holding.amount} ${(coin?.symbol || '').toUpperCase()}</span>
            ${pnl !== null
              ? `<span class="holding-pnl ${pnl >= 0 ? 'up' : 'down'}">${pnl >= 0 ? '+' : ''}${sym}${formatCompact(Math.abs(pnl))} (${pnlPercent >= 0 ? '+' : ''}${pnlPercent.toFixed(1)}%)</span>`
              : ''
            }
          </div>
        </div>
        <div style="display: flex; flex-direction: column; align-items: flex-end; gap: 2px;">
          <span class="holding-value">${sym}${formatCompact(value)}</span>
          <button class="holding-remove" data-holding-id="${holding.id}" title="Remove" aria-label="Remove holding">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
      </div>
    `);
  }

  container.innerHTML = holdingCards.join('');
  totalEl.textContent = `${sym}${formatCompact(totalValue)}`;

  if (totalCost > 0) {
    const totalPnl = totalValue - totalCost;
    const totalPnlPercent = (totalPnl / totalCost) * 100;
    changeEl.textContent = `${totalPnl >= 0 ? '+' : ''}${sym}${formatCompact(Math.abs(totalPnl))} (${totalPnl >= 0 ? '+' : ''}${totalPnlPercent.toFixed(1)}%)`;
    changeEl.className = `portfolio-change ${totalPnl >= 0 ? 'up' : 'down'}`;
  } else {
    changeEl.textContent = '—';
    changeEl.className = 'portfolio-change';
  }

  // Remove holding buttons
  container.querySelectorAll('.holding-remove').forEach(btn => {
    btn.addEventListener('click', () => removeHolding(btn.dataset.holdingId));
  });
}

// ============================================================
// Portfolio Management
// ============================================================
async function addHolding(coinId, amount, buyPrice) {
  const holding = {
    id: `h_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    coinId,
    amount: parseFloat(amount),
    buyPrice: buyPrice ? parseFloat(buyPrice) : null,
    addedAt: new Date().toISOString()
  };

  state.portfolio.push(holding);
  await chrome.storage.local.set({ cryptoglance_portfolio: state.portfolio });

  // Ensure coin is in watchlist for price data
  if (!state.watchlist.includes(coinId)) {
    await addToWatchlist(coinId);
  }

  renderPortfolio();
  showToast('Holding added');

  if (window.EngagementTracker) window.EngagementTracker.trackFeature('add_holding');
}

async function removeHolding(holdingId) {
  state.portfolio = state.portfolio.filter(h => h.id !== holdingId);
  await chrome.storage.local.set({ cryptoglance_portfolio: state.portfolio });
  renderPortfolio();
  showToast('Holding removed');

  if (window.EngagementTracker) window.EngagementTracker.trackFeature('remove_holding');
}

// ============================================================
// Market Overview
// ============================================================
async function loadMarketData() {
  const globalContainer = document.getElementById('global-stats');
  const trendingContainer = document.getElementById('trending-container');

  // Fetch global data
  try {
    const globalResult = await chrome.runtime.sendMessage({ type: 'FETCH_GLOBAL' });
    if (globalResult?.data) {
      state.globalData = globalResult.data;
      renderGlobalStats(globalContainer);
    }
  } catch (e) {
    if (state.globalData) renderGlobalStats(globalContainer);
  }

  // Fetch trending
  try {
    const trendingResult = await chrome.runtime.sendMessage({ type: 'FETCH_TRENDING' });
    if (trendingResult?.data) {
      state.trending = trendingResult.data;
      renderTrending(trendingContainer);
    }
  } catch (e) {
    if (state.trending) renderTrending(trendingContainer);
  }
}

function renderGlobalStats(container) {
  const g = state.globalData;
  if (!g) return;

  const sym = CURRENCY_SYMBOLS[state.currency] || '$';
  const cap = g.total_market_cap?.[state.currency] || g.total_market_cap?.usd || 0;
  const vol = g.total_volume?.[state.currency] || g.total_volume?.usd || 0;
  const change = g.market_cap_change_percentage_24h_usd || 0;
  const btcDom = g.market_cap_percentage?.btc || 0;
  const ethDom = g.market_cap_percentage?.eth || 0;

  const topCoins = Object.entries(g.market_cap_percentage || {}).slice(0, 6);
  const otherDom = 100 - topCoins.reduce((sum, [, v]) => sum + v, 0);

  container.innerHTML = `
    <div class="global-stats-grid">
      <div class="stat-card">
        <div class="stat-label">Total Market Cap</div>
        <div class="stat-value">${sym}${formatCompact(cap)}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">24h Volume</div>
        <div class="stat-value">${sym}${formatCompact(vol)}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">24h Change</div>
        <div class="stat-value ${change >= 0 ? 'up' : 'down'}">${change >= 0 ? '+' : ''}${change.toFixed(2)}%</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Active Cryptos</div>
        <div class="stat-value">${(g.active_cryptocurrencies || 0).toLocaleString()}</div>
      </div>
      <div class="stat-card stat-card-wide">
        <div class="stat-label">Market Dominance</div>
        <div class="dominance-bars">
          ${topCoins.map(([, pct], i) => `<div class="dominance-segment" style="width: ${pct}%; background: ${DOMINANCE_COLORS[i]}"></div>`).join('')}
          <div class="dominance-segment" style="width: ${Math.max(otherDom, 0)}%; background: ${DOMINANCE_COLORS[7]}"></div>
        </div>
        <div class="dominance-legend">
          ${topCoins.map(([name, pct], i) => `<span><span class="legend-dot" style="background: ${DOMINANCE_COLORS[i]}"></span>${name.toUpperCase()} ${pct.toFixed(1)}%</span>`).join('')}
        </div>
      </div>
    </div>
  `;
}

function renderTrending(container) {
  if (!state.trending || state.trending.length === 0) {
    container.innerHTML = '<div class="empty-state"><p>No trending data available</p></div>';
    return;
  }

  container.innerHTML = state.trending.map((coin, i) => {
    const inWatchlist = isInWatchlist(coin.id);
    return `
      <div class="trending-card" data-coin-id="${coin.id}">
        <span class="trending-rank">${i + 1}</span>
        ${coin.thumb ? `<img class="trending-icon" src="${coin.thumb}" alt="${coin.name}" loading="lazy">` : ''}
        <div class="trending-info">
          <div class="trending-name">${coin.name}</div>
          <div class="trending-symbol">${coin.symbol} ${coin.market_cap_rank ? `· #${coin.market_cap_rank}` : ''}</div>
        </div>
        <div class="trending-action">
          <button class="coin-action-btn ${inWatchlist ? 'starred' : ''}" data-coin-id="${coin.id}" data-action="toggle-watchlist" title="${inWatchlist ? 'Remove from watchlist' : 'Add to watchlist'}" aria-label="${inWatchlist ? 'Remove' : 'Add'} ${coin.name}">
            <svg width="14" height="14" viewBox="0 0 24 24" ${inWatchlist ? 'fill="currentColor"' : 'fill="none"'} stroke="currentColor" stroke-width="2">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
            </svg>
          </button>
        </div>
      </div>
    `;
  }).join('');

  // Click handlers
  container.querySelectorAll('.trending-card').forEach(card => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('[data-action="toggle-watchlist"]')) {
        const coinId = e.target.closest('[data-coin-id]').dataset.coinId;
        if (isInWatchlist(coinId)) removeFromWatchlist(coinId);
        else addToWatchlist(coinId);
        renderTrending(container);
        return;
      }
      openCoinDetail(card.dataset.coinId);
    });
  });
}

// ============================================================
// Alerts Rendering
// ============================================================
function renderAlerts() {
  const container = document.getElementById('alerts-container');
  const sym = CURRENCY_SYMBOLS[state.currency] || '$';

  if (state.alerts.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.3">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
          <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
        </svg>
        <p>No alerts set</p>
        <p class="empty-hint">Create price alerts to get notified when coins hit your targets</p>
      </div>`;
    return;
  }

  container.innerHTML = state.alerts.map(alert => {
    const coin = state.cache[alert.coinId];
    const coinName = coin?.name || alert.coinId;
    const icon = alert.type === 'above' ? '📈' : alert.type === 'below' ? '📉' : alert.direction === 'up' ? '📈' : '📉';

    let condition;
    if (alert.type === 'percent_change') {
      condition = `${alert.direction === 'up' ? '↑' : '↓'} ${alert.targetPercent}% (24h)`;
    } else {
      condition = `${alert.type === 'above' ? '≥' : '≤'} ${sym}${formatPrice(alert.targetPrice)}`;
    }

    return `
      <div class="alert-card" data-alert-id="${alert.id}">
        <span class="alert-icon">${icon}</span>
        <div class="alert-info">
          <span class="alert-coin-name">${coinName} (${(coin?.symbol || alert.coinId).toUpperCase()})</span>
          <span class="alert-condition">${condition}</span>
        </div>
        <span class="alert-status ${alert.triggered ? 'triggered' : 'active'}">${alert.triggered ? 'Triggered' : 'Active'}</span>
        <button class="coin-action-btn alert-delete" data-alert-id="${alert.id}" title="Delete alert" aria-label="Delete alert">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
    `;
  }).join('');

  container.querySelectorAll('.alert-delete').forEach(btn => {
    btn.addEventListener('click', () => deleteAlert(btn.dataset.alertId));
  });
}

async function deleteAlert(alertId) {
  state.alerts = state.alerts.filter(a => a.id !== alertId);
  await chrome.storage.local.set({ cryptoglance_alerts: state.alerts });
  renderAlerts();
  showToast('Alert deleted');

  if (window.EngagementTracker) window.EngagementTracker.trackFeature('delete_alert');
}

// ============================================================
// Search
// ============================================================
function initSearch() {
  const input = document.getElementById('search-input');
  const clearBtn = document.getElementById('search-clear');

  input.addEventListener('input', () => {
    const query = input.value.trim();
    clearBtn.classList.toggle('hidden', !query);

    clearTimeout(state.searchDebounce);
    if (query.length >= 1) {
      state.searchDebounce = setTimeout(() => performSearch(query), 350);
    } else {
      document.getElementById('search-results').innerHTML = `
        <div class="empty-state">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.3"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <p>Search for any cryptocurrency</p>
          <p class="empty-hint">Find coins by name or ticker symbol</p>
        </div>`;
    }
  });

  clearBtn.addEventListener('click', () => {
    input.value = '';
    clearBtn.classList.add('hidden');
    input.focus();
    document.getElementById('search-results').innerHTML = `
      <div class="empty-state">
        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.3"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        <p>Search for any cryptocurrency</p>
        <p class="empty-hint">Find coins by name or ticker symbol</p>
      </div>`;
  });
}

async function performSearch(query) {
  const container = document.getElementById('search-results');

  try {
    const result = await chrome.runtime.sendMessage({ type: 'SEARCH_COINS', query });
    if (result?.error) throw new Error(result.error);
    const coins = result?.results || [];

    if (coins.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <p>No results for "${escapeHtml(query)}"</p>
          <p class="empty-hint">Try a different search term</p>
        </div>`;
      return;
    }

    container.innerHTML = coins.map(coin => {
      const inWatchlist = isInWatchlist(coin.id);
      return `
        <div class="search-result-card" data-coin-id="${coin.id}">
          ${coin.thumb ? `<img class="search-thumb" src="${coin.thumb}" alt="${coin.name}" loading="lazy">` : `<div class="coin-icon-placeholder" style="width:28px;height:28px;font-size:0.65rem;">${coin.symbol?.substring(0, 2) || '?'}</div>`}
          <div class="search-info">
            <div class="search-name">${coin.name}</div>
            <div class="search-symbol-rank">
              <span>${coin.symbol?.toUpperCase()}</span>
              ${coin.market_cap_rank ? `<span>#${coin.market_cap_rank}</span>` : ''}
            </div>
          </div>
          <button class="coin-action-btn ${inWatchlist ? 'starred' : ''}" data-coin-id="${coin.id}" data-action="toggle-watchlist" title="${inWatchlist ? 'In watchlist' : 'Add to watchlist'}" aria-label="${inWatchlist ? 'Remove' : 'Add'} ${coin.name}">
            <svg width="14" height="14" viewBox="0 0 24 24" ${inWatchlist ? 'fill="currentColor"' : 'fill="none"'} stroke="currentColor" stroke-width="2">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
            </svg>
          </button>
        </div>`;
    }).join('');

    // Handlers
    container.querySelectorAll('.search-result-card').forEach(card => {
      card.addEventListener('click', (e) => {
        const actionBtn = e.target.closest('[data-action="toggle-watchlist"]');
        if (actionBtn) {
          const coinId = actionBtn.dataset.coinId;
          if (isInWatchlist(coinId)) removeFromWatchlist(coinId);
          else addToWatchlist(coinId);
          // Re-render search to update star state
          performSearch(document.getElementById('search-input').value.trim());
          return;
        }
        openCoinDetail(card.dataset.coinId);
      });
    });

    if (window.EngagementTracker) window.EngagementTracker.trackFeature('search');
  } catch (e) {
    container.innerHTML = `<div class="empty-state"><p>Search failed</p><p class="empty-hint">${escapeHtml(e.message)}</p></div>`;
  }
}

async function checkPendingSearch() {
  const data = await chrome.storage.local.get('cryptoglance_pending_search');
  if (data.cryptoglance_pending_search) {
    switchTab('search');
    const input = document.getElementById('search-input');
    input.value = data.cryptoglance_pending_search;
    document.getElementById('search-clear').classList.remove('hidden');
    performSearch(data.cryptoglance_pending_search);
    await chrome.storage.local.remove('cryptoglance_pending_search');
  }
}

// ============================================================
// Coin Detail Modal
// ============================================================
async function openCoinDetail(coinId) {
  const modal = document.getElementById('coin-detail-modal');
  const body = document.getElementById('coin-detail-body');
  modal.classList.remove('hidden');
  body.innerHTML = '<div class="loading-skeleton"><div class="skeleton-card skeleton-wide"></div></div>';

  try {
    const result = await chrome.runtime.sendMessage({ type: 'FETCH_COIN_DETAIL', coinId });
    const coin = result?.data;
    if (!coin) throw new Error('No data');

    const sym = CURRENCY_SYMBOLS[state.currency] || '$';
    const price = coin.market_data?.current_price?.[state.currency] || 0;
    const change24h = coin.market_data?.price_change_percentage_24h || 0;
    const marketCap = coin.market_data?.market_cap?.[state.currency] || 0;
    const volume = coin.market_data?.total_volume?.[state.currency] || 0;
    const high24 = coin.market_data?.high_24h?.[state.currency] || 0;
    const low24 = coin.market_data?.low_24h?.[state.currency] || 0;
    const ath = coin.market_data?.ath?.[state.currency] || 0;
    const athChange = coin.market_data?.ath_change_percentage?.[state.currency] || 0;
    const circulatingSupply = coin.market_data?.circulating_supply || 0;
    const maxSupply = coin.market_data?.max_supply;
    const change7d = coin.market_data?.price_change_percentage_7d || 0;
    const change30d = coin.market_data?.price_change_percentage_30d || 0;

    document.getElementById('coin-detail-title').textContent = coin.name;

    body.innerHTML = `
      <div class="detail-header">
        ${coin.image?.large ? `<img class="detail-icon" src="${coin.image.large}" alt="${coin.name}">` : ''}
        <div class="detail-title">
          <div class="detail-name">${coin.name}</div>
          <div class="detail-symbol">${coin.symbol} ${coin.market_cap_rank ? `· Rank #${coin.market_cap_rank}` : ''}</div>
        </div>
      </div>

      <div class="detail-price-block">
        <div class="detail-price">${sym}${formatPrice(price)}</div>
        <div class="detail-change ${change24h >= 0 ? 'up' : 'down'}" style="color: var(--${change24h >= 0 ? 'success' : 'danger'})">
          ${change24h >= 0 ? '▲' : '▼'} ${Math.abs(change24h).toFixed(2)}% (24h)
        </div>
      </div>

      <div class="detail-chart">
        <canvas id="detail-chart-canvas"></canvas>
        <div class="chart-range-btns">
          <button class="chart-range-btn active" data-days="1">1D</button>
          <button class="chart-range-btn" data-days="7">7D</button>
          <button class="chart-range-btn" data-days="30">30D</button>
          <button class="chart-range-btn" data-days="90">90D</button>
          <button class="chart-range-btn" data-days="365">1Y</button>
        </div>
      </div>

      <div class="detail-stats">
        <div class="detail-stat">
          <div class="detail-stat-label">Market Cap</div>
          <div class="detail-stat-value">${sym}${formatCompact(marketCap)}</div>
        </div>
        <div class="detail-stat">
          <div class="detail-stat-label">24h Volume</div>
          <div class="detail-stat-value">${sym}${formatCompact(volume)}</div>
        </div>
        <div class="detail-stat">
          <div class="detail-stat-label">24h High</div>
          <div class="detail-stat-value">${sym}${formatPrice(high24)}</div>
        </div>
        <div class="detail-stat">
          <div class="detail-stat-label">24h Low</div>
          <div class="detail-stat-value">${sym}${formatPrice(low24)}</div>
        </div>
        <div class="detail-stat">
          <div class="detail-stat-label">All-Time High</div>
          <div class="detail-stat-value">${sym}${formatPrice(ath)} <span style="font-size:0.65rem;color:var(--danger)">(${athChange.toFixed(1)}%)</span></div>
        </div>
        <div class="detail-stat">
          <div class="detail-stat-label">Circulating Supply</div>
          <div class="detail-stat-value">${formatCompact(circulatingSupply)} ${coin.symbol?.toUpperCase() || ''}</div>
        </div>
        <div class="detail-stat">
          <div class="detail-stat-label">7d Change</div>
          <div class="detail-stat-value" style="color: var(--${change7d >= 0 ? 'success' : 'danger'})">${change7d >= 0 ? '+' : ''}${change7d.toFixed(2)}%</div>
        </div>
        <div class="detail-stat">
          <div class="detail-stat-label">30d Change</div>
          <div class="detail-stat-value" style="color: var(--${change30d >= 0 ? 'success' : 'danger'})">${change30d >= 0 ? '+' : ''}${change30d.toFixed(2)}%</div>
        </div>
        ${maxSupply ? `
        <div class="detail-stat">
          <div class="detail-stat-label">Max Supply</div>
          <div class="detail-stat-value">${formatCompact(maxSupply)}</div>
        </div>` : ''}
      </div>

      <div class="detail-actions">
        <button class="btn ${isInWatchlist(coinId) ? 'btn-secondary' : 'btn-primary'}" data-action="toggle-watchlist-detail" data-coin-id="${coinId}">
          ${isInWatchlist(coinId) ? '★ In Watchlist' : '☆ Add to Watchlist'}
        </button>
        <button class="btn btn-secondary" data-action="copy-price" data-price="${sym}${formatPrice(price)}" data-name="${coin.name}">
          Copy Price
        </button>
      </div>
    `;

    // Load chart
    loadDetailChart(coinId, 1);

    // Chart range buttons
    body.querySelectorAll('.chart-range-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        body.querySelectorAll('.chart-range-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        loadDetailChart(coinId, parseInt(btn.dataset.days));
      });
    });

    // Action buttons
    body.querySelector('[data-action="toggle-watchlist-detail"]')?.addEventListener('click', (e) => {
      if (isInWatchlist(coinId)) {
        removeFromWatchlist(coinId);
        e.target.textContent = '☆ Add to Watchlist';
        e.target.classList.remove('btn-secondary');
        e.target.classList.add('btn-primary');
      } else {
        addToWatchlist(coinId);
        e.target.textContent = '★ In Watchlist';
        e.target.classList.remove('btn-primary');
        e.target.classList.add('btn-secondary');
      }
    });

    body.querySelector('[data-action="copy-price"]')?.addEventListener('click', async (e) => {
      const priceText = `${e.target.dataset.name}: ${e.target.dataset.price}`;
      await navigator.clipboard.writeText(priceText);
      showToast('Price copied to clipboard');
      if (window.EngagementTracker) window.EngagementTracker.trackFeature('copy_price');
    });

    if (window.EngagementTracker) window.EngagementTracker.trackFeature('coin_detail');
  } catch (e) {
    body.innerHTML = `<div class="empty-state"><p>Failed to load coin details</p><p class="empty-hint">${escapeHtml(e.message)}</p></div>`;
  }
}

async function loadDetailChart(coinId, days) {
  const canvas = document.getElementById('detail-chart-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  try {
    const result = await chrome.runtime.sendMessage({ type: 'FETCH_CHART', coinId, days });
    const chartData = result?.data;
    if (!chartData?.prices) return;

    const prices = chartData.prices.map(([, p]) => p);
    drawChart(ctx, canvas, prices);
  } catch (e) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = '12px Inter, sans-serif';
    ctx.fillStyle = '#9aa0a6';
    ctx.textAlign = 'center';
    ctx.fillText('Chart unavailable', canvas.width / 2, canvas.height / 2);
  }
}

function drawChart(ctx, canvas, prices) {
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.scale(dpr, dpr);

  const w = rect.width;
  const h = rect.height;
  const pad = 4;

  ctx.clearRect(0, 0, w, h);

  if (prices.length < 2) return;

  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const range = max - min || 1;
  const isUp = prices[prices.length - 1] >= prices[0];

  // Draw gradient fill
  const gradient = ctx.createLinearGradient(0, 0, 0, h);
  if (isUp) {
    gradient.addColorStop(0, 'rgba(16, 185, 129, 0.15)');
    gradient.addColorStop(1, 'rgba(16, 185, 129, 0)');
  } else {
    gradient.addColorStop(0, 'rgba(239, 68, 68, 0.15)');
    gradient.addColorStop(1, 'rgba(239, 68, 68, 0)');
  }

  ctx.beginPath();
  prices.forEach((p, i) => {
    const x = pad + (i / (prices.length - 1)) * (w - pad * 2);
    const y = pad + (1 - (p - min) / range) * (h - pad * 2);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });

  // Fill area
  const lastX = pad + (w - pad * 2);
  ctx.lineTo(lastX, h);
  ctx.lineTo(pad, h);
  ctx.closePath();
  ctx.fillStyle = gradient;
  ctx.fill();

  // Draw line
  ctx.beginPath();
  prices.forEach((p, i) => {
    const x = pad + (i / (prices.length - 1)) * (w - pad * 2);
    const y = pad + (1 - (p - min) / range) * (h - pad * 2);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = isUp ? '#10b981' : '#ef4444';
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

// ============================================================
// Settings Modal
// ============================================================
function initSettings() {
  const btn = document.getElementById('btn-settings');
  btn.addEventListener('click', () => openSettingsModal());

  document.getElementById('btn-save-settings').addEventListener('click', saveSettingsFromModal);

  // Alert type toggle
  document.getElementById('alert-type').addEventListener('change', (e) => {
    const isPct = e.target.value === 'percent_change';
    document.getElementById('alert-price-group').classList.toggle('hidden', isPct);
    document.getElementById('alert-percent-group').classList.toggle('hidden', !isPct);
  });
}

function openSettingsModal() {
  const modal = document.getElementById('settings-modal');
  document.getElementById('setting-currency').value = state.currency;
  document.getElementById('setting-theme').value = state.settings.theme || 'system';
  document.getElementById('setting-notifications').checked = state.settings.notificationsEnabled !== false;
  document.getElementById('setting-sparkline').checked = state.settings.sparklineEnabled !== false;
  document.getElementById('setting-change-format').value = state.settings.changeFormat || 'percent';
  modal.classList.remove('hidden');

  if (window.EngagementTracker) window.EngagementTracker.trackFeature('settings');
}

async function saveSettingsFromModal() {
  const newCurrency = document.getElementById('setting-currency').value;
  const currencyChanged = newCurrency !== state.currency;

  state.currency = newCurrency;
  state.settings.theme = document.getElementById('setting-theme').value;
  state.settings.notificationsEnabled = document.getElementById('setting-notifications').checked;
  state.settings.sparklineEnabled = document.getElementById('setting-sparkline').checked;
  state.settings.changeFormat = document.getElementById('setting-change-format').value;

  await chrome.storage.local.set({
    cryptoglance_currency: state.currency,
    cryptoglance_settings: state.settings
  });

  applyTheme();
  closeModal('settings');
  showToast('Settings saved');

  if (currencyChanged) {
    chrome.runtime.sendMessage({ type: 'FETCH_PRICES' }).catch(() => {});
    if (window.EngagementTracker) window.EngagementTracker.trackFeature('change_currency');
  }

  renderWatchlist();
  renderPortfolio();
}

async function saveSettings() {
  state.settings.sortBy = state.sortBy;
  state.settings.sortDir = state.sortDir;
  await chrome.storage.local.set({ cryptoglance_settings: state.settings });
}

// ============================================================
// Holding Modal
// ============================================================
function initHoldingModal() {
  document.getElementById('btn-add-holding').addEventListener('click', () => {
    resetHoldingModal();
    document.getElementById('holding-modal').classList.remove('hidden');
  });

  document.getElementById('btn-save-holding').addEventListener('click', saveHoldingFromModal);

  // Coin search in holding modal
  const input = document.getElementById('holding-coin-search');
  const resultsDiv = document.getElementById('holding-coin-results');

  input.addEventListener('input', () => {
    const q = input.value.trim();
    clearTimeout(state.holdingSearchDebounce);
    if (q.length >= 1) {
      state.holdingSearchDebounce = setTimeout(async () => {
        const result = await chrome.runtime.sendMessage({ type: 'SEARCH_COINS', query: q });
        const coins = result?.results || [];
        renderDropdownResults(resultsDiv, coins, 'holding');
      }, 350);
    } else {
      resultsDiv.classList.add('hidden');
    }
  });
}

function resetHoldingModal() {
  document.getElementById('holding-coin-search').value = '';
  document.getElementById('holding-coin-id').value = '';
  document.getElementById('holding-amount').value = '';
  document.getElementById('holding-buy-price').value = '';
  document.getElementById('holding-selected-coin').classList.add('hidden');
  document.getElementById('holding-coin-results').classList.add('hidden');
}

async function saveHoldingFromModal() {
  const coinId = document.getElementById('holding-coin-id').value;
  const amount = document.getElementById('holding-amount').value;
  const buyPrice = document.getElementById('holding-buy-price').value;

  if (!coinId) {
    showToast('Please select a coin', 'error');
    return;
  }
  if (!amount || parseFloat(amount) <= 0) {
    showToast('Please enter a valid amount', 'error');
    return;
  }

  await addHolding(coinId, amount, buyPrice || null);
  closeModal('holding');
}

// ============================================================
// Alert Modal
// ============================================================
function initAlertModal() {
  document.getElementById('btn-create-alert').addEventListener('click', () => {
    resetAlertModal();
    document.getElementById('alert-modal').classList.remove('hidden');
  });

  document.getElementById('btn-save-alert').addEventListener('click', saveAlertFromModal);

  // Coin search in alert modal
  const input = document.getElementById('alert-coin-search');
  const resultsDiv = document.getElementById('alert-coin-results');

  input.addEventListener('input', () => {
    const q = input.value.trim();
    clearTimeout(state.alertSearchDebounce);
    if (q.length >= 1) {
      state.alertSearchDebounce = setTimeout(async () => {
        const result = await chrome.runtime.sendMessage({ type: 'SEARCH_COINS', query: q });
        const coins = result?.results || [];
        renderDropdownResults(resultsDiv, coins, 'alert');
      }, 350);
    } else {
      resultsDiv.classList.add('hidden');
    }
  });
}

function resetAlertModal() {
  document.getElementById('alert-coin-search').value = '';
  document.getElementById('alert-coin-id').value = '';
  document.getElementById('alert-target-price').value = '';
  document.getElementById('alert-target-percent').value = '';
  document.getElementById('alert-type').value = 'above';
  document.getElementById('alert-selected-coin').classList.add('hidden');
  document.getElementById('alert-coin-results').classList.add('hidden');
  document.getElementById('alert-price-group').classList.remove('hidden');
  document.getElementById('alert-percent-group').classList.add('hidden');
  document.querySelector('input[name="alert-direction"][value="up"]').checked = true;
}

async function saveAlertFromModal() {
  const coinId = document.getElementById('alert-coin-id').value;
  const type = document.getElementById('alert-type').value;

  if (!coinId) {
    showToast('Please select a coin', 'error');
    return;
  }

  const alert = {
    id: `a_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    coinId,
    type,
    triggered: false,
    createdAt: new Date().toISOString()
  };

  if (type === 'percent_change') {
    const pct = document.getElementById('alert-target-percent').value;
    if (!pct || parseFloat(pct) <= 0) {
      showToast('Please enter a valid percentage', 'error');
      return;
    }
    alert.targetPercent = parseFloat(pct);
    alert.direction = document.querySelector('input[name="alert-direction"]:checked').value;
  } else {
    const price = document.getElementById('alert-target-price').value;
    if (!price || parseFloat(price) <= 0) {
      showToast('Please enter a valid price', 'error');
      return;
    }
    alert.targetPrice = parseFloat(price);
  }

  // Add coin to watchlist if not there (for price tracking)
  if (!state.watchlist.includes(coinId)) {
    await addToWatchlist(coinId);
  }

  state.alerts.push(alert);
  await chrome.storage.local.set({ cryptoglance_alerts: state.alerts });

  closeModal('alert');
  renderAlerts();
  showToast('Alert created');

  if (window.EngagementTracker) window.EngagementTracker.trackFeature('create_alert');
}

// ============================================================
// Dropdown Results (shared for holding & alert modals)
// ============================================================
function renderDropdownResults(container, coins, modalType) {
  if (coins.length === 0) {
    container.classList.add('hidden');
    return;
  }

  container.innerHTML = coins.slice(0, 8).map(coin => `
    <div class="dropdown-item" data-coin-id="${coin.id}" data-coin-name="${escapeHtml(coin.name)}" data-coin-symbol="${escapeHtml(coin.symbol || '')}" data-coin-thumb="${coin.thumb || ''}">
      ${coin.thumb ? `<img src="${coin.thumb}" alt="" width="20" height="20">` : ''}
      <span>${coin.name} <span style="color: var(--text-tertiary)">(${(coin.symbol || '').toUpperCase()})</span></span>
    </div>
  `).join('');

  container.classList.remove('hidden');

  container.querySelectorAll('.dropdown-item').forEach(item => {
    item.addEventListener('click', () => {
      const coinId = item.dataset.coinId;
      const coinName = item.dataset.coinName;
      const coinSymbol = item.dataset.coinSymbol;
      const coinThumb = item.dataset.coinThumb;

      document.getElementById(`${modalType}-coin-id`).value = coinId;
      document.getElementById(`${modalType}-coin-search`).value = '';
      container.classList.add('hidden');

      const selected = document.getElementById(`${modalType}-selected-coin`);
      selected.innerHTML = `${coinThumb ? `<img src="${coinThumb}" alt="">` : ''} ${coinName} (${coinSymbol.toUpperCase()})`;
      selected.classList.remove('hidden');
    });
  });
}

// ============================================================
// Modal Management
// ============================================================
function initModals() {
  // Close buttons and overlays
  document.querySelectorAll('[data-close]').forEach(el => {
    el.addEventListener('click', () => closeModal(el.dataset.close));
  });

  // Escape key
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal:not(.hidden)').forEach(modal => {
        const name = modal.id.replace('-modal', '');
        closeModal(name);
      });
    }
  });
}

function closeModal(name) {
  document.getElementById(`${name}-modal`)?.classList.add('hidden');
}

// ============================================================
// Toast Notifications
// ============================================================
function showToast(message, type = '') {
  let container = document.querySelector('.toast-container');
  if (!container) {
    container = document.createElement('div');
    container.className = 'toast-container';
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(8px)';
    toast.style.transition = 'opacity 300ms, transform 300ms';
    setTimeout(() => toast.remove(), 300);
  }, 2500);
}

// ============================================================
// Formatting Utilities
// ============================================================
function formatPrice(num) {
  if (num === null || num === undefined) return '—';
  if (num >= 1000) return num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (num >= 1) return num.toFixed(2);
  if (num >= 0.01) return num.toFixed(4);
  if (num >= 0.0001) return num.toFixed(6);
  return num.toFixed(8);
}

function formatCompact(num) {
  if (num === null || num === undefined) return '—';
  if (num >= 1e12) return (num / 1e12).toFixed(2) + 'T';
  if (num >= 1e9) return (num / 1e9).toFixed(2) + 'B';
  if (num >= 1e6) return (num / 1e6).toFixed(2) + 'M';
  if (num >= 1e3) return (num / 1e3).toFixed(2) + 'K';
  if (num >= 1) return num.toFixed(2);
  if (num >= 0.01) return num.toFixed(4);
  return num.toFixed(8);
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
