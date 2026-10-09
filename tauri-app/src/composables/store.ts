import { reactive } from "vue";
import type { ChartType, ThemeKey, YAxisRow } from "../types";

// 全局共享状态（上传数据 + 图表配置 + 导出配置 + 图表实例）
export const store = reactive({
  // --- 数据 ---
  table: null as (string | number | null)[][] | null, // 首行为表头
  fileName: "",
  fileSize: "",
  editText: "", // 编辑数据 tab 的多行编辑框内容（CSV/TSV 原始文本）

  // --- 图表配置 ---
  chartType: "bar" as ChartType,
  xAxisIndex: null as number | null,
  // 当前 Y 轴系列列表（列索引 + 图表类型），可动态增删
  yAxisRows: [{ col: null, type: "bar" }] as YAxisRow[],
  dualYAxis: false,
  chartTitle: "",
  theme: "blue" as ThemeKey,
  customColor: "#165DFF",
  showLegend: true,
  showGrid: true,

  // --- 导出配置 ---
  exportFormat: "png" as string,
  exportFilename: "数据图表",
  exportWidth: 800,
  exportHeight: 600,
  whiteBg: true,

  // --- 布局 ---
  configExpanded: true, // 右侧设置面板展开/收缩（默认展开显示右侧 tabs，可点击图表卡片右上角收缩）

  // --- 图表实例 ---
  chart: null as any, // 单图 Chart 实例
  multiCharts: [] as any[], // 多饼图实例数组
  chartContainer: null as HTMLElement | null, // 图表展示容器（由 ChartDisplay 注册）
});

export const MAX_Y_AXIS = 5;
export const MAX_DUAL_Y_AXIS = 2;

export function getMaxYAxis(): number {
  return store.dualYAxis ? MAX_DUAL_Y_AXIS : MAX_Y_AXIS;
}
