# DataChart 前端视觉与组件设计规范（DESIGN.md）

> 本文件约束 AI 在 `tauri-app/` 前端（Vue3 + TypeScript + Element Plus 组合式 API）中**后续生成或修改界面**时遵循的视觉与组件规范。
> 来源：对 `src/App.vue`、`src/components/*.vue`、`src/assets/main.css`、`src/composables/*.ts`、`src/utils/chartUtils.ts`、`src/i18n/*`、`src-tauri/tauri.conf.json` 的实码扫描。

---

## 1. 技术栈与硬性约束

- **技术栈**：Vue 3（`<script setup lang="ts">` 组合式 API）+ TypeScript + Element Plus。
- **离线可用**：不得引入任何外部 CDN 资源（图表用 Chart.js，HTML 导出模板内嵌本地 `chart.umd.js`）。
- **桌面化**：Tauri 桌面应用，窗口全宽布局，**去掉页面两侧留白**；顶部为应用标题栏，无浏览器式导航。
- **默认优先**：除主题色与必要图标/间距外，组件尽量使用 Element Plus **默认样式**，不要过度自定义外观。

---

## 2. 布局规范（`src/assets/main.css` + `src/App.vue`）

整体纵向两段式：顶部 header + 下方 3:2 网格主体。

| 结构 | 实现 | 要点 |
|---|---|---|
| `.app-root` | `display:flex; flex-direction:column; height:100vh; overflow:hidden` | 全宽无留白，禁止滚动溢出 |
| `.app-header` | `flex; justify-content:space-between; padding:14px 20px; border-bottom:1px solid #ebeef5; background:#fff` | 左为品牌标题+副标题，右为语言切换 |
| `.brand h1` | 20px / 600 / `#303133` | 应用标题（"数据可视化工具"） |
| `.brand p` | 13px / `#909399`，`max-width:720px` | 副标题描述 |
| `.app-main` | `display:grid; grid-template-columns:minmax(0,3fr) minmax(0,2fr); gap:16px; padding:16px` | **3:2 左右布局**：左图表展示，右配置面板 |
| `.chart-column` / `.config-column` | `min-width:0` | 防溢出 |
| `.panel-card` | `background:#fff; border-radius:10px; border:1px solid #ebeef5; padding:16px` | 通用卡片容器 |
| `.config-tabs .el-tabs__content` | `flex:1; overflow-y:auto; min-height:0` | 右侧 tabs 内容可滚动 |

**布局硬性规则**
- 网格列必须写 `minmax(0, 3fr) / minmax(0, 2fr)`，**禁止**裸 `3fr 2fr`（WebView2 下会被 min-content 撑开，导致配置列被压缩）。
- 任何可能溢出的列/行都加 `min-width:0` / `min-height:0`。
- 新增大区块沿用 `.panel-card` 卡片样式。

---

## 3. 主题色（`src/assets/main.css` `:root`）

**主色：`#165DFF` = `rgb(22, 93, 255)`**，覆盖 Element Plus 主题色变量全系：

| 变量 | 值 | 用途 |
|---|---|---|
| `--el-color-primary` | `#165dff` | 主色（选中、生成/导出按钮、tab 高亮） |
| `--el-color-primary-light-3` | `#5c8eff` | 悬停/浅一档 |
| `--el-color-primary-light-5` | `#8baeff` | |
| `--el-color-primary-light-7` | `#b9ceff` | |
| `--el-color-primary-light-8` | `#d0dfff` | |
| `--el-color-primary-light-9` | `#e8efff` | 极浅底 |
| `--el-color-primary-dark-2` | `#124acc` | 按下/深一档 |

**规则**：`--el-color-primary` 必须保持 `#165dff`；新增状态色沿用 light/dark 梯度，不得引入第二主色。生成按钮与导出按钮均为 `type="primary"`（同色），不要用 `warning` 等异色。

---

## 4. 字体与排版

