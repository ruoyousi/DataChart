# DataChart E2E 测试环境可行性评估

评估日期：2026-10-09
评估对象：`tauri-app/`（Tauri 2 + Vue 3 + Vite 6 + Element Plus + Chart.js）
目标：建立可长期用于回归测试的 E2E 环境

---

## 一、结论速览

> **本文档已按 `docs/e2e-BrowserMode方案评估.md` 的后续结论修订**（见 §一、§七、§八、§九）。核心变化：实测发现全项目仅 `useExport.ts` 一处依赖 Tauri API，故**主力回归层改判为 L1 Browser Mode**，L2 embedded 降级为只承载 3~4 条真机用例。

| 项 | 结论 |
|---|---|
| 整体可行性 | **可行**，但需调整技术选型 |
| 用户原方案（tauri-driver + WebDriverIO） | ⚠️ **不推荐作为 CI 主路径**，官方驱动在提权环境下已长期受阻 |
| 推荐方案 | **主力：Browser Mode（Chrome + Vite dev server，零 Rust 改动）**；补充：`@wdio/tauri-service` + **embedded** 驱动跑少量真机用例 |
| 应用自身可测性 | **优秀**。导入走 DOM file input（可真实自动化），全项目仅 1 个文件依赖原生 API |
| 覆盖率 | 69 条用例中 **59 条（85.5%）完整覆盖** + 7 条降级为参数断言 = **95.7% 可纳入 L1 门禁** |
| 最大阻塞点 | 原生保存对话框无法被 WebDriver 控制 → 导出只能断言入参与字节，**无法验证真实落盘** |
| 前置改造 | 需补 `data-testid`、暴露测试钩子、mock IPC；**L1 路线无需改动 Rust 侧** |

---

## 二、现状盘点（实测）

### 2.1 项目技术栈

```
Tauri        2.5.x（Cargo.toml: tauri = "2"）
Vue          3.5.13
Vite         6.0.7
TypeScript   5.6.3
Element Plus 2.9.x
Chart.js     4.4.8
xlsx         0.18.5
vue-i18n     10.0.5
Tauri 插件   tauri-plugin-dialog 2、tauri-plugin-fs 2
```

**测试基建现状：完全空白。** 仓库内无任何 `wdio.conf`、`tests/`、`e2e/`、CI workflow、单测配置。`package.json` 的 scripts 只有 `dev` / `build` / `preview` / `tauri`。

### 2.2 本机环境

| 组件 | 状态 |
|---|---|
| rustc / cargo | 1.97.1 ✅（满足 tauri-driver 2.1.0 要求的 1.90+） |
| Node.js | v24.13.0 ✅（要求 18+） |
| npm | 11.6.2 ✅ |
| WebView2 Runtime | **154.0.4258.x** ⚠️（已高于出问题的 150 版本） |
| Edge 浏览器 | 154.0.4258.x |
| tauri-driver | ❌ 未安装 |
| msedgedriver.exe | ❌ 未安装 |
| 当前会话权限 | **非提权**（`IsInRole(Administrator) = False`） |

### 2.3 依赖版本（已联网核实）

| 包 | 最新稳定版 | 备注 |
|---|---|---|
| `@wdio/tauri-service` (npm) | 1.5.0 | WebdriverIO 官方维护 |
| `@wdio/cli` (npm) | 10.0.2 | |
| `tauri-plugin-wdio-webdriver` (crates.io) | 1.5.0 | 2026-10-08 发布，活跃维护，下载量 21 万+ |
| `tauri-driver` (crates.io) | 2.1.0 | 另有 3.0.0-alpha.1 |

---

## 三、核心风险：tauri-driver 在 Windows 上已长期受阻

这是本次评估最重要的发现，直接否定了原方案的默认形态。

### 3.1 故障事实

来源：`webdriverio/desktop-mobile` issue **#542**「WebView2 Runtime 150 breaks Windows WebDriver automation (Tauri + Electrobun)」
（2026-07-23 提出，2026-09-18 关闭；标签 `type:bug`、`status:blocked`、`os:windows`、`scope:tauri`）

