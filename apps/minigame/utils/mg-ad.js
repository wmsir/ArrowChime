/**
 * 《箭弦清音 · ArrowChime》微信小游戏 IAA 流量主广告管理器（支持微信小游戏 & 抖音小游戏 tt.* 自动适配）
 *  - 激励视频：加载失败 / 无填充时温柔降级放行发奖（绝不卡死失败页！）
 *  - 底部 Banner：精准停靠于屏幕最底部安全隔离区，不遮挡工具栏与棋盘
 *  - 插屏广告：前 10 关新手保护不出插屏；仅在玩家点击「下一关」后按 ≥180s 冷却、每 3 关最多 1 次触发
 */

const api = typeof wx !== 'undefined' ? wx : typeof tt !== 'undefined' ? tt : null;

export const MG_AD_CONFIG = {
  /** 填入微信小游戏流量主生成的 adUnitId 并将 enabled 设为 true 即可上线变现 */
  enabled: false,
  rewardedUnitId: '',
  bannerUnitId: '',
  interstitialUnitId: '',
  interstitialMinClearedLevels: 10,
  interstitialCooldownSec: 180,
  interstitialEveryLevels: 3,
};

export class MiniGameAdManager {
  constructor(config = MG_AD_CONFIG) {
    this.config = { ...MG_AD_CONFIG, ...(config || {}) };
    this.rewardedAd = null;
    this.bannerAd = null;
    this.interstitialAd = null;
    this._rewardResolver = null;
    this._lastInterstitialTs = 0;
    this._clearsSinceInterstitial = 0;
  }

  isEnabled() {
    return Boolean(this.config.enabled && api);
  }

  hasRewardedAd() {
    return Boolean(this.isEnabled() && this.config.rewardedUnitId && typeof api.createRewardedVideoAd === 'function');
  }

  init(screenWidth = 375, screenHeight = 667, safeBottom = 0) {
    if (!this.isEnabled()) return;

    if (this.config.rewardedUnitId && typeof api.createRewardedVideoAd === 'function') {
      try {
        this.rewardedAd = api.createRewardedVideoAd({ adUnitId: this.config.rewardedUnitId });
        this.rewardedAd.onError(() => {});
        this.rewardedAd.onClose((res) => {
          const completed = Boolean((res && res.isEnded) || res === undefined);
          if (this._rewardResolver) {
            const resolve = this._rewardResolver;
            this._rewardResolver = null;
            resolve({ ok: true, rewarded: completed, fallback: false });
          }
        });
      } catch {
        this.rewardedAd = null;
      }
    }

    if (this.config.bannerUnitId && typeof api.createBannerAd === 'function') {
      try {
        const bw = Math.min(320, Math.max(300, screenWidth - 20));
        this.bannerAd = api.createBannerAd({
          adUnitId: this.config.bannerUnitId,
          style: {
            left: Math.floor((screenWidth - bw) * 0.5),
            top: Math.max(0, screenHeight - 80 - safeBottom),
            width: bw,
          },
        });
        this.bannerAd.onResize((size) => {
          if (this.bannerAd && size && size.height) {
            this.bannerAd.style.top = Math.max(0, screenHeight - size.height - safeBottom);
          }
        });
        this.bannerAd.onError(() => {});
        this.bannerAd.show().catch(() => {});
      } catch {
        this.bannerAd = null;
      }
    }

    if (this.config.interstitialUnitId && typeof api.createInterstitialAd === 'function') {
      try {
        this.interstitialAd = api.createInterstitialAd({ adUnitId: this.config.interstitialUnitId });
        this.interstitialAd.onError(() => {});
      } catch {
        this.interstitialAd = null;
      }
    }
  }

  showRewardedVideo() {
    if (!this.hasRewardedAd() || !this.rewardedAd) {
      return Promise.resolve({ ok: true, rewarded: true, fallback: true });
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
              // P0-5 温柔降级放行：拉取失败直接发奖，绝不卡死失败页
              resolve({ ok: true, rewarded: true, fallback: true, error: 'load_failed' });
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
