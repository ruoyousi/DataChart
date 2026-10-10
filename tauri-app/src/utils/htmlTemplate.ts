import type { ChartSnapshot, DatasetSnapshot } from "../types";

// Vite ?raw 会把 chart.js 库源码作为字符串内联进 bundle，打包后离线可用
// 使用本地副本（chart.js 的 package exports 未导出 dist/chart.umd.js，故不走 npm 路径）
// @ts-ignore
import chartjsSrc from "../assets/vendor/chart.umd.js?raw";

// 提取干净的数据集字段（去掉 Chart.js 内部状态）
export function extractDatasets(datasets: any[]): DatasetSnapshot[] {
  return datasets.map((d) => {
    const out: DatasetSnapshot = { label: d.label, data: d.data };
    if (d.type) out.type = d.type;
    if (d.backgroundColor) out.backgroundColor = d.backgroundColor;
    if (d.borderColor) out.borderColor = d.borderColor;
    if (d.borderWidth) out.borderWidth = d.borderWidth;
    if (d.pointBackgroundColor) out.pointBackgroundColor = d.pointBackgroundColor;
    if (typeof d.fill !== "undefined") out.fill = d.fill;
    if (typeof d.tension !== "undefined") out.tension = d.tension;
    return out;
  });
}

// 生成自包含单页 HTML（内嵌 chart.js，互动图表，可离线使用）
export function buildSinglePageHtml(
  title: string,
  charts: ChartSnapshot[]
): string | null {
  if (charts.length === 0) return null;

  // 序列化，转义 </script> 防闭合
  const chartsJson = JSON.stringify(charts).replace(/<\//g, "<\\/");

  let html = `<!DOCTYPE html>
<html lang="zh">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title}</title>
<style>
body{margin:0;padding:24px;font-family:-apple-system,'Segoe UI',system-ui,'Microsoft YaHei',sans-serif;background:#f5f6f8;color:#1d2129;}
.wrap{max-width:1100px;margin:0 auto;}
h1{font-size:22px;font-weight:600;margin:0 0 16px;}
.chart-card{background:#fff;border-radius:12px;box-shadow:0 1px 4px rgba(0,0,0,.08);padding:16px;margin-bottom:20px;}
.chart-box{position:relative;height:420px;}
@media (max-width:700px){.chart-box{height:320px;}}
</style>
</head>
<body>
<div class="wrap">
<h1>${title}</h1>
__CHART_CARDS__
</div>
<\x73cript>
__LIBSRC__
<\/script>
<\x73cript>
const chartsData = __CHARTS_JSON__;
chartsData.forEach(function(cd, i){
  const ctx = document.getElementById('chart'+i).getContext('2d');
  const isPie = cd.type === 'pie' || cd.type === 'doughnut';
  const cfg = { type: cd.type, data: { labels: cd.labels, datasets: cd.datasets }, options: { responsive: true, maintainAspectRatio: false } };
  if (!isPie) {
    cfg.options.scales = {
      x: { grid: { color: 'rgba(0,0,0,0.05)' } },
      y: { grid: { color: 'rgba(0,0,0,0.05)' }, ticks: { callback: function(v){ if(v>=1000 && v<1000000) return (v/1000).toFixed(1)+'k'; if(v>=1000000) return (v/1000000).toFixed(1)+'M'; return v; } } }
    };
    cfg.options.plugins = { tooltip: { mode: 'index', intersect: false } };
  } else {
    cfg.options.plugins = {};
  }
  cfg.options.plugins.legend = { position: 'top' };
  new Chart(ctx, cfg);
});
<\/script>
</body>
</html>`;

  const cards = charts
    .map(
      (c, i) =>
        `<div class="chart-card"><div class="chart-box"><canvas id="chart${i}"></canvas></div></div>`
    )
    .join("");
  html = html
    .split("__CHART_CARDS__")
    .join(cards)
    .split("__LIBSRC__")
    .join(chartjsSrc)
    .split("__CHARTS_JSON__")
    .join(chartsJson);
  return html;
}
