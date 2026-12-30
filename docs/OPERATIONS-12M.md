# Boredory · 12 个月运营手册（2027）

> 站点：https://boredory.com · 50 个原创浏览器解压小游戏 + 10 篇博客 + 联盟带货 + 展示广告 + 品牌合作位
> 技术栈：纯静态（Vite MPA + 原生 TS + Canvas），部署在 Cloudflare Pages
> 本手册 = 上线步骤 + 每月动作 + 数据看板 + 加注/止损规则。计划原文见 `.trae/documents/boredory-stress-relief-games-plan.md`。
> 配套文档：`docs/SOCIAL-PLAYBOOK.md`（短视频分发与平台分成）、`docs/FEEDBACK-LOG.md`（试玩反馈与修改流程）、`docs/BD-KIT-zh.md`（面向国内跨境卖家的中文招商包）。

---

## 0. 现状速览（2026-12-27）

| 项目 | 状态 |
|---|---|
| 游戏 | **50 个**，全部通过自动回测（`qa-report/summary.md`：50/50 PASS，桌面 1280×800 + 手机 390×844 双端） |
| 分类 | satisfying 10 · fidget 6 · calm 6 · physics 6 · classic 13 · roguelite 4 · puzzle 5 |
| 文章 | 10 篇（含 1 篇支柱长文 + 9 篇长尾，每篇带 FAQ / 内嵌游戏卡 / 商品卡） |
| 页面 | 构建产物 77 个 HTML：首页、/games/、7 个分类页、50 个游戏页、/blog/ + 10 篇文章、/shop/、/partners/、about/privacy/terms/contact、404 |
| 静态资源 | sitemap.xml（76 URL）、robots.txt、ads.txt、manifest、OG 图（每页一张）、19 张商品 SVG 插画、图标 |
| 商品库 | 19 个商品（`content/products.ts`），4 大网络（Amazon / AliExpress / Shopee / TikTok Shop）可路由 |
| 短视频管线 | `npm run clips`（Playwright 录 9:16 + ffmpeg 剪 9:16/16:9/1:1 + cover + 各平台文案），已产出 3 条样片到 `outbox/` |
| 部署 | **未上线**（本机 wrangler 未登录 Cloudflare），按 §1 操作即可 |
| 变现开关 | AdSense / Amazon tag / 联盟链接全部通过 `.env` 与 `content/products.ts` 配置，改完重新 `npm run build && npm run deploy` |

### 常用命令

```bash
npm run dev          # 本地开发（自动生成注册表+页面+资源，http://localhost:5173）
npm run build        # 生成注册表/页面/资源 → vite build → verify 全站校验
npm run qa           # 自动回测全部游戏（预览 4173 + Edge 无头），报告在 qa-report/
node scripts/qa.mjs bubble-wrap snake   # 只回测指定游戏
npm run clips        # 录 3 条默认样片到 outbox/
node scripts/clips.mjs --all            # 录全部 50 个游戏的短视频素材（约 25 分钟）
node scripts/clips.mjs snake breakout   # 只录指定游戏
npm run deploy       # wrangler pages deploy dist --project-name boredory
```

---

## 1. 上线清单（一次做完，约 15 分钟）

### 1.1 部署到 Cloudflare Pages

方式 A（命令行，推荐先做）：

```powershell
npx wrangler login          # 浏览器弹出 Cloudflare 授权页，点 Allow
npx wrangler whoami         # 确认已登录、看到账号 ID
npm run build               # 确保 dist/ 是最新的
npm run deploy              # 首次会自动创建名为 boredory 的 Pages 项目
```

首次部署成功后会得到 `https://boredory.pages.dev`。之后每次改完内容：`npm run build && npm run deploy`（约 30 秒生效）。

方式 B（Git 自动部署，推荐长期用）：把仓库推到 GitHub（**私有仓库**即可，Cloudflare 仍可拉取），在 Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git → 选仓库 → Build command `npm run build`，Output directory `dist`，Node 版本选 20 或以上（现用 Node 25 构建通过，Sitemap/页面生成均在构建期完成）。以后 git push 即自动上线。

### 1.2 绑定域名 boredory.com

