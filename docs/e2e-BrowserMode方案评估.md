# Browser Mode（渲染层）方案专项评估

评估日期：2026-10-09
配套文档：`docs/e2e测试可行性评估.md`（L1/L2/L3 三层架构中的 **L1** 深化）
结论前提：所有技术细节均已对照官方文档原文与本地依赖源码逐项核实

---

## 一、结论速览

| 项 | 结论 |
|---|---|
| 可行性 | **高度可行，且是本项目的最优主路径** |
| 用例覆盖率 | **69 条中 59 条（85.5%）完整覆盖**，7 条降级为参数断言，2 条必须 L2，1 条需 spike |
| 需要的 Rust 改动 | **零**。不碰 Cargo.toml、不碰 main.rs、不碰 capabilities |
| 需要的驱动 | **零**。无 tauri-driver、无 msedgedriver、无 WebView2 版本匹配 |
| 本机环境就绪度 | **已就绪**。Chrome 154 已装，`@tauri-apps/api` 已在 node_modules |
| CI 友好度 | **极佳**。可在 Linux runner + headless Chrome 跑，完全绕开 WebView2 150 阻塞 |
| 最大代价 | 导出功能只能断言 `invoke` 入参，**无法验证文件真实落盘** |

**一句话判断**：Browser Mode 不是「退而求其次的轻量方案」，对这个项目而言它是**主力回归层**。上一份评估中我把它列为 L1 辅助层，实测依赖面后应当上调——理由见 §3。

---

## 二、⚠️ 先更正上一份文档的一处错误

上一份 `e2e测试可行性评估.md` §7 结尾写「**统计：40 条**（P0 18 / P1 15 / P2 14）」。

实际逐行清点七张表格：**A 8 + B 14 + C 12 + D 19 + E 3 + F 10 + G 3 = 69 条**，优先级分布为 **P0 28 / P1 24 / P2 17**（合计 69，已脚本校验无遗漏、无重复）。

「40 条」与「P0 18 / P1 15 / P2 14」两组数字都与表格实际行数不符，是我在汇总时写错了。**以表格明细的 69 条为准**，本文档的覆盖率分析全部基于 69 条。已在原文档同步修正。

---

## 三、为什么这个项目特别适合 Browser Mode

Browser Mode 的价值取决于「应用有多少逻辑在渲染层、多少在原生层」。实测本项目的依赖面：

### 3.1 全项目只有 1 个文件用到 Tauri API

对整个 `tauri-app/src` 检索 `@tauri-apps`，命中结果：

```
composables/useExport.ts:1  import { save } from "@tauri-apps/plugin-dialog";
composables/useExport.ts:2  import { writeFile } from "@tauri-apps/plugin-fs";
```

**仅此两处，集中在一个文件。** 其余 16 个 `.vue`/`.ts` 文件全部是纯前端代码：Vue 组件、Chart.js、SheetJS(xlsx)、vue-i18n、Element Plus。

这意味着：数据解析、图表配置联动、校验逻辑、i18n、编辑数据 tab——**占 69 条用例中 59 条（85.5%）的业务逻辑，全部运行在渲染层**，Browser Mode 能真实执行它们，一行都不用 mock。

### 3.2 上传路径走浏览器 File API，在 Chrome 里是真跑

```ts
// useFileUpload.ts —— 纯浏览器 API，无任何 Tauri 依赖
const buf = await file.arrayBuffer();          // xlsx
const wb = XLSX.read(buf, { type: "array" });
const text = await file.text();                // csv/tsv
```

`el-upload` 渲染的是标准 `<input type="file">`，`file.raw` 就是浏览器 `File` 对象。在 Chrome 中用 `browser.setFiles()` 赋值后，**SheetJS 会真实解析 xlsx 二进制**，`arrayBuffer()`/`text()` 都是原生实现。B 组 14 条上传用例（含 xlsx 解析、分隔符检测、异常文件）在 Browser Mode 下是**完整保真**的，不是 mock 出来的假通过。

