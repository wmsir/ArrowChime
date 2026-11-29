# 微信小程序广告优雅接入与 Android 覆盖安装签名指南

## 一、微信小程序广告样式与位置说明

| 广告类型 | 样式能否自定义？ | 位置由谁决定？ | 《箭弦清音》已内置的最佳体验设计 |
| :--- | :--- | :--- | :--- |
| **激励视频广告** (`RewardedVideoAd`) | 视频播放器本身由微信全屏托管，**不可改样式**；但**触发前的引导弹框 100% 可自定义** | 全屏播放（由微信托管）；**触发入口与前导弹框位置由开发者定** | 已内置匹配 5 套画纸主题的 **「✨ 清音礼遇」自定义弹框**（复活 +1❤️、反转/撤回用尽补给），清晰展示奖励与「暂不需要」选项，绝不诱导误触 |
| **原生模板广告** (`<ad-custom>`) | 微信后台可选「卡片 / 横幅 / 格子」模板与浅色/深色主题，**外框与容器由开发者定制** | **100% 由开发者决定** | 已在胜利弹窗下方内置自适应暗色/浅色主题的 `<ad-custom>` 承托卡，未填 `customUnitId` 时零占位 |
| **Banner 广告** (`<ad>`) | 广告内容由微信托管（需保留规定最小宽度，不可遮挡） | **100% 由开发者决定** | 已在底栏下方预留独立安全隔离圆角展位（与道具栏和棋盘彻底隔离，防误触；加载失败或未配置时自动 0 高度收起归还棋盘空间） |
| **插屏广告** (`InterstitialAd`) | 弹窗 UI 由微信原生托管，**不可改样式** | 居中弹出（由微信托管）；**弹出时机与冷却频控由开发者定** | 已内置克制频控（冷却 ≥180 秒、每 3 关最多 1 次，且在限时/乐章模式绝不打断） |

### 快速启用步骤
1. 在微信公众平台开通「流量主」，创建对应的广告位 ID；
2. 打开 `apps/miniprogram/utils/mp-ad.js`，将 `AD_CONFIG.enabled` 设为 `true`，填入对应的 `rewardedUnitId` / `bannerUnitId` / `customUnitId` / `interstitialUnitId` 即可零代码改造直接上线。

---

## 二、Android APK 覆盖安装（保留存档）固定签名配置

Android 允许直接覆盖安装新版本 APK 的两个硬性条件：
1. **`versionCode` 严格大于旧版**：已通过 `npm run bump`（每次修改 +0.0.1，`versionCode = major*10000 + minor*100 + patch`）与 CI 自动注入 `build.gradle` 全自动保障；
2. **签名证书（Keystore）必须与旧版完全一致**：在 GitHub 仓库 `Settings -> Secrets and variables -> Actions` 添加以下 4 个 Secret（仅需一次性配置，后续所有发版永久支持直接覆盖安装！）：

```bash
# 本地生成一次永久签名证书并转 Base64：
keytool -genkeypair -v -keystore arrowchime-release.keystore -alias arrowchime \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -storepass "<你的强密码>" -keypass "<你的强密码>" \
  -dname "CN=ArrowChime, OU=Mobile, O=ArrowChime, L=Shanghai, S=Shanghai, C=CN"

# 输出 Base64 填入 Secret: ARROWCHIME_KEYSTORE_BASE64
base64 -w 0 arrowchime-release.keystore
```

需要配置的 4 个 GitHub Actions Secrets：
- `ARROWCHIME_KEYSTORE_BASE64`：上述 Base64 字符串
- `ARROWCHIME_KEYSTORE_PASSWORD`：Keystore 密码
- `ARROWCHIME_KEY_ALIAS`：别名（如 `arrowchime`）
- `ARROWCHIME_KEY_PASSWORD`：Key 密码