**根因**：WebView2 Runtime 150 对**提权宿主进程**做了加固，使其忽略通过命令行 / HKCU 注册表 / `WEBVIEW2_*` 环境变量传入的 `--remote-debugging-port`，只有 HKLM 策略与 WebView2 API 传参能存活。微软将此视为 by-design（参见 `MicrosoftEdge/WebView2Feedback#5645`）。

任何在 Windows 上通过 CDP 驱动 WebView2 的框架都会丢失调试端口，会话创建直接超时：

```
WebDriverError: The operation was aborted due to timeout
when running ".../session" with method "POST"
```

**症状特征**：`MicrosoftEdge 150.0.4078.65` → session timeout。

### 3.2 修复前景：明确悲观

issue 原文对 Tauri 的定性（重点）：

- 上游修复尝试 `tauri-apps/wry#1783`（改为通过 WebView2 API 传参）**已被拒绝** —— wry 维护者认为上游对提权宿主的加固是正确的，不会回退；任何 wry 侧修复都是长期项（最好情况下也只是 v3 的一个 `automation` cargo feature flag）。跟踪 issue：`tauri-apps/wry#1782`。
- 结论原文：*"no imminent upstream fix (wry declined), so the official/crabnebula Windows allow-fail is **long-term**; the embedded driver is the supported Windows path meanwhile."*
- 官方 CI 处置：Tauri 的 Windows E2E lane 已被设为 **allow-fail**（可失败不阻塞），而 embedded / Linux / macOS lane 仍为必需。

即：`tauri-driver`（official provider）与 CrabNebula provider 在 Windows 上都属于**长期受阻**，不是等几天就能修的临时故障。

### 3.3 对本项目的具体影响（需区分两种环境）

| 环境 | 是否受影响 | 说明 |
|---|---|---|
| **本机开发**（当前非提权会话） | 🟡 大概率仍可用 | 该加固只作用于**提权**宿主进程；issue 明确写「the regression only manifests on an elevated host」 |
| **CI（GitHub Actions 等）** | 🔴 已阻塞 | Windows runner 以管理员身份运行，正中加固范围；且这是长期状态 |

**加重因素**：微软已于 2026-08-24 宣布 WebView2 Runtime 发布节奏从 4 周缩短为 **2 周**（Edge 153 起）。官方路径依赖「msedgedriver 版本 ↔ WebView2 版本」严格匹配，节奏加快意味着版本错配的排查成本持续上升。

### 3.4 建议

用户提的「tauri-driver + WebDriverIO」在**技术栈层面仍然成立**（WebDriverIO 是对的），但驱动实现层应从 `tauri-driver` 换成 **embedded provider**：

- Tauri 官方文档（v2.tauri.app/develop/tests/webdriver）现已把 `@wdio/tauri-service` 列为**推荐方式**，`tauri-driver` 降级为「非 Node.js 项目 / 用 Selenium / 自建 harness」时的直驱选项。
- embedded 驱动不走 `--remote-debugging-port`，**对该故障免疫**，是三平台（Win/Linux/macOS）一致的稳定路径。
- 代价：需在 Rust 侧加一个插件依赖（仅 debug 构建启用，见 §6.3）。

> 若坚持 tauri-driver：本机可以跑通做验证，但**不能**作为回归测试的 CI 基座，等于每次都要手工在本机跑。

---

## 四、推荐技术架构

### 4.1 三层测试金字塔

```
L1  Browser Mode（渲染层，Chrome + Vite dev server）
    ├─ 无需 Tauri 二进制、无需驱动、无需 Rust 插件
    ├─ 拦截 invoke() 实现命令 mock，断言入参
    ├─ 速度最快，适合承载绝大多数 UI 逻辑回归
    └─ 覆盖：解析、配置联动、校验、i18n、tab、编辑数据

L2  Embedded WebDriver（真实 Tauri 二进制）
    ├─ tauri-plugin-wdio-webdriver + tauri-plugin-wdio
    ├─ 真实窗口、真实 IPC、真实 fs 写盘
    └─ 覆盖：启动冒烟、原生集成、导出落盘

L3  Vitest 单测（纯函数，可选但强烈建议）
    └─ detectDelimiter / parseText / base64ToBytes /
       buildSinglePageHtml / extractDatasets
```

