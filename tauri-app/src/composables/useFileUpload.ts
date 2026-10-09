import { ElMessage } from "element-plus";
import * as XLSX from "xlsx";
import { i18n } from "../i18n";
import { store } from "./store";

// 兼容 vue-i18n legacy:false 的翻译函数（支持 {n} 插值）
function t(key: string, params?: Record<string, any>): string {
  return i18n.global.t(key, params ?? {});
}

function formatFileSize(bytes: number): string {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}

// 解析并载入文件，成功返回 true
export async function handleFile(file: File): Promise<boolean> {
  const valid =
    file.name.endsWith(".xlsx") ||
    file.name.endsWith(".xls") ||
    file.name.endsWith(".csv");
  if (!valid) {
    ElMessage.error(t("notify.uploadInvalid"));
    return false;
  }

  try {
    let data: (string | number | null)[][];
    if (file.name.endsWith(".xlsx") || file.name.endsWith(".xls")) {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const ws = wb.Sheets[wb.SheetNames[0]];
      data = XLSX.utils.sheet_to_json(ws, { header: 1 }) as (string | number | null)[][];
    } else {
      const text = await file.text();
      data = text.split("\n").map((line) => line.split(","));
    }

    if (!data || data.length <= 1) {
      ElMessage.error(t("notify.notEnoughData"));
      return false;
    }

    store.table = data;
    store.fileName = file.name;
    store.fileSize = formatFileSize(file.size);
    // 重置列选择
    store.xAxisIndex = null;
    store.yAxisRows = [{ col: null, type: "bar" }];
    return true;
  } catch (e) {
    console.error("处理文件出错", e);
    ElMessage.error(t("notify.uploadFailed"));
    return false;
  }
}

// 移除当前文件并重置
export function removeFile() {
  store.table = null;
  store.fileName = "";
  store.fileSize = "";
  store.xAxisIndex = null;
  store.yAxisRows = [{ col: null, type: "bar" }];
  // 销毁图表
  store.chart?.destroy?.();
  store.chart = null;
  store.multiCharts.forEach((c) => c?.destroy?.());
  store.multiCharts = [];
}
