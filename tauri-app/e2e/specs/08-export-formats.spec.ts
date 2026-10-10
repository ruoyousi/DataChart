/**
 * H. 导出格式专项（PDF / SVG 新增 + PNG/JPG 回归）
 * P0: H1 PDF 落盘字节是合法 PDF（%PDF- 头）
 *     H2 PNG / H3 JPG 字节头回归
 *     H4 SVG 落盘字节是合法「真矢量」SVG（含 rect/polyline 等矢量图元）
 */
import {
  openApp,
  uploadFixture,
  clickTestId,
  selectOption,
  installIpcSpy,
  ipcRecordsOf,
  expectToast,
} from '../helpers/e2e';

async function buildChart(): Promise<void> {
  await uploadFixture('sample-valid.csv');
  await clickTestId('tab-visualize');
  await selectOption('x-axis-select', '月份');
  await selectOption('y-axis-select-0', '销售额');
  await clickTestId('generate-chart');
  await expectToast('图表生成成功');
}

/** 走「选格式 → 导出」的公共流程，返回落盘的字节数组 */
async function exportAs(
  format: string,
  savePath: string
): Promise<{ path: string; bytes: number[]; text: string }> {
  await installIpcSpy({
    'plugin:dialog|save': savePath,
    'plugin:fs|write_file': null,
  });
  await buildChart();
  await clickTestId('tab-settings');
  await clickTestId(`format-${format}`);
  await clickTestId('export-btn');
  await expectToast('图表已导出为');

  const writeCalls = await ipcRecordsOf('plugin:fs|write_file');
  expect(writeCalls.length).toBe(1);
  const bytes: number[] = writeCalls[0].args;
  return {
    path: decodeURIComponent(writeCalls[0].headers.path),
    bytes,
    text: Buffer.from(bytes).toString('utf8'),
  };
}

describe('H. 导出格式专项', () => {
  beforeEach(async () => {
    await openApp();
  });

  it('H1: 选择 PDF → 导出 → 落盘字节是合法 PDF', async () => {
    const { path, bytes } = await exportAs('pdf', 'D:\\tmp\\e2e-chart.pdf');
    expect(path).toBe('D:\\tmp\\e2e-chart.pdf');
    // PDF 文件头 %PDF- → [37, 80, 68, 70, 45]
    expect(bytes.slice(0, 5)).toEqual([37, 80, 68, 70, 45]);
    expect(bytes.length).toBeGreaterThan(1000);
  });

  it('H2: 选择 PNG → 导出 → 落盘字节是合法 PNG（回归）', async () => {
    const { path, bytes } = await exportAs('png', 'D:\\tmp\\e2e-chart.png');
    expect(path).toBe('D:\\tmp\\e2e-chart.png');
    expect(bytes.slice(0, 4)).toEqual([137, 80, 78, 71]);
  });

  it('H3: 选择 JPG → 导出 → 落盘字节是合法 JPEG（回归）', async () => {
    const { path, bytes } = await exportAs('jpg', 'D:\\tmp\\e2e-chart.jpg');
    expect(path).toBe('D:\\tmp\\e2e-chart.jpg');
    // JPEG SOI marker: 0xFF 0xD8 0xFF
    expect(bytes.slice(0, 3)).toEqual([255, 216, 255]);
  });

  it('H4: 选择 SVG → 导出 → 落盘字节是真矢量 SVG', async () => {
    const { path, bytes, text } = await exportAs(
      'svg',
      'D:\\tmp\\e2e-chart.svg'
    );
    expect(path).toBe('D:\\tmp\\e2e-chart.svg');
    // 文本以 "<" 开头（<?xml 声明）
    expect(bytes[0]).toBe(60);
    expect(text).toContain('<?xml');
    expect(text).toContain('<svg');
    expect(text).toContain('xmlns="http://www.w3.org/2000/svg"');
    // 真矢量证据：包含 rect / polyline / polygon / path / circle 等矢量图元
    expect(text).toMatch(/<(rect|polyline|polygon|path|circle)\b/);
    // 不应把位图塞进 SVG（无 <image> 标签）
    expect(text).not.toContain('<image');
  });
});
