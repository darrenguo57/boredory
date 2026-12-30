# Boredory · 社交媒体分发与平台分成手册（2027）

> 目标：一次录制 → 多平台分发 → 美国/欧洲内容平台的分成 + 回流站点的广告/联盟双份变现。
> 配套：`docs/OPERATIONS-12M.md`（站点运营）、`docs/BD-KIT-zh.md`（中文招商）、`npm run clips`（短视频管线）。
> 所有平台门槛为 2026-12 公开规则参考，以后台当时显示为准；每月复盘时更新「当前状态」一列。

---

## 1. 一分钟看懂怎么发

1. 在本地跑 `node scripts/clips.mjs <slug>`（或 `--all`），约 30 秒/条，输出到 `outbox/<日期>-<slug>/`：
   - `9x16.mp4`（1080×1920，带英文字幕 + 2 秒品牌片尾）→ YouTube Shorts / TikTok / Instagram Reels / Snapchat Spotlight
   - `16x9.mp4`（1920×1080，模糊背景 + 居中竖屏）→ YouTube 长视频/合集、站内预览
   - `1x1.mp4`（1080×1080）→ X、Instagram feed
   - `cover.jpg`（1080×1920 封面）
   - `caption-youtube.txt` / `caption-tiktok.txt` / `caption-instagram.txt` / `caption-x.txt` / `caption-pinterest.txt`：直接复制粘贴的标题、描述、话题标签、置顶评论、建议发布时间
2. 打开对应平台 → 上传 mp4 → 粘贴对应 `caption-*.txt` → 发布（每条 2–4 分钟，一条素材可发 4 个平台）。
3. 发布后 24 小时回填播放量；某条自然播放 > 5,000 的钩子记到「爆款钩子库」，同类游戏复用。

> 录制时用的页面是 `/games/<slug>/?clip=1`（干净录制模式：只剩舞台 + 字幕 + 片尾）。第一次构建后需要 `npm run build` 才有最新 dist。

---

## 2. 账号准备（统一品牌，M1 建号即用）

| 字段 | 统一填写 |
|---|---|
| 显示名 | Boredory |
| Handle | @boredory（被占用时 @boredorygames / @playboredory，五个平台尽量一致） |
| 头像 | `public/icon-512.png` |
| 简介（English） | `Free stress-relief mini-games for bored moments. 50 games, no download, plays in your browser. 👉 boredory.com` |
| 链接 | `https://boredory.com/?utm_source=<platform>&utm_medium=social`（带 utm 方便在 Cloudflare Analytics 看来源） |
| 置顶 | 置顶一条「50 free stress-relief games」合集或最高播放的短视频 |

平台注册要点：
- **YouTube**：用 Chrome 个人账号创建频道（一个 Google 账号 1 个频道），频道名 Boredory，先用已有 AdSense 的 Google 账号，方便 YPP 通过后直接绑定收款。
- **X**：注册后开启 `Premium`（最低档 Basic 即可满足分成计划的前提条件之一）；简介里放 boredory.com；开启创作者广告分成需要近 3 个月 500 万曝光（先养号）。
- **TikTok**：选个人账号（Business 账号不能用 Creator Rewards）；注册时地区影响可用功能，若无法切到美区先用可注册地区引流。
- **Instagram**：创建专业账号（Creator），同步到 Facebook 主页后可用 Meta Business Suite 一次发 Reels + FB Reels。
- **Pinterest**：创建商务账号，建 4 个 boards：Stress Relief Games / Satisfying Games / Fidget Toys / Desk Toys。
- **Snapchat**：注册 Snapchat，Spotlight 直接发 `9x16.mp4`。

---

## 3. 平台矩阵与分成门槛

