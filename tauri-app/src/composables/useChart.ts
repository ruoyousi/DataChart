import Chart from "chart.js/auto";
import { ElMessage } from "element-plus";
import { i18n } from "../i18n";
import { store, getMaxYAxis, MAX_DUAL_Y_AXIS } from "./store";
import type { ChartSeries } from "../types";
import {
  buildDatasets,
  getThemeColors,
  getPiePalette,
  formatTick,
} from "../utils/chartUtils";

function t(key: string, params?: Record<string, any>): string {
  return i18n.global.t(key, params ?? {});
}

// 销毁所有图表并清空容器
export function destroyCharts(container?: HTMLElement | null) {
  if (store.chart) {
    try {
      store.chart.destroy();
    } catch {}
    store.chart = null;
  }
  if (store.multiCharts.length) {
    store.multiCharts.forEach((c) => {
      try {
        c.destroy();
      } catch {}
    });
    store.multiCharts = [];
  }
  if (container) {
    container.innerHTML = "";
  }
}

// 从数据构建 labels 与 series
function prepareSeries(xIndex: number, yIndices: number[]) {
  const data = store.table!;
  const labels: (string | number)[] = [];
  for (let i = 1; i < data.length; i++) {
    if (!data[i][xIndex]) continue;
    labels.push(data[i][xIndex] as string | number);
  }
  const series: ChartSeries[] = yIndices.map((yIdx) => {
    const yValues: (number | string | null)[] = [];
    for (let i = 1; i < data.length; i++) {
      const raw = data[i][yIdx];
      if (raw === "" || raw === null || raw === undefined) {
        yValues.push(null);
        continue;
      }
      const value = parseFloat(String(raw));
      yValues.push(isNaN(value) ? (raw as string) : value);
    }
    return { index: yIdx, label: String(data[0][yIdx]), data: yValues };
  });
  return { labels, series };
}

// 校验配置，返回错误消息 key（通过则返回 null）
function validate(xIndex: number | null, yIndices: number[]): string | null {
  if (!store.table) return "notify.needUpload";
  if (xIndex === null || isNaN(xIndex)) return "notify.needXAxis";
  if (yIndices.length === 0) return "notify.needYAxis";
  if (store.dualYAxis && yIndices.length > MAX_DUAL_Y_AXIS) {
    return "notify.dualLimit";
  }
  if (yIndices.includes(xIndex)) return "notify.sameColumn";
  return null;
}