**为什么强调 L1**：本项目 UI 逻辑占比高、原生依赖面窄（只有导出用到 dialog+fs），Browser Mode 能以极低成本吃掉大部分回归用例，且不受 WebView2 版本波动影响。L2 只跑少量必须真机验证的用例，避免每次回归都 `cargo build`。

### 4.2 依赖清单

```jsonc
// package.json devDependencies
"@wdio/cli": "^10.0.2",
"@wdio/tauri-service": "^1.5.0",
"@wdio/mocha-framework": "^10.x",
"@wdio/spec-reporter": "^10.x",
"expect-webdriverio": "^5.x",
"tsx": "^4.x"          // 运行 wdio.conf.ts
// 可选：L3 单测
"vitest": "^3.x", "@vue/test-utils": "^2.x", "jsdom": "^26.x"
```

```toml
# src-tauri/Cargo.toml —— 仅 debug 构建启用，严禁进 release
[dependencies]
tauri-plugin-wdio-webdriver = "1.5.0"   # embedded WebDriver 服务器（L2 必需）
tauri-plugin-wdio = "1.x"               # browser.tauri.execute() + IPC mock + 日志捕获
```

### 4.3 建议目录结构

```
tauri-app/
├─ wdio.conf.ts                 # L2 嵌入式驱动配置
├─ wdio.browser.conf.ts         # L1 Browser Mode 配置
├─ e2e/
│  ├─ specs/
│  │  ├─ 01-shell.spec.ts       # 启动/外壳/i18n/布局
│  │  ├─ 02-upload.spec.ts      # 上传与解析
│  │  ├─ 03-edit-data.spec.ts   # 编辑数据 tab（新功能重点回归）
│  │  ├─ 04-chart-config.spec.ts
│  │  ├─ 05-chart-display.spec.ts
│  │  ├─ 06-export.spec.ts
│  │  └─ 07-golden-path.spec.ts # 端到端主流程
│  ├─ fixtures/
│  │  ├─ sample-valid.csv        # 多列多行
│  │  ├─ sample-single-row.csv   # 只有表头 → 触发数据不足
│  │  ├─ sample.tsv              # 制表符分隔
│  │  └─ sample.xlsx
│  ├─ helpers/
│  │  ├─ data.ts                 # 注入数据的辅助（绕开 file input 时备用）
│  │  ├─ element-plus.ts         # el-select/el-radio 封装选择器
│  │  └─ mock.ts                 # dialog/fs 的 IPC mock
│  └─ screenshots/               # 基线图 + 差异图（gitignore 差异图）
└─ unit/                          # L3（可选）
```

---

## 五、应用可测性分析（逐模块）

### 5.1 🟢 有利条件：导入路径完全可自动化

关键发现——**上传不使用 Tauri 原生对话框**：

```vue
<!-- UploadPanel.vue:4-11 -->
<el-upload drag :auto-upload="false" :show-file-list="false"
           :accept="accept" :on-change="onChange" class="drop-zone">
```
```ts
async function onChange(file: UploadFile) {
  if (file.raw) { await handleFile(file.raw); }
}
```

`el-upload` 内部渲染的是标准 `<input type="file">`，走的是浏览器 File API（`file.raw` → `File` 对象），**WebDriver 可以直接对 file input 赋值**（WDIO 9+ 提供 `browser.setFiles()`，需 spike 验证）。这意味着上传类用例无需任何 mock 即可真实跑通，包括 xlsx 二进制解析。

这是本项目 E2E 可行性最重要的正面因素。

### 5.2 🔴 硬阻塞：导出走原生保存对话框

```ts
// useExport.ts:1,2,78,103
import { save } from "@tauri-apps/plugin-dialog";
import { writeFile } from "@tauri-apps/plugin-fs";
const path = await save({ defaultPath: `${filename}.${ext}`, filters: [...] });
if (!path) return;
await writeFile(path, base64ToBytes(dataUrl.split(",")[1]));
```

原生对话框渲染在 WebView **之外**，WebDriver 完全看不到、点不到。若不处理，用例会在 `save()` 处永久挂起。

