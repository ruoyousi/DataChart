import { save } from "@tauri-apps/plugin-dialog";
import { writeFile } from "@tauri-apps/plugin-fs";
import { ElMessage } from "element-plus";
import { i18n } from "../i18n";
import { store } from "./store";
import { buildSinglePageHtml, extractDatasets } from "../utils/htmlTemplate";
import { buildChartSvg } from "../utils/chartSvg";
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

/**
 * 将图表 canvas 渲染成指定宽高的离屏 canvas。
 * 与 png/jpg 导出共用，保证三种图片类格式视觉一致（白底、尺寸可控）。
 */
function renderChartCanvas(
  sourceCanvas: HTMLCanvasElement,
  width: number,
  height: number,
  whiteBg: boolean
): HTMLCanvasElement {
  const temp = document.createElement("canvas");
  temp.width = width;
  temp.height = height;
  const ctx = temp.getContext("2d")!;
  if (whiteBg) {
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(sourceCanvas, 0, 0, width, height);
  return temp;
}

/**
 * 导出 PDF：使用 jsPDF，把图表绘制到 A4 页面内（等比缩放 + 居中）。
 * 图片源优先取离屏 canvas 的 PNG dataURL，避免 html2canvas 对 Chart.js
 * 高分屏 canvas 的二次采样导致模糊。
 */
async function exportPDF(
  sourceCanvas: HTMLCanvasElement,
  filename: string,
  width: number,
  height: number,
  whiteBg: boolean
): Promise<void> {
  const { jsPDF } = await import("jspdf");

  const pngCanvas = renderChartCanvas(sourceCanvas, width, height, whiteBg);
  const imgData = pngCanvas.toDataURL("image/png");

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 10;
  const maxW = pageW - margin * 2;
  const maxH = pageH - margin * 2;

  // 等比缩放，完整落入页面内
  const scale = Math.min(maxW / width, maxH / height);
  const imgW = width * scale;
  const imgH = height * scale;
  const x = (pageW - imgW) / 2;
  const y = (pageH - imgH) / 2;

  doc.addImage(imgData, "PNG", x, y, imgW, imgH);

  // 页脚页码
  const pageCount = doc.getNumberOfPages();
  doc.setFontSize(8);
  doc.setTextColor(150);
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.text(`${i} / ${pageCount}`, pageW - margin, pageH - 4, {
      align: "right",
    });
  }

  const pdfBytes = new Uint8Array(doc.output("arraybuffer"));

  const path = await save({
    defaultPath: `${filename}.pdf`,
    filters: [{ name: "PDF", extensions: ["pdf"] }],
  });
  if (!path) return;
  await writeFile(path, pdfBytes);
  ElMessage.success(t("notify.exportSuccess", { name: `${filename}.pdf` }));
}

/**
 * 导出 SVG：基于数据快照生成「真矢量」SVG（无 canvas、无第三方库），
 * 可无损缩放，适合印刷 / 设计稿引用。
 */
async function exportSVG(
  filename: string,
  width: number,
  height: number,
  whiteBg: boolean
): Promise<void> {
  const charts = collectSnapshots();
  if (!charts.length) {
    ElMessage.error(t("notify.exportHtmlFailed"));
    return;
  }
  const svg = buildChartSvg(charts, {
    width,
    height,
    whiteBg,
    showLegend: store.showLegend,
    showGrid: store.showGrid,
    title: store.chartTitle || undefined,
  });
  const path = await save({
    defaultPath: `${filename}.svg`,
    filters: [{ name: "SVG", extensions: ["svg"] }],
  });
  if (!path) return;
  await writeFile(path, new TextEncoder().encode(svg));
  ElMessage.success(t("notify.exportSuccess", { name: `${filename}.svg` }));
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

  try {
    // svg：真矢量（数据驱动重绘，可无损缩放）
    if (format === "svg") {
      await exportSVG(filename, width, height, whiteBg);
      return;
    }

    // pdf：jsPDF 落盘
    if (format === "pdf") {
      await exportPDF(source.canvas, filename, width, height, whiteBg);
      return;
    }

    // html：单页模板落盘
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
    const temp = renderChartCanvas(source.canvas, width, height, whiteBg);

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
