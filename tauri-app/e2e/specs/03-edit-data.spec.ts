/**
 * C 组：编辑数据 tab（新增功能重点回归）
 * 覆盖 P0：C1、C3、C4、C5、C7、C9、C10
 */
import {
  openApp,
  uploadFixture,
  clickTestId,
  getTextareaValue,
  setTextareaValue,
  previewHeaders,
  previewRow,
  getStoreSnapshot,
  selectOption,
  expectToast,
} from '../helpers/e2e';

describe('C. 编辑数据 tab', () => {
  beforeEach(async () => {
    await openApp();
    await uploadFixture('sample-valid.csv');
    await $('[data-testid="file-card"]').waitForExist({ timeout: 15_000 });
  });

  it('C1: 切到「编辑数据」tab，textarea 可见且预填当前数据文本', async () => {
    await clickTestId('tab-edit');
    await expect(await $('[data-testid="edit-textarea"]')).toBeDisplayed();

    const text = await getTextareaValue('edit-textarea');
    expect(text).toContain('月份');
    expect(text).toContain('销售额');
    expect(text).toContain('一月,1200,300,900');
  });

  it('C3: 修改单元格后点「刷新」→ 提示「数据已刷新」', async () => {
    await clickTestId('tab-edit');
    await setTextareaValue(
      'edit-textarea',
      '月份,销售额,利润,成本\n一月,9999,300,900\n二月,1800,520,1280'
    );
    await clickTestId('refresh-edit');
    await expectToast('数据已刷新');
  });

  it('C4: 刷新后预览表格同步反映修改', async () => {
    await clickTestId('tab-edit');
    await setTextareaValue(
      'edit-textarea',
      '月份,销售额,利润,成本\n一月,9999,300,900\n二月,1800,520,1280'
    );
    await clickTestId('refresh-edit');
    await expectToast('数据已刷新');

    await clickTestId('tab-preview');
    expect(await previewHeaders()).toEqual(['月份', '销售额', '利润', '成本']);
    expect(await previewRow(0)).toEqual(['一月', '9999', '300', '900']);
    expect(await previewRow(1)).toEqual(['二月', '1800', '520', '1280']);
  });

  it('C5: 粘贴 TSV 文本 → 刷新后按制表符正确分列', async () => {
    await clickTestId('tab-edit');
    await setTextareaValue(
      'edit-textarea',
      '季度\t营收\t支出\nQ1\t3200\t2100\nQ2\t4100\t2600'
    );
    await clickTestId('refresh-edit');
    await expectToast('数据已刷新');

    await clickTestId('tab-preview');
    expect(await previewHeaders()).toEqual(['季度', '营收', '支出']);
    expect(await previewRow(0)).toEqual(['Q1', '3200', '2100']);
  });

  it('C7: 清空文本点刷新 → 报错且不破坏原有数据', async () => {
    await clickTestId('tab-edit');
    await setTextareaValue('edit-textarea', '   ');
    await clickTestId('refresh-edit');
    await expectToast('文件中没有足够的数据');

    const snap = await getStoreSnapshot();
    expect(snap.rowCount).toBe(13); // 原数据未被破坏
  });

  it('C9: 刷新后 X/Y 轴选择被重置为 null', async () => {
    // 先在可视化设置里选好 X/Y
    await clickTestId('tab-visualize');
    await selectOption('x-axis-select', '月份');
    await selectOption('y-axis-select-0', '销售额');
    let snap = await getStoreSnapshot();
    expect(snap.xAxisIndex).toBe(0);
    expect(snap.yAxisRows[0].col).toBe(1);

    // 回上传 tab → 编辑数据 → 刷新
    await clickTestId('tab-upload');
    await clickTestId('tab-edit');
    await clickTestId('refresh-edit');
    await expectToast('数据已刷新');

    snap = await getStoreSnapshot();
    expect(snap.xAxisIndex).toBeNull();
    expect(snap.yAxisRows[0].col).toBeNull();
  });

  it('C10: 刷新后已有图表被销毁，需重新生成', async () => {
    // 先生成一张图
    await clickTestId('tab-visualize');
    await selectOption('x-axis-select', '月份');
    await selectOption('y-axis-select-0', '销售额');
    await clickTestId('generate-chart');
    await expectToast('图表生成成功');
    expect((await getStoreSnapshot()).hasChart).toBe(true);

    // 编辑数据并刷新
    await clickTestId('tab-upload');
    await clickTestId('tab-edit');
    await clickTestId('refresh-edit');
    await expectToast('数据已刷新');

    const snap = await getStoreSnapshot();
    expect(snap.hasChart).toBe(false);
    expect(snap.multiChartCount).toBe(0);
    await expect(await $('[data-testid="chart-empty"]')).toBeDisplayed();
  });
});
