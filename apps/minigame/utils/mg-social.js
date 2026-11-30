/**
 * 《箭弦清音 · ArrowChime》微信小游戏官方开放能力管理器（100% 纯前端零后端！）
 * 统一封装四大官方社交与增长组件（全部带低版本基础库与非微信环境安全降级）：
 *  1. 官方游戏圈入口：wx.createGameClubButton（仅在首页无弹窗时显示，绝不穿透遮挡棋盘与弹窗！）
 *  2. 官方朋友推荐/体验评价：wx.createPageManager + 官方通用 RECOMMEND_OPENLINK（纯自然触发，绝不违规利诱）
 *  3. 关系链互动提醒（排行超越提醒）：wx.requestSubscribeSystemMessage(['SYS_MSG_TYPE_RANK', 'SYS_MSG_TYPE_INTERACTIVE'])
 *  4. 精美战绩海报分享：wx.showShareImageMenu（支持转发好友 / 分享朋友圈 / 保存相册 + 携带小游戏同题直达入口）
 */

const api = typeof wx !== 'undefined' ? wx : typeof tt !== 'undefined' ? tt : null;

/** 微信官方「朋友推荐 / 体验评价」通用固定 openlink（基础库 3.6.7+，全小游戏通用免后台申请） */
export const RECOMMEND_OPENLINK =
  'TWFRCqV5WeM2AkMXhKwJ03MhfPOieJfAsvXKUbWvQFQtLyyA5etMPabBehga950uzfZcH3Vi3QeEh41xRGEVFw';

const RANK_SYS_MSG_TYPES = ['SYS_MSG_TYPE_RANK', 'SYS_MSG_TYPE_INTERACTIVE'];

export class MiniGameSocialManager {
  constructor() {
    this.gameClubBtn = null;
    this._gameClubVisible = false;
    this.recommendMgr = null;
    this._recommendReady = false;
    this.rankSubscribed = false;
    this.hasRecommended = false;
  }

  /**
   * 1. 创建微信原生游戏圈按钮（精准叠加到首页社交栏左槽，样式与 Canvas 透明融合）
   */
  initGameClubButton(rect) {
    if (!api || typeof api.createGameClubButton !== 'function' || !rect) return false;
    this.destroyGameClubButton();
    try {
      this.gameClubBtn = api.createGameClubButton({
        type: 'text',
        text: '游戏圈',
        style: {
          left: Math.round(rect.x),
          top: Math.round(rect.y),
          width: Math.round(rect.w),
          height: Math.round(rect.h),
          lineHeight: Math.round(rect.h),
          backgroundColor: 'rgba(255, 255, 255, 0.16)',
          color: '#FFFFFF',
          fontSize: 12,
          textAlign: 'center',
          borderRadius: 12,
          borderColor: 'rgba(255, 255, 255, 0.22)',
          borderWidth: 1,
        },
      });
      this._gameClubVisible = false;
      if (this.gameClubBtn && typeof this.gameClubBtn.hide === 'function') {
        this.gameClubBtn.hide();
      }
      return true;
    } catch {
      this.gameClubBtn = null;
      return false;
    }
  }

  hasNativeGameClubButton() {
    return Boolean(this.gameClubBtn);
  }

  setGameClubVisible(visible) {
    if (!this.gameClubBtn) return;
    const target = Boolean(visible);
    if (this._gameClubVisible === target) return;
    this._gameClubVisible = target;
    try {
      if (target) this.gameClubBtn.show();
      else this.gameClubBtn.hide();
    } catch {}
  }

  destroyGameClubButton() {
    if (!this.gameClubBtn) return;
    try {
      this.gameClubBtn.destroy();
    } catch {}
    this.gameClubBtn = null;
    this._gameClubVisible = false;
  }

  /**
   * 2. 预加载官方「朋友推荐 / 体验评价」组件（wx.createPageManager，基础库 3.6.7+）
   */
  preloadRecommend() {
    if (!api || typeof api.createPageManager !== 'function') return Promise.resolve(false);
    try {
      if (this.recommendMgr) {
        try {
          this.recommendMgr.destroy();
        } catch {}
      }
      this.recommendMgr = api.createPageManager();
      this._recommendReady = false;
      if (typeof this.recommendMgr.on === 'function') {
        this.recommendMgr.on('destroy', (res) => {
          if (res && res.isRecommended) {
            this.hasRecommended = true;
          }
          // 销毁后标记待下次按需重建
          this.recommendMgr = null;
          this._recommendReady = false;
        });
      }
      const p = this.recommendMgr.load({ openlink: RECOMMEND_OPENLINK });
      if (p && typeof p.then === 'function') {
        return p
          .then(() => {
            this._recommendReady = true;
            return true;
          })
          .catch(() => false);
      }
      this._recommendReady = true;
      return Promise.resolve(true);
    } catch {
      this.recommendMgr = null;
      return Promise.resolve(false);
    }
  }