**解决方案**（按优先级）：
1. 用 `tauri-plugin-wdio` 的 **command mock** 拦截 `plugin:dialog|save`，返回固定路径（如临时目录），再拦截/放行 `plugin:fs|write_file`，最后**断言文件确实落盘且字节正确**。这是最贴近真实的方案，可验证完整导出链路。
2. L1 Browser Mode 下拦截 `invoke()`，直接断言调用参数（defaultPath、filters、扩展名、图片字节长度）。

**可无条件自动化的导出用例**（对话框之前的分支，无需 mock）：
- 无图表时 → `notify.needChart`
- format = svg → `export.svgNotSupport`
- format = pdf → `export.pdfNotSupport`

### 5.3 🟡 Chart.js canvas 不可 DOM 断言

图表渲染进 `<canvas>`（`ChartDisplay.vue:29` 的 `.chart-box`），内部数据不暴露到 DOM。且 `store.chart` 是模块级 reactive，**未挂到 window**，测试无法读取。

可断言的：canvas 元素存在、`width`/`height` 属性、`.empty` 空状态消失、`hasChart` 驱动的 class 变化。
不可直接断言的：图表类型是否正确、配色是否生效、标题是否渲染。

**应对**：
- 视觉回归：`browser.saveElementScreen()` 对 canvas 截图，与基线图做像素比对（需容忍抗锯齿抖动，阈值建议 0.1%~0.5%）。
- 或增加测试钩子：debug 构建下把 `store` 与图表 config 暴露到 `window.__DATACHART__`，直接断言 `chart.config.type`、`data.datasets[0].backgroundColor`。**推荐这条**，比像素比对稳定得多。

### 5.4 🟡 缺少 data-testid，选择器脆弱

全项目**零** `data-testid`。目前只能依赖 Element Plus 的 class（`.el-tabs__item`、`.el-radio-button`、`.el-select`）和文案匹配。文案匹配会被 i18n 切换破坏，class 匹配会被 Element Plus 升级破坏。

**建议**：补 `data-testid` 到关键交互点（约 25~30 个），这是投入产出比最高的一次性改造。

### 5.5 🟡 Element Plus 弹层被 teleport 到 body

`el-select` 的下拉项渲染在 body 末尾的 `.el-select-dropdown` 里，**不是** select 的子元素；`el-radio-group` / `el-tabs` 也有各自的包裹结构。需要封装 helper 统一处理「点开 → 等待 popper → 选项定位」，否则每条用例都要重复踩坑。

### 5.6 🟡 i18n 需固定

`App.vue:69-84` 的 `setLocale` 会写入 `localStorage[STORAGE_KEY]` 并持久化。若不固定语言，基于文案的断言会在两次运行间漂移。测试启动前应清理 localStorage 并显式设为 `zh`（另设 1~2 条专门验证切换的用例）。

### 5.7 其他注意点

- `removeFile()` 会销毁图表实例并重置 `xAxisIndex` / `yAxisRows` / `editText`，是很好的状态机断言点。
- `applyEditText()` 会主动 `store.chart?.destroy?.()` 并清空 `multiCharts`，需专门验证「编辑数据后旧图表被清除、必须重新生成」。
- `MAX_Y_AXIS = 5`、`MAX_DUAL_Y_AXIS = 2`，`toggleDual` 会裁剪多余行并提示——边界用例明确可测。
- 图表类型 5 种：`bar | line | pie | doughnut | radar`；仅 bar/line 显示系列类型下拉（`isCartesian`）。
- 主题 6 色 + custom（`<input type="color">`，WebDriver 设值需特殊处理）。
- `copyChart()`（`useChart.ts`）涉及剪贴板 API，自动化行为需 spike 验证，可能需 mock。
- 构建耗时：release profile 配了 `lto = true`、`codegen-units = 1`、`opt-level = "s"`，**很慢**。E2E 应使用 debug 构建（`cargo build` 而非 `--release`），并把 `appBinaryPath` 指向 debug 产物。注意 `main.rs:1` 的 `#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]` 使 debug 构建带控制台窗口，属正常现象。

---

## 六、落地改造清单

### 6.1 前端（`tauri-app/src/`）

