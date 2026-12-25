# DataChart - 学生成绩管理系统

这是一个基于 Tauri + Vue 的学生成绩管理系统，提供数据可视化、图表展示和文件导出等功能。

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

