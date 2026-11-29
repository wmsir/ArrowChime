/**
 * 《箭弦清音 · ArrowChime》跨端隐私安全漏斗埋点模块（零外部依赖）
 * 自动记录：关卡开始、通关、失败、使用提示、广告激励、分享挑战与道具/唱片解锁，
 * 用于反推每关失败率、定位新手流失点与验证变现转化率。
 *  - 微信小游戏 / 小程序自动对接 wx.reportEvent / wx.reportAnalytics
 *  - Web / Capacitor App 自动桥接 window.ArrowChimeAnalytics（可接 Firebase / 友盟 / PostHog）
 */

export class AnalyticsTracker {
  constructor(options = {}) {
    this.platform = options.platform || 'web';
    this.customHandler = typeof options.handler === 'function' ? options.handler : null;
    this.sessionEvents = [];
  }

  track(eventName, payload = {}, saveObj = null) {
    const evt = {
      event: eventName,
      ts: Date.now(),
      platform: this.platform,
      ...payload,
    };

    this.sessionEvents.push(evt);
    if (this.sessionEvents.length > 120) this.sessionEvents.shift();

    // 持久化精简每关汇总指标（尝试次数 / 通关次数 / 失败次数 / 提示次数），便于随时复盘难度曲线
    if (saveObj && typeof saveObj === 'object') {
      if (!saveObj.telemetry || typeof saveObj.telemetry !== 'object') {
        saveObj.telemetry = { levels: {}, totals: {} };
      }
      const tel = saveObj.telemetry;
      if (!tel.totals) tel.totals = {};
      tel.totals[eventName] = (tel.totals[eventName] || 0) + 1;

      if (payload.levelKey) {
        if (!tel.levels) tel.levels = {};
        const rec = tel.levels[payload.levelKey] || { starts: 0, clears: 0, fails: 0, hints: 0 };
        if (eventName === 'level_start') rec.starts++;
        else if (eventName === 'level_clear') rec.clears++;
        else if (eventName === 'level_fail') rec.fails++;
        else if (eventName === 'hint_used') rec.hints++;
        tel.levels[payload.levelKey] = rec;

        // 限制最多保留最近 80 个关卡键，避免本地存储膨胀
        const keys = Object.keys(tel.levels);
        if (keys.length > 80) {
          delete tel.levels[keys[0]];
        }
      }
    }

    // 平台原生埋点上报（安全兜底，绝不抛异常阻断游戏）
    try {
      if (this.customHandler) {
        this.customHandler(eventName, evt);
      } else if (typeof wx !== 'undefined') {
        if (typeof wx.reportEvent === 'function') {
          wx.reportEvent(`arrowchime_${eventName}`, payload);
        } else if (typeof wx.reportAnalytics === 'function') {
          wx.reportAnalytics(`arrowchime_${eventName}`, payload);
        }
      } else if (typeof window !== 'undefined' && window.ArrowChimeAnalytics?.track) {
        window.ArrowChimeAnalytics.track(eventName, evt);
      }
    } catch {}
  }

  /** 导出精简的关卡失败率诊断报告（供策划调优难度） */
  getLevelFailRates(saveObj) {
    const levels = saveObj?.telemetry?.levels || {};
    return Object.entries(levels)
      .map(([key, r]) => ({
        levelKey: key,
        starts: r.starts || 0,
        clears: r.clears || 0,
        fails: r.fails || 0,
        hints: r.hints || 0,
        failRate: r.starts > 0 ? Number(((r.fails || 0) / r.starts).toFixed(2)) : 0,
      }))
      .sort((a, b) => b.failRate - a.failRate);
  }
}