1. 补 `data-testid` 到：3 个主 tab、语言切换、收缩按钮、上传区、file input、文件卡片、移除按钮、预览/编辑双 tab、刷新按钮、编辑 textarea、X/Y 轴 select、图表类型 radio、主题色块、图例/网格 checkbox、生成按钮、导出格式 radio、文件名/宽/高输入、导出按钮。
2. 增加测试钩子（仅开发/测试构建生效）：
   ```ts
   // 建议放在 main.ts 或独立 debug.ts，用 import.meta.env.DEV 或自定义 flag 门控
   if (import.meta.env.DEV) {
     (window as any).__DATACHART__ = { store, version: __APP_VERSION__ };
   }
   ```
   用途：直接断言 `store.table`、`store.chartType`、`store.chart.config.type`、配色，替代脆弱的像素比对。
3. （可选）为便于 L1 快速注入数据，暴露一个测试专用的 `__loadTable(rows)` 入口，避免每条用例都走 file input。

### 6.2 测试数据

提交 fixture 文件到仓库：`sample-valid.csv`（含中文表头 + 数值列，≥12 行以触发「更多行」提示）、`sample-single-row.csv`、`sample.tsv`、`sample.xlsx`。

### 6.3 Rust（`tauri-app/src-tauri/`）—— 安全门控是关键

```rust
// main.rs —— 必须用 cfg 门控，绝不能进 release
fn main() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init());

    #[cfg(debug_assertions)]
    let builder = builder
        .plugin(tauri_plugin_wdio_webdriver::init())
        .plugin(tauri_plugin_wdio::init());

    builder.run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

```jsonc
// capabilities/default.json —— 追加
"permissions": ["core:default", "dialog:default", "fs:default",
                "core:window:default", "wdio-webdriver:default", ...]
```

> ⚠️ 安全提示：WebDriver 插件会在应用内开一个可被本地进程驱动的服务器。必须确保 `#[cfg(debug_assertions)]` 门控生效，并额外在发布流程中校验 release 产物不含该插件。CrabNebula 的 `tauri-plugin-automation` 文档同样明确警告「DO NOT include the automation plugin for production builds」。

### 6.4 配置与脚本

```jsonc
// package.json scripts
"test:e2e": "wdio run ./wdio.conf.ts",           // L2 真实二进制
"test:e2e:browser": "wdio run ./wdio.browser.conf.ts",  // L1 渲染层
"test:e2e:spec": "wdio run ./wdio.conf.ts --spec",
"test:unit": "vitest run",                        // L3
"test:regression": "npm run test:unit && npm run test:e2e:browser && npm run test:e2e",
"tauri:build:debug": "tauri build --debug"
```

L2 最小配置骨架：
```ts
export const config: WebdriverIO.Config = {
  runner: 'local',
  specs: ['./e2e/specs/**/*.spec.ts'],
  capabilities: [{ browserName: 'tauri' }],
  services: [['tauri', {
    appBinaryPath: './src-tauri/target/debug/data-chart.exe',
    driverProvider: 'embedded',        // ← 关键：不用 official(tauri-driver)
  }]],
  framework: 'mocha',
  waitforTimeout: 10000,
  connectionRetryTimeout: 120000,
};
```

---

## 七、测试用例清单（69 条）

优先级：P0 = 核心回归必跑；P1 = 重要；P2 = 边界/锦上添花

### A. 应用启动与外壳（L1+L2）

| ID | 用例 | 优先级 | 备注 |
|---|---|---|---|
| A1 | 应用启动，窗口标题 DataChart，主标题与副标题可见 | P0 | L2 冒烟 |
| A2 | 三个主 tab 存在且默认激活「上传数据」 | P0 | |
| A3 | tab 切换正常，内容区随之切换 | P0 | |
| A4 | 语言 zh→en 切换，全局文案更新 | P1 | |
| A5 | 语言选择写入 localStorage，重启后保持 | P1 | 需 L2 |
| A6 | 语言切换时导出文件名跟随默认值更新（未自定义时） | P2 | `App.vue:71-78` 特有逻辑 |
| A7 | 右侧面板收缩：点 toggle 后 `.config-hidden` 生效、图表占满 | P1 | |
| A8 | 面板收缩后再展开，配置状态未丢失 | P2 | |

### B. 数据上传与解析（L1+L2）

