/**
 * G 组：端到端主流程
 * 覆盖 P0：G1（黄金路径）、G2（编辑数据闭环）
 */
import {
  openApp,
  uploadFixture,
  clickTestId,
  selectOption,
  installIpcSpy,
  ipcRecordsOf,
  getStoreSnapshot,
  setTextareaValue,
  chartCanvasCount,
  previewRow,
  expectToast,
} from '../helpers/e2e';

describe('G. 端到端主流程', () => {
  beforeEach(async () => {
    await openApp();
  });

  it('G1: 黄金路径 上传CSV → 选列 → 柱状图 → 切折线 → 导出png（断言落盘字节）', async () => {
    await installIpcSpy({
      'plugin:dialog|save': 'D:\\tmp\\e2e-golden.png',
      'plugin:fs|write_file': null,
    });

    // 1) 上传
    await uploadFixture('sample-valid.csv');
    await expect(await $('[data-testid="file-card"]')).toBeDisplayed();

    // 2) 选列 + 生成柱状图
    await clickTestId('tab-visualize');
    await selectOption('x-axis-select', '月份');
    await selectOption('y-axis-select-0', '销售额');
    await clickTestId('generate-chart');
    await expectToast('图表生成成功');
    expect(await chartCanvasCount()).toBe(1);
    expect((await getStoreSnapshot()).chartTypeActual).toBe('bar');

    // 3) 切折线并重新生成
    await clickTestId('chart-type-line');
    await clickTestId('generate-chart');
    await browser.waitUntil(async () => (await getStoreSnapshot()).chartTypeActual === 'line', {
      timeout: 8000,
      timeoutMsg: '折线图未生效',
    });
    expect(await chartCanvasCount()).toBe(1);

    // 4) 导出 png
    await clickTestId('tab-settings');
    await clickTestId('export-btn');
    await expectToast('图表已导出为');

    const writeCalls = await ipcRecordsOf('plugin:fs|write_file');
    expect(writeCalls.length).toBe(1);
    expect(decodeURIComponent(writeCalls[0].headers.path)).toBe('D:\\tmp\\e2e-golden.png');
    const bytes: number[] = writeCalls[0].args;
    expect(bytes.slice(0, 4)).toEqual([137, 80, 78, 71]);
  });

  it('G2: 编辑数据闭环 上传 → 生成 → 编辑刷新 → 重新生成结果正确', async () => {
    // 1) 上传 + 生成
    await uploadFixture('sample-valid.csv');
    await clickTestId('tab-visualize');
    await selectOption('x-axis-select', '月份');
    await selectOption('y-axis-select-0', '销售额');
    await clickTestId('generate-chart');
    await expectToast('图表生成成功');

    // 2) 编辑数据并刷新
    await clickTestId('tab-upload');
    await clickTestId('tab-edit');
    await setTextareaValue(
      'edit-textarea',
      '月份,销售额,利润,成本\n三月,2400,760,1640\n四月,1950,610,1340'
    );
    await clickTestId('refresh-edit');
    await expectToast('数据已刷新');

    // 3) 旧图表被销毁
    let snap = await getStoreSnapshot();
    expect(snap.hasChart).toBe(false);
    expect(snap.rowCount).toBe(3);

    // 4) 重新生成，结果基于新数据
    await clickTestId('tab-preview');
    expect(await previewRow(0)).toEqual(['三月', '2400', '760', '1640']);

    await clickTestId('tab-visualize');
    await selectOption('x-axis-select', '月份');
    await selectOption('y-axis-select-0', '销售额');
    await clickTestId('generate-chart');
    await expectToast('图表生成成功');

    snap = await getStoreSnapshot();
    expect(snap.hasChart).toBe(true);
    expect(await chartCanvasCount()).toBe(1);
  });
});