| 平台 | 主攻地区 | 分成机制与门槛（参考规则，以当时后台为准） | 我们发什么 | 引流方式 | 启动 |
|---|---|---|---|---|---|
| **YouTube（Shorts + 长视频）** | 美/欧/全球 | YPP：1,000 订阅 + 4,000 小时观看（12 个月）**或** 1,000 订阅 + 1,000 万 Shorts 观看（90 天）；长视频广告分成约 55%，Shorts 来自 Creator Pool 约 45%；**收款走已有 AdSense，最顺，优先级最高** | 9:16 Shorts（单游戏爽点/挑战/ASMR）；16:9 合集（"Top 10 Satisfying Browser Games"、"Can You Find the Needle in 30 Seconds?"） | 简介 + 置顶评论 + 片尾 2 秒 CTA `boredory.com` | M2（Shorts 日更）→ M3（长视频周更） |
| **X（Twitter）** | 美/欧 | 广告分成：需 X Premium 付费订阅 + 近 3 个月 500 万曝光 + Stripe 可收款地区；按回复串里的广告曝光分成 | `1x1.mp4` / `9x16.mp4` 原生视频贴 + 投票贴（"Which is more satisfying?"）+ 新游戏上线贴 + 开发幕后 | 简介链接 + 贴内链接 | M1 建号养号 → M2 日更 1–2 条 |
| **TikTok** | 美/英/欧 + TikTok Shop | Creator Rewards：1 万粉 + 近 30 天 10 万播放，且 ≥ 1 分钟原创视频（发长版把 `16x9.mp4` 或拼接版做到 60s+）；TikTok Shop Affiliate 卖解压玩具（卖家自设常见 5–20%） | `9x16.mp4` 解压/ASMR 片段、找针/找异类挑战、解压玩具展示（可挂 TikTok Shop 同款） | Bio 链接 + 评论区置顶 | M2 日更 |
| **Meta（IG Reels + FB Reels）** | 美/欧 | Content Monetization（Ads on Reels 等）：约 1 万粉 + 近 30 天 5 万播放；Reels 广告分成创作者约 55% | `9x16.mp4` 复用 + 轮播图（游戏截图/商品卡） | Bio 链接 | M3 同步分发 |
| **Snapchat Spotlight** | 美/英等 | Spotlight 收入共享（按播放表现） | `9x16.mp4` 同步 | 链接 | M4 起同步 |
| **Pinterest** | 美/欧 | 无直接分成，但「fidget toys / desk toys / stress relief gifts」购买意图极强 → 联盟转化最高的社媒渠道 | 游戏截图 + `cover.jpg` + 商品卡 Pin（图与文案见 `caption-pinterest.txt`） | Pin 直链游戏页/`/shop/` | M3 起每日 3–5 Pin |
| **Reddit / Product Hunt / Discord** | 美/欧 | 导流与首发曝光 | 首发贴、新游戏贴、AMA 式互动 | 链接 | M1 首发，之后每月 1–2 次 |

### 地区/收款合规提示（诚实）
X 广告分成、TikTok Creator Rewards、Meta、Snapchat 对账号注册地、收款方式（Stripe 支持地区）与税表（W-9 / W-8BEN）有要求，中国大陆主体可能无法直接开通其中部分。**不满足时该平台继续只做「引流渠道」**（流量回站变现，主链路不受影响）。YouTube 走 AdSense 收款（已有账号）是最高优先级。

### 门槛跟踪表（每月更新「当前状态」）

| 平台 | 门槛 | 当前粉丝 | 近 30/90 天数据 | 状态 | 下一步 |
|---|---|---|---|---|---|
| YouTube YPP | 1,000 订阅 + 4,000h 或 1,000 万 Shorts 观看/90 天 | — | — | 未开始 | 日更 Shorts |
| TikTok Creator Rewards | 1 万粉 + 10 万播放/30 天 + 1 分钟视频 | — | — | 未开始 | 日更 + 长版 |
| X 广告分成 | Premium + 500 万曝光/3 个月 + Stripe 地区 | — | — | 未开始 | 购 Premium + 日更 |
| Meta Content Monetization | ~1 万粉 + 5 万播放/30 天 | — | — | 未开始 | Reels 日更 |
| Snapchat Spotlight | Spotify… 见后台 | — | — | 未开始 | M4 同步 |
| Amazon Associates | 180 天内 3 单转正 | — | — | M1 申请 | 站内商品卡点击 |

---

## 4. 每周发布节奏（模板）

| 平台 | 频率 | 素材 |
|---|---|---|
| YouTube Shorts | 7 条/周（1 条/天） | 每周用 `npm run clips --all` 或按 Top 游戏录 7 条 |
| TikTok | 7–14 条/周 | 同素材；每周至少 1 条「找针/找异类/挑战」类互动视频（评论区引导） |
| Instagram Reels + FB Reels | 5 条/周 | 同素材，配 `caption-instagram.txt` |
| X | 7–14 条/周 | 视频贴 + 投票贴 + 新游戏上线贴 + 幕后贴 |
| Pinterest | 21–35 Pin/周 | 3–5 Pin/天，游戏截图 + `cover.jpg` + 商品卡 |
| YouTube 长视频 | 1 条/周 | 16:9 合集（见 §5） |

**30 天发布日历示例（M2）**

| 周一 | 周二 | 周三 | 周四 | 周五 | 周六 | 周日 |
|---|---|---|---|---|---|---|
| 新游戏 Shorts（Hook 类） | 找针挑战 | 解压 ASMR（音量提示） | 投票贴（X/IG Story） | 经典重制（黄金矿工/贪吃蛇） | 合集长视频 | 幕后/开发贴 |