Cloudflare Dashboard → boredory Pages 项目 → Custom domains → Set up a custom domain → 输入 `boredory.com` 与 `www.boredory.com`。若 DNS 托管在 Cloudflare 一键即可；否则按提示到域名商改 NS 到 Cloudflare。

### 1.3 环境变量（Cloudflare Pages → Settings → Environment variables）

| 变量 | 说明 | 何时填 |
|---|---|---|
| `SITE_URL` | 正式域名 `https://boredory.com`（canonical / OG / sitemap 使用）。域名未生效前可先用 `https://boredory.pages.dev` | 上线即填 |
| `ADSENSE_CLIENT` | `ca-pub-xxxxxxxxxxxxxxxx`，填了才加载广告脚本；留空则全站无广告 | AdSense 审核通过后 |
| `ADSENSE_SLOT_INFEED` / `_GAME` / `_ARTICLE` | 手动广告位 id（不填时靠 Auto ads） | 可选 |
| `GOOGLE_SITE_VERIFICATION` | Search Console URL-prefix 验证码 | 第 1 周 |
| `CF_BEACON_TOKEN` | Cloudflare Web Analytics token（也可在 Dashboard 一键开关） | 第 1 周 |
| `AMAZON_TAG` | Amazon Associates 追踪 ID，如 `boredory-20`，会自动作为 `?tag=` 追加 | Amazon 联盟通过后 |
| `CONTACT_EMAIL` | 默认 `hello@boredory.com`（需在 Cloudflare Email Routing 或你的邮箱里开通） | 上线前 |

> 本地开发时把同样的变量写进 `.env`（复制 `.env.example`）。注意：这些变量**构建期**就会被写进静态 HTML，所以改完要重新 build + deploy。

### 1.4 搜索收录（第 1 周内做完）

1. Google Search Console 添加资源（建议域名资源，用 Cloudflare DNS 验证最省事）→ Sitemaps 提交 `https://boredory.com/sitemap.xml`。
2. Bing Webmaster Tools 提交同一 sitemap（可直接从 GSC 导入）。
3. 打开 Cloudflare Web Analytics。
4. 用 GSC 的 URL Inspection 手动请求收录首页、`/games/`、3 个分类页与 3 个支柱页面（`/blog/free-stress-relief-games-online/`、`/shop/`、`/partners/`）。
5. 提交 AdSense 审核：AdSense 后台 → 站点 → 添加 `boredory.com` → 把 `ADSENSE_CLIENT` 填到环境变量并重新部署 → 点 Verify。审核周期通常 3–14 天。**审核期间站内游戏和文章都必须是可访问的、原创的、无版权素材的**（当前站内所有美术与音频均为程序生成，无外部图片/音频，符合要求）。

### 1.5 联盟账号（第 1 周注册，审核通过后填链接）

| 网络 | 注册入口 | 关键设置 | 填入位置 |
|---|---|---|---|
| AliExpress 联盟（Portals） | portals.aliexpress.com | 站点填 boredory.com，拿 AppKey/追踪 ID | `content/products.ts` 每个商品的 `links.aliexpress` / `url` |
| Amazon Associates | affiliate-program.amazon.com | 站点填 boredory.com；填 `AMAZON_TAG` 环境变量，商品 `links.amazon` 用搜索结果页即可（tag 会自动加上） | `.env` 的 `AMAZON_TAG` + `content/products.ts` |
| Shopee Affiliate | affiliate.shopee.sg（或对应站点） | 生成带 sub_id 的短链 | `content/products.ts` 的 `links.shopee` |
| TikTok Shop Affiliate | seller-us.tiktok.com 的联盟入口 / 达人中心 | 需要短视频带挂车（见 SOCIAL-PLAYBOOK） | `links.tiktok` |

商品结构（`content/products.ts` 里单个商品）：

```ts
{
  id: 'fidget-spinner',
  url: 'ali...',                                  // 默认外链（AliExpress 或你的主推网络）
  links: { amazon: '...', aliexpress: '...', shopee: '...', tiktok: '...' }, // 按用户地区/网络自动路由；没填的前端不显示
  video: '/affiliate/xxx.mp4',                    // 可选：竖屏实拍视频，商品卡会自动静音循环
}
```

