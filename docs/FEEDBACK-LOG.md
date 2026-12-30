# Boredory · 试玩反馈与迭代记录（FEEDBACK LOG）

> 用法：每个游戏在 §3 有一行「用户状态」（⬜ 待试玩 / 🟡 有意见 / ✅ 已确认 / 🔧 修改中 / ✔ 已改完）。
> 你试玩后把意见按 §1 的格式写进 §2「反馈队列」（或直接告诉我「把 <slug> 的 XX 改成 YY」），我按 §4 的流程改完回写。
> 当前自动回测：**50/50 PASS**（`qa-report/summary.md`，2026-12-27），截图在 `qa-report/shots/<slug>-desktop.png` / `-after.png` / `-mobile.png`。

---

## 1. 反馈怎么写（越具体越快）

每条反馈一行就够，格式：

```
[slug] 问题/想要的效果 → 期望结果（可选：截图/手机/桌面/哪一步）
```

例子：
- `[car-wash] 洗完到 97% 就停在 97%，剩下的泥点太难找 → 把通关线从 97% 调到 90%`
- `[fruit-slice] 手机上手指挡住水果 → 把水果生成位置抬高一点 / 减小刀光宽度`
- `[snake] 速度太快，第一分钟就死 → 初始速度从 7 格/秒降到 5 格/秒`
- `[gold-miner] 第一关配额 450 太慢 → 降到 300`
- `[bubble-wrap] 想要一个"全部捏爆"的按钮 → 加一个角落小按钮`

也可以只说感受（"太难 / 太慢 / 看不懂 / 不好听 / 画面想更亮"），我会自己判断改哪里。

**常见可调项（90% 的反馈落在这里）**

| 你说 | 我改哪里 |
|---|---|
| 太难 / 太快 / 太慢 / 太简单 | 对应的数值常量（速度、重力、时间、配额、生成间隔）在该游戏 `src/games/<slug>.ts` 顶部 |
| 画面太暗 / 颜色不好看 / 想换主色 | `content/games/<slug>.ts` 的 `accent` + 该游戏背景/配色 |
| 文案、标题、介绍、FAQ 想改 | `content/games/<slug>.ts` 的 `title/tagline/description/howTo/tips/faq`（description ≤160 字符） |
| 手机不好操作 | `src/games/<slug>.ts` 的 `layout()` 里触控/尺寸逻辑（手机画布约 358×340） |
| 音效太吵 / 没声音 / 想换音效 | `audio.play(...)` 调用与 `pitch/gain` |
| 想改玩法规则 | 在 `src/games/<slug>.ts` 的 `mount()` 里改逻辑，改完跑 `node scripts/qa.mjs <slug>` 回归 |
| 想换关联商品 | `content/games/<slug>.ts` 的 `products`（id 来自 `content/products.ts`） |

改完后我会：`npx tsc --noEmit` → `node scripts/qa.mjs <slug>`（截图对比）→ `npm run build` → 在 §2 标 ✔ 并写一行「改了什么」。

---

## 2. 反馈队列

| 日期 | 游戏 | 反馈/问题 | 处理 | 状态 |
|---|---|---|---|---|
| 2026-12-27 | （示例）所有 | 50 个游戏首次自动回测 | 全部通过，人工截图抽查 20+ 个 | ✔ |
|  |  |  |  |  |

> 上面示例行可以保留或删掉；新的反馈加在下面。

---

## 3. 50 个游戏清单与用户试玩状态

> 图例：⬜ 待试玩 · 🟡 有反馈待改 · 🔧 修改中 · ✅ 用户已确认 · ✔ 已改完待确认

### Satisfying（清洁/破坏/手感，10）

