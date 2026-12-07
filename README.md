# Pairing Desk · 双侧配对桌（Tie profile + Equal/Strict 接台 + 独立手机续台）

纯静态前端（原生 ES modules + Canvas），无构建步骤、无第三方运行时依赖。

## 运行

在项目根目录启动静态服务器（必须用 http 而非 file://，ES module 与 localStorage 交接依赖同源）：

```bash
python3 -m http.server 8000
```

- 首页：<http://localhost:8000/index.html>（或 <http://localhost:8000/>）
- 独立手机续台/接台右牌页：<http://localhost:8000/phone.html>
- 测试：`node --test`（Node 22，共 58 个用例：`test/pairing.test.mjs` 原 30 个 + `test/tie.test.mjs` 新增 28 个）

## 原始台（保持不变的真实数据）

左牌 A..E 严格序（从最愿到最不愿，数组值为右牌号）：

| 左 | 严格序 |
|---|---|
| A | 4,3,1,0,2 |
| B | 0,3,1,2,4 |
| C | 0,3,1,4,2 |
| D | 4,1,2,0,3 |
| E | 4,2,1,3,0 |

右牌 R0..R4 严格序（值为左牌号）：

| 右 | 严格序 |
|---|---|
| R0 | 3,0,2,1,4 |
| R1 | 2,1,3,0,4 |
| R2 | 3,0,1,2,4 |
| R3 | 1,3,0,2,4 |
| R4 | 3,2,0,4,1 |

币价表（左 A..E 行 × 右 R0..R4 列）：

```
[1,2,2,5,1]
[3,1,3,2,5]
[1,5,5,5,3]
[2,3,3,4,5]
[1,4,5,5,5]
```

首页“原台真实参考板”两个按钮会用**五条逐一实锁命令 + 封板**重建两具独立五对板（列表为 A..E 各配右号）：

- `1,3,0,4,2`（串口 `PD-527A5271`）：原严格榜下 **0 个严格阻挡**；
- `3,0,1,4,2`（串口 `PD-527B5272`）：唯一旧严格阻挡 **C↔R0**（C：R1 第3→R0 第1；R0：B 第4→C 第3）。

两板的旧名次柱 Canvas 逐像素一致（导出 PNG 的 md5 相同），但逐对反对凭证不同。页面下方“Four-rank verification”表对每块完整板列出全部 20 个实际未配跨侧两件的**四个真实名次**（左当前伙伴名次/提议名次，右当前伙伴名次/提议名次），不拼接两张旧边柱。

## 真实并列 Tie profile

新增 `src/profiles.mjs`：左五张与右 R1–R4 完全保留原严格榜；**R0 真正把 C 与 B 登记为共用第 3 级**（竞赛排名，E 仍为第 5 级）：

```
R0 等级：D=1，A=2，C=3，B=3（共用），E=5
等级链：D › A › C ＝ B（并列第 3 级） › E
```

并列组以 `{side:'Right', card:0, grade:3, members:[2,1], names:['C','B']}` 真实登记，等级计算只认等级数字，组内存储顺序/牌号不参与判定；切换 profile 是写入动作日志的 `set-profile` 命令，保存/复开按动作日志重放复算。

判定定义（`src/blocks.mjs`）：

- **弱阻挡 weak**：双方都严格偏爱对方（提议等级 < 当前等级，两侧皆然）；
- **强阻挡 strong**：双方都不差（提议等级 ≤ 当前等级）且至少一方严格变好。

在固定原板 `1,3,0,4,2` 上启用真实并列后：

- 弱阻挡 = **0**；强阻挡 = **1**，即 **B↔R0**：B 由 R3 第2 严格变好到 R0 第1；R0 当前伙伴是 C（第3），提议 B 同为第3（并列），R0 不严格变好 → 不构成弱阻挡，但构成强阻挡。
- 对照板 `3,0,1,4,2` 的旧 C↔R0 在并列下从弱阻挡退为**仅强阻挡**（R0 对 B/C 并列第3）。

## 同一真实首档 A→R1 的工单枚举与硬线

Tie 工件用“Real first lock A→R1 · 实花 2”真实锁下首对（`fees[0][1]=2`）。此后同一真实锁位余下 **24** 个完整安排（`src/orders.mjs` 的 `enumerateProfile`），按费用与当前所选指标的阻挡数给非劣前沿；指标（弱/强）与两个上限（默认费 ≤15、该类阻挡 ≤5）均可调。

弱标准、默认上限（费15/阻5）前沿（可实际采纳的取舍）：

| 费 | 弱阻挡 | 安排（A..E 配右号） |
|---:|---:|---|
| 11 | 5 | `1,3,4,2,0`（低费） |
| 13 | 3 | `1,3,0,2,4` |
| 15 | 0 | `1,3,0,4,2`（较高费、弱稳） |

强标准、同上限前沿：`(11,5)` `[1,3,4,2,0]`、`(13,4)` `[1,3,0,2,4]`、`(15,1)` `[1,3,0,4,2]`（最后一案仍含不可避免的 B↔R0 并列强阻挡）。