这是本项目最幸运的一点：如果上传也走 `plugin-dialog` 的 `open()`，Browser Mode 的价值会直接腰斩。

### 3.3 免疫「时序陷阱」

官方文档明确的一个坑：

> The injection script runs after `browser.url()` resolves (document `readyState` is `complete`). Any `invoke()` calls your app makes during module-level initialization — before the first `DOMContentLoaded` — happen before the script is injected and **will not be intercepted**.

即：启动期（模块初始化阶段）发出的 `invoke()` 拦不到，需要写 Vite 插件把注入脚本提前。**本项目不受影响**，已逐行核实启动链路：

```ts
// main.ts —— 只有 createApp / ElementPlus / i18n / mount，无 invoke
// i18n/index.ts —— 只有 createI18n + localStorage.getItem，无 invoke
```

`useExport.ts` 虽在顶层 import 了 `save`/`writeFile`，但 **import 不触发 invoke**，真正的调用发生在导出按钮点击时（`useExport.ts:78,103`），远晚于注入脚本生效。

**结论：无需写 Vite 插件做提前注入，省掉一块工作量。**

### 3.4 CI 层面的战略价值（最大收益）

上一份评估的核心风险是：WebView2 Runtime 150+ 在**提权宿主**上屏蔽 `--remote-debugging-port`，导致 `tauri-driver`/msedgedriver 路径在 CI 的 Windows runner 上**长期阻塞**（上游 wry 已拒绝修复）。

Browser Mode 直接**绕开整个问题域**：

- 跑的是标准 Chrome，不碰 WebView2，不存在版本匹配问题
- 不需要 Windows runner —— **Linux runner + headless Chrome 即可**，成本更低、更稳
- 不需要 `cargo build`，CI 里省掉最慢的一环（本项目 release profile 配了 `lto=true` + `codegen-units=1`，构建极慢）

即：**66 条用例（95.7%，其中 59 条完整保真 + 7 条参数断言）可以变成廉价、稳定、与 WebView2 版本波动完全解耦的 CI 门禁。** 剩下必须真机验证的 2 条（A1/A5）与 1 条待验证的 E3，再单独用 L2 承载（并接受其在 Windows CI 上 allow-fail 的现实）。

---

## 四、机制核实：拦截原理与依赖前提

### 4.1 拦截发生在哪一层

官方文档原文（已解码核对）：

> When the session starts, the service injects a script into the page that:
> 1. Creates `window.__wdio_mocks__` — a registry of per-command mock functions.
> 2. **Patches `window.__TAURI_INTERNALS__.invoke`** to look up `window.__wdio_mocks__[command]` and call it; **throws if the command has no registered mock**.
> 3. Stubs `window.__TAURI_INTERNALS__.transformCallback` and related internals as no-ops where applicable.

对照本地已安装的 `@tauri-apps/api`（v2.x）源码，调用链确认如下：

```js
// node_modules/@tauri-apps/api/core.js:327-328
async function invoke(cmd, args = {}, options) {
    return window.__TAURI_INTERNALS__.invoke(cmd, args, options);
}
```

`plugin-dialog` 的 `save()` 与 `plugin-fs` 的 `writeFile()` 最终都汇聚到这一个 `invoke`，因此**在 JS 边界统一打补丁即可全量拦截**——这是 Browser Mode 能成立的根本原因，机制上是可靠的。

### 4.2 必须在 spike 中验证的一点

纯 Chrome 环境中 `window.__TAURI_INTERNALS__` **本身并不存在**（该对象由 Tauri 运行时注入）。文档说注入脚本「patches `window.__TAURI_INTERNALS__.invoke`」，按语义它应当先创建宿主对象——Tauri 官方的 `mockIPC` 就是这么做的：

```js
// node_modules/@tauri-apps/api/mocks.js:6
window.__TAURI_INTERNALS__ = window.__TAURI_INTERNALS__ ?? {};
```

