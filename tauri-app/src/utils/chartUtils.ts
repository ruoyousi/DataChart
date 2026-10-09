import type { ChartSeries, ChartType, SeriesType, ThemeKey } from "../types";

// 每个指标的主色（不同主色系），对应原网页 SERIES_MAIN_COLORS
export const SERIES_MAIN_COLORS: [number, number, number][] = [
  [22, 93, 255], // 蓝
  [0, 191, 165], // 绿
  [156, 39, 176], // 紫
  [255, 82, 82], // 红
  [255, 193, 7], // 黄
];

// 6 预设主题色板（每个主题一组不同透明度）
const THEMES: Record<Exclude<ThemeKey, "custom">, string[]> = {
  blue: ["rgba(22, 93, 255, 0.8)", "rgba(22, 93, 255, 0.6)", "rgba(22, 93, 255, 0.4)", "rgba(22, 93, 255, 0.3)", "rgba(22, 93, 255, 0.2)", "rgba(22, 93, 255, 0.1)"],
  green: ["rgba(0, 191, 165, 0.8)", "rgba(0, 191, 165, 0.6)", "rgba(0, 191, 165, 0.4)", "rgba(0, 191, 165, 0.3)", "rgba(0, 191, 165, 0.2)", "rgba(0, 191, 165, 0.1)"],
  purple: ["rgba(156, 39, 176, 0.8)", "rgba(156, 39, 176, 0.6)", "rgba(156, 39, 176, 0.4)", "rgba(156, 39, 176, 0.3)", "rgba(156, 39, 176, 0.2)", "rgba(156, 39, 176, 0.1)"],
  red: ["rgba(255, 82, 82, 0.8)", "rgba(255, 82, 82, 0.6)", "rgba(255, 82, 82, 0.4)", "rgba(255, 82, 82, 0.3)", "rgba(255, 82, 82, 0.2)", "rgba(255, 82, 82, 0.1)"],
  yellow: ["rgba(255, 193, 7, 0.8)", "rgba(255, 193, 7, 0.6)", "rgba(255, 193, 7, 0.4)", "rgba(255, 193, 7, 0.3)", "rgba(255, 193, 7, 0.2)", "rgba(255, 193, 7, 0.1)"],
  gray: ["rgba(108, 117, 125, 0.8)", "rgba(108, 117, 125, 0.6)", "rgba(108, 117, 125, 0.4)", "rgba(108, 117, 125, 0.3)", "rgba(108, 117, 125, 0.2)", "rgba(108, 117, 125, 0.1)"],
};

// 获取某个指标的主色（RGB 字符串）
export function getSeriesMainColor(si: number): string {
  const c = SERIES_MAIN_COLORS[si % SERIES_MAIN_COLORS.length];
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

// 获取某个指标的一组色板（该主色不同透明度）
export function getSeriesColors(si: number, count: number): string[] {
  const c = SERIES_MAIN_COLORS[si % SERIES_MAIN_COLORS.length];
  const alphas = [0.8, 0.6, 0.45, 0.35, 0.25, 0.15];
  const result: string[] = [];
  for (let i = 0; i < count; i++) {
    result.push(`rgba(${c[0]}, ${c[1]}, ${c[2]}, ${alphas[i % alphas.length]})`);
  }
  return result;
}

// 根据主题获取一组颜色（count 个）
export function getThemeColors(
  theme: ThemeKey,
  customColor: string,
  count: number
): string[] {
  if (theme === "custom") {
    const hex = customColor.replace("#", "");
    const r = parseInt(hex.substring(0, 2), 16);
    const g = parseInt(hex.substring(2, 4), 16);
    const b = parseInt(hex.substring(4, 6), 16);
    const alphas = [0.8, 0.6, 0.4, 0.3, 0.2, 0.1];
    const result: string[] = [];
    for (let i = 0; i < count; i++) {
      result.push(`rgba(${r}, ${g}, ${b}, ${alphas[i % alphas.length]})`);
    }
    return result;
  }
  const colors = THEMES[theme];
  const result: string[] = [];
  for (let i = 0; i < count; i++) {
    result.push(colors[i % colors.length]);
  }
  return result;
}

// 构建多系列 datasets（每个指标不同主色；双 Y 轴模式第 2 个挂右轴）
// seriesTypes：每系列图表类型（仅柱状/折线参与混合图），不传则用全局 chartType
export function buildDatasets(
  chartType: ChartType,
  series: ChartSeries[],
  labelCount: number,
  dualAxis: boolean,
  theme: ThemeKey,
  customColor: string,
  seriesTypes?: SeriesType[]
): any[] {
  const datasets: any[] = [];
  const single = series.length === 1;
  const useSeriesType = chartType === "bar" || chartType === "line";
  series.forEach((s, si) => {
    // 混合图：每个系列用各自的图表类型；否则用全局类型
    const st: ChartType =
      useSeriesType && seriesTypes?.[si] ? seriesTypes[si] : chartType;
    // 单指标：颜色主题（含自定义色）生效；多指标：每个指标不同主色
    const palette = single
      ? getThemeColors(theme, customColor, labelCount)
      : getSeriesColors(si, labelCount);
    const ds: any = {
      label: s.label,
      data: s.data,
      backgroundColor: palette,
      borderWidth: 1,
      type: st,
      // 双 Y 轴：第 1 个挂左轴(y)，第 2 个挂右轴(y1)
      ...(dualAxis ? { yAxisID: si === 1 ? "y1" : "y" } : {}),
    };
    if (st === "line") {
      ds.borderColor = getSeriesMainColor(si);
      ds.fill = false;
      ds.tension = 0.3;
    }
    if (st === "radar") {
      ds.borderColor = getSeriesMainColor(si);
      ds.pointBackgroundColor = getSeriesMainColor(si);
    }
    datasets.push(ds);
  });
  return datasets;
}

// 饼图/环形图单指标色板
export function getPiePalette(si: number, count: number): string[] {
  const c = SERIES_MAIN_COLORS[si % SERIES_MAIN_COLORS.length];
  const alphas = [0.8, 0.65, 0.5, 0.4, 0.3, 0.2, 0.15];
  const result: string[] = [];
  for (let i = 0; i < count; i++) {
    result.push(`rgba(${c[0]}, ${c[1]}, ${c[2]}, ${alphas[i % alphas.length]})`);
  }
  return result;
}

// 大数字格式化（k / M）
export function formatTick(value: number): number | string {
  if (value >= 1000 && value < 1000000) {
    return (value / 1000).toFixed(1) + "k";
  } else if (value >= 1000000) {
    return (value / 1000000).toFixed(1) + "M";
  }
  return value;
}
