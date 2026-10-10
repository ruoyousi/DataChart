/**
 * I. HTML 导出 + SVG 结构校验 + 导出选项（P0 补缺）
 *
 * 背景：H 组此前只覆盖 PNG/JPG/PDF/SVG 的「文件头」冒烟断言，
 * 以及 SVG 的「含矢量图元」冒烟断言。本组补齐三处 P0 缺口：
 *   I1      HTML 导出（此前零覆盖）—— 断言自包含单页模板渲染完整
 *   I2-*    SVG 结构/数值级校验 —— bar/line/pie/doughnut/radar 的
 *           矢量图元数量必须与数据量（12 点）一致
 *   I3      导出选项（文件名 / 宽 / 高）—— 保存参数与落盘 PNG 的
 *           IHDR 尺寸必须与设定值一致
 *   I4      白底开关 —— 开：角落像素白；关：角落像素透明
 */
import {
  openApp,
  uploadFixture,
  clickTestId,
  selectOption,
  installIpcSpy,
  ipcRecordsOf,
  getStoreSnapshot,
  setInputValue,
  chartCanvasCount,
  expectToast,
} from '../helpers/e2e';

/** sample-valid.csv 有 12 行数据（一月~十二月） */
const DATA_POINTS = 12;

/** 上传 → 选列 → 生成指定类型图表（line 需把系列类型也设为折线，否则按柱状渲染） */
async function buildChart(type: string, seriesLine = false): Promise<void> {
  await uploadFixture('sample-valid.csv');
  await clickTestId('tab-visualize');
  await selectOption('x-axis-select', '月份');
  await selectOption('y-axis-select-0', '销售额');
  if (type !== 'bar') await clickTestId(`chart-type-${type}`);
  if (seriesLine) await selectOption('y-type-select-0', '折线图');
  await clickTestId('generate-chart');
  // 饼/环的成功文案与柱/折/雷达不同，故统一以「canvas 出现」作为生成完成信号
  await browser.waitUntil(async () => (await chartCanvasCount()) > 0, {
    timeout: 10_000,
    timeoutMsg: `${type} 图表未渲染出 canvas`,
  });
}

/** 走「选格式 → 导出」流程，返回落盘字节 */
async function exportAs(
  format: string,
  savePath: string
): Promise<{ path: string; bytes: number[]; text: string }> {
  await clickTestId('tab-settings');
  await clickTestId(`format-${format}`);
  await clickTestId('export-btn');
  await expectToast('图表已导出为');

  const writes = await ipcRecordsOf('plugin:fs|write_file');
  expect(writes.length).toBe(1);
  const bytes: number[] = writes[0].args;
  return {
    path: decodeURIComponent(writes[0].headers.path),
    bytes,
    text: Buffer.from(bytes).toString('utf8'),
  };
}

/** 统计 SVG 中某个标签的出现次数 */
function countOf(text: string, tag: string): number {
  return (text.match(new RegExp(`<${tag}\\b`, 'g')) ?? []).length;
}

/** 读取 PNG 字节的 IHDR 宽高（大端序：偏移 16=宽, 20=高） */
function pngSize(bytes: number[]): { width: number; height: number } {
  const be32 = (o: number) =>
    (bytes[o] << 24) | (bytes[o + 1] << 16) | (bytes[o + 2] << 8) | bytes[o + 3];
  return { width: be32(16) >>> 0, height: be32(20) >>> 0 };
}

/** 把 PNG 字节还原到画布，读取某点 RGBA */
async function readPixel(bytes: number[], x: number, y: number): Promise<number[]> {
  return browser.execute(
    async (arr: number[], px: number, py: number) => {
      const blob = new Blob([new Uint8Array(arr)], { type: 'image/png' });
      const bmp = await createImageBitmap(blob);
      const cv = document.createElement('canvas');
      cv.width = bmp.width;
      cv.height = bmp.height;
      const ctx = cv.getContext('2d')!;
      ctx.drawImage(bmp, 0, 0);
      const d = ctx.getImageData(px, py, 1, 1).data;
      return [d[0], d[1], d[2], d[3]];
    },
    bytes,
    x,
    y
  );
}