修改后 `npm run build && npm run deploy`，所有相关游戏页 / 文章 / `/shop/` 同时生效。所有出站链接均带 `rel="sponsored nofollow noopener"` 与「Ad · We may earn a commission」披露。

---

## 2. 收入公式与五个引擎

```
月收入 = PV/1000 × (展示广告 RPM + 联盟带货 RPM) + 品牌合作收入 + 平台内容分成 + 其他（付费去广告）
```

| 引擎 | 现状 | 启动动作 |
|---|---|---|
| ① 展示广告 | 代码就绪，填 `ADSENSE_CLIENT` 即生效 | 第 1 周送审 → 过审后开 Auto ads；月 PV ≥ 1 万申请 Ezoic；月会话 ≥ 5 万冲 Mediavine/Raptive |
| ② 联盟带货 | 19 商品 + 地区路由就绪，链接是搜索页兜底 | 注册 4 家联盟后替换 `links`；`AMAZON_TAG` 填好后自动加 tag |
| ③ 品牌合作 | `/partners/` 页 + `docs/BD-KIT-zh.md` 话术报价就绪 | 第 2 个月起每周私信 20 个国内跨境卖家（见 BD-KIT） |
| ④ 短视频引流 | `npm run clips` 管线就绪，3 条样片在 `outbox/` | 第 2 个月起日更 Shorts/TikTok/Reels（见 SOCIAL-PLAYBOOK） |
| ⑤ 平台分成 | 教程在 SOCIAL-PLAYBOOK | 达门槛即开通：YouTube YPP 优先（走已有 AdSense 收款最顺），其次 TikTok Creator Rewards、X Ads 分成、Meta、Snapchat |

**收入情景（诚实版）**

| 情景 | 6 个月 | 12 个月 | 假设 |
|---|---|---|---|
| 保守 | $150/月 | $800/月 | PV 8k/天，RPM $3，联盟+合作≈0 |
| 基准 | $600/月 | $3,500/月 | PV 30k/天，RPM $4 + 联盟 $0.8 + 合作 $300/月 |
| 乐观 | $1,800/月 | $10,000+/月 | PV 70k+/天，RPM $6 + 联盟 $1.5 + 合作 $1,500/月 + 平台分成与带货 $500–1,500/月 |

> 2027 年 2 月前（约 M2）任何情景都不到 $10k/月。$10k/月是 12 个月「乐观」情景的目标，靠的是把上面 5 个引擎全部跑起来，而不是单个引擎。

---

## 3. 月度路线图（M1–M12，每月初对照执行）

> 每个月末填好 §5 的复盘表，再决定下月是否加注。

### M1（2027-01）上线 + 收录 + 建号
- 完成 §1 全部（部署、域名、GSC/Bing、AdSense 送审、联盟注册）。
- 注册并养号（统一品牌名 Boredory，头像/简介/链接统一用 `docs/SOCIAL-PLAYBOOK.md` 的模板）：YouTube、X（建议购 Premium 为分成资格做准备）、TikTok、Instagram、Pinterest。
- Reddit 首发（r/InternetIsBeautiful、r/WebGames、r/StressRelief 等，文案模板在 SOCIAL-PLAYBOOK），Product Hunt 预热。
- 用 `npm run clips` 录 10–15 条素材备用。
- KPI：收录 ≥ 30 页；PV ≥ 200/天（首发日会有脉冲）。

### M2（2027-02）起量试水 + 短视频启动
- 每周 +1 新游戏、+2 新文章（流程见 §6）；`npm run clips --all` 一次产出全部素材。
- 短视频日更：YouTube Shorts 1 条/天、TikTok 1 条/天、X 1–2 条/天（含投票贴）、Reels 同步。
- 开始私信卖家：每周 20 个（BD-KIT），目标签 3 个免费 CPS。
- KPI：PV ≥ 1,000/天；联盟首单；单平台粉丝 ≥ 500。

### M3（2027-03）内容集群 + 长视频
- 文章累计 35+：新增「best free X games」榜单页、季节性游戏（如春季/愚人节）。
- 申请 Ezoic（月 PV ≥ 1 万）；YouTube 16:9 合集长视频周更（用 `16x9.mp4` 素材拼合集），冲 YPP（1,000 订阅）。
- Pinterest 每日 3–5 Pin（游戏截图 + OG 图）。
- KPI：PV ≥ 3,000/天；月收入 ≥ $100。