  /**
   * 展示官方「朋友推荐 / 体验评价」组件（纯自然引导，绝不附带道具/音符币利诱）
   */
  showRecommend(onFeedback) {
    if (!api || typeof api.createPageManager !== 'function') {
      if (onFeedback) onFeedback({ ok: false, reason: 'unsupported' });
      return Promise.resolve({ ok: false, reason: 'unsupported' });
    }
    const launch = () => {
      if (!this.recommendMgr) {
        if (onFeedback) onFeedback({ ok: false, reason: 'load_failed' });
        return Promise.resolve({ ok: false, reason: 'load_failed' });
      }
      try {
        const p = this.recommendMgr.show({ openlink: RECOMMEND_OPENLINK });
        if (p && typeof p.then === 'function') {
          return p
            .then(() => {
              const res = { ok: true };
              if (onFeedback) onFeedback(res);
              return res;
            })
            .catch(() => {
              const res = { ok: false, reason: 'show_failed' };
              if (onFeedback) onFeedback(res);
              return res;
            });
        }
        const res = { ok: true };
        if (onFeedback) onFeedback(res);
        return Promise.resolve(res);
      } catch {
        const res = { ok: false, reason: 'show_failed' };
        if (onFeedback) onFeedback(res);
        return Promise.resolve(res);
      }
    };

    if (!this.recommendMgr || !this._recommendReady) {
      return this.preloadRecommend().then(launch);
    }
    return launch();
  }

  /**
   * 3. 检查关系链互动提醒（排行榜超越提醒）订阅状态
   */
  checkRankSubscribeStatus(onDone) {
    if (!api || typeof api.getSetting !== 'function') {
      if (onDone) onDone(false);
      return;
    }
    try {
      api.getSetting({
        withSubscriptions: true,
        success: (res) => {
          const item = (res && res.subscriptionsSetting && res.subscriptionsSetting.itemSettings) || {};
          this.rankSubscribed = item.SYS_MSG_TYPE_RANK === 'accept';
          if (onDone) onDone(this.rankSubscribed);
        },
        fail: () => {
          if (onDone) onDone(false);
        },
      });
    } catch {
      if (onDone) onDone(false);
    }
  }

  /**
   * 调起系统订阅消息授权弹窗（必须在用户点击回调中调用）
   */
  requestRankSubscribe(onResult) {
    if (!api || typeof api.requestSubscribeSystemMessage !== 'function') {
      if (onResult) onResult({ ok: false, accepted: false, reason: 'unsupported' });
      return;
    }
    try {
      api.requestSubscribeSystemMessage({
        msgTypeList: RANK_SYS_MSG_TYPES,
        success: (res) => {
          const accepted = Boolean(
            res && (res.SYS_MSG_TYPE_RANK === 'accept' || res.SYS_MSG_TYPE_INTERACTIVE === 'accept')
          );
          if (accepted) this.rankSubscribed = true;
          if (onResult) onResult({ ok: true, accepted, raw: res });
        },
        fail: (err) => {
          if (onResult) onResult({ ok: false, accepted: false, reason: (err && err.errMsg) || 'failed' });
        },
      });
    } catch {
      if (onResult) onResult({ ok: false, accepted: false, reason: 'exception' });
    }
  }

  /**
   * 4. 调起微信原生海报分享菜单（发送好友 / 分享朋友圈 / 保存相册，并携带小游戏同题跳转入口）
   */
  sharePosterImage(tempFilePath, entrancePath = '', fallbackShareFn = null, onDone = null) {
    if (!api || !tempFilePath || typeof api.showShareImageMenu !== 'function') {
      if (typeof fallbackShareFn === 'function') fallbackShareFn();
      if (onDone) onDone({ ok: false, fallback: true });
      return;
    }
    try {
      api.showShareImageMenu({
        path: tempFilePath,
        needShowEntrance: true,
        entrancePath: entrancePath || '',
        success: () => {
          if (onDone) onDone({ ok: true, fallback: false });
        },
        fail: (err) => {
          const msg = err && err.errMsg ? String(err.errMsg) : '';
          // 用户主动取消则静默结束；若接口不支持才降级为普通卡片转发
          if (msg.indexOf('cancel') === -1 && typeof fallbackShareFn === 'function') {
            fallbackShareFn();
          }
          if (onDone) onDone({ ok: false, cancelled: msg.indexOf('cancel') !== -1, fallback: msg.indexOf('cancel') === -1 });
        },
      });
    } catch {
      if (typeof fallbackShareFn === 'function') fallbackShareFn();
      if (onDone) onDone({ ok: false, fallback: true });
    }
  }

  destroy() {
    this.destroyGameClubButton();
    if (this.recommendMgr) {
      try {
        this.recommendMgr.destroy();
      } catch {}
      this.recommendMgr = null;
      this._recommendReady = false;
    }
  }
}