// 渲染多张饼图/环形图（每个指标一张，不同主色）
function renderMultiple(
  container: HTMLElement,
  chartType: string,
  series: ChartSeries[],
  labels: (string | number)[]
) {
  container.innerHTML = "";
  const grid = document.createElement("div");
  grid.style.display = "grid";
  grid.style.gridTemplateColumns = "repeat(auto-fill, minmax(300px, 1fr))";
  grid.style.gap = "16px";
  container.appendChild(grid);

  const single = series.length === 1;
  store.multiCharts = [];
  series.forEach((s, si) => {
    const pieLabels: (string | number)[] = [];
    const pieValues: number[] = [];
    for (let i = 0; i < labels.length; i++) {
      const v = s.data[i];
      if (v === null || v === undefined) continue;
      pieLabels.push(labels[i]);
      pieValues.push(Number(v));
    }

    const card = document.createElement("div");
    card.style.background = "#f5f7fa";
    card.style.borderRadius = "10px";
    card.style.padding = "12px";

    const title = document.createElement("h4");
    title.textContent = s.label;
    title.style.cssText =
      "margin:0 0 12px;font-size:14px;font-weight:500;color:#4e5969;";
    card.appendChild(title);

    const canvas = document.createElement("canvas");
    const box = document.createElement("div");
    box.style.position = "relative";
    box.style.height = "240px";
    box.appendChild(canvas);
    card.appendChild(box);
    grid.appendChild(card);

    // 单指标用主题色板（自定义颜色生效），多指标每张用不同主色
    const palette =
      single
        ? getThemeColors(store.theme, store.customColor, pieValues.length)
        : getPiePalette(si, pieValues.length);

    const cfg: any = {
      type: chartType,
      data: {
        labels: pieLabels,
        datasets: [
          {
            label: s.label,
            data: pieValues,
            backgroundColor: palette,
            borderColor: "#ffffff",
            borderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: chartType === "doughnut" ? "65%" : "0%",
        plugins: {
          legend: {
            display: store.showLegend,
            position: "bottom",
          },
          tooltip: {
            callbacks: {
              label: (ctx: any) => `${ctx.label}: ${ctx.raw}`,
            },
          },
        },
      },
    };
    store.multiCharts.push(new Chart(canvas, cfg));
  });
}

// 生成图表（使用 store.chartContainer 容器），成功返回 true
export function generateChart(): boolean {
  const container = store.chartContainer;
  if (!container) return false;
  const yRows = store.yAxisRows.filter(
    (r) => r.col !== null && r.col !== undefined
  );
  const yIndices = yRows.map((r) => r.col as number);
  const yTypes = yRows.map((r) => r.type);

  const errKey = validate(store.xAxisIndex, yIndices);
  if (errKey) {
    ElMessage.error(t(errKey, { n: MAX_DUAL_Y_AXIS }));
    return false;
  }
  const xIndex = store.xAxisIndex!;
  const chartType = store.chartType;
  const dualAxis = store.dualYAxis;

  const { labels, series } = prepareSeries(xIndex, yIndices);
  const hasData = series.some((s) => s.data.some((v) => v !== null));
  if (labels.length === 0 || !hasData) {
    ElMessage.error(t("notify.noValidData"));
    return false;
  }

  destroyCharts(container);

  // 饼图/环形图：每个指标一张
  if (chartType === "pie" || chartType === "doughnut") {
    renderMultiple(container, chartType, series, labels);
    ElMessage.success(
      t("notify.chartsGenerated", {
        n: series.length,
        type: chartType === "doughnut" ? "环形" : "饼",
      })
    );
    return true;
  }

  // 柱状图/折线图/雷达图：多系列单图
  const canvas = document.createElement("canvas");
  container.appendChild(canvas);

  const titleText =
    store.chartTitle ||
    `${series.map((s) => s.label).join(" / ")} ${t("chartDisplay.label")}`;

  const config: any = {
    type: chartType,
    data: {
      labels,
      datasets: buildDatasets(
        chartType,
        series,
        labels.length,
        dualAxis,
        store.theme,
        store.customColor,
        // 仅柱状/折线参与混合图（系列级类型）；饼/环形/雷达不传
        chartType === "bar" || chartType === "line" ? yTypes : undefined
      ),
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: store.showLegend,
          position: "top",
        },
        title: {
          display: true,
          text: titleText,
          font: { size: 16, weight: "bold" },
        },
        tooltip: {
          mode: "index",
          intersect: false,
          backgroundColor: "rgba(255,255,255,0.9)",
          titleColor: "#1D2129",
          bodyColor: "#4E5969",
          borderColor: "#E5E6EB",
          borderWidth: 1,
          padding: 12,
          boxPadding: 6,
          usePointStyle: true,
          callbacks: {
            label: (ctx: any) => {
              const s = series[ctx.datasetIndex];
              return `${s ? s.label : ""}: ${ctx.raw}`;
            },
          },
        },
      },
      scales: {
        x: {
          grid: { display: store.showGrid, color: "rgba(0,0,0,0.05)" },
          ticks: { color: "#4E5969" },
        },
        y: {
          grid: { display: store.showGrid, color: "rgba(0,0,0,0.05)" },
          ticks: { color: "#4E5969", callback: formatTick },
        },
        ...(dualAxis
          ? {
              y1: {
                position: "right",
                grid: { drawOnChartArea: false },
                ticks: { color: "#4E5969", callback: formatTick },
              },
            }
          : {}),
      },
      animations: {
        tension: { duration: 1000, easing: "linear" },
      },
    },
  };

  store.chart = new Chart(canvas, config);
  ElMessage.success(t("notify.chartGenerated"));
  return true;
}

// dataURL 转 Blob
function dataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const arr = dataUrl.split(",");
    const mime = arr[0].match(/:(.*?);/)?.[1] ?? "image/png";
    const bstr = atob(arr[1]);
    const n = bstr.length;
    const u8arr = new Uint8Array(n);
    for (let i = 0; i < n; i++) u8arr[i] = bstr.charCodeAt(i);
    return new Blob([u8arr], { type: mime });
  } catch {
    return null;
  }
}

// 复制图表图片到剪贴板
export async function copyChart(): Promise<void> {
  const source =
    store.chart || (store.multiCharts.length ? store.multiCharts[0] : null);
  if (!source) {
    ElMessage.error(t("notify.needChart"));
    return;
  }
  try {
    if (!navigator.clipboard || !window.ClipboardItem) {
      ElMessage.info(t("notify.copyNotSupport"));
      return;
    }
    const dataUrl = source.canvas.toDataURL("image/png");
    const blob = dataUrlToBlob(dataUrl);
    if (!blob) {
      ElMessage.error(t("notify.copyImageFailed"));
      return;
    }
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    ElMessage.success(t("notify.copySuccess"));
  } catch (e) {
    console.error("复制图表出错", e);
    ElMessage.error(t("notify.copyFailed"));
  }
}