`@wdio/tauri-service` 大概率同理，但**这一点必须实测确认**（见 §8 spike 项 1）。若服务未创建宿主对象，页面加载即会 TypeError，此时兜底方案是在测试入口自行注入一个最小 `__TAURI_INTERNALS__` 桩。

### 4.3 一个反直觉但重要的细节

文档限制表写明：

> `browser.tauri.execute()` | **Throws** — no Tauri backend or plugin bridge

但 **标准 WDIO 的 `browser.execute()` 依然可用**（它就是普通 Chrome 会话）。所以上一份评估建议的 `window.__DATACHART__` 测试钩子（用于断言 `store.chartType`、`chart.config.type`、配色）**在 Browser Mode 下照样能用**，只是要走 `browser.execute()` 而非 `browser.tauri.execute()`。

这个钩子在本项目里的价值不降反升：因为 Chrome 的 DevTools 可直接调试，配合钩子能精准断言 Chart.js 内部状态，避免脆弱的像素比对。

---

## 五、覆盖率映射（69 条逐项）

### 5.1 完整覆盖（59 条，85.5%）

| 分组 | 条数 | 保真度说明 |
|---|---|---|
| **A 外壳** | 6 / 8 | A2 A3 A4 A6 A7 A8。A5 可测 localStorage 持久化机制（Chrome 同源跨导航保留），仅「新进程重启」语义需 L2 |
| **B 上传解析** | 14 / 14 | ✅ **全组保真**。真实 File API + 真实 SheetJS 解析 xlsx/csv/tsv |
| **C 编辑数据** | 12 / 12 | ✅ **全组保真**。纯前端状态机，`applyEditText` 完整执行 |
| **D 图表配置** | 19 / 19 | ✅ **全组保真**。真实 Chart.js 在 canvas 渲染 |
| **E 图表展示** | 2 / 3 | E1 E2 |
| **F 导出** | 4 / 10 | F1 F2 F3 F10 —— 均在 `save()` 调用**之前**返回，无需 mock |
| **G 端到端** | 2 / 3 | G2 G3 |

### 5.2 降级为「参数断言」（7 条）

| ID | 用例 | Browser Mode 能做到 | 做不到 |
|---|---|---|---|
| F4 | 导出 png | mock `plugin:dialog\|save` 返回路径 → 断言 `plugin:fs\|write_file` 被调用 1 次、**入参含正确 PNG 字节** | 文件真实落盘 |
| F5 | 导出 jpg | 同上，断言 JPEG magic bytes | 同上 |
| F6 | 导出 html | 断言传入的 HTML 字符串含图表快照数据 | 同上 |
| F7 | 自定义宽高 | 断言 canvas 重绘尺寸生效（读 `toDataURL` 结果或钩子） | 落盘文件尺寸 |
| F8 | 白色背景 | 断言导出字节与关闭时的差异 | 落盘验证 |
| F9 | 用户取消 | mock `save` 返回 `null` → 断言 `write_file` **零调用** | — |
| G1 | 黄金路径（上传→选列→生成→切折线→导出→落盘） | 前四段**完整保真**，末段导出按 F4 方式断言入参与字节 | 最后一步「断言落盘」 |

**评价**：这 7 条虽降级，但**仍有很高的回归价值**。字节内容断言实际上比「文件存在」更强——它能捕获 `base64ToBytes` 转换错误、`toDataURL` mime 用错、白底未填充等真实 bug。丢失的只是「Tauri fs 插件真的写盘了」这一环，而那一环本身是 Tauri 框架的职责，不是本项目业务逻辑。G1 作为端到端主流程，其价值集中在「上传→配置→渲染」这条链路的串联验证上，这部分在 Browser Mode 下完全真实。

> 关键限制原文：
> **Other plugin commands** (e.g. `plugin:fs|*`, `plugin:dialog|*`) are **not registry-routed; they no-op resolve to `undefined` unless you explicitly mock them**.