| slug | 名称 | 一句话玩法 | 状态 |
|---|---|---|---|
| car-wash | Car Wash | 拖动水枪把泥车冲洗到 100% 洁净，显示用时 | ⬜ |
| window-squeegee | Window Squeegee | 拖动刮水器刮开雾气玻璃，露出落日湖景 | ⬜ |
| soap-slicing | Soap Slicing | 拖刀切彩色皂块，皂片卷曲飞开 + 连击 | ⬜ |
| hydraulic-press | Hydraulic Press | 点击让液压机压下西瓜/易拉罐/小车/铁块 | ⬜ |
| fruit-slice | Fruit Slice | 滑屏切飞起的水果，3 连击加分，躲炸弹，60 秒 | ⬜ |
| kinetic-sand | Kinetic Sand | 在动力沙上拖拽刻槽（Rake/Smoother/Press 工具） | ⬜ |
| glass-shatter | Smash Glass | 连点玻璃 4 下生成裂纹并整块碎裂，计数 | ⬜ |
| paint-pour | Fluid Pour | 选色点击滴落/拖拽划出亮面颜料缎带 | ⬜ |
| log-chop | Log Chop | 点击挥斧劈柴，连击节奏 + 木屑横飞 | ⬜ |
| pottery-wheel | Pottery Wheel | 上下/左右拖坯，Match ≥ 92% 上釉，6 个目标器型循环 | ⬜ |

### Fidget（指尖解压，6）

| slug | 名称 | 一句话玩法 | 状态 |
|---|---|---|---|
| bubble-wrap | Bubble Wrap Pop | 6×8 气泡纸，滑过成片按爆，计时挑战 | ⬜ |
| fidget-spinner | Fidget Spinner | 拖拽甩动三叶陀螺，RPM 越高越快，记录最高 RPM | ⬜ |
| fidget-popper | Pop It Board | 6×6 硅胶按压板，全部按下计时，可重来 | ⬜ |
| stress-ball | Squishy Stress Ball | 按住捏扁会弹回来，松手果冻回弹 + 表情变化 | ⬜ |
| slime-stretch | Stretchy Slime | 拖拽拉出史莱姆拉丝，记录最长 cm | ⬜ |
| pen-spin | Pen Spin | 甩笔绕指旋转，保持不掉连转圈数 | ⬜ |

### Calm（放松/禅意，6）

| slug | 名称 | 一句话玩法 | 状态 |
|---|---|---|---|
| zen-ripples | Zen Ripples | 点/拖水面生成扩散涟漪与倒影 | ⬜ |
| lava-lamp | Lava Lamp | 点击加蜡团，三套配色循环 | ⬜ |
| breathing-bubble | Breathing Coach | 4-7-8 呼吸引导，3 轮打卡 | ⬜ |
| zen-tiles | Zen Tiles | 4×4 发光方块弹五声音阶，Auto 自动灯光秀 | ⬜ |
| koi-pond | Koi Pond | 点击撒鱼食，锦鲤游来吃，吃够 5 颗多一条鱼 | ⬜ |
| snow-globe | Snow Globe | 拖拽摇雪花球，三套场景切换 | ⬜ |

### Physics（物理玩具，6）

| slug | 名称 | 一句话玩法 | 状态 |
|---|---|---|---|
| newton-cradle | Newton's Cradle | 拖起端球松手，动量传递，记录碰撞次数 | ⬜ |
| bouncy-balls | Bouncy Balls | 点击投放彩色弹力球，球间弹性碰撞，上限 40 | ⬜ |
| domino-chain | Domino Chain | 点击推倒第一块多米诺，20 块连锁，可拖拽插新牌 | ⬜ |
| falling-sand | Falling Sand Box | 沙/水/火/擦 四工具的落沙模拟 | ⬜ |
| ragdoll-throw | Ragdoll Fling | 抓住布娃娃甩出去撞墙弹跳，累计 Bonks | ⬜ |
| paper-plane | Paper Plane | 拖动瞄准抛纸飞机，穿金环 + 米数计分 | ⬜ |

### Classic Remakes（经典重制，13）

