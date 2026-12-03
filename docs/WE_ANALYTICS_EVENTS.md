# 《箭弦清音 · ArrowChime》微信 We分析（`wx.reportEvent`）事件与字段配置清单

> 微信小游戏 `wx.reportEvent(eventId, data)` 要求**先在「微信公众平台 → We分析 → 事件管理 → 自定义事件」中创建对应事件 ID 与字段并发布**，否则上报数据会被平台丢弃。
> 代码中 `packages/core/analytics.js` 已自动将所有布尔值规范化为 `0/1` 整数、移除嵌套对象并限制字符串长度 ≤64，可直接与下表一一对应录入。

## 一、核心自定义事件建表清单（共 16 个事件）

| 事件 ID（严格区分大小写） | 触发时机 | 字段与类型（We分析字段类型） |
| :--- | :--- | :--- |
| `arrowchime_level_start` | 进入任意关卡时 | `mode` (string), `levelNum` (int), `levelKey` (string), `isShareChallenge` (int: 0/1), `failAssist` (int: 0/1) |
| `arrowchime_level_clear` | 关卡通关结算时 | `mode` (string), `levelNum` (int), `levelKey` (string), `stars` (int), `moves` (int), `parMoves` (int), `elapsedSec` (float), `coinsEarned` (int), `isFirstClear` (int: 0/1), `isShareChallenge` (int: 0/1) |
| `arrowchime_level_fail` | 红心耗尽失败时 | `mode` (string), `levelNum` (int), `levelKey` (string), `moves` (int), `consecutiveFails` (int) |
| `arrowchime_level_quit` | 进行中放弃/返回首页/重开/切关（已操作或游玩 ≥3s） | `mode` (string), `levelNum` (int), `levelKey` (string), `moves` (int), `remainingArrows` (int), `lives` (int), `elapsedSec` (float), `reason` (string: `return_home`/`restart`/`retry`/`switch_level`) |
| `arrowchime_hint_used` | 使用智能提示时 | `mode` (string), `levelNum` (int), `levelKey` (string) |
| `arrowchime_share_click` | 点击转发或生成战绩图分享时（群接龙：`mode=relay`、`levelNum`=已传棒数、`hasVictory`=是否已破阵） | `mode` (string), `levelNum` (int), `hasVictory` (int: 0/1) |
| `arrowchime_relay_turn` | 👥 群接龙每一棒结束时（交棒 / 破阵 / 心碎） | `result` (string: `turn_end`/`done`/`failed`), `chainId` (string), `turn` (int), `moves` (int), `totalMoves` (int), `lives` (int) |
| `arrowchime_checkin_claim` | 每日签到领奖成功时 | `streak` (int), `reward` (int) |
| `arrowchime_unlock_item` | 用音符币购买解锁曲目/乐器/画纸/箭肤时 | `kind` (string: `song`/`timbre`/`theme`/`skin`), `id` (string), `cost` (int) |
| `arrowchime_coin_spend` | 使用音符币购买提示/反转/撤回/续命时 | `scene` (string: `buy_hints`/`buy_reverse`/`buy_undo`/`revive`), `cost` (int), `count` (int) |
| `arrowchime_ad_show` | 真实拉起广告展示时（激励视频/插屏） | `type` (string: `rewarded`/`interstitial`), `scene` (string) |
| `arrowchime_ad_complete` | 完整看完激励视频时 | `type` (string: `rewarded`), `scene` (string) |
| `arrowchime_ad_cancel` | 中途关闭未看完激励视频时 | `type` (string: `rewarded`), `scene` (string) |
| `arrowchime_ad_fail` | 广告拉取或展示失败时 | `type` (string: `rewarded`/`interstitial`), `scene` (string), `code` (int) |
| `arrowchime_ad_reward` | **仅在真实看完广告并成功发奖**时（绝不混入兜底或免广告场景） | `scene` (string: `double_victory`/`refill_hints`/`refill_reverse`/`refill_undo`/`revive`), `bonus` (int), `count` (int) |
| `arrowchime_ad_fallback` | 广告拉取失败触发每日限次温柔兜底发奖时（独立统计，不污染广告完播转化率） | `type` (string), `scene` (string), `remainingFallback` (int), `bonus` (int), `count` (int) |

## 二、推荐关键漏斗与看板指标

1. **新手留存与卡点定位**：按 `levelKey` 分组统计 `level_start` → `level_clear` / `level_fail` / `level_quit` 比例，优先调优 `failRate + quitRate > 35%` 的关卡。
2. **广告真实转化漏斗**：`ad_show` → `ad_complete`（完播率）→ `ad_reward`；单独观察 `ad_fail` 与 `ad_fallback` 占比判断广告填充健康度。
3. **经济循环健康度**：对比 `level_clear.coinsEarned + checkin_claim.reward` 与 `unlock_item.cost + coin_spend.cost`。

## 三、Web / Capacitor App 端对接说明

Web / Capacitor App 端默认将精简汇总指标留存于本地存档 `telemetry`（可调用 `engine.analytics.exportDiagnostics(engine.save)` 导出诊断报告），如需上报至自建后端、PostHog、Firebase 或友盟，只需在页面加载前挂载：

```js
// 方式 1：自定义回调转发到任意第三方统计 SDK
window.ArrowChimeAnalytics = {
  track(eventName, evt) {
    // 转发到你的统计 SDK 或上报接口
  },
};

// 方式 2：配置 HTTPS 埋点接收接口（自动使用 navigator.sendBeacon / keepalive fetch 上报；默认留空保持纯本地隐私零上报）
window.ARROWCHIME_CONFIG = {
  analyticsEndpoint: 'https://your-domain.example/api/analytics',
};
```
