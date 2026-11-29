# ArrowChime 工程规范

## 版本号递增与覆盖安装规范（强制）
- **每次修改代码都必须递增 `+0.0.1` 版本号**：执行 `npm run bump`（[bump-version.mjs](scripts/bump-version.mjs)），自动将 `package.json`、`apps/mobile-app/package.json`、`packages/core/version.js`、`apps/mobile-web/sw.js` 同步递增 `+0.0.1`，并计算单调递增的整数 `APP_VERSION_CODE = major * 10000 + minor * 100 + patch`（同时自动同步至双端 `core/`）。
- **Android / iOS 覆盖安装保障**：
  1. 固定 `appId: "com.arrowchime.game"` 不变；
  2. CI 构建自动将 `package.json` 版本号与单调递增 `versionCode` 写入 Android `build.gradle` 和 iOS `Info.plist`；
  3. Android Release 签名必须使用固定持久化 Keystore（通过 GitHub Secret `ARROWCHIME_KEYSTORE_BASE64` 等注入），禁止每次发版随机生成新证书导致签名冲突无法覆盖安装。
- 修改完成推送前必须通过 `npm run verify`（含版本一致性与核心同步校验）。
