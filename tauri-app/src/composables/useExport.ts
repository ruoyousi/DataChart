import { save } from "@tauri-apps/plugin-dialog";
import { writeFile } from "@tauri-apps/plugin-fs";
import { ElMessage } from "element-plus";
import { i18n } from "../i18n";
import { store } from "./store";
import { buildSinglePageHtml, extractDatasets } from "../utils/htmlTemplate";
import type { ChartSnapshot } from "../types";

function t(key: string, params?: Record<string, any>): string {
  return i18n.global.t(key, params ?? {});
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const n = bin.length;
  const arr = new Uint8Array(n);
  for (let i = 0; i < n; i++) arr[i] = bin.charCodeAt(i);
  return arr;
}

// 收集当前所有图表快照（单图 + 多图）
function collectSnapshots(): ChartSnapshot[] {
  const charts: ChartSnapshot[] = [];
  if (store.chart) {
    charts.push({
      type: store.chart.config.type,
      labels: store.chart.data.labels,
      datasets: extractDatasets(store.chart.data.datasets),
    });
  }
  if (store.multiCharts.length) {
    store.multiCharts.forEach((c) => {
      if (c)
        charts.push({
          type: c.config.type,
          labels: c.data.labels,
          datasets: extractDatasets(c.data.datasets),
        });
    });
  }
  return charts;
}

// 导出图表（弹出系统保存对话框）
export async function exportChart(): Promise<void> {
  const source =
    store.chart || (store.multiCharts.length ? store.multiCharts[0] : null);
  if (!source) {
    ElMessage.error(t("notify.needChart"));
    return;
  }

  const format = store.exportFormat;
  const filename = store.exportFilename || "chart";
  const width = Number(store.exportWidth) || 800;
  const height = Number(store.exportHeight) || 600;
  const whiteBg = store.whiteBg;

  if (format === "svg") {
    ElMessage.info(t("export.svgNotSupport"));
    return;
  }
  if (format === "pdf") {
    ElMessage.info(t("export.pdfNotSupport"));
    return;
  }

  try {
    if (format === "html") {
      const html = buildSinglePageHtml(
        store.chartTitle || "数据图表",
        collectSnapshots()
      );
      if (!html) {
        ElMessage.error(t("notify.exportHtmlFailed"));
        return;
      }
      const path = await save({
        defaultPath: `${filename}.html`,
        filters: [{ name: "HTML", extensions: ["html"] }],
      });
      if (!path) return;
      await writeFile(path, new TextEncoder().encode(html));
      ElMessage.success(t("notify.exportSuccess", { name: `${filename}.html` }));
      return;
    }

    // png / jpg：临时 canvas 指定尺寸绘制
    const temp = document.createElement("canvas");
    temp.width = width;
    temp.height = height;
    const ctx = temp.getContext("2d")!;
    if (whiteBg) {
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, width, height);
    }
    ctx.drawImage(source.canvas, 0, 0, width, height);

    const isPng = format === "png";
    const mime = isPng ? "image/png" : "image/jpeg";
    const dataUrl = temp.toDataURL(mime, isPng ? undefined : 0.95);
    const ext = isPng ? "png" : "jpg";
    const path = await save({
      defaultPath: `${filename}.${ext}`,
      filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
    });
    if (!path) return;
    await writeFile(path, base64ToBytes(dataUrl.split(",")[1]));
    ElMessage.success(t("notify.exportSuccess", { name: `${filename}.${ext}` }));
  } catch (e) {
    console.error("导出图表出错", e);
    ElMessage.error(t("notify.exportFailed"));
  }
}
