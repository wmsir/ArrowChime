/**
 * 《箭弦清音 · ArrowChime》跨端隐私安全漏斗埋点模块（零外部依赖）
 * 自动记录：关卡开始、通关、失败、中途退出、使用提示、广告生命周期（展示/完成/取消/失败/兜底）、分享与解锁。
 *  - 微信小游戏 / 小程序自动对接 wx.reportEvent / wx.reportAnalytics（自动扁平化原始类型字段，符合 We分析 规范）
 *  - Web / Capacitor App 支持桥接 window.ArrowChimeAnalytics 或可选配置 endpoint (sendBeacon)
 *  - 事件字段清单详见 docs/WE_ANALYTICS_EVENTS.md
 */

function normalizeFlatPayload(payload = {}) {
  const flat = {};
  for (const [k, v] of Object.entries(payload || {})) {
    if (v === null || v === undefined) continue;
    if (typeof v === 'boolean') {
      flat[k] = v ? 1 : 0;
    } else if (typeof v === 'number') {
      if (Number.isFinite(v)) flat[k] = v;
    } else if (typeof v === 'string') {
      flat[k] = v.slice(0, 64);
    }
  }
  return flat;
}

export class AnalyticsTracker {
  constructor(options = {}) {
    this.platform = options.platform || 'web';
    this.customHandler = typeof options.handler === 'function' ? options.handler : null;
    this.endpoint = typeof options.endpoint === 'string' ? options.endpoint : '';
    this.sessionEvents = [];
  }

  track(eventName, payload = {}, saveObj = null) {
    const flatPayload = normalizeFlatPayload(payload);
    const evt = {
      event: eventName,
      ts: Date.now(),
      platform: this.platform,
      ...flatPayload,
    };

    this.sessionEvents.push(evt);
    if (this.sessionEvents.length > 160) this.sessionEvents.shift();

    // 持久化精简每关汇总指标（尝试 / 通关 / 失败 / 中途退出 / 提示），便于随时复盘难度曲线
    if (saveObj && typeof saveObj === 'object') {
      if (!saveObj.telemetry || typeof saveObj.telemetry !== 'object') {
        saveObj.telemetry = { levels: {}, totals: {} };
      }
      const tel = saveObj.telemetry;
      if (!tel.totals) tel.totals = {};
      tel.totals[eventName] = (tel.totals[eventName] || 0) + 1;

      if (flatPayload.levelKey) {
        if (!tel.levels) tel.levels = {};
        const rec = tel.levels[flatPayload.levelKey] || { starts: 0, clears: 0, fails: 0, quits: 0, hints: 0 };
        if (eventName === 'level_start') rec.starts++;
        else if (eventName === 'level_clear') rec.clears++;
        else if (eventName === 'level_fail') rec.fails++;
        else if (eventName === 'level_quit') rec.quits = (rec.quits || 0) + 1;
        else if (eventName === 'hint_used') rec.hints++;
        tel.levels[flatPayload.levelKey] = rec;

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
          wx.reportEvent(`arrowchime_${eventName}`, flatPayload);
        } else if (typeof wx.reportAnalytics === 'function') {
          wx.reportAnalytics(`arrowchime_${eventName}`, flatPayload);
        }
      } else if (typeof window !== 'undefined') {
        if (window.ArrowChimeAnalytics && typeof window.ArrowChimeAnalytics.track === 'function') {
          window.ArrowChimeAnalytics.track(eventName, evt);
        } else if (this.endpoint && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
          navigator.sendBeacon(this.endpoint, JSON.stringify(evt));
        }
      }
    } catch {}
  }

  /** 导出精简的关卡失败率与放弃率诊断报告（供策划调优难度） */
  getLevelFailRates(saveObj) {
    const levels = saveObj?.telemetry?.levels || {};
    return Object.entries(levels)
      .map(([key, r]) => ({
        levelKey: key,
        starts: r.starts || 0,
        clears: r.clears || 0,
        fails: r.fails || 0,
        quits: r.quits || 0,
        hints: r.hints || 0,
        failRate: r.starts > 0 ? Number(((r.fails || 0) / r.starts).toFixed(2)) : 0,
        quitRate: r.starts > 0 ? Number(((r.quits || 0) / r.starts).toFixed(2)) : 0,
      }))
      .sort((a, b) => b.failRate - a.failRate);
  }

  exportDiagnostics(saveObj) {
    return {
      platform: this.platform,
      totals: { ...(saveObj?.telemetry?.totals || {}) },
      topHardLevels: this.getLevelFailRates(saveObj).slice(0, 20),
      recentEvents: this.sessionEvents.slice(-30),
    };
  }
}
