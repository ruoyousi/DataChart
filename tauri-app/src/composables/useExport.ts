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

// PDF 导出函数（使用 jsPDF）
async function exportPDF(): Promise<void> {
  try {
    const { default: html2canvas } = await import("html2canvas");
    const { jsPDF } = await import("jspdf");

    const source = store.chart || (store.multiCharts.length ? store.multiCharts[0] : null);
    if (!source) throw new Error("No chart selected");

    // 使用 html2canvas 将图表渲染为 canvas
    const canvas = await html2canvas(source.canvas, {
      backgroundColor: store.whiteBg ? "#ffffff" : undefined,
      scale: Math.max(
        Number(store.exportWidth) / source.naturalWidth || 1,
        Number(store.exportHeight) / source.naturalHeight || 1,
      ),
      useCORS: true,
      logging: false,
    });

    // 创建 PDF
    const doc = new jsPDF({
      format: "a4",
      orientation: "portrait",
      hotfixFactor: 1.05,
    });

    // 将 canvas 添加到 PDF
    const imgData = canvas.toDataURL("image/png");
    const imgWidth = 210 * (source.naturalWidth / Number(store.exportWidth || 800));
    const imgHeight = (canvas.height * imgWidth) / canvas.width;

    doc.addImage(imgData, "PNG", 15, 15, imgWidth - 30, imgHeight);
    
    // 添加页脚（可选）
    doc.setFontSize(8);
    doc.setTextColor(150);
    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFontSize(8);
      doc.text(`Page ${i} of ${pageCount}`, 14, 30);
    }

    // 保存 PDF
    const path = await save({
      defaultPath: `${store.exportFilename || "chart"}.pdf`,
      filters: [{ name: "PDF", extensions: ["pdf"] }],
    });

    if (path) {
      await writeFile(path, new Uint8Array(atob(imgData.split(",")[1]).length));
      ElMessage.success(t("notify.exportSuccess", { name: "chart.pdf" }));
    }
  } catch (e) {
    console.error("PDF 导出失败:", e);
    ElMessage.error(t("notify.exportFailed"));
  }
}

// PNG/JPG 导出函数（原生 canvas）
async function exportImage(format: string): Promise<void> {
  try {
    const source = store.chart || (store.multiCharts.length ? store.multiCharts[0] : null);
    if (!source) throw new Error("No chart selected");

    const width = Number(store.exportWidth) || 800;
    const height = Number(store.exportHeight) || 600;

    const temp = document.createElement("canvas");
    temp.width = width;
    temp.height = height;
    const ctx = temp.getContext("2d")!;
    
    if (store.whiteBg) {
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, width, height);
    }
    
    // 绘制当前图表
    const chartCanvas = source.canvas;
    const scale = Math.max(width / chartCanvas.width || 1, height / chartCanvas.height || 1);
    ctx.drawImage(chartCanvas, 0, 0, width, height);

    // 导出为图像数据
    const mime = format === "png" ? "image/png" : "image/jpeg";
    const quality = format === "jpeg" ? 0.95 : undefined;
    const dataUrl = temp.toDataURL(mime, quality);
    
    await save({
      defaultPath: `${store.exportFilename || "chart"}.${format === "png" ? "png" : "jpg"}`,
      filters: [{ name: format.toUpperCase(), extensions: [format] }],
    });

    const bytes = base64ToBytes(dataUrl.split(",")[1]);
    const path = await save({
      defaultPath: `${store.exportFilename || "chart"}.${format === "png" ? "png" : "jpg"}`,
    });

    if (path) {
      await writeFile(path, bytes);
      ElMessage.success(t("notify.exportSuccess", { name: `chart.${format === "png" ? "png" : "jpg"}` }));
    }
  } catch (e) {
    console.error("图像导出失败:", e);
    ElMessage.error(t("notify.exportFailed"));
  }
}

// HTML 导出函数
async function exportHTML(): Promise<void> {
  try {
    const html = buildSinglePageHtml(
      store.chartTitle || "数据图表",
      collectSnapshots()
    );
    if (!html) {
      ElMessage.error(t("notify.exportHtmlFailed"));
      return;
    }
    
    await save({
      defaultPath: `${store.exportFilename || "chart"}.html`,
      filters: [{ name: "HTML", extensions: ["html"] }],
    });

    await writeFile(
      await save(),
      new TextEncoder().encode(html)
    );
    ElMessage.success(t("notify.exportSuccess", { name: "chart.html" }));
  } catch (e) {
    console.error("HTML 导出失败:", e);
    ElMessage.error(t("notify.exportFailed"));
  }
}

// 主导出函数
export async function exportChart(): Promise<void> {
  const source =
    store.chart || (store.multiCharts.length ? store.multiCharts[0] : null);
  if (!source) {
    ElMessage.error(t("notify.needChart"));
    return;
  }

  const format = store.exportFormat;

  try {
    // SVG 不支持导出
    if (format === "svg") {
      ElMessage.info(t("export.svgNotSupport"));
      return;
    }

    // PDF 导出（使用 jsPDF）  
    if (format === "pdf") {
      await exportPDF();
    }
    
    // PNG/JPG 图像导出
    else if (format === "png" || format === "jpg") {
      await exportImage(format);
    }

    // HTML 导出
    else if (format === "html") {
      await exportHTML();
    }
    
    // PNG 默认格式（原生 canvas）
    else {
      await save({
        defaultPath: `${store.exportFilename || "chart"}.png`,
      });
      
      const sourceCanvas = store.chart?.canvas;
      if (sourceCanvas) {
        const temp = document.createElement("canvas");
        temp.width = Number(store.exportWidth) || 800;
        temp.height = Number(store.exportHeight) || 600;
        
        const ctx = temp.getContext("2d")!;
        if (store.whiteBg) {
          ctx.fillStyle = "white";
          ctx.fillRect(0, 0, temp.width, temp.height);
        }
        
        const scale = Math.max(temp.width / sourceCanvas.width || 1, temp.height / sourceCanvas.height || 1);
        ctx.drawImage(sourceCanvas, 0, 0, temp.width, temp.height);

        const dataUrl = temp.toDataURL("image/png");
        const bytes = base64ToBytes(dataUrl.split(",")[1]);
        
        await save({
          defaultPath: `${store.exportFilename || "chart"}.png`,
        });

        const path = await save();
        if (path) {
          await writeFile(path, bytes);
          ElMessage.success(t("notify.exportSuccess", { name: "chart.png" }));
        }
      }
    }
  } catch (e) {
    console.error("导出图表出错:", e);
    ElMessage.error(t("notify.exportFailed"));
  }
}