每周一固定：录 7 条新素材 → 排期 → 发布 → 记录 24h 播放。

---

## 5. YouTube 长视频合集（16:9）做法

1. `node scripts/clips.mjs --all` 录出所有 16x9.mp4。
2. 选 5–8 个同主题游戏（如 Top 5 Satisfying）→ 用 ffmpeg 拼接（一行命令即可）：

```bash
# 生成文件列表后拼接，例：Top 10 解压游戏
ls outbox/*/16x9.mp4 | head -10 | sed "s/.*/file '$(pwd)\/&'/" > list.txt
node_modules/ffmpeg-static/ffmpeg.exe -f concat -safe 0 -i list.txt -c copy top10.mp4
```

（Windows 路径里把 `/` 换成 `\\` 或直接用 `file 'C:/funny/outbox/...'` 绝对路径。）
3. 标题模板：`Top 10 Satisfying Browser Games You Can Play Free (No Download)`；描述里列出每个游戏页直链（`https://boredory.com/games/<slug>/`）。
4. 周更长视频 → 冲 1,000 订阅 + 4,000 小时观看，和 Shorts 一起满足 YPP 任一条件。

---

## 6. 文案与钩子库（英文，已按平台改写进 outbox）

**通用结构**：0–2 秒钩子字幕（`Sound on 🔊` / `Wait for it…` / `Can you find it?`）→ 过程 → 3 秒内给到结果（`So satisfying`）→ 2 秒品牌片尾（Boredory · 游戏名 · boredory.com）。

| 类型 | 钩子示例 | 适配游戏 |
|---|---|---|
| 声音钩子 | `Sound on 🔊` / `Volume up for this one` | bubble-wrap, fidget-popper, log-chop, glass-shatter, soap-slicing |
| 悬念钩子 | `Wait for the sweep…` / `Wait for it…` | car-wash, window-squeegee, hydraulic-press, domino-chain |
| 挑战钩子 | `Can you find the needle in 10 seconds?` / `Only 1 in 20 spot it` | haystack-needle, odd-one-out, memory-match |
| 解压钩子 | `POV: you need a 2-minute break` / `This is your sign to stop scrolling` | kinetic-sand, paint-pour, zen-ripples, lava-lamp, slime-stretch |
| 怀旧钩子 | `2010 flash games are back` / `Remember this one?` | gold-miner, snake, breakout, bubble-shooter, cut-the-rope, dig-water |
| 爽感钩子 | `One tap. That's it.` / `Watch it crumble` | put-out-the-sun, survivor-arena, glass-shatter, ragdoll-throw |

**首发贴模板（Reddit / Product Hunt）**

> Title: I built 50 free browser stress-relief games — no download, no sign-up, works on your phone
>
> Body: Hey! I kept opening my phone to scroll when I was bored, so I made Boredory: 50 tiny tactile games (bubble wrap, power-washing a muddy car, slicing soap, kinetic sand, a 2048-style merge, a few classic remakes). Sound + feel matter more than score — each one is meant to be a 2-minute reset. Everything is original code/art, runs in the browser, saves scores locally, no account. Would love feedback on which ones feel best (and what to add next): https://boredory.com

Product Hunt 发布要点：名字 Boredory、Tagline `50 free stress-relief games for bored moments`、首图用 `outbox/<date>-bubble-wrap/cover.jpg`、第一评放 5 个最爽游戏 GIF/视频。

---

## 7. 数据跟踪（每周一 10 分钟）

| 列 | 说明 |
|---|---|
| 日期 / 平台 / 游戏 slug | — |
| 钩子文案 | 取自 `caption-*.txt` 的 HOOK |
| 24h 播放 / 点赞 / 评论 / 分享 | 平台 Studio |
| 简介点击 / 站内落地（PV） | Cloudflare Web Analytics 按 Referrer 看 |
| 是否进「爆款钩子库」 | 播放 > 5,000 记下来，同钩子复用 3 次 |

每周汇总一行：`周总播放 / 新增粉丝 / 站内 PV / 联盟点击`，填进 `docs/OPERATIONS-12M.md` §5 月度复盘。

---

## 8. 自动化与进阶（P2，可选）

- 平台 API 自动发布：YouTube Data API（视频上传，OAuth 一次）、TikTok Content Posting API（需开发者应用审核）、X API v2（媒体上传 + 发帖）。都需各自开发者账号，先用「手动上传 + caption 文件」即可跑通，等日产 10 条以上再考虑。
- 批量录屏：`node scripts/clips.mjs --all` 已经是一次性全部产出；未来新游戏加入后同一命令即可增量补录。
- 素材复用：`16x9.mp4` 可接到商品卡 `video` 字段（`public/affiliate/`），给 `/partners/` 品牌合作做样片。