describe('I. HTML 导出与导出选项', () => {
  beforeEach(async () => {
    await openApp();
  });

  it('I1: 选择 HTML → 导出 → 落盘字节是自包含单页 HTML', async () => {
    await installIpcSpy({
      'plugin:dialog|save': 'D:\\tmp\\i1.html',
      'plugin:fs|write_file': null,
    });
    await buildChart('bar');

    const { path, bytes, text } = await exportAs('html', 'D:\\tmp\\i1.html');

    expect(path).toBe('D:\\tmp\\i1.html');
    expect(bytes[0]).toBe(60); // '<'
    expect(text).toContain('<!DOCTYPE html>');
    expect(text).toContain('<html');
    expect(text).toContain('<title>数据图表</title>');
    expect(text).toContain('id="chart0"'); // 图表卡片已注入
    expect(text).toContain('"type":"bar"'); // 数据快照已注入
    expect(text).toContain('"一月"');
    // 占位符必须全部被替换
    expect(text).not.toContain('__CHART_CARDS__');
    expect(text).not.toContain('__LIBSRC__');
    expect(text).not.toContain('__CHARTS_JSON__');
    // 内联了 chart.js 库（离线可用），体量应远大于纯模板
    expect(bytes.length).toBeGreaterThan(100_000);
  });

  // ---- I2：SVG 结构 / 数值级校验（每种图表类型的矢量图元数量） ----
  // 期望值 = 背景矩形(1) + 图例色块 + 图形元素
  //  bar      : rect 1 + legend 1 + 柱 12        = 14
  //  line     : rect 1 + legend 1（圆点 12 + 折线 1）
  //  pie      : rect 1 + legend 12（每标签一色块）+ 扇区 path 12
  //  doughnut : 同 pie
  //  radar    : rect 1 + legend 1；网格多边形 4 + 数据多边形 1 = 5；圆点 12
  const SVG_CASES: {
    type: string;
    seriesLine?: boolean;
    rect: number;
    polyline: number;
    path: number;
    polygon: number;
    circle: number;
  }[] = [
    { type: 'bar', rect: 14, polyline: 0, path: 0, polygon: 0, circle: 0 },
    { type: 'line', seriesLine: true, rect: 2, polyline: 1, path: 0, polygon: 0, circle: DATA_POINTS },
    { type: 'pie', rect: 13, polyline: 0, path: DATA_POINTS, polygon: 0, circle: 0 },
    { type: 'doughnut', rect: 13, polyline: 0, path: DATA_POINTS, polygon: 0, circle: 0 },
    { type: 'radar', rect: 2, polyline: 0, path: 0, polygon: 5, circle: DATA_POINTS },
  ];

  for (const c of SVG_CASES) {
    it(`I2-${c.type}: SVG 图元数量与数据量（${DATA_POINTS} 点）一致`, async () => {
      const file = `D:\\tmp\\i2-${c.type}.svg`;
      await installIpcSpy({
        'plugin:dialog|save': file,
        'plugin:fs|write_file': null,
      });
      await buildChart(c.type, c.seriesLine);

      const { path, text } = await exportAs('svg', file);

      expect(path).toBe(file);
      expect(text).toContain('<?xml');
      expect(text).toContain('<svg');
      expect(text).toContain('xmlns="http://www.w3.org/2000/svg"');
      // 真矢量：不得把位图塞进 SVG
      expect(text).not.toContain('<image');
      // 结构 / 数值级校验
      expect(countOf(text, 'rect')).toBe(c.rect);
      expect(countOf(text, 'polyline')).toBe(c.polyline);
      expect(countOf(text, 'path')).toBe(c.path);
      expect(countOf(text, 'polygon')).toBe(c.polygon);
      expect(countOf(text, 'circle')).toBe(c.circle);
    });
  }

  it('I3: 导出选项（文件名 / 宽 / 高）→ 保存参数与落盘尺寸生效', async () => {
    await installIpcSpy({
      'plugin:dialog|save': 'D:\\tmp\\i3.png',
      'plugin:fs|write_file': null,
    });
    await buildChart('bar');

    await clickTestId('tab-settings');
    await setInputValue('export-filename', '我的报表');
    await setInputValue('export-width', '400');
    await setInputValue('export-height', '300');

    // 先确认 UI → store 的绑定生效
    const snap = await getStoreSnapshot();
    expect(snap.exportFilename).toBe('我的报表');
    expect(Number(snap.exportWidth)).toBe(400);
    expect(Number(snap.exportHeight)).toBe(300);

    await clickTestId('format-png');
    await clickTestId('export-btn');
    await expectToast('图表已导出为');

    // 1) 保存对话框的默认文件名带自定义文件名
    const saveCalls = await ipcRecordsOf('plugin:dialog|save');
    expect(saveCalls.length).toBe(1);
    expect(JSON.stringify(saveCalls[0].args)).toContain('我的报表.png');

    // 2) 落盘 PNG 的 IHDR 尺寸 = 设定值
    const writes = await ipcRecordsOf('plugin:fs|write_file');
    expect(writes.length).toBe(1);
    const bytes: number[] = writes[0].args;
    const { width, height } = pngSize(bytes);
    expect(width).toBe(400);
    expect(height).toBe(300);
  });

  it('I4: 白底开关 → 开：角落像素白；关：角落像素透明', async () => {
    await installIpcSpy({
      'plugin:dialog|save': 'D:\\tmp\\i4.png',
      'plugin:fs|write_file': null,
    });
    await buildChart('bar');

    await clickTestId('tab-settings');
    await clickTestId('format-png');

    // --- 默认白底开 ---
    expect((await getStoreSnapshot()).whiteBg).toBe(true);
    await clickTestId('export-btn');
    await browser.waitUntil(
      async () => (await ipcRecordsOf('plugin:fs|write_file')).length >= 1,
      { timeout: 10_000, timeoutMsg: '第一次导出未落盘' }
    );
    let ws = await ipcRecordsOf('plugin:fs|write_file');
    let px = await readPixel(ws[ws.length - 1].args as number[], 1, 1);
    expect(px).toEqual([255, 255, 255, 255]);

    // --- 关闭白底 → 透明 ---
    await clickTestId('white-bg');
    expect((await getStoreSnapshot()).whiteBg).toBe(false);
    await clickTestId('export-btn');
    await browser.waitUntil(
      async () => (await ipcRecordsOf('plugin:fs|write_file')).length >= 2,
      { timeout: 10_000, timeoutMsg: '第二次导出未落盘' }
    );
    ws = await ipcRecordsOf('plugin:fs|write_file');
    px = await readPixel(ws[ws.length - 1].args as number[], 1, 1);
    expect(px[3]).toBe(0); // alpha = 0 → 透明
  });
});