| slug | 名称 | 一句话玩法 | 状态 |
|---|---|---|---|
| gold-miner | Gold Miner | 摆动钩子抓金块/钻石/炸药，每关配额 + 倒计时 | ⬜ |
| slingshot-smash | Slingshot Smash | 弹弓打积木塔与绿猪，3 关 | ⬜ |
| ninety-nine-floor | 99 Floors Down | 下落平台，躲尖刺/锯片，深度计分 | ⬜ |
| breakout | Brick Breaker | 挡板打砖块，掉落加宽/多球/减速道具，3 命 | ⬜ |
| snake | Neon Snake | 霓虹贪吃蛇，方向键/滑动，加速吃食 | ⬜ |
| flap-dash | Flap Dash | 点击拍翼穿柱，昼夜天气循环 | ⬜ |
| bubble-shooter | Bubble Shooter | 瞄准射泡泡，3 同色消除，悬空掉落，关卡 | ⬜ |
| cut-the-rope | Candy Rope | 切绳让糖果落进小怪嘴里，6 关 1–3 星 | ⬜ |
| dig-water | Dig for Water | 挖通道把水引到水管，22×14 网格 6 关 | ⬜ |
| doodle-jump | Sky Hopper | 自动弹跳向上踩平台（普通/移动/碎裂/弹簧），高度计分 | ⬜ |
| whack-a-mole | Whack-a-Mole | 3×3 打地鼠 30 秒，金地鼠加分，炸弹扣分 | ⬜ |
| drunk-walk | Wobble Walk | 鼠标左右控平衡，醉汉一直走，越走越晃，米数计分 | ⬜ |
| air-hockey | Air Hockey | 桌上冰球 vs AI，先到 7 分 | ⬜ |

### Roguelite & Idle（肉鸽/增量，4）

| slug | 名称 | 一句话玩法 | 状态 |
|---|---|---|---|
| survivor-arena | Survivor Arena | WASD 走位自动开火，升级三选一，3 分钟 Boss 战 | ⬜ |
| card-rogue | Card Rogue | 手牌 4 张打 3 怪，能量/格挡/连击，5 层遗物三选一 | ⬜ |
| put-out-the-sun | Put Out The Sun | 点击喷黑太阳，4 种升级，浇灭后三选一祝福 + Eclipse 倍率 | ⬜ |
| dungeon-run | Dungeon Run | 房间式地牢肉鸽，自动攻击，每 3 层遗物三选一，10 层通关 | ⬜ |

### Puzzle & Seek（解谜/寻找，5）

| slug | 名称 | 一句话玩法 | 状态 |
|---|---|---|---|
| haystack-needle | Needle in the Haystack | 放大镜找干草堆里的针，计时，越往后针越小 | ⬜ |
| odd-one-out | Odd One Out | 格子里找不一样的图标，3×3→6×6，45 秒 | ⬜ |
| merge-2048 | Merge 2048 | 方向键/滑动合并到 2048+，可撤销一步 | ⬜ |
| jigsaw-puzzle | Jigsaw Puzzle | 拖拼图块到板上，3×3→4×3→5×4，夕阳画 | ⬜ |
| memory-match | Memory Match | 4×4 翻牌配对 8 对，步数与计时，主题图标 | ⬜ |

---

## 4. 迭代优先级（我按这个顺序处理你的反馈）

1. **卡死 / 报错 / 手机不能玩** → 当天修，修完跑 `node scripts/qa.mjs <slug>`。
2. **看不懂怎么玩 / 提示不清** → 改 `howTo`、`hint`、起始动画（影响留存最大）。
3. **难度/手感数值** → 改常量，改完对比截图。
4. **美术/配色/音效** → 换 `accent`/调色板/音效参数。
5. **加新玩法/新关卡/新游戏** → 排到下一个迭代批次（每个新游戏约 1–2 小时，见 `docs/OPERATIONS-12M.md` §6.3）。

每次修改都会同步：
- `content/games/<slug>.ts` 的 `status`（`shipped` → `needs-polish` → `user-approved`）；
- 本文件 §2 队列与 §3 状态；
- 重新 `npm run build && npm run deploy`。

---

## 5. 迭代日志（重大改动记录）

| 日期 | 范围 | 改动 | 验证 |
|---|---|---|---|
| 2026-12-26 | 全部 | 0→50 个游戏、10 篇文章、/shop/、/partners/、静态资源与 OG 图 | `npm run build` + `verify` OK（77 HTML） |
| 2026-12-26 | 全部 50 游戏 | 首轮自动回测 + 截图抽查（桌面/手机） | `qa 50/50 PASS`（`qa-report/summary.md`） |
| 2026-12-26 | put-out-the-sun | 修复首帧报错（HUD 引用未定义变量） | `qa PASS` fps 60 |
| 2026-12-27 | 剪辑管线 | `scripts/clips.mjs` 上线，产出 3 条样片到 `outbox/` | 帧数 216/条，3 变体 mp4 + cover + 文案 |