### M4–M6 放大 + 平台分成开通
- 游戏 50 → 65；文章 35 → 80；上线邮件周报（订阅换「新游戏抢先玩」）。
- 交付首批品牌合作（联名游戏 + 成片短视频），见 BD-KIT 交付清单。
- 达标即开通：YouTube YPP（1,000 订阅 + 4,000 小时 或 1,000 万 Shorts 观看/90 天）、TikTok Creator Rewards（1 万粉 + 近 30 天 10 万播放）+ TikTok Shop 联盟、X 广告分成（Premium + 近 3 月 500 万曝光 + Stripe 地区）、Meta Content Monetization（约 1 万粉 + 5 万播放/30 天）。
- 2 个外链/周（榜单收录站、客座文、HARO 类问答）。
- KPI：PV ≥ 10,000/天；月收入 ≥ $500；平台分成首次到账。

### M7–M9 变现优化
- 广告位 AB 测试（手动位 vs Auto ads）；高 RPM 国家内容倾斜（美/英/加/澳/德）；评估付费去广告/高级版（Stripe/Gumroad，$2.99 买断）。
- 游戏 65 → 80；Snapchat Spotlight 同步；YouTube 播放列表/系列化（每个分类一个系列）；节日游戏（万圣/黑五/圣诞）。
- KPI：PV ≥ 25,000/天；月收入 ≥ $1,500（平台分成 ≥ $200）。

### M10–M12 冲刺 $10k
- 游戏 80 → 100；冲 Mediavine/Raptive 门槛；品牌合作 5–10 家；成熟游戏的「联名品牌版」2 个。
- 全年复盘、年度榜单、Top 游戏做成系列 IP（固定开场钩子/栏目名）。
- 仅当 ROI > 1 时小规模测试付费投放（如 TikTok 抖+/Spark Ads 投已自然起量的视频）。
- KPI：PV ≥ 50,000–100,000/天；月收入 $3,000–10,000。

### 加注 / 止损规则
- 某渠道连续 4 周无正反馈 → 停掉，把时间移到短视频或品牌合作。
- M6 月收入 < $300 → 从「堆游戏」改为「10 个高流量核心游戏 + 短视频分发」，给 Top 10 游戏每个做 2–3 条不同钩子的短视频。
- 某游戏进 Top 10 流量 → 优先做 2–3 个同机制变体（已被验证的爽点）。
- 每周固定节奏：1 新游戏 / 2 新文章 / 1 次全量 QA 回归（`npm run qa`）/ 1 份周报。

---

## 4. 数据看板（每周一更新）

| 指标 | 来源 | 目标（M3/M6/M12） |
|---|---|---|
| 收录页数 | GSC → 页面 → 已编入索引 | 30 / 80 / 150 |
| 展示 / 点击 / CTR / 平均排名 | GSC 效果报告 | CTR ≥ 3% |
| PV、UV、Top 国家 | Cloudflare Web Analytics | 3k / 10k / 50k+ 每天 |
| 每千次展示收入（RPM） | AdSense（或 Ezoic） | $3 / $4 / $6 |
| 联盟点击 / 出单 / 佣金 | 各联盟后台（`sub_id=boredory-<slug>` 可看哪个游戏出单） | 首单 / $10/天 / $50/天 |
| 短视频播放 / 涨粉 | 各平台 Studio | 合计 10k / 100k / 1M 每周 |
| 品牌合作询盘 / 成交 | 邮箱 | 3 / 5 / 10 家 |
| 自动回测 | `qa-report/summary.md` | 始终保持全绿 |

---

## 5. 月度复盘模板（每月最后一天填写）

```md
## 2027-0X 复盘
- PV（日均）：____  环比 ____%   收入：广告 $____ / 联盟 $____ / 合作 $____ / 平台 $____
- Top 5 游戏（按落地页 PV）：1. ____ 2. ____ 3. ____ 4. ____ 5. ____
- Top 5 搜索词与排名：____
- 本月新增收录页：____   文章累计：____   游戏累计：____
- 短视频：发 ____ 条，总播放 ____，最高播放视频：____（钩子：____）
- 品牌合作：私信 ____，回复 ____，成交 ____
- 下月只做三件事：①____ ②____ ③____
- 需要砍掉的事：____
```

