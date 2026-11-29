# 《箭弦清音 · ArrowChime》微信小游戏工程（`compileType: "game"`）

本目录是专为 **微信小游戏账号（AppID：`wx8ba158a547bca23e`）** 打造的原生 Canvas 小游戏工程，包含标准 `game.json`、`game.js` 与好友排行榜 `openDataContext/`。

## 微信开发者工具导入步骤
1. 打开微信开发者工具 → 点击 **「导入项目」**；
2. **目录选择本文件夹**：`apps/minigame`（切勿选成 `apps/miniprogram`，小游戏账号导入普通小程序目录会提示 `未找到 game.json 文件`！）；
3. 核对 AppID 为 `wx8ba158a547bca23e`，编译模式自动识别为 **小游戏**；
4. 直接点击顶部 **「预览」**、**「真机调试」** 或 **「上传」** 即可。
5. 开通微信流量主后，在 `utils/mg-ad.js` 顶部 `MG_AD_CONFIG` 填入 `rewardedUnitId` / `bannerUnitId` / `interstitialUnitId` 并将 `enabled` 改为 `true` 即可上线广告变现。
