/**
 * 《箭弦清音 · ArrowChime》微信小程序流量主广告统一管理器（已冻结维护，与小游戏同步防白嫖与兜底限次）
 */

const FALLBACK_STORAGE_KEY = 'arrowchime_mp_ad_fallback_v1';

export const MAX_DAILY_AD_FALLBACK = 3;

export const AD_CONFIG = {
  enabled: false,
  rewardedUnitId: '',
  bannerUnitId: '',
  customUnitId: '',
  interstitialUnitId: '',
  interstitialMinClearedLevels: 10,
  interstitialCooldownSec: 180,
  interstitialEveryLevels: 3,
  showBannerInPlay: true,
  showCustomInVictory: true,
  maxDailyFallback: MAX_DAILY_AD_FALLBACK,
};

function getGlobalTodayStr() {
  const shifted = new Date(Date.now() + 8 * 3600000);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export class MiniProgramAdManager {
  constructor(config = AD_CONFIG) {
    this.config = { ...AD_CONFIG, ...(config || {}) };
    this.rewardedAd = null;
    this.interstitialAd = null;
    this._rewardResolver = null;
    this._lastInterstitialTs = 0;
    this._clearsSinceInterstitial = 0;
  }

  _consumeFallbackQuota() {
    const today = getGlobalTodayStr();
    let rec = { date: today, used: 0 };
    try {
      const saved = typeof wx !== 'undefined' && wx.getStorageSync ? wx.getStorageSync(FALLBACK_STORAGE_KEY) : null;
      if (saved && saved.date === today) rec = { date: today, used: Number(saved.used) || 0 };
    } catch {}
    const cap = Math.max(0, Number(this.config.maxDailyFallback ?? MAX_DAILY_AD_FALLBACK));
    if (rec.used >= cap) return false;
    rec.used += 1;
    try {
      if (typeof wx !== 'undefined' && wx.setStorageSync) wx.setStorageSync(FALLBACK_STORAGE_KEY, rec);
    } catch {}
    return true;
  }

  isEnabled() {
    return Boolean(this.config.enabled && typeof wx !== 'undefined');
  }

  hasRewardedAd() {
    return Boolean(this.isEnabled() && this.config.rewardedUnitId && typeof wx.createRewardedVideoAd === 'function');
  }

  isAdEnabled() {
    return this.hasRewardedAd();
  }

  getBannerUnitId() {
    return this.isEnabled() && this.config.showBannerInPlay && this.config.bannerUnitId
      ? this.config.bannerUnitId
      : '';
  }

  getVictoryCustomUnitId() {
    return this.isEnabled() && this.config.showCustomInVictory && this.config.customUnitId
      ? this.config.customUnitId
      : '';
  }

  init() {
    if (!this.isEnabled()) return;

    if (this.config.rewardedUnitId && typeof wx.createRewardedVideoAd === 'function') {
      try {
        this.rewardedAd = wx.createRewardedVideoAd({ adUnitId: this.config.rewardedUnitId });
        this.rewardedAd.onError(() => {});
        this.rewardedAd.onClose((res) => {
          const completed = Boolean((res && res.isEnded) || res === undefined);
          if (this._rewardResolver) {
            const resolve = this._rewardResolver;
            this._rewardResolver = null;
            resolve({ ok: true, rewarded: completed, fallback: false, source: completed ? 'ad' : 'cancel' });
          }
        });
      } catch {
        this.rewardedAd = null;
      }
    }

    if (this.config.interstitialUnitId && typeof wx.createInterstitialAd === 'function') {
      try {
        this.interstitialAd = wx.createInterstitialAd({ adUnitId: this.config.interstitialUnitId });
        this.interstitialAd.onError(() => {});
      } catch {
        this.interstitialAd = null;
      }
    }
  }

  showRewardedVideo() {
    if (!this.hasRewardedAd() || !this.rewardedAd) {
      return Promise.resolve({ ok: false, rewarded: false, fallback: false, reason: 'unconfigured', source: 'none' });
    }
    return new Promise((resolve) => {
      this._rewardResolver = resolve;
      this.rewardedAd
        .show()
        .catch(() =>
          this.rewardedAd
            .load()
            .then(() => this.rewardedAd.show())
            .catch(() => {
              this._rewardResolver = null;
              if (this._consumeFallbackQuota()) {
                resolve({ ok: true, rewarded: true, fallback: true, error: 'load_failed', source: 'fallback' });
              } else {
                resolve({ ok: false, rewarded: false, fallback: false, error: 'fallback_limit', source: 'none' });
              }
            })
        );
    });
  }

  maybeShowInterstitial(mode, totalLevelsCleared = 0) {
    if (!this.interstitialAd || !this.isEnabled()) return false;
    if (mode === 'rush' || mode === 'concert') return false;
    if ((totalLevelsCleared || 0) < (this.config.interstitialMinClearedLevels ?? 10)) return false;

    this._clearsSinceInterstitial++;
    const now = Date.now();
    const elapsedSec = (now - this._lastInterstitialTs) / 1000;
    if (
      this._clearsSinceInterstitial < this.config.interstitialEveryLevels ||
      elapsedSec < this.config.interstitialCooldownSec
    ) {
      return false;
    }

    this._clearsSinceInterstitial = 0;
    this._lastInterstitialTs = now;
    this.interstitialAd.show().catch(() => {});
    return true;
  }
}
