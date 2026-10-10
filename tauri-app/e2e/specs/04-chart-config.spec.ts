/**
 * D 组：图表配置
 * 覆盖 P0：D1、D3、D4、D6、D7
 */
import {
  openApp,
  uploadFixture,
  clickTestId,
  getStoreSnapshot,
  selectOption,
  isSelectDisabled,
  chartCanvasCount,
  expectToast,
} from '../helpers/e2e';

describe('D. 图表配置', () => {
  beforeEach(async () => {
    await openApp();
  });

  it('D1: 未上传数据时 X/Y 轴选择为 disabled', async () => {
    await clickTestId('tab-visualize');
    expect(await isSelectDisabled('x-axis-select')).toBe(true);
    expect(await isSelectDisabled('y-axis-select-0')).toBe(true);
  });

  it('D3: 未选 X 轴点生成 → 报错「请选择 X 轴数据列」', async () => {
    await uploadFixture('sample-valid.csv');
    await clickTestId('tab-visualize');
    await clickTestId('generate-chart');
    await expectToast('请选择 X 轴数据列');
  });

  it('D4: 未选 Y 轴点生成 → 报错「请至少选择一个 Y 轴数据列」', async () => {
    await uploadFixture('sample-valid.csv');
    await clickTestId('tab-visualize');
    await selectOption('x-axis-select', '月份');
    await clickTestId('generate-chart');
    await expectToast('请至少选择一个 Y 轴数据列');
  });

  it('D6: 选 X+Y 点生成 → canvas 出现、空状态消失', async () => {
    await uploadFixture('sample-valid.csv');
    await clickTestId('tab-visualize');
    await selectOption('x-axis-select', '月份');
    await selectOption('y-axis-select-0', '销售额');
    await clickTestId('generate-chart');
    await expectToast('图表生成成功');

    expect(await chartCanvasCount()).toBe(1);
    await expect(await $('[data-testid="chart-empty"]')).not.toBeExisting();

    const snap = await getStoreSnapshot();
    expect(snap.hasChart).toBe(true);
    expect(snap.chartTypeActual).toBe('bar');
  });

  it('D7: 5 种图表类型逐一能生成', async () => {
    await uploadFixture('sample-valid.csv');
    await clickTestId('tab-visualize');
    await selectOption('x-axis-select', '月份');
    await selectOption('y-axis-select-0', '销售额');

    for (const type of ['bar', 'line', 'pie', 'doughnut', 'radar']) {
      await clickTestId(`chart-type-${type}`);
      await clickTestId('generate-chart');
      await browser.waitUntil(async () => (await chartCanvasCount()) > 0, {
        timeout: 8000,
        timeoutMsg: `图表类型 ${type} 未渲染出 canvas`,
      });

      const snap = await getStoreSnapshot();
      expect(snap.chartType).toBe(type);
      if (type === 'pie' || type === 'doughnut') {
        // 饼/环每个指标一张，实例存在 multiCharts 里
        expect(snap.multiChartCount).toBe(1);
      } else {
        expect(snap.hasChart).toBe(true);
        expect(snap.chartTypeActual).toBe(type);
      }
    }
  });
});
