/**
 * 《箭弦清音 · ArrowChime》微信小游戏 IAA 流量主广告管理器（支持微信小游戏 & 抖音小游戏 tt.* 自动适配）
 *  - 未配置广告位时严格返回 rewarded: false（绝不免费送奖励，由调用方切换为音符币兑换或隐藏入口）
 *  - 激励视频加载失败 / 无填充时温柔降级放行，但严格限制每日最多兜底 3 次（防止断网刷奖励）
 *  - 完整回调广告生命周期事件：ad_show / ad_complete / ad_cancel / ad_fail / ad_fallback
 *  - 底部 Banner 精准停靠屏幕安全隔离区；插屏前 10 关零打扰、每 3 关且 ≥180s 冷却
 */

const defaultApi = typeof wx !== 'undefined' ? wx : typeof tt !== 'undefined' ? tt : null;
const FALLBACK_STORAGE_KEY = 'arrowchime_ad_fallback_v1';

export const MAX_DAILY_AD_FALLBACK = 3;

export const MG_AD_CONFIG = {
  /** 填入微信小游戏流量主生成的 adUnitId 并将 enabled 设为 true 即可上线变现 */
  enabled: false,
  rewardedUnitId: '',
  bannerUnitId: '',
  interstitialUnitId: '',
  interstitialMinClearedLevels: 10,
  interstitialCooldownSec: 180,
  interstitialEveryLevels: 3,
  maxDailyFallback: MAX_DAILY_AD_FALLBACK,
};