已在浏览器中实际做成两案：低费案采纳 11 币工单并真实锁下第一新增对 **B→R3（费2，累计4）**；较高费案采纳 15 币弱零工单、同样实锁 B→R3 后，经“Send board to phone”把普通 `pairing-desk-1` 工件送到全新 `phone.html` 页，在手机页按计划续锁 C→R0、D→R4、E→R2 完成五对（弱0/强1）并可回传主页。试排枚举与读取可行表都不产生真锁；采纳后只能按锁定工单的下一对待锁。

硬线查询（页面 `#hardline` 与 `diagnose()`）：

- 费 ≤15 且**弱阻挡 0**：恰有 1 个可续方案 `[1,3,0,4,2]`（费15）；
- 费 ≤25 且**强阻挡 0**：从真正锁 A→R1 的档起 **0 个可续方案**（24 个续排中强阻挡最少为 1，最优即 `[1,3,0,4,2]` 的 B↔R0）。全表 120 个安排里虽存在唯一强稳档 `[0,3,1,4,2]`（费18，弱0/强0），但其首对是 **A→R0**，与真实首锁 A→R1 冲突——不为全局强稳改签首对，原档保持不变。

## 下站接台：Equal / Strict / Cover（`src/desks.mjs`）

下站固定以原严格榜实际完成并封的 `1,3,0,4,2`（`PD-527A5271`）为同源五实对。新增两台独立读自己的完整十张牌（同一真实 Tie 牌组）：

| 台 | 台序号 | 牌源 | 验收标准 | 固定原板十牌读完后的判定 |
|---|---|---|---|---|
| Equal | `PD-EQ01` | Tie（R0 C/B 并列第3） | 弱 weak | **Accepted**（弱阻挡 0；强阻挡 1 不被弱标准计） |
| Strict | `PD-ST01` | Tie（同） | 强 strong | **Rejected**（强阻挡 1：B↔R0 并列理由） |
| Cover（原台保留） | `PD-H91` | 原榜，右 R0 整张盖住 | 原严格证据 | **Pending**：R0 卡为 null，绝不以封源表代读；已有明确反对可立即 Rejected，无真反对而有缺证则待补 |

原 Clear（`PD-C41`，Accepted）/ Flip（`PD-F62`，Rejected，翻牌产生 B? 实际为 `[1,0]` 即 B↔R0 新阻挡）/ Cover 三接台行为与原测试完全一致。

每台流程在 UI 上强制两段式：主页按读序实读五张左牌（位置 0–4）→“Save 5 left reads · 存交接并开全新手机页读右牌”把带 checksum 的工件写入 localStorage 并打开 `phone.html?handoff=desk` → 手机页实读五张右牌（位置 5–9）→ 出判定与逐对理由，可存台票 JSON / 完整工件 / 回传主页，主页“Import phone ticket”复开后进入“Previous station tickets”历史。每组实牌保存自己的台序号、具名排名或 Covered 缺项、同源五实对、双方四个实际比较名次与判定。

## 保存、复开与防伪

- 保存文件为 `{version:'pairing-desk-1', state, checksum}`；checksum 是 state JSON 的 FNV-1a。
- 复开不只校验 checksum，还从 `state.actions` 逐条重放全部命令（锁、采纳、封板、 dock、read、set-profile、set-metric），重放结果必须与存档 state 逐字节一致；物理牌面由台注册表实时生成。
- 因此改实排名、改并列分组/等级、改验收标准、改台判定后即使重算普通 checksum，也会在物理重放比对处被拒（`Saved pairs or station cards disagree with the physical replay.`）。`test/tie.test.mjs` 含对应伪造用例。

## 代码地图

- `src/stock.mjs`：原始十张严格榜、币价、Clear/Flip/Cover 三台与物理牌读取（保持原导出与 `stations` 三键不变）。
- `src/profiles.mjs`：strict/tie 两套等级档案、R0 真实并列登记、竞赛等级表与等级链文案。
- `src/blocks.mjs`：等级化双边审计（弱/强/并列/缺证语义、20 比较四方名次与见证文案）。
- `src/matching.mjs`：原有 pair 校验、费用、旧名次柱、严格 `audit/result`（原测试契约不变）。
- `src/orders.mjs`：24 续排枚举、profile/metric 非劣前沿、硬线诊断 `diagnose()`。
- `src/desks.mjs`：Equal/Strict 注册表、统一读牌与按标准检查；兼容原三站。
- `src/receiver.mjs`：原三站的独立证据检查（未改动语义）。
- `src/archive.mjs`：状态机、命令白名单、checksum、动作重放复开。
- `src/evidence.mjs`：旧名次柱/联线 Canvas、CSV、台票；支持等级化柱图与按报告画阻挡虚线。
- `src/app.mjs` + `index.html` + `desk.css`：主页工作台。
- `src/phone.mjs` + `phone.html` + `phone.css`：独立手机续台（工件续配 + 接台右牌两段读）。
- `artifacts/`：用真实引擎生成并全部通过 `reopen` 的示例工件（两具原板、Tie 首锁、低/高费案、手机完成板、Equal/Strict/Cover 台票、导出 PNG）。

## 浏览器端到端核验

`/tmp/pw/e2e.mjs`（Playwright + 本机 headless Chromium）按真实点击走完 A–H 八段：两原板与像素一致旧柱、低费实锁案、高费案手机续完回传、Equal 两段读 Accepted、Strict 两段读 Rejected、Cover 缺证 Pending、伪造档拒开、15/弱0 与 25/强0 硬线；全程无 console/page error。
