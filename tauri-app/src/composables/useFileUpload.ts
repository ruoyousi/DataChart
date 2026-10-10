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

// 检测分隔符：优先制表符（TSV，来自 Excel 选区粘贴），否则逗号（CSV）
function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/)[0] ?? "";
  const tabs = (firstLine.match(/\t/g) ?? []).length;
  const commas = (firstLine.match(/,/g) ?? []).length;
  return tabs >= commas ? "\t" : ",";
}

// 解析 CSV/TSV 文本为二维数组（首行为表头），失败返回 null
// forcedDelim 指定时（如 .tsv 扩展名）跳过自动探测，强制使用该分隔符
function parseText(text: string, forcedDelim?: string): (string | null)[][] | null {
  const delim = forcedDelim ?? detectDelimiter(text);
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== "");
  if (lines.length <= 1) return null;
  return lines.map((line) =>
    line.split(delim).map((cell) => {
      const v = cell.trim();
      return v === "" ? null : v;
    })
  );
}

// 解析并载入文件，成功返回 true
export async function handleFile(file: File): Promise<boolean> {
  const valid =
    file.name.endsWith(".xlsx") ||
    file.name.endsWith(".xls") ||
    file.name.endsWith(".csv") ||
    file.name.endsWith(".tsv");
  if (!valid) {
    ElMessage.error(t("notify.uploadInvalid"));
    return false;
  }

  try {
    let data: (string | number | null)[][];
    let editText = "";
    if (file.name.endsWith(".xlsx") || file.name.endsWith(".xls")) {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const ws = wb.Sheets[wb.SheetNames[0]];
      data = XLSX.utils.sheet_to_json(ws, { header: 1 }) as (string | number | null)[][];
      editText = XLSX.utils.sheet_to_csv(ws);
    } else {
      const text = await file.text();
      editText = text;
      // .tsv 强制按制表符解析（避免单元内容里的逗号干扰自动探测）
      const forced = file.name.endsWith(".tsv") ? "\t" : undefined;
      const parsed = parseText(text, forced);
      if (!parsed) {
        ElMessage.error(t("notify.notEnoughData"));
        return false;
      }
      data = parsed;
    }

    if (!data || data.length <= 1) {
      ElMessage.error(t("notify.notEnoughData"));
      return false;
    }

    store.table = data;
    store.editText = editText;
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

// 从编辑数据文本框解析并刷新数据（兼容 CSV/TSV），成功返回 true
export function applyEditText(): boolean {
  const text = store.editText ?? "";
  if (!text.trim()) {
    ElMessage.error(t("notify.notEnoughData"));
    return false;
  }
  const data = parseText(text);
  if (!data) {
    ElMessage.error(t("notify.notEnoughData"));
    return false;
  }
  store.table = data;
  store.xAxisIndex = null;
  store.yAxisRows = [{ col: null, type: "bar" }];
  // 销毁已有图表，提示重新生成
  store.chart?.destroy?.();
  store.chart = null;
  store.multiCharts.forEach((c) => c?.destroy?.());
  store.multiCharts = [];
  ElMessage.success(t("notify.dataRefreshed"));
  return true;
}

// 移除当前文件并重置
export function removeFile() {
  store.table = null;
  store.fileName = "";
  store.fileSize = "";
  store.editText = "";
  store.xAxisIndex = null;
  store.yAxisRows = [{ col: null, type: "bar" }];
  // 销毁图表
  store.chart?.destroy?.();
  store.chart = null;
  store.multiCharts.forEach((c) => c?.destroy?.());
  store.multiCharts = [];
}