function getGlobalTodayStr(nowTs = Date.now()) {
  const shifted = new Date(nowTs + 8 * 3600000);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export class MiniGameAdManager {
  constructor(config = MG_AD_CONFIG, options = {}) {
    this.config = { ...MG_AD_CONFIG, ...(config || {}) };
    this.api = options.api !== undefined ? options.api : defaultApi;
    this.onEvent = typeof options.onEvent === 'function' ? options.onEvent : null;
    this.nowProvider = typeof options.now === 'function' ? options.now : () => Date.now();
    this.storage = options.storage || {
      load: () => {
        try {
          return this.api && typeof this.api.getStorageSync === 'function'
            ? this.api.getStorageSync(FALLBACK_STORAGE_KEY) || null
            : null;
        } catch {
          return null;
        }
      },
      save: (v) => {
        try {
          if (this.api && typeof this.api.setStorageSync === 'function') {
            this.api.setStorageSync(FALLBACK_STORAGE_KEY, v);
          }
        } catch {}
      },
    };
    this.rewardedAd = null;
    this.bannerAd = null;
    this.interstitialAd = null;
    this._rewardResolver = null;
    this._showingRewarded = false;
    this._bannerDesired = false;
    this._bannerVisible = false;
    this._activeScene = '';
    this._lastInterstitialTs = 0;
    this._clearsSinceInterstitial = 0;
    this._fallbackRecord = this._loadFallbackRecord();
  }

  _emit(eventName, payload = {}) {
    try {
      this.onEvent?.(eventName, payload);
    } catch {}
  }

  _loadFallbackRecord() {
    const today = getGlobalTodayStr(this.nowProvider());
    const raw = this.storage.load();
    if (raw && typeof raw === 'object' && raw.date === today) {
      return { date: today, used: Math.max(0, Number(raw.used) || 0) };
    }
    return { date: today, used: 0 };
  }

  _consumeFallbackQuota() {
    const today = getGlobalTodayStr(this.nowProvider());
    if (!this._fallbackRecord || this._fallbackRecord.date !== today) {
      this._fallbackRecord = { date: today, used: 0 };
    }
    const maxCap = Math.max(0, Number(this.config.maxDailyFallback ?? MAX_DAILY_AD_FALLBACK));
    if (this._fallbackRecord.used >= maxCap) {
      return false;
    }
    this._fallbackRecord.used += 1;
    this.storage.save(this._fallbackRecord);
    return true;
  }

  getRemainingFallbackCount() {
    const today = getGlobalTodayStr(this.nowProvider());
    if (!this._fallbackRecord || this._fallbackRecord.date !== today) {
      this._fallbackRecord = { date: today, used: 0 };
    }
    const maxCap = Math.max(0, Number(this.config.maxDailyFallback ?? MAX_DAILY_AD_FALLBACK));
    return Math.max(0, maxCap - this._fallbackRecord.used);
  }

  isEnabled() {
    return Boolean(this.config.enabled && this.api);
  }

  hasRewardedAd() {
    return Boolean(
      this.isEnabled() &&
        this.config.rewardedUnitId &&
        typeof this.api.createRewardedVideoAd === 'function'
    );
  }

  init(screenWidth = 375, screenHeight = 667, safeBottom = 0) {
    if (!this.isEnabled()) return;

    if (this.config.rewardedUnitId && typeof this.api.createRewardedVideoAd === 'function') {
      try {
        this.rewardedAd = this.api.createRewardedVideoAd({ adUnitId: this.config.rewardedUnitId });
        this.rewardedAd.onError?.((err) => {
          this._emit('ad_fail', {
            type: 'rewarded',
            scene: this._activeScene || 'preload',
            code: err && err.errCode ? Number(err.errCode) : 0,
          });
        });
        this.rewardedAd.onClose?.((res) => {
          const completed = Boolean((res && res.isEnded) || res === undefined);
          const scene = this._activeScene || 'unknown';
          this._activeScene = '';
          this._showingRewarded = false;
          this._applyBannerVisibility();
          this._emit(completed ? 'ad_complete' : 'ad_cancel', { type: 'rewarded', scene });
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

    if (this.config.bannerUnitId && typeof this.api.createBannerAd === 'function') {
      try {
        const bw = Math.min(320, Math.max(300, screenWidth - 20));
        this.bannerAd = this.api.createBannerAd({
          adUnitId: this.config.bannerUnitId,
          style: {
            left: Math.floor((screenWidth - bw) * 0.5),
            top: Math.max(0, screenHeight - 80 - safeBottom),
            width: bw,
          },
        });
        this.bannerAd.onResize?.((size) => {
          if (this.bannerAd && size && size.height) {
            this.bannerAd.style.top = Math.max(0, screenHeight - size.height - safeBottom);
          }
        });
        this.bannerAd.onError?.(() => {});
        // 严禁 init() 时盲目 show() 遮挡首页 32 字健康忠告或弹窗：统一由 setBannerVisible() 按场景显隐！
        this._bannerVisible = false;
        this._applyBannerVisibility();
      } catch {
        this.bannerAd = null;
      }
    }

    if (this.config.interstitialUnitId && typeof this.api.createInterstitialAd === 'function') {
      try {
        this.interstitialAd = this.api.createInterstitialAd({ adUnitId: this.config.interstitialUnitId });
        this.interstitialAd.onError?.(() => {});
      } catch {
        this.interstitialAd = null;
      }
    }
  }

  _applyBannerVisibility() {
    if (!this.bannerAd) return;
    const shouldShow = Boolean(this._bannerDesired && !this._showingRewarded);
    if (shouldShow === this._bannerVisible) return;
    this._bannerVisible = shouldShow;
    try {
      if (shouldShow) {
        Promise.resolve(this.bannerAd.show?.()).catch(() => {
          this._bannerVisible = false;
        });
      } else {
        this.bannerAd.hide?.();
      }
    } catch {
      this._bannerVisible = false;
    }
  }

  /** 场景级 Banner 显隐控制：仅在正常局内且无弹窗/无 L1 健康忠告时展示，首页与任意弹窗强制隐藏 */
  setBannerVisible(visible) {
    this._bannerDesired = Boolean(visible);
    this._applyBannerVisibility();
  }

  destroy() {
    this._bannerDesired = false;
    this._bannerVisible = false;
    if (this.bannerAd) {
      try {
        this.bannerAd.hide?.();
        this.bannerAd.destroy?.();
      } catch {}
      this.bannerAd = null;
    }
  }

  resizeBanner(screenWidth = 375, screenHeight = 667, safeBottom = 0) {
    if (!this.bannerAd || !this.bannerAd.style) return;
    try {
      const bw = Math.min(320, Math.max(300, screenWidth - 20));
      this.bannerAd.style.width = bw;
      this.bannerAd.style.left = Math.floor((screenWidth - bw) * 0.5);
      const bh = this.bannerAd.style.realHeight || this.bannerAd.style.height || 80;
      this.bannerAd.style.top = Math.max(0, screenHeight - bh - safeBottom);
    } catch {}
  }

  showRewardedVideo(scene = 'reward') {
    // 未配置有效广告位时绝不免费发奖！
    if (!this.hasRewardedAd() || !this.rewardedAd) {
      return Promise.resolve({ ok: false, rewarded: false, fallback: false, reason: 'unconfigured', source: 'none' });
    }
    // 并发防重入锁：已有激励视频展示中绝不覆盖 _rewardResolver！
    if (this._showingRewarded) {
      return Promise.resolve({ ok: false, rewarded: false, fallback: false, reason: 'busy', source: 'none' });
    }
    this._showingRewarded = true;
    this._activeScene = scene;
    this._applyBannerVisibility();
    this._emit('ad_show', { type: 'rewarded', scene });
    return new Promise((resolve) => {
      this._rewardResolver = resolve;
      const handleFailure = (err) => {
        this._rewardResolver = null;
        this._showingRewarded = false;
        this._activeScene = '';
        this._applyBannerVisibility();
        this._emit('ad_fail', {
          type: 'rewarded',
          scene,
          code: err && err.errCode ? Number(err.errCode) : -1,
        });
        // 加载失败兜底每日限次，既不卡死玩家也杜绝断网无限刷！
        if (this._consumeFallbackQuota()) {
          this._emit('ad_fallback', {
            type: 'rewarded',
            scene,
            remainingFallback: this.getRemainingFallbackCount(),
          });
          resolve({ ok: true, rewarded: true, fallback: true, error: 'load_failed', source: 'fallback' });
        } else {
          resolve({ ok: false, rewarded: false, fallback: false, error: 'fallback_limit', source: 'none' });
        }
      };

      try {
        Promise.resolve(this.rewardedAd.show()).catch(() =>
          Promise.resolve(this.rewardedAd.load())
            .then(() => this.rewardedAd.show())
            .catch(handleFailure)
        );
      } catch (err) {
        handleFailure(err);
      }
    });
  }

  maybeShowInterstitial(mode, totalLevelsCleared = 0) {
    if (!this.interstitialAd || !this.isEnabled()) return false;
    if (mode === 'rush' || mode === 'concert' || mode === 'tower' || mode === 'season' || mode === 'endgame') return false;
    if ((totalLevelsCleared || 0) < (this.config.interstitialMinClearedLevels ?? 10)) return false;

    this._clearsSinceInterstitial++;
    const now = this.nowProvider();
    const elapsedSec = (now - this._lastInterstitialTs) / 1000;
    if (
      this._clearsSinceInterstitial < this.config.interstitialEveryLevels ||
      elapsedSec < this.config.interstitialCooldownSec
    ) {
      return false;
    }
    this._clearsSinceInterstitial = 0;
    this._lastInterstitialTs = now;
    this._emit('ad_show', { type: 'interstitial', scene: 'next_level' });
    this.interstitialAd.show().catch(() => {
      this._emit('ad_fail', { type: 'interstitial', scene: 'next_level' });
    });
    return true;
  }
}
