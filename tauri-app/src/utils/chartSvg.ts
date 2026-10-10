import type { ChartSnapshot } from "../types";
import { getSeriesMainColor } from "./chartUtils";

/**
 * 从图表数据快照生成「真矢量」SVG（不依赖 canvas / 第三方库）。
 * 支持：bar / line（含混合）、pie / doughnut、radar。
 * 颜色直接取自数据集快照（backgroundColor / borderColor），与页面渲染一致。
 */
export interface SvgExportOptions {
  width: number;
  height: number;
  whiteBg: boolean;
  showLegend: boolean;
  showGrid: boolean;
  title?: string;
}

const FONT =
  "-apple-system,'Segoe UI',system-ui,'Microsoft YaHei',sans-serif";
const TEXT_COLOR = "#1D2129";
const TICK_COLOR = "#4E5969";
const AXIS_COLOR = "#C9CDD4";
const GRID_COLOR = "rgba(0,0,0,0.08)";

function esc(v: unknown): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fmtNum(n: number): string {
  if (!isFinite(n)) return "";
  const a = Math.abs(n);
  if (a >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  if (a >= 1000) return (n / 1000).toFixed(1) + "k";
  return String(Math.round(n * 100) / 100);
}

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : parseFloat(String(v));
  return isNaN(n) ? null : n;
}

/** backgroundColor 可能是单色字符串，也可能是逐点色板数组 */
function colorFrom(colors: unknown, i: number, fb: string): string {
  if (Array.isArray(colors)) return String(colors[i] ?? fb);
  if (typeof colors === "string") return colors;
  return fb;
}

