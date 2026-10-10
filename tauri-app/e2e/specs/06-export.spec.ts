/**
 * F. 导出（端到端可用性）
 * P0:   F1 无图表点导出不报错 / F4 上传→生成→导出流程可用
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

describe('F. 导出（端到端可用性）', () => {
  beforeEach(async () => {
    await openApp();
  });

  it('F1: 无图表点导出→不抛异常', async () => {
    // 无数据时点设置 tab + 导出按钮：应给出「请先生成图表」提示而非崩溃
    await clickTestId('tab-settings');
    await clickTestId('export-btn');
    await expectToast('请先生成图表');
  });

  it('F4: 上传→生成→导出流程可用', async () => {
    await installIpcSpy({
      'plugin:dialog|save': 'D:\\tmp\\e2e-f4.png',
      'plugin:fs|write_file': null,
    });

    // 上传 → 选列 → 生成
    await uploadFixture('sample-valid.csv');
    await clickTestId('tab-visualize');
    await selectOption('x-axis-select', '月份');
    await selectOption('y-axis-select-0', '销售额');
    await clickTestId('generate-chart');
    await expectToast('图表生成成功');

    // 导出（默认 png）
    await clickTestId('tab-settings');
    await clickTestId('export-btn');
    await expectToast('图表已导出为');

    const writeCalls = await ipcRecordsOf('plugin:fs|write_file');
    expect(writeCalls.length).toBe(1);
  });
});
