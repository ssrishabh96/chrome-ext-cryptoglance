/**
 * CryptoGlance — Engagement Tracker
 * Lightweight usage-analytics module (100% local, no external calls).
 * Tracks feature adoption, session patterns, and retention signals.
 */

const EngagementTracker = {
  STORAGE_KEY: 'cryptoglance_engagement',

  async getData() {
    const result = await chrome.storage.local.get(this.STORAGE_KEY);
    return result[this.STORAGE_KEY] || {
      installDate: null,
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
        copy_price: 0, share_coin: 0, search: 0, settings: 0
      },
      streaks: {
        current: 0,
        longest: 0,
        lastActiveDate: null
      },
      milestones: {
        first_refresh: false,
        first_alert: false,
        first_portfolio: false,
        first_search: false,
        ten_refreshes: false,
        power_user: false,
        week_streak: false,
        alert_triggered: false
      }
    };
  },

  async save(data) {
    await chrome.storage.local.set({ [this.STORAGE_KEY]: data });
  },

  async trackOpen() {
    const data = await this.getData();
    data.totalOpens++;

    const today = new Date().toISOString().split('T')[0];
    data.sessionsPerDay[today] = (data.sessionsPerDay[today] || 0) + 1;

    // Streak tracking
    if (data.streaks.lastActiveDate !== today) {
      const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
      if (data.streaks.lastActiveDate === yesterday) {
        data.streaks.current++;
      } else if (data.streaks.lastActiveDate) {
        data.streaks.current = 1;
      } else {
        data.streaks.current = 1;
      }
      data.streaks.longest = Math.max(data.streaks.longest, data.streaks.current);
      data.streaks.lastActiveDate = today;
      if (data.streaks.current >= 7) data.milestones.week_streak = true;
    }

    await this.save(data);
    return data;
  },

  async trackFeature(feature) {
    const data = await this.getData();
    if (data.featureUsage[feature] !== undefined) {
      data.featureUsage[feature]++;
    }

    // Update totals based on feature
    if (feature === 'refresh') {
      data.totalRefreshes++;
      data.milestones.first_refresh = true;
      if (data.totalRefreshes >= 10) data.milestones.ten_refreshes = true;
    }
    if (feature === 'create_alert') {
      data.milestones.first_alert = true;
    }
    if (feature === 'add_holding') {
      data.totalPortfolioEdits++;
      data.milestones.first_portfolio = true;
    }
    if (feature === 'remove_holding') {
      data.totalPortfolioEdits++;
    }
    if (feature === 'search') {
      data.totalSearches++;
      data.milestones.first_search = true;
    }
    if (feature === 'coin_detail') {
      data.totalCoinViews++;
    }

    // Power user: used 10+ distinct features
    const featuresUsed = Object.values(data.featureUsage).filter(v => v > 0).length;
    if (featuresUsed >= 10) data.milestones.power_user = true;

    await this.save(data);
  },

  async setInstallDate() {
    const data = await this.getData();
    if (!data.installDate) {
      data.installDate = new Date().toISOString();
      await this.save(data);
    }
  },

  async getRetentionSummary() {
    const data = await this.getData();
    const installDate = data.installDate ? new Date(data.installDate) : new Date();
    const daysSinceInstall = Math.floor((Date.now() - installDate.getTime()) / 86400000);
    const activeDays = Object.keys(data.sessionsPerDay).length;

    return {
      daysSinceInstall,
      activeDays,
      retentionRate: daysSinceInstall > 0 ? Math.round((activeDays / daysSinceInstall) * 100) : 100,
      currentStreak: data.streaks.current,
      longestStreak: data.streaks.longest,
      avgSessionsPerDay: activeDays > 0 ? Math.round(data.totalOpens / activeDays * 10) / 10 : 0,
      milestones: data.milestones
    };
  }
};

if (typeof window !== 'undefined') {
  window.EngagementTracker = EngagementTracker;
}
