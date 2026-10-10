// 全局类型定义

// 上传解析后的二维数据（第一行为表头）
export type TableData = (string | number | null)[];

// 单个 Y 轴系列
export interface ChartSeries {
  index: number; // 列索引
  label: string; // 表头
  data: (number | string | null)[];
}

// 导出 / HTML 单页用的干净数据集字段
export interface DatasetSnapshot {
  label?: string;
  data: any[];
  type?: string; // 系列级图表类型（混合图：bar / line）
  backgroundColor?: any;
  borderColor?: any;
  borderWidth?: any;
  pointBackgroundColor?: any;
  fill?: any;
  tension?: any;
}

// 图表快照（用于导出 HTML）
export interface ChartSnapshot {
  type: string;
  labels: (string | number)[];
  datasets: DatasetSnapshot[];
}

export type SeriesType = "bar" | "line";

// Y 轴系列配置：列索引 + 图表类型（仅柱状/折线参与混合图）
export interface YAxisRow {
  col: number | null;
  type: SeriesType;
}

export type ChartType = "bar" | "line" | "pie" | "doughnut" | "radar";

export type ThemeKey =
  | "blue"
  | "green"
  | "purple"
  | "red"
  | "yellow"
  | "gray"
  | "custom";
