/**
 * H. PDF / 图片导出（jsPDF 专项）
 * P0: H1 PDF 导出——断言落盘字节是合法 PDF（%PDF- 头）
 *     H2 PNG 导出回归——断言落盘字节是合法 PNG（沿用 G1 的 IPC 断言方式）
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

describe('H. PDF / 图片导出', () => {
  beforeEach(async () => {
    await openApp();
  });

  it('H1: 选择 PDF → 导出 → 落盘字节是合法 PDF', async () => {
    await installIpcSpy({
      'plugin:dialog|save': 'D:\\tmp\\e2e-chart.pdf',
      'plugin:fs|write_file': null,
    });

    await buildChart();

    // 切到设置 → 选 PDF 格式 → 导出
    await clickTestId('tab-settings');
    await clickTestId('format-pdf');
    await clickTestId('export-btn');
    await expectToast('图表已导出为');

    const writeCalls = await ipcRecordsOf('plugin:fs|write_file');
    expect(writeCalls.length).toBe(1);
    expect(decodeURIComponent(writeCalls[0].headers.path)).toBe(
      'D:\\tmp\\e2e-chart.pdf'
    );

    // PDF 文件头必须是 %PDF-  → [37, 80, 68, 70, 45]
    const bytes: number[] = writeCalls[0].args;
    expect(bytes.slice(0, 5)).toEqual([37, 80, 68, 70, 45]);
    // 且不应为空文件
    expect(bytes.length).toBeGreaterThan(1000);
  });

  it('H2: 选择 PNG → 导出 → 落盘字节是合法 PNG（回归）', async () => {
    await installIpcSpy({
      'plugin:dialog|save': 'D:\\tmp\\e2e-chart.png',
      'plugin:fs|write_file': null,
    });

    await buildChart();

    await clickTestId('tab-settings');
    await clickTestId('format-png');
    await clickTestId('export-btn');
    await expectToast('图表已导出为');

    const writeCalls = await ipcRecordsOf('plugin:fs|write_file');
    expect(writeCalls.length).toBe(1);
    expect(decodeURIComponent(writeCalls[0].headers.path)).toBe(
      'D:\\tmp\\e2e-chart.png'
    );
    const bytes: number[] = writeCalls[0].args;
    expect(bytes.slice(0, 4)).toEqual([137, 80, 78, 71]);
  });

  it('H3: 选择 JPG → 导出 → 落盘字节是合法 JPEG（回归）', async () => {
    await installIpcSpy({
      'plugin:dialog|save': 'D:\\tmp\\e2e-chart.jpg',
      'plugin:fs|write_file': null,
    });

    await buildChart();

    await clickTestId('tab-settings');
    await clickTestId('format-jpg');
    await clickTestId('export-btn');
    await expectToast('图表已导出为');

    const writeCalls = await ipcRecordsOf('plugin:fs|write_file');
    expect(writeCalls.length).toBe(1);
    expect(decodeURIComponent(writeCalls[0].headers.path)).toBe(
      'D:\\tmp\\e2e-chart.jpg'
    );
    // JPEG 文件头 SOI marker: 0xFF 0xD8 0xFF
    const bytes: number[] = writeCalls[0].args;
    expect(bytes.slice(0, 3)).toEqual([255, 216, 255]);
  });
});
