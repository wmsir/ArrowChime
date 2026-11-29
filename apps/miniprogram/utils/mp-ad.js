/**
 * 《箭弦清音 · ArrowChime》微信小程序流量主广告统一管理器
 *
 * 微信官方广告边界与最佳体验架构：
 *  1. 激励视频广告 (wx.createRewardedVideoAd)：
 *     - 视频播放界面由微信官方全屏托管（不可改样式），但「拉起前的礼遇引导弹框」100% 自定义！
 *     - 仅在用户主动点击复活 / 免费补给道具时先展示美观的画纸主题礼遇弹框，确认后再拉起视频，完整看完即刻发奖。
 *  2. 原生模板广告 (<ad-custom>) / Banner 广告 (<ad>)：
 *     - 摆放位置与外层承托卡片 100% 由开发者自定义（如底栏下方独立安全展位、胜利弹窗下方），且严格与操作按钮隔离防误触。
 *     - 自适应 5 套画纸浅色/深色主题，加载失败或未配置 unitId 时自动零高度折叠归还棋盘空间。
 *  3. 插屏广告 (wx.createInterstitialAd)：
 *     - 弹窗样式由微信官方托管，但展示时机与频控由本模块严控（默认 ≥180 秒冷却、每 3 关最多 1 次，且不打断限时/乐章回放）。
 */

export const AD_CONFIG = {
  /** 总开关：填好微信公众平台流量主生成的 adUnitId 后将 enabled 改为 true 即可一键上线 */
  enabled: false,
  /** 激励视频广告位 ID（用于复活 +1❤️、免费补给反转/撤回） */
  rewardedUnitId: '',
  /** 底部安全隔离区 Banner 广告位 ID（位置：主卡片最底部安全区） */
  bannerUnitId: '',
  /** 原生模板广告位 ID（推荐！可放于底部或通关弹窗下方，与卡片风格最融洽） */
  customUnitId: '',
  /** 插屏广告位 ID（仅通关间隙按频控轻柔展示） */
  interstitialUnitId: '',

  /** 体验保护频控参数（前 10 关零插屏保护，点击「下一关」时才按冷却展示） */
  interstitialMinClearedLevels: 10,
  interstitialCooldownSec: 180,
  interstitialEveryLevels: 3,
  showBannerInPlay: true,
  showCustomInVictory: true,
};

export class MiniProgramAdManager {
  constructor(config = AD_CONFIG) {
    this.config = { ...AD_CONFIG, ...(config || {}) };
    this.rewardedAd = null;
    this.interstitialAd = null;
    this._rewardResolver = null;
    this._lastInterstitialTs = 0;
    this._clearsSinceInterstitial = 0;
  }

  isEnabled() {
    return Boolean(this.config.enabled && typeof wx !== 'undefined');
  }

  hasRewardedAd() {
    return Boolean(this.isEnabled() && this.config.rewardedUnitId && typeof wx.createRewardedVideoAd === 'function');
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
            resolve({ ok: true, rewarded: completed, fallback: false });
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

  /**
   * 拉起微信原生全屏激励视频广告。
   * - 未配置 unitId 时直接返回 `{ ok: true, rewarded: true, fallback: true }` 保障个人/审核前体验丝滑；
   * - 网络异常拉取失败时温柔降级放行，绝不卡死用户。
   */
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
              // P0-5 修复：加载失败 / 无填充时温柔降级直接发放奖励，绝不卡死失败页！
              this._rewardResolver = null;
              resolve({ ok: true, rewarded: true, fallback: true, error: 'load_failed' });
            })
        );
    });
  }

  /**
   * 仅在玩家主动点击「下一关」后按克制频控展示插屏广告（绝不盖住通关弹窗！）：
   *  - 前 10 关新手保护期不出插屏
   *  - 不打断限时冲刺与乐章连奏
   *  - 每通 3 关且冷却 ≥180 秒最多触发 1 次
   */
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