| ID | 用例 | 优先级 | 备注 |
|---|---|---|---|
| B1 | 上传合法 CSV：文件卡片显示文件名与格式化大小 | P0 | file input |
| B2 | 上传后预览表格渲染表头与数据行 | P0 | |
| B3 | 上传 xlsx：正确解析首个工作表 | P0 | 二进制解析 |
| B4 | 上传 xlsx 后 editText 被填充为等价 CSV 文本 | P1 | `sheet_to_csv` |
| B5 | 上传 TSV：按制表符正确分列 | P0 | 验证 `detectDelimiter` |
| B6 | CSV 中含逗号的行：tab 数 ≥ comma 数时仍按逗号解析 | P2 | 分隔符启发式边界 |
| B7 | 仅含表头的单行文件：提示「数据不足」，不载入 | P0 | `parseText` 返回 null |
| B8 | 含空行的文件：空行被过滤 | P2 | `.filter(l => l.trim() !== "")` |
| B9 | 空单元格解析为 null，不显示为 "null" 字符串 | P1 | |
| B10 | 不支持的扩展名（.txt/.json）被拒绝 | P1 | |
| B11 | 超过 10 行时显示「和 N 更多行」 | P2 | `previewRows` 截断 |
| B12 | 移除文件：卡片消失、预览回到 empty 态、列选择禁用、editText 清空 | P0 | `removeFile` |
| B13 | 移除后图表实例被销毁 | P1 | |
| B14 | 拖拽上传（drag & drop）可用 | P2 | 自动化难度较高，可人工兜底 |

### C. 编辑数据 tab（本次新增功能，重点回归）

| ID | 用例 | 优先级 | 备注 |
|---|---|---|---|
| C1 | 切到「编辑数据」tab，textarea 可见且预填当前数据 CSV | P0 | |
| C2 | 无数据时 textarea 为空且不报错 | P1 | |
| C3 | 修改单元格后点「刷新」→ 提示「数据已刷新」 | P0 | |
| C4 | 刷新后预览表格同步反映修改 | P0 | |
| C5 | 粘贴 TSV 文本 → 刷新后按制表符正确分列 | P0 | Excel 选区粘贴主场景 |
| C6 | 增加/删除行后刷新，行列数正确 | P1 | |
| C7 | 清空文本点刷新 → 报错且不破坏原有 table | P0 | 异常路径 |
| C8 | 只有一行的文本刷新 → 报错「数据不足」 | P1 | |
| C9 | 刷新后 X/Y 轴选择被重置为 null | P0 | `applyEditText` 行为 |
| C10 | 刷新后已有图表被销毁，需重新生成 | P0 | 防脏数据关键 |
| C11 | 刷新后 multiCharts 被清空 | P1 | |
| C12 | textarea 高度随窗口尺寸自适应 | P2 | 脆弱，建议降级为单测或跳过 |

### D. 图表配置（L1）

| ID | 用例 | 优先级 | 备注 |
|---|---|---|---|
| D1 | 未上传数据时 X/Y 轴 select 为 disabled | P0 | |
| D2 | 上传后 X 轴下拉选项 = 表头列名，顺序一致 | P0 | |
| D3 | 未选 X 轴点生成 → 报错「请选择 X 轴数据列」 | P0 | |
| D4 | 未选 Y 轴点生成 → 报错「请至少选择一个 Y 轴数据列」 | P0 | |
| D5 | 无数据直接点生成 → 提示需先上传 | P1 | `notify.needUpload` |
| D6 | 选 X+Y 点生成 → canvas 出现，`.empty` 消失 | P0 | 黄金路径 |
| D7 | 5 种图表类型（bar/line/pie/doughnut/radar）逐一能生成 | P0 | 参数化 |
| D8 | 仅 bar/line 时显示系列类型下拉；pie/doughnut/radar 时隐藏 | P1 | `isCartesian` |
| D9 | 混合图：同一图内 bar + line 系列共存 | P1 | |
| D10 | 添加指标至 5 个后按钮 disabled | P1 | `MAX_Y_AXIS` |
| D11 | 超限点击提示 maxMetric | P2 | |
| D12 | 勾选双 Y 轴后上限降为 2 | P1 | `MAX_DUAL_Y_AXIS` |
| D13 | 双 Y 轴时多余行被裁剪并提示 dualRemoved | P1 | |
| D14 | 多行时出现删除按钮，删至 1 行后消失 | P1 | |
| D15 | 6 种主题色切换后图表配色更新 | P1 | 需 §5.3 钩子 |
| D16 | 自定义取色器设置颜色 → theme 自动变 custom | P2 | `onCustomInput` |
| D17 | 标题输入后渲染到图表 | P2 | canvas 内，需钩子或截图 |
| D18 | 图例 checkbox 切换生效 | P2 | |
| D19 | 网格 checkbox 切换生效 | P2 | |