对本项目的具体影响：`useExport.ts:82` 有 `if (!path) return;`。若忘记 mock，`save()` 返回 `undefined` → **静默 return，不报错**。用例可能「假通过」（无异常但也没执行导出逻辑）。因此**每条 F4~F9 与 G1 都必须显式 mock 并断言 write_file 调用次数**，不能只断言「无报错」。这是本方案最容易踩的坑。

### 5.3 必须 L2（2 条）

| ID | 用例 | 原因 |
|---|---|---|
| A1 | 窗口标题 DataChart、原生窗口存在 | Browser Mode 无原生窗口；`browser.tauri.listWindows()` 会 throw |
| A5 | 重启应用后语言保持 | 「新进程」语义无法在浏览器中复现（localStorage 机制本身可测） |

### 5.4 需 spike 验证（1 条）

| ID | 用例 | 情况 |
|---|---|---|
| E3 | 复制图表到剪贴板 | `useChart.ts:309` 有 `if (!navigator.clipboard \|\| !window.ClipboardItem)` 优雅降级。headless Chrome 中 `clipboard.write()` 需权限与文档聚焦，可能被拒 → 落入 catch → 提示 `copyFailed`。需通过 Chrome 启动参数授予 `clipboard-write` 权限才能稳定断言成功路径；否则只能断言「不崩溃」 |

---

## 六、Browser Mode 做不到的事（完整清单）

来自官方限制表，逐条对照本项目影响：

| 能力 | Browser Mode | 对本项目的影响 |
|---|---|---|
| `browser.tauri.execute()` | **Throws** | 无影响 —— 改用标准 `browser.execute()` 读 `window.__DATACHART__` |
| `browser.tauri.triggerDeeplink()` | Throws | 无影响 —— 本项目无 deeplink |
| `browser.tauri.switchWindow()` / `listWindows()` | Throws | 无影响 —— 单窗口应用（`tauri.conf.json` 只配了 `main`） |
| 后端日志捕获 `captureBackendLogs` | 不可用 | 影响小 —— `main.rs` 无任何自定义 Rust 命令，后端无日志可捕 |
| 前端日志捕获 `captureFrontendLogs` | ✅ 可用 | 有利 —— 可捕获 `useExport.ts:111`、`useChart.ts:322` 的 `console.error` |
| `tauri://resize` 等后端内部事件 | 需测试显式 emit | **需注意** —— C12（textarea 高度随窗口自适应）依赖 `window.resize`，那是浏览器事件不是 Tauri 事件，Chrome 中 `browser.setWindowSize()` 可正常触发；但窗口级 Tauri 事件不会自然发生 |
| 真实文件落盘 | 不可能 | **主要代价** —— F4~F8 降级，见 §5.2 |
| 原生对话框交互 | 不可能 | 已由 mock 覆盖入参断言 |
| WebView2 特有渲染差异 | 测不到 | 可接受 —— Chrome 与 WebView2 同为 Chromium 内核，渲染一致性高 |

**本项目未使用**的 Browser Mode 受限能力：deeplink、多窗口、Rust 自定义命令、后端事件订阅。这是完整覆盖率能到 85.5%、可门禁覆盖率达 95.7% 的根本原因——**应用的原生依赖面极窄**。

---

## 七、配置与工程落地

### 7.1 环境就绪度（实测）

| 组件 | 状态 |
|---|---|
| Chrome | ✅ `C:\Program Files\Google\Chrome\Application\chrome.exe`，**154.0.8037.98** |
| Edge（备选） | ✅ 已装 |
| `CHROME_BIN` | ⚠️ 未设置（WDIO 通常能自动发现，失败时再显式指定） |
| Vite dev server | ✅ 已配置 `port: 1420` + `strictPort: true`（`vite.config.ts:14-15`） |
| `@tauri-apps/api` | ✅ 已在 node_modules（Browser Mode 不需要额外装） |
| `@wdio/cli` | ❌ 待装 |
| `@wdio/tauri-service` | ❌ 待装 |

