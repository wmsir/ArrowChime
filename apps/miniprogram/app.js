App({
  onLaunch() {
    // 共享核心引擎纯本地运行，零首屏网络依赖；接入官方版本热更新提示
    try {
      if (typeof wx !== 'undefined' && typeof wx.getUpdateManager === 'function') {
        const updateManager = wx.getUpdateManager();
        if (updateManager && typeof updateManager.onUpdateReady === 'function') {
          updateManager.onUpdateReady(() => {
            wx.showModal({
              title: '发现新版本',
              content: '《箭弦清音》新版本已准备就绪，是否立即重启更新体验？',
              confirmText: '立即更新',
              cancelText: '稍后',
              success: (res) => {
                if (res && res.confirm) {
                  updateManager.applyUpdate();
                }
              },
            });
          });
        }
      }
    } catch {}
  },
});