### E. 图表展示（L1）

| ID | 用例 | 优先级 | 备注 |
|---|---|---|---|
| E1 | 初始空状态提示可见 | P1 | |
| E2 | 多饼图分面场景下渲染多个 canvas | P2 | `multiCharts` |
| E3 | 复制图表按钮触发剪贴板写入 | P2 | 需 mock/验证 |

### F. 导出（L2，需 mock 原生对话框）

| ID | 用例 | 优先级 | 备注 |
|---|---|---|---|
| F1 | 无图表点导出 → 报错 needChart | P0 | **无需 mock** |
| F2 | format=svg → 提示不支持 | P0 | **无需 mock** |
| F3 | format=pdf → 提示不支持 | P0 | **无需 mock** |
| F4 | 导出 png：mock save 返回路径 → 文件落盘且为合法 PNG | P0 | 需 mock |
| F5 | 导出 jpg：文件落盘且为合法 JPEG | P1 | 需 mock |
| F6 | 导出 html：文件内容含图表快照数据 | P1 | 需 mock |
| F7 | 自定义宽高生效于导出图片尺寸 | P1 | 临时 canvas 重绘 |
| F8 | 白色背景开关影响导出结果 | P2 | |
| F9 | save 返回 null（用户取消）时静默返回、不报错 | P1 | `if (!path) return` |
| F10 | 文件名/宽高输入边界：min 200、max 4000、step 50 | P2 | |

### G. 端到端主流程（L2）

| ID | 用例 | 优先级 | 备注 |
|---|---|---|---|
| G1 | 黄金路径：上传 CSV → 选列 → 生成柱状图 → 切折线 → 导出 png（mock）→ 断言落盘 | P0 | 核心回归 |
| G2 | 编辑数据闭环：上传 → 生成 → 编辑数据刷新 → 重新生成 → 结果正确 | P0 | 新功能回归 |
| G3 | 中英文双语下走通黄金路径 | P2 | i18n 回归 |

**统计**：共 **69 条**（A 8 + B 14 + C 12 + D 19 + E 3 + F 10 + G 3），其中 **P0 28 条**（首轮必做）、**P1 24 条**、**P2 17 条**。已脚本逐行清点校验，无遗漏无重复。

> 修订记录（2026-10-09）：本节初稿曾误写「40 条 / P0 18 / P1 15 / P2 14」，与上述表格实际行数不符，现予更正。各用例在 Browser Mode 下的可覆盖性分析见 `docs/e2e-BrowserMode方案评估.md` §5。

---

## 八、建议实施路径（先验证，后铺开）

> **本节已按 `docs/e2e-BrowserMode方案评估.md` 的结论修订**：原方案把 Browser Mode 放在阶段 4，实测原生依赖面（全项目仅 `useExport.ts` 一处）后，**L1 应作为主力回归层优先落地**，L2 降级为只跑 3~4 条真机用例。

一次性写 69 条用例风险太高，建议分阶段，每阶段以「能跑通」为门槛：

**阶段 0 · 技术验证（Spike，最关键）**
Browser Mode 路线只需验证 4 件事（详见 Browser Mode 评估 §8），零 Rust 改动：
1. 服务能否在纯 Chrome 中创建 `window.__TAURI_INTERNALS__` 宿主对象（页面加载不报 TypeError）
2. **`browser.setFiles()` 能否对 `el-upload` 的隐藏 file input 赋值并被 `handleFile` 接收** ← 唯一可能显著影响覆盖率的点
3. `plugin:dialog|save` / `plugin:fs|write_file` 的准确命令名与 mock 生效（可从「unmocked command」报错直接读出）
4. `browser.execute()` 读取测试钩子是否可行

