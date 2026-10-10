/**
 * F 组：导出
 * 覆盖 P0：F1、F2、F3、F4
 *
 * F1~F3 无需 mock（在原生保存对话框之前就返回）。
 * F4 用 installIpcSpy 拦截 plugin:dialog|save 与 plugin:fs|write_file，
 * 断言传给 write_file 的字节确为合法 PNG 签名（真实落盘属 L2 范畴）。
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

/** 上传并生成一张柱状图 */
async function setupChart() {
  await uploadFixture('sample-valid.csv');
  await clickTestId('tab-visualize');
  await selectOption('x-axis-select', '月份');
  await selectOption('y-axis-select-0', '销售额');
  await clickTestId('generate-chart');
  await expectToast('图表生成成功');
}

describe('F. 导出', () => {
  beforeEach(async () => {
    await openApp();
  });

  it('F1: 无图表点导出 → 提示「请先生成图表」', async () => {
    await clickTestId('tab-settings');
    await clickTestId('export-btn');
    await expectToast('请先生成图表');
  });

  it('F2: format=svg → 提示不支持', async () => {
    await setupChart();
    await clickTestId('tab-settings');
    await clickTestId('format-svg');
    await clickTestId('export-btn');
    await expectToast('SVG 导出需要额外的库支持');
  });

  it('F3: format=pdf → 提示不支持', async () => {
    await setupChart();
    await clickTestId('tab-settings');
    await clickTestId('format-pdf');
    await clickTestId('export-btn');
    await expectToast('PDF 导出需要额外的库支持');
  });

  it('F4: 导出 png → save 入参正确、write_file 收到合法 PNG 字节', async () => {
    await installIpcSpy({
      'plugin:dialog|save': 'D:\\tmp\\e2e-export.png',
      'plugin:fs|write_file': null,
    });

    await setupChart();
    await clickTestId('tab-settings');
    await clickTestId('export-btn'); // 默认 format=png
    await expectToast('图表已导出为');

    // 注意：Tauri 插件对参数做了包装 ——
    //   plugin:dialog|save    → args = { options: { defaultPath, filters } }
    //   plugin:fs|write_file  → args = 裸字节数组；路径在第三参 headers.path(encodeURIComponent)
    const saveCalls = await ipcRecordsOf('plugin:dialog|save');
    expect(saveCalls.length).toBe(1);
    expect(saveCalls[0].args.options.defaultPath).toBe('数据图表.png');
    expect(saveCalls[0].args.options.filters).toEqual([
      { name: 'PNG', extensions: ['png'] },
    ]);

    // save 返回 null 会走 `if (!path) return` 假通过，因此必须断言 write_file 恰好被调用一次
    const writeCalls = await ipcRecordsOf('plugin:fs|write_file');
    expect(writeCalls.length).toBe(1);
    expect(decodeURIComponent(writeCalls[0].headers.path)).toBe('D:\\tmp\\e2e-export.png');

    const bytes: number[] = writeCalls[0].args;
    expect(Array.isArray(bytes)).toBe(true);
    expect(bytes.length).toBeGreaterThan(100);
    // PNG 魔数
    expect(bytes.slice(0, 4)).toEqual([137, 80, 78, 71]);
  });
});