function niceScale(
  min: number,
  max: number,
  ticks = 5
): { min: number; max: number; step: number } {
  if (!isFinite(min) || !isFinite(max)) return { min: 0, max: 1, step: 1 };
  if (min === max) {
    if (min === 0) return { min: 0, max: 1, step: 1 };
    max = min + Math.abs(min) * 0.5;
    min = Math.min(0, min);
  }
  const range = max - min;
  const rawStep = range / ticks;
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag;
  return {
    min: Math.floor(min / step) * step,
    max: Math.ceil(max / step) * step,
    step,
  };
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

function legendItems(ch: ChartSnapshot): { label: string; color: string }[] {
  if (ch.type === "pie" || ch.type === "doughnut") {
    const bg = ch.datasets[0]?.backgroundColor;
    return ch.labels.map((l, i) => ({
      label: String(l),
      color: colorFrom(bg, i, "#165DFF"),
    }));
  }
  return ch.datasets.map((d, i) => ({
    label: String(d.label ?? ""),
    color: d.borderColor ? String(d.borderColor) : getSeriesMainColor(i),
  }));
}

/** 横向排布的图例，返回 svg 片段与占用高度 */
function renderLegend(
  items: { label: string; color: string }[],
  cx: number,
  top: number
): { svg: string; height: number } {
  if (!items.length) return { svg: "", height: 0 };
  const itemWidth = 110;
  const gap = 8;
  // 按容器宽度粗略换行（调用方保证 cx 为可用宽度的一半中心）
  const maxW = Math.max(240, cx * 2);
  const perRow = Math.max(1, Math.floor(maxW / itemWidth));
  const rows = Math.ceil(items.length / perRow);
  const rowH = 22;
  const height = rows * rowH;
  const out: string[] = [];
  items.forEach((it, i) => {
    const r = Math.floor(i / perRow);
    const c = i % perRow;
    const rowCount = Math.min(perRow, items.length - r * perRow);
    const rowWidth = rowCount * itemWidth - gap;
    const startX = cx - rowWidth / 2;
    const x = startX + c * itemWidth;
    const y = top + r * rowH + rowH / 2;
    out.push(
      `<rect x="${(x + 2).toFixed(1)}" y="${(y - 5).toFixed(1)}" width="10" height="10" rx="2" fill="${esc(it.color)}"/>` +
        `<text x="${(x + 18).toFixed(1)}" y="${(y + 4).toFixed(1)}" font-family="${FONT}" font-size="12" fill="${TICK_COLOR}">${esc(it.label)}</text>`
    );
  });
  return { svg: out.join(""), height };
}

/** 柱状 / 折线（可混合）：笛卡尔坐标系 */
function renderCartesian(
  ch: ChartSnapshot,
  box: Box,
  showGrid: boolean
): string {
  const labels = ch.labels.map((l) => String(l));
  const datasets = ch.datasets;

  // 数值范围
  let min = 0;
  let max = 0;
  let hasData = false;
  datasets.forEach((d) => {
    (d.data || []).forEach((v) => {
      const n = num(v);
      if (n === null) return;
      hasData = true;
      if (n < min) min = n;
      if (n > max) max = n;
    });
  });
  if (!hasData) return "";
  const scale = niceScale(min, max, 5);

  const padLeft = 56;
  const padRight = 20;
  const padBottom = 34;
  const padTop = 12;
  const plotX = box.x + padLeft;
  const plotY = box.y + padTop;
  const plotW = box.w - padLeft - padRight;
  const plotH = box.h - padTop - padBottom;
  if (plotW <= 10 || plotH <= 10) return "";

  const yOf = (v: number) =>
    plotY + plotH - ((v - scale.min) / (scale.max - scale.min)) * plotH;

  const parts: string[] = [];

  // Y 轴刻度 + 网格
  const tickCount = Math.round((scale.max - scale.min) / scale.step);
  for (let t = 0; t <= tickCount; t++) {
    const v = scale.min + t * scale.step;
    const y = yOf(v);
    if (showGrid) {
      parts.push(
        `<line x1="${plotX.toFixed(1)}" y1="${y.toFixed(1)}" x2="${(plotX + plotW).toFixed(1)}" y2="${y.toFixed(1)}" stroke="${GRID_COLOR}" stroke-width="1"/>`
      );
    }
    parts.push(
      `<text x="${(plotX - 8).toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-family="${FONT}" font-size="11" fill="${TICK_COLOR}">${esc(fmtNum(v))}</text>`
    );
  }
  // 坐标轴
  parts.push(
    `<line x1="${plotX.toFixed(1)}" y1="${plotY.toFixed(1)}" x2="${plotX.toFixed(1)}" y2="${(plotY + plotH).toFixed(1)}" stroke="${AXIS_COLOR}" stroke-width="1"/>`
  );
  parts.push(
    `<line x1="${plotX.toFixed(1)}" y1="${(plotY + plotH).toFixed(1)}" x2="${(plotX + plotW).toFixed(1)}" y2="${(plotY + plotH).toFixed(1)}" stroke="${AXIS_COLOR}" stroke-width="1"/>`
  );

  const step = plotW / Math.max(1, labels.length);
  const bandCenter = (i: number) => plotX + step * (i + 0.5);

  // X 轴标签（过多时抽样显示）
  const labelStride = Math.ceil(labels.length / 14);
  labels.forEach((l, i) => {
    if (i % labelStride !== 0) return;
    parts.push(
      `<text x="${bandCenter(i).toFixed(1)}" y="${(plotY + plotH + 20).toFixed(1)}" text-anchor="middle" font-family="${FONT}" font-size="11" fill="${TICK_COLOR}">${esc(l)}</text>`
    );
  });

  const barDatasets = datasets.filter(
    (d) => (d.type ?? ch.type) !== "line"
  );
  const lineDatasets = datasets.filter((d) => (d.type ?? ch.type) === "line");
  const barCount = Math.max(1, barDatasets.length);
  const barW = (step * 0.7) / barCount;

  // 柱
  barDatasets.forEach((d, bi) => {
    (d.data || []).forEach((v, i) => {
      const n = num(v);
      if (n === null) return;
      const y = yOf(n);
      const baseY = yOf(Math.max(scale.min, 0));
      const x = bandCenter(i) - (step * 0.7) / 2 + bi * barW;
      const color = colorFrom(
        d.backgroundColor,
        i,
        getSeriesMainColor(bi)
      );
      const y0 = Math.min(y, baseY);
      const h = Math.max(0, Math.abs(baseY - y));
      parts.push(
        `<rect x="${x.toFixed(1)}" y="${y0.toFixed(1)}" width="${Math.max(1, barW - 2).toFixed(1)}" height="${h.toFixed(1)}" fill="${esc(color)}"/>`
      );
    });
  });

  // 折线
  lineDatasets.forEach((d, li) => {
    const color = d.borderColor
      ? String(d.borderColor)
      : getSeriesMainColor(barDatasets.length + li);
    const pts: string[] = [];
    const dots: string[] = [];
    (d.data || []).forEach((v, i) => {
      const n = num(v);
      if (n === null) return;
      const x = bandCenter(i);
      const y = yOf(n);
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
      dots.push(
        `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3" fill="${esc(color)}"/>`
      );
    });
    if (pts.length > 1) {
      parts.push(
        `<polyline points="${pts.join(" ")}" fill="none" stroke="${esc(color)}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`
      );
    }
    parts.push(dots.join(""));
  });

  return parts.join("");
}

/** 饼图 / 环形图 */
function renderPie(ch: ChartSnapshot, box: Box): string {
  const ds = ch.datasets[0];
  if (!ds) return "";
  const values = (ds.data || []).map((v) => num(v) ?? 0);
  const total = values.reduce((a, b) => a + b, 0);
  if (total <= 0) return "";

  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const r = Math.max(10, Math.min(box.w, box.h) / 2 - 12);
  const inner = ch.type === "doughnut" ? r * 0.65 : 0;

  const parts: string[] = [];
  let angle = -Math.PI / 2; // 从 12 点开始
  values.forEach((v, i) => {
    if (v <= 0) return;
    const slice = (v / total) * Math.PI * 2;
    const a0 = angle;
    const a1 = angle + slice;
    angle = a1;
    const large = slice > Math.PI ? 1 : 0;
    const x0 = cx + r * Math.cos(a0);
    const y0 = cy + r * Math.sin(a0);
    const x1 = cx + r * Math.cos(a1);
    const y1 = cy + r * Math.sin(a1);
    const color = colorFrom(ds.backgroundColor, i, getSeriesMainColor(i));
    let d: string;
    if (total === v) {
      // 单一整圆
      d =
        inner > 0
          ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} Z M ${cx} ${cy - inner} A ${inner} ${inner} 0 1 0 ${cx - 0.01} ${cy - inner} Z`
          : `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} Z`;
    } else if (inner > 0) {
      const ix1 = cx + inner * Math.cos(a1);
      const iy1 = cy + inner * Math.sin(a1);
      const ix0 = cx + inner * Math.cos(a0);
      const iy0 = cy + inner * Math.sin(a0);
      d = `M ${x0.toFixed(1)} ${y0.toFixed(1)} A ${r} ${r} 0 ${large} 1 ${x1.toFixed(1)} ${y1.toFixed(1)} L ${ix1.toFixed(1)} ${iy1.toFixed(1)} A ${inner} ${inner} 0 ${large} 0 ${ix0.toFixed(1)} ${iy0.toFixed(1)} Z`;
    } else {
      d = `M ${cx} ${cy} L ${x0.toFixed(1)} ${y0.toFixed(1)} A ${r} ${r} 0 ${large} 1 ${x1.toFixed(1)} ${y1.toFixed(1)} Z`;
    }
    parts.push(
      `<path d="${d}" fill="${esc(color)}" stroke="#ffffff" stroke-width="2"/>`
    );
  });
  return parts.join("");
}

/** 雷达图 */
function renderRadar(ch: ChartSnapshot, box: Box, showGrid: boolean): string {
  const labels = ch.labels.map((l) => String(l));
  const n = labels.length;
  if (n < 3) return renderCartesian(ch, box, showGrid);

  let max = 0;
  ch.datasets.forEach((d) =>
    (d.data || []).forEach((v) => {
      const x = num(v);
      if (x !== null && x > max) max = x;
    })
  );
  if (max <= 0) max = 1;

  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const r = Math.max(10, Math.min(box.w, box.h) / 2 - 24);
  const angleOf = (i: number) => -Math.PI / 2 + (i / n) * Math.PI * 2;
  const point = (i: number, ratio: number) => ({
    x: cx + r * ratio * Math.cos(angleOf(i)),
    y: cy + r * ratio * Math.sin(angleOf(i)),
  });

  const parts: string[] = [];

  // 网格圈 + 轴线
  [0.25, 0.5, 0.75, 1].forEach((ratio) => {
    const pts = labels
      .map((_, i) => {
        const p = point(i, ratio);
        return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      })
      .join(" ");
    parts.push(
      `<polygon points="${pts}" fill="none" stroke="${GRID_COLOR}" stroke-width="1"/>`
    );
  });
  labels.forEach((_, i) => {
    const p = point(i, 1);
    parts.push(
      `<line x1="${cx.toFixed(1)}" y1="${cy.toFixed(1)}" x2="${p.x.toFixed(1)}" y2="${p.y.toFixed(1)}" stroke="${GRID_COLOR}" stroke-width="1"/>`
    );
    const lp = point(i, 1.12);
    parts.push(
      `<text x="${lp.x.toFixed(1)}" y="${(lp.y + 4).toFixed(1)}" text-anchor="middle" font-family="${FONT}" font-size="11" fill="${TICK_COLOR}">${esc(labels[i])}</text>`
    );
  });

  // 数据多边形
  ch.datasets.forEach((d, di) => {
    const color = d.borderColor
      ? String(d.borderColor)
      : getSeriesMainColor(di);
    const pts: string[] = [];
    const dots: string[] = [];
    labels.forEach((_, i) => {
      const v = num((d.data || [])[i]);
      if (v === null) return;
      const p = point(i, v / max);
      pts.push(`${p.x.toFixed(1)},${p.y.toFixed(1)}`);
      dots.push(
        `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3" fill="${esc(d.pointBackgroundColor ? String(d.pointBackgroundColor) : color)}"/>`
      );
    });
    if (pts.length) {
      parts.push(
        `<polygon points="${pts.join(" ")}" fill="${esc(color)}" fill-opacity="0.15" stroke="${esc(color)}" stroke-width="2"/>`
      );
      parts.push(dots.join(""));
    }
  });

  return parts.join("");
}