> 若第 2 步不通，改用 §6.1 的 `__loadTable` 钩子注入数据（牺牲部分保真度，B 组仍基本可覆盖）。
> 只有决定做 L2 时，才需要接入 `tauri-plugin-wdio-webdriver`（debug 门控）+ capabilities 权限 + `cargo build`。

**阶段 1 · 基建（L1/L2 通用，不会白做）**
补 `data-testid`（约 25~30 个）、Element Plus 选择器 helper、fixture 数据文件（CSV/TSV/xlsx/单行异常）、localStorage 清理钩子、`wdio.browser.conf.ts` + `devServer` 自管 Vite。

**阶段 2 · P0 用例（28 条，Browser Mode 优先）**
其中 **26 条可在 L1 直接落地**（A2/A3、B1/B2/B3/B5/B7/B12、C1/C3/C4/C5/C7/C9/C10、D1/D3/D4/D6/D7、F1/F2/F3/F4、G1/G2），仅 A1、F 组的真机落盘部分留待 L2。
全部 C 组用例与 F1~F3 无需 mock，可最快见效。

**阶段 3 · 导出 mock + P1（24 条）**
在 L1 用 `browser.tauri.mock()` 拦截 `plugin:dialog|save`，打通 F4~F9 与 G1 的**参数与字节断言**（注意 `if (!path) return` 的假通过风险，必须断言 `write_file` 调用次数），再补齐其余 P1。

**阶段 4 · CI 门禁 + 按需补 L2**
L1 配 Linux runner + headless Chrome 作为**必需门禁**（不依赖 Rust 工具链、不受 WebView2 版本波动影响）；再评估是否为 A1/A5/E3 与「真实落盘」引入 L2 embedded（Windows lane 按 §3.3 现实设 allow-fail）；可选接入 P2（17 条）与视觉回归基线。

---

## 九、需要决策的点

1. **测试主路径**：**L1 Browser Mode 为主力**（推荐，覆盖 66/69，零 Rust 改动、CI 可用 Linux runner）／L1+L2 分层（补 A1/A5/E3 与真实落盘）／只做 L2 embedded（不推荐，每次回归需 cargo build）
2. **驱动路线（仅当决定做 L2）**：embedded（推荐）／坚持 tauri-driver（仅本机可用，CI 长期阻塞）／两者都配。注意 `driverProvider: 'official'` 已是 `'external'` 的弃用别名，将在 v2 移除
3. **是否接受前端改造**：补 `data-testid` 与 debug 测试钩子会侵入业务代码（可全部用构建期 flag 门控，release 零残留）。L1 路线下**无需任何 Rust 侧改造**
4. **CI 平台**：仓库托管在 codeup.aliyun.com，需确认是否有可用的流水线。若走 L1，CI 只需 Node + Chrome，无需 Rust 工具链与 Windows runner；若只在本机回归，CI 阻塞问题影响面会小很多

---

## 十、参考来源

- [Tauri 官方 WebDriver 测试文档](https://v2.tauri.app/develop/tests/webdriver/)
- [WebdriverIO · Tauri Platform Support](https://webdriver.io/docs/desktop-testing/tauri/platform-support/)
- [webdriverio/desktop-mobile #542 — WebView2 Runtime 150 breaks Windows WebDriver automation](https://github.com/webdriverio/desktop-mobile/issues/542)
- [MicrosoftEdge/WebView2Feedback #5645 — remote debugging port 加固](https://github.com/MicrosoftEdge/WebView2Feedback/issues/5645)
- [tauri-apps/wry #1782 — 跟踪 issue](https://github.com/tauri-apps/wry/issues/1782)
- [WebView2 is moving to a 2-week release cadence（微软官方公告，2026-08-24）](https://blogs.windows.com/msedgedev/2026-08-24/webview2-is-moving-to-a-2-week-release-cadence/)
- [crates.io · tauri-plugin-wdio-webdriver](https://crates.io/crates/tauri-plugin-wdio-webdriver)
- [crates.io · tauri-driver](https://crates.io/crates/tauri-driver)
