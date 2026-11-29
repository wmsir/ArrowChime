# 《箭弦清音 · ArrowChime》微信小游戏工程（`compileType: "game"`）

本目录是专为 **微信小游戏账号（AppID：`wx8ba158a547bca23e`）** 打造的原生 Canvas 小游戏工程，包含标准 `game.json`、`game.js`、官方标准《健康游戏忠告》（CADPA `8+` 适龄提示图标由微信小游戏平台启动页统一自动展示）、内置分享兜底封面 `assets/share-cover.jpg`、好友排行榜 `openDataContext/`，以及**完整打包好的上架与提审资料包 `upload-materials/`**。

## 📦 内置上架与提审资料包（`upload-materials/`）
- **`upload-materials/01-微信小游戏后台逐项填写清单.md`**：对照微信公众平台「基本设置 / 游戏设置 / 版本提交审核基础信息 / 隐私指引 / 适龄提示 / 流量主」逐项填写说明；
- **`upload-materials/02-自审自查报告与软著填报参考.md`**：《游戏自审自查报告》与软著申请表参考文案；
- **`upload-materials/03-快捷复制卡片.txt`**：无 Markdown 格式纯文本卡片，记事本打开即可直接复制粘贴；
- **`upload-materials/listing-info.json`**：结构化配置清单；
- **`upload-materials/images/`**：全规格小游戏图标（`1024×1024` PNG/JPG、`512×512`、`144×144`）、5:4 分享图、16:9 横版宣传图、9:16 竖版封面与 **5 张真实竖屏游戏实机截图（`750×1334`）**。
- > ✅ `project.config.json` 已通过 `packOptions.ignore` 自动排除 `upload-materials/` 与 `README.md`，在微信开发者工具中预览或上传代码时**不会占用 4MB 小游戏代码主包体积**！

## 微信开发者工具导入与上传步骤
1. 打开微信开发者工具 → 点击 **「导入项目」**；
2. **目录选择本文件夹**：`apps/minigame`（解压 Release 包后直接选解压后的根目录，切勿选成 `apps/miniprogram`）；
3. 核对 AppID 为 `wx8ba158a547bca23e`，编译模式自动识别为 **小游戏**；
4. 直接点击顶部 **「编译」**、**「预览」** 或 **「上传」**，上传后对照 `upload-materials/03-快捷复制卡片.txt` 填报后台提审信息即可；
5. 开通微信流量主后，在 `utils/mg-ad.js` 顶部 `MG_AD_CONFIG` 填入 `rewardedUnitId` / `bannerUnitId` / `interstitialUnitId` 并将 `enabled` 改为 `true` 即可上线广告变现。