---

## 6. 如何迭代（加游戏 / 改游戏 / 加文章）

### 6.1 改文案、标题、价格、FAQ
- 游戏元数据：`content/games/<slug>.ts`（title / tagline / description ≤160 字 / howTo / tips / faq / products / qa / clip）。
- 文章：`content/posts/<slug>.ts`（正文支持 `##`/`###`/列表/表格/`>`、`[[product:id]]`、`[[game:slug]]` 内嵌卡片）。
- 商品：`content/products.ts`（链接、价格带、视频、blurb）。
- 改完 `npm run build`（会自动校验标题/描述唯一、内链有效）→ `npm run deploy`。

### 6.2 改游戏玩法/数值/画面
- 玩法代码：`src/games/<slug>.ts`（每个游戏一个独立文件，`mount(api)` 内自包含）。
- 必须遵守的约定（新写或大改时）：只画程序化 canvas（无外部图片）；每帧铺不透明背景；不要调 `ctx.setTransform`（Stage 已处理 DPR）；用 `api.stage.width/height` 做响应式布局；通过 `api.pointer / api.keys / api.audio / api.storage` 交互；清理在 `return { destroy() }`。
- 改完先跑 `node scripts/qa.mjs <slug>` 看 `qa-report/shots/<slug>-*.png` 与 `qa-report/summary.md`；`FAIL` 时按提示修（常见：diff 太小=视觉变化不明显、var 太小=画面空、fps 低=每帧做了重活）。

### 6.3 加一个新游戏（约 1–2 小时）
1. `content/games/<slug>.ts`：复制 `content/games/bubble-wrap.ts` 改字段（`glyph` 必须用 `content/glyphs.ts` 里已有的键；`products` 用 `content/products.ts` 已有 id；`qa` 写一个能看清变化的自动操作；`clip` 写 5–10 步录屏脚本）。
2. `src/games/<slug>.ts`：实现 `mount(api)`（参考 `src/games/bubble-wrap.ts`）。
3. `npm run build`（自动把新游戏接入注册表、分类页、sitemap、OG 图）→ `node scripts/qa.mjs <slug>` → 截图确认 → `npm run deploy`。
4. 记一笔到 `docs/FEEDBACK-LOG.md` 的游戏表。

### 6.4 加一篇文章
1. 新建 `content/posts/<slug>.ts`（参考 `content/posts/free-stress-relief-games-online.ts`，`description` ≤160 字，`faq` 2–3 组）。
2. 在 `content/posts/index.ts` 里 import 并加入 `posts` 数组。
3. `npm run build`（校验内链/标题唯一）→ `npm run deploy`。

---

## 7. 合规与风险清单

- **原创性**：全部美术/音效/代码为原创或程序生成，无第三方图片、字体、音频文件；重制类游戏页面已标注 `Inspired by:` 且声明「original remake — new code, art and sound」，不使用任何原商标名/角色。
- **联盟披露**：每个商品卡都有 `Ad · We may earn a commission`，出站链接 `rel="sponsored nofollow noopener"`；`/shop/` 页面有专门说明段。
- **AdSense 政策**：无诱导点击、无自动弹窗、广告位与游戏区分离；内容以游戏与原创文章为主，联盟卡片是配角。
- **隐私**：无账号系统、无站内聊天、无第三方追踪脚本（除可选 AdSense/Analytics），`/privacy/`、`/terms/` 已就位，上线前把联系邮箱与生效日期核对一遍。
- **数据安全**：`.env` 不进仓库（已在 `.gitignore`）；不要在客户端代码里写任何联盟密钥（当前商品链接均为公开 URL，密钥类信息只放环境变量）。
- **平台账号地区限制**：X / TikTok / Meta / Snapchat 的分成计划要求账号注册地或收款地区（Stripe 支持地区）与税表（W-9/W-8BEN）。不满足时这些平台只做「引流渠道」（流量回站变现，主链路不依赖它们）。详见 `docs/SOCIAL-PLAYBOOK.md`。