**Browser Mode 完全不需要**：tauri-driver、msedgedriver、`tauri-plugin-wdio-webdriver`、`tauri-plugin-wdio`、Cargo.toml 改动、capabilities 改动、`#[cfg(debug_assertions)]` 门控。

> 附带收益：上一份评估 §6.3 提示的「应用内嵌 WebDriver 服务器」安全风险，在 L1 层**根本不存在**。若最终决定 L1 承载主力回归、L2 只跑 2 条冒烟，甚至可以评估是否值得为那 2 条引入 Rust 插件。

### 7.2 依赖安装

```bash
npm i -D @wdio/cli @wdio/tauri-service @wdio/mocha-framework \
         @wdio/spec-reporter expect-webdriverio tsx
```

### 7.3 配置骨架

```ts
// tauri-app/wdio.browser.conf.ts
export const config: WebdriverIO.Config = {
  runner: 'local',
  specs: ['./e2e/specs/**/*.spec.ts'],
  exclude: ['./e2e/specs/99-native-only.spec.ts'],   // A1/A5 归 L2
  maxInstances: 1,                                    // 共用单个 dev server，避免端口冲突
  capabilities: [{
    browserName: 'tauri',                             // 服务内部会改写为 'chrome'
    'wdio:tauriServiceOptions': {
      mode: 'browser',
      devServerUrl: 'http://localhost:1420',
    },
  }],
  services: [['@wdio/tauri-service', {
    mode: 'browser',
    devServerUrl: 'http://localhost:1420',
    devServer: {
      command: 'npm run dev',
      cwd: './',
      reuseExistingServer: true,   // 本地复用已开的 dev server；CI 中默认强制新起
      timeoutMs: 60_000,
    },
    captureFrontendLogs: true,     // 捕获 console.error，便于定位导出/复制失败
  }]],
  framework: 'mocha',
  reporters: ['spec'],
  waitforTimeout: 10_000,
  connectionRetryTimeout: 120_000,
  mochaOpts: { ui: 'bdd', timeout: 60_000 },
};
```

要点：
- `devServer` 让服务在 `onPrepare` 自动起停 Vite，**一条命令跑完整个 L1**，无需手动开终端
- `reuseExistingServer: true`（本地默认）意味着你开发时已开着 `npm run dev`，测试直接复用，迭代最快
- 同一 session 内所有 capability 的 `mode` 必须一致，混用 `'native'` 与 `'browser'` 会在启动时抛 `SevereServiceError` —— 因此 **L1 与 L2 必须分成两个 conf 文件**，不能塞进一个 config

### 7.4 导出类用例的 mock 写法（关键范式）

```ts
describe('导出图表（Browser Mode 参数断言）', () => {
  let saveMock: TauriMock, writeMock: TauriMock;

  beforeEach(async () => {
    // ⚠️ mock() 每次调用都会 mockReset()，实现必须在 beforeEach 里重设，
    //    不能依赖 beforeAll 的设置跨用例存活（官方文档明确要求）
    saveMock  = await browser.tauri.mock('plugin:dialog|save');
    writeMock = await browser.tauri.mock('plugin:fs|write_file');
    await saveMock.mockResolvedValue('D:\\tmp\\e2e-out.png');
    await writeMock.mockResolvedValue(undefined);
  });

  it('F4: 导出 PNG 时以正确字节调用 write_file', async () => {
    await loadSampleCsv();          // 走真实 file input
    await generateChart();          // 真实 Chart.js 渲染
    await switchToTab('settings');
    await clickExport();

    await saveMock.update();
    await writeMock.update();

    expect(saveMock).toHaveBeenCalledTimes(1);
    // 断言 save 的入参：默认文件名与过滤器
    expect(saveMock.mock.calls[0][0]).toEqual({
      defaultPath: '数据图表.png',
      filters: [{ name: 'PNG', extensions: ['png'] }],
    });

    expect(writeMock).toHaveBeenCalledTimes(1);   // ← 防「假通过」的关键断言
    const [path, bytes] = writeMock.mock.calls[0][0] as [string, number[]];
    expect(path).toBe('D:\\tmp\\e2e-out.png');
    // PNG magic bytes: 89 50 4E 47
    expect(bytes.slice(0, 4)).toEqual([137, 80, 78, 71]);
  });

  it('F9: 用户取消保存时不写盘', async () => {
    await saveMock.mockResolvedValue(null);        // 覆盖 beforeEach 的实现
    // ... 生成图表并点击导出
    await writeMock.update();
    expect(writeMock).toHaveBeenCalledTimes(0);    // useExport.ts:82 `if (!path) return`
  });
});
```