/**
 * 生成完整 SVG 文档字符串。
 * 多张图表（如多指标饼图）纵向堆叠。
 */
export function buildChartSvg(
  charts: ChartSnapshot[],
  opts: SvgExportOptions
): string {
  const { width, height, whiteBg, showLegend, showGrid } = opts;
  const list = charts.filter(Boolean);
  const n = Math.max(1, list.length);
  const blockH = height / n;
  const parts: string[] = [];

  list.forEach((ch, i) => {
    const blockTop = i * blockH;
    let cursor = blockTop + 16;

    // 标题（单图用传入标题；多图用该图数据集标签）
    const title =
      list.length === 1
        ? opts.title
        : ch.datasets[0]?.label
        ? String(ch.datasets[0].label)
        : undefined;
    if (title) {
      parts.push(
        `<text x="${(width / 2).toFixed(1)}" y="${cursor + 16}" text-anchor="middle" font-family="${FONT}" font-size="16" font-weight="bold" fill="${TEXT_COLOR}">${esc(title)}</text>`
      );
      cursor += 30;
    }

    // 图例
    if (showLegend) {
      const items = legendItems(ch);
      const { svg, height: lh } = renderLegend(items, width / 2, cursor);
      parts.push(svg);
      cursor += lh;
    }

    const box: Box = {
      x: 0,
      y: cursor,
      w: width,
      h: blockTop + blockH - cursor - 12,
    };
    if (box.h <= 20) return;

    if (ch.type === "pie" || ch.type === "doughnut") {
      parts.push(renderPie(ch, box));
    } else if (ch.type === "radar") {
      parts.push(renderRadar(ch, box, showGrid));
    } else {
      parts.push(renderCartesian(ch, box, showGrid));
    }
  });

  const bg = whiteBg
    ? `<rect width="${width}" height="${height}" fill="#ffffff"/>`
    : "";
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    bg +
    parts.join("") +
    `</svg>`
  );
}