- `font-family: "Segoe UI", system-ui, -apple-system, "Microsoft YaHei", sans-serif`（`html/body/#app`）。
- 层级字号：标题 20px/600 → 面板 h3 15px/600 → 字段 label 13px/`#606266` → 次级提示 12px/`#909399`。
- 面板小节标题 `.section h3`：15px / 600 / `#303133`，底部 `border-bottom:1px solid #f0f2f5` + `padding-bottom:6px`。
- 输入字段 label：13px / `#606266`；半栏字段（`.half > label`）与整栏（`.field > label`）**必须同样式**。

---

## 5. 图表配色（`src/utils/chartUtils.ts`）

### 5.1 指标主色（多系列区分）
每个指标用**不同主色系**（`SERIES_MAIN_COLORS`，循环）：

| 序号 | 颜色 | RGB |
|---|---|---|
| 0 | 蓝 | `rgb(22, 93, 255)` |
| 1 | 绿 | `rgb(0, 191, 165)` |
| 2 | 紫 | `rgb(156, 39, 176)` |
| 3 | 红 | `rgb(255, 82, 82)` |
| 4 | 黄 | `rgb(255, 193, 7)` |

### 5.2 预设主题（`THEMES`，6 个）
`blue / green / purple / red / yellow / gray`，每个主题是同主色的一组透明度梯度 `rgba(主色, 0.8/0.6/0.4/0.3/0.2/0.1)`。

### 5.3 自定义颜色
用户用 HTML 颜色选择器选 `hex`，运行时转换为该色的透明度梯度（`getThemeColors` 的 custom 分支）。

### 5.4 应用规则
- **单指标**：颜色主题（预设或自定义）生效。
- **多指标**：每个指标不同主色（`getSeriesColors`）。
- **饼图/环形图**：每指标一张图（最多 5 张），每张用该指标主色 `getPiePalette` 透明度梯度。
- 折线/雷达：`borderColor` 用指标主色。

---

## 6. 组件使用规范（Element Plus）

### 6.1 图标（全量注册于 `main.ts`）
所有界面图标用 `@element-plus/icons-vue`，**全局注册**后以 `<el-icon><组件名/></el-icon>` 或 `<component :is="名称"/>` 使用。
> ⚠️ **必须使用包内真实存在的图标**。例如 `Code` 图标不存在（会导致空白），SVG/HTML 导出格式用 `Tickets`/`Files` 替代。

**已用图标映射（新增时沿用，不要自造）：**

| 位置 | 图标 |
|---|---|
| tab·上传数据 | `Upload` |
| tab·可视化设置 | `PieChart` |
| tab·导出设置 | `Download` |
| 图表类型·柱状/折线/饼/环形/雷达 | `Histogram / TrendCharts / PieChart / Odometer / Aim` |
| 导出格式·PNG/JPG/SVG/PDF/HTML | `Picture / Picture / Tickets / Document / Files` |
| 图表展示标题 | `TrendCharts` |
| 复制图表 | `CopyDocument` |
| 上传拖区 | `UploadFilled` |
| 浏览文件 | `FolderOpened` |
| 文件/移除 | `Document / Delete` |
| 数据预览 | `DataAnalysis` |
| 添加指标 | `Plus` |
| 移除指标 | `Delete` |
| 生成图表 | `MagicStick` |
| 导出图表 | `Download` |

图标内联文字时的统一间距：`margin-right:4px; vertical-align:-2px`（`.type-icon` / `.tab-icon`）。

### 6.2 按钮
- 主操作（生成、导出）：`type="primary" size="large"`，**全宽**（`width:100%`）+ 图标。
- 次要（浏览文件）：`type="primary" plain`。
- 文本/危险（移除文件、删除指标行）：`text type="danger"`。
- 图标必须存在于图标库（见 6.1）。

### 6.3 radio-button 组（图表类型 / 导出格式）
两个面板使用**完全相同**的组件样式，避免默认连接式布局换行缺边：
```
display:flex; flex-wrap:wrap; gap:8px
.el-radio-button { display:inline-flex }
.el-radio-button__inner（含 first/last）{ border-radius:4px; border-left:1px solid var(--el-border-color); box-shadow:none }
```
> 用 `:deep()` 穿透命中 Element Plus 内部元素；禁止让多个 radio-button 用默认负边距连接（换行后按钮会缺左边框/被遮挡）。图表类型用 `.chart-type-group`，导出格式用 `.format-group`，二者样式必须一致。