**注意**：`plugin:dialog|save` 与 `plugin:fs|write_file` 这两个命令字符串需 spike 确认。有个好用的技巧——文档提到的报错信息会**直接告诉你正确名字**：

> `"unmocked Tauri command in browser mode: <command>"`

先不写 mock 直接点导出，从报错里读出准确命令名即可，无需翻 Tauri 插件源码。

### 7.5 npm scripts

```jsonc
{
  "test:e2e:browser": "wdio run ./wdio.browser.conf.ts",
  "test:e2e:browser:spec": "wdio run ./wdio.browser.conf.ts --spec",
  "test:e2e:native": "wdio run ./wdio.conf.ts",
  "test:regression": "npm run test:e2e:browser && npm run test:e2e:native"
}
```

### 7.6 CI 建议

```yaml
# L1 门禁：Linux + headless Chrome，无需 Rust 工具链
e2e-browser:
  runs-on: ubuntu-latest
  steps:
    - uses: actions/checkout@v4
    - uses: actions/setup-node@v4
      with: { node-version: 22, cache: npm, cache-dependency-path: tauri-app/package-lock.json }
    - run: npm ci
      working-directory: tauri-app
    - run: npm run test:e2e:browser
      working-directory: tauri-app
    - uses: actions/upload-artifact@v4
      if: failure()
      with: { name: e2e-screenshots, path: tauri-app/e2e/screenshots }
```

无需 `dtolnay/rust-toolchain`、无需 `webkit2gtk-driver`、无需 xvfb（headless Chrome 自带）。这条 lane 可以设为**必需门禁**，而 L2 的 Windows lane 按现实设为 allow-fail。

---

## 八、Spike 验证清单（按顺序，通不过就停）

Browser Mode 的未知项比 L2 少得多，只需验证 4 件事：

| # | 验证项 | 通过标准 | 失败兜底 |
|---|---|---|---|
| 1 | 服务是否在纯 Chrome 中创建 `window.__TAURI_INTERNALS__` 宿主对象 | 页面加载无 TypeError，`browser.execute(() => typeof window.__TAURI_INTERNALS__)` 返回 `'object'` | 在 `beforeSession` 或测试入口自行注入最小桩对象 |
| 2 | 能否对 `el-upload` 的隐藏 file input 赋值 | `browser.setFiles()` 后 `store.table` 非空、预览表格出现真实数据行 | 加 debug 门控的 `__loadTable(rows)` 钩子直接注入数据（牺牲部分保真度） |
| 3 | `plugin:dialog\|save` / `plugin:fs\|write_file` 的准确命令名与 mock 生效 | 从「unmocked command」报错读出名字；mock 后 `toHaveBeenCalledTimes(1)` 通过 | 若插件命令确实无法 mock，F4~F8 整组移交 L2 |
| 4 | `browser.execute()` 读取测试钩子是否可行 | 能读到 `store.chartType`、`chart.config.type` | 退回 canvas 截图 + 视觉比对 |

第 2 项是**唯一可能显著影响覆盖率**的点，建议最先验证。其余三项失败都有明确兜底。

---

## 九、方案对比与建议

### 9.1 三种落地组合

