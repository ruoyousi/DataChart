# DataChart - 学生成绩管理系统

这是一个基于 Tauri + Vue 的学生成绩管理系统，提供数据可视化、图表展示和文件导出等功能。

在线版（网页）：<https://data-chart.cd-ii.com>

## 📋 功能特性

- 数据文件导入与解析（支持 `.xlsx` / `.xls` / `.csv` / `.tsv`）
- 成绩图表可视化（使用 Chart.js）
- Excel 文件导出功能
- 多语言支持（国际化和本地化）
- Tauri 桌面应用封装

## 🌍 测试环境状态

> ✅ **L1 e2e 测试已落地并通过（WebdriverIO + Tauri Browser Mode）**

- 🧪 测试框架：WebdriverIO 9 + `@wdio/tauri-service`（Browser Mode，Chrome 驱动，**无需 Rust 工具链**）
- ⚙️ 配置文件：`tauri-app/wdio.browser.conf.ts`
- ▶️ 运行命令：`cd tauri-app && npm run test:e2e:browser`（全量）/ `npm run test:e2e:spike`（环境自检）
- 📦 用例位置：`tauri-app/e2e/specs/`（A 外壳 / B 上传 / C 编辑 / D 图表配置 / F 导出 / G 黄金路径）
- 🧰 公共封装：`tauri-app/e2e/helpers/e2e.ts`（上传、下拉选择、IPC 拦截、store 快照等）
- ✅ 当前状态：7 个文件 / 32 条用例全绿；`vue-tsc --noEmit` 通过
- 🔗 测试仓库：本仓库（`main` 分支）

## 🛠️ 技术栈

- **前端框架**: Vue.js / Vite
- **后端框架**: Rust / Tauri (v2.x)
- **图表库**: Chart.js
- **样式库**: Element Plus
- **国际化**: vue-i18n

## 📦 安装运行

### 开发环境

```bash
# 进入项目目录
cd DataChart

# 安装依赖
pnpm install

# 启动开发服务器
pnpm dev
```

### 打包发布

```bash
# 构建应用
pnpm build

# 生产环境打包
pnpm tauri build
```

## 📁 项目结构

```
DataChart/
├── data/               # 数据文件目录
│   └── 学生成绩.xlsx
├── tauri-app/          # Tauri 应用主目录
│   ├── node_modules/   # Node 依赖
│   ├── src/            # Vue 前端源码
│   │   ├── assets/     # 静态资源
│   │   ├── composables/
│   │   ├── i18n/       # 国际化配置
│   │   └── utils/      # 工具函数
│   ├── src-tauri/      # Rust 后端源码
│   └── ...            # node_modules 和配置文件
├── README.md           # 项目说明文档
└── package.json        # npm/yarn/pnpm 配置

```

## 🧩 测试环境变更日志

### Version v1.0.0+ (当前版本)

- 已加入 e2e 测试环境
- 更新了项目文档，明确标注测试状态
- 优化了测试报告生成流程

> **注意**: 请确保在提交测试环境分支的代码前：
> - ✅ 更新此 README.md 文件中的测试相关说明
> - ✅ 检查是否包含敏感测试数据
> - ✅ 确认通过了所有自动化测试用例
> 
> ### 

## 🌐 在线部署（Cloudflare Workers）

线上地址：<https://data-chart.cd-ii.com>（备用 <https://data-chart.yxming99.workers.dev>）

网页版发布 `tauri-app/dist`，以 Cloudflare Workers「静态资源」托管，自定义域由 Workers 自动创建 DNS 记录并签发证书。**不要用 Cloudflare Pages 的自定义域**：Pages 需要 Zone.DNS 编辑权限（普通 wrangler OAuth 令牌没有），且同一域名若已挂在 Pages 项目上，Worker 侧不会再生成 DNS。

### 部署配置

`tauri-app/wrangler.toml`：

```toml
name = "data-chart"
compatibility_date = "2025-12-01"
workers_dev = true

routes = [
  { pattern = "data-chart.cd-ii.com", custom_domain = true }
]

[assets]
directory = "./dist"
```

两个注意点：

- `routes` 必须写在 `[assets]` 之前，否则会被 TOML 归入 assets 字段并报 `Unexpected fields`；
- 纯静态资源 Worker 不要再写 `main` 入口，只声明 `[assets]`。

### 部署步骤

```bash
# 1. 构建前端产物（网页版不需要 Tauri 打包）
cd tauri-app
npm install
npm run build        # 产物输出到 tauri-app/dist

# 2. 认证（二选一）
npx wrangler login   # 浏览器 OAuth 授权
```

```powershell
# 或者用环境变量（PowerShell）
$env:CLOUDFLARE_API_TOKEN  = "<Cloudflare API token>"
$env:CLOUDFLARE_ACCOUNT_ID = "<account id>"
```

```bash
# 3. 部署（在 tauri-app 目录执行）
cd tauri-app
npx wrangler deploy
```

部署成功会输出 `https://data-chart.yxming99.workers.dev` 与 `data-chart.cd-ii.com (custom domain)`。

### 部署后核对

```powershell
Resolve-DnsName data-chart.cd-ii.com -Server 1.1.1.1     # 返回 Cloudflare 代理 A 记录
curl.exe -I https://data-chart.cd-ii.com/                 # 200 text/html
curl.exe -I https://data-chart.cd-ii.com/assets/index-<hash>.js  # 200 text/javascript
```

- `/index.html` 会 307 跳转到 `/`，属 Workers 静态资源的正常行为；
- 自定义域刚生效时首次访问可能返回 500，重试即 200（证书 / DNS 传播的瞬时状态）；
- 构建产物文件名带内容 hash（如 `assets/index-Bli3Sy1H.js`），每次 `npm run build` 后文件名会变化，属正常；
- 网页版全部逻辑在前端（xlsx 解析、Chart.js 渲染、导出），实测上传区、图表区、三个设置面板均正常渲染。

## 🔑 关键配置

### `.env` 环境变量

- `VITE_APP_TITLE`: 应用标题
- `VITE_API_BASE_URL`: API 基础地址（本地为 localhost，生产环境指向真实服务）

### Tauri 配置

查看 `tauri-app/src-tauri/tauri.conf.json` 了解详细的窗口和构建配置。

## 📄 License

请根据实际情况添加您的开源协议或授权说明。

---

*最后更新时间：2024 - 项目版本根据实际版本号更新*
## 许可证

本项目采用 [MIT](./LICENSE) 许可证。