### 6.4 其他组件
- tabs：`el-tabs stretch`，tab 用 slot `#label` 放图标+文字。
- 上传：`el-upload drag auto-upload=false`；文件卡用 `el-card shadow="never"`。
- 表格预览：`el-table size="small" border max-height="280"`，列 `show-overflow-tooltip`。
- 下拉：`el-select clearable`（X/Y 轴选择、指标选择）。
- 输入：`el-input clearable`；数值：`el-input-number controls-position="right"`。
- 勾选：`el-checkbox`（图例、网格、白色背景）。
- 多 Y 轴：`store.yAxisRows` 数组动态增删，`el-select` + 删除按钮；上限 `MAX_Y_AXIS=5`、双 Y `MAX_DUAL_Y_AXIS=2`。
- 主题色块：自定义 `28×28` 圆角色块，激活态 `border-color:#165dff` + 外发光；自定义颜色块内含 `<input type="color">`。

---

## 7. 状态与国际化（`src/composables/store.ts` + `src/i18n/`）

- 全局状态集中在 `store`（`reactive`）：数据、图表配置、导出配置、图表实例。
- **所有界面文案必须走 `vue-i18n`**（`useI18n()` 的 `t()`），不得硬编码中文。
  - `i18n/index.ts`：`legacy:false`、`locale:'zh'`、`fallbackLocale:'en'`、`STORAGE_KEY='data-chart-lang'`。
  - 文案按模块分 key：`app / upload / chartType / config / export / chartDisplay / notify`。
  - **新增文案必须同时加** `locales/zh.ts` 与 `locales/en.ts`，保持 key 一致。
- 语言切换同时同步 Element Plus locale（`zhCn` / `en`），用 `el-config-provider` 包裹根节点。
- 用户语言选择持久化到 `localStorage['data-chart-lang']`。

---

## 8. 文件结构与约定

```
src/
  App.vue                  # 根布局（header + 3:2 main + tabs）
  main.ts                  # 入口：全量注册图标 + ElementPlus + i18n
  assets/main.css          # 主题色变量 + 全局布局类（app-root/main/panel-card）
  components/              # UploadPanel / ChartConfigPanel / ExportPanel / ChartDisplay
  composables/             # store.ts（状态）、useChart / useExport / useFileUpload（逻辑）
  utils/                   # chartUtils.ts（配色/构建datasets）、htmlTemplate.ts
  i18n/                    # index.ts + locales/zh.ts + locales/en.ts
src-tauri/                # Rust + tauri.conf.json + icons/
```

- 组件用 `<script setup lang="ts">`；样式 `scoped`，穿透内部组件用 `:deep()`。
- 跨组件公共布局/主题放 `main.css`；组件内部视觉放自身 scoped style。
- 逻辑（上传解析、图表生成、导出、复制）放 `composables/`，组件只负责展示与绑定。

---

## 9. 窗口与应用外观（`src-tauri/tauri.conf.json` + `icons/`）

- 窗口：`width:1280, height:820, minWidth:900, minHeight:600`，`resizable:true, center:true`，`title:"DataChart"`。
- 应用图标：蓝底（`#165DFF`）圆角 + 白色上升折线（`fa-chart-line` 风格），由 `icons/icon-source.png` 经 `tauri icon` 生成全套。
- 打包：`npm run build` 快速校验 → `npm run tauri build`；一键脚本 `build.bat`（构建后复制 exe 到 `dist/`）。

---

## 10. 交付前自检清单

- [ ] 主题色保持 `#165DFF`，未引入第二主色。
- [ ] 布局网格用 `minmax(0, fr)`，两侧无留白、无横向溢出。
- [ ] 图标全部为 `@element-plus/icons-vue` 真实存在的组件名。
- [ ] 图表类型 / 导出格式 radio 组样式一致且换行不缺边。
- [ ] 新增文案同时写入 `zh.ts` 与 `en.ts`，界面无硬编码中文。
- [ ] 组件外观尽量保持 Element Plus 默认，除主题色/图标/必要间距外未过度自定义。
- [ ] `npm run build` 通过（vue-tsc 无类型错误）。