| 组合 | 覆盖率 | 搭建成本 | CI 稳定性 | 适用场景 |
|---|---|---|---|---|
| **A. 只做 Browser Mode** | 95.7% 可门禁（59/69 完整 + 7 降级）；E3 待验证 | **低** —— 纯 npm，零 Rust | **高** —— Linux runner | 快速建立回归防线，性价比最高 |
| B. Browser Mode + L2 冒烟 | 100%（补 A1/A5 + E3 + 1 条真机导出落盘） | 中 —— 需 Rust 插件 + debug 门控 | 中高 —— L2 lane 可能 allow-fail | **推荐**。L2 只跑 3~4 条 |
| C. 只做 L2 embedded | 100% | 高 | 中 | 不推荐 —— 每次回归都要 cargo build，迭代慢 |

### 9.2 建议：先做 A，再按需要补 B

理由：

1. **A 的边际收益远高于 B**。A 已能覆盖 66/69 条（59 条完整保真 + 7 条参数断言），B 只为补齐 A1/A5/E3 三条与「真实落盘」验证，但成本从「纯 npm」跳到「改 Cargo.toml + main.rs + capabilities + 安全门控 + debug 构建」。
2. **B 的必要性取决于你对导出的信心**。如果导出落盘逻辑近期不再改动，A 组的字节断言已经足够；如果它是活跃开发区，值得为「真实写盘」补 1~2 条 L2。
3. **A 可以立刻开工**，本机 Chrome 154 已就绪、`@tauri-apps/api` 已装、dev server 配置已存在（端口 1420 + strictPort），无环境障碍。
4. 先跑通 A 还能**顺带产出 L2 需要的基础设施**：`data-testid`、Element Plus 选择器 helper、fixture 数据、localStorage 清理钩子——这些两层通用，不会白做。

### 9.3 与上一份评估的修订关系

| 上一份评估的说法 | 本次修订 |
|---|---|
| L1 Browser Mode 为「辅助层」，L2 embedded 为主 | **上调 L1 为主力回归层**（依据：实测原生依赖面仅 1 个文件） |
| 建议引入 `tauri-plugin-wdio-webdriver` + debug 门控 | **L1 阶段完全不需要**；仅当决定做 B 组合时再引入 |
| 用例总数「40 条」 | **更正为 69 条** |
| 导出需 mock 原生对话框（笼统） | 明确：Browser Mode 下 mock `plugin:dialog\|save` 可断言**入参与字节内容**，但**无法验证落盘**；且因 `if (!path) return` 存在**假通过风险**，必须断言 `write_file` 调用次数 |
| C12（textarea 高度自适应）标为「脆弱，建议降级」 | **可在 Browser Mode 测**：依赖的是浏览器 `window.resize`（`UploadPanel.vue:106`），非 Tauri 窗口事件，`browser.setWindowSize()` 可正常触发 |

---

## 十、参考来源

- [Browser Mode 官方文档（webdriverio/desktop-mobile，已取原文逐段核对）](https://github.com/webdriverio/desktop-mobile/blob/main/packages/tauri-service/docs/browser-mode.md)
- [@wdio/tauri-service 文档首页（driver provider 命名与 `'official'` 弃用说明）](https://webdriver.io/docs/wdio-tauri-service)
- [Tauri 官方 WebDriver 测试文档](https://v2.tauri.app/develop/tests/webdriver/)
- [Tauri · Mock Tauri APIs（`mockIPC` 的 `__TAURI_INTERNALS__` 创建方式）](https://v2.tauri.app/develop/tests/mocking/)
- [webdriverio/desktop-mobile #260 — Browser-only test mode 设计提案](https://github.com/webdriverio/desktop-mobile/issues/260)
- 本地源码核实：`node_modules/@tauri-apps/api/core.js:327-328`、`mocks.js:6`；`tauri-app/src/main.ts`、`i18n/index.ts`、`composables/useExport.ts`、`useChart.ts:309`、`vite.config.ts:14-15`
