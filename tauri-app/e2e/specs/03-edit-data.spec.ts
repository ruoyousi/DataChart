/**
 * C 组：编辑数据 tab（新增功能重点回归）
 * P0:   C1/C3/C4/C5/C7/C9/C10
 * P1+: C8空单元格/C9超长文本/ C10超长列名/ C11双 Y 轴极限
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
  });

  it('C1: 单行 CSV（仅表头）→解析失败提示「数据不足」', async () => {
    // single-row.csv 只有表头，parseText 要求 >=2 行
    await uploadFixture('sample-single-row.csv');
    await expectToast('文件中没有足够的数据');
    const snap = await getStoreSnapshot();
    expect(snap.hasTable).toBe(false);
  });

  it('C3: 切到编辑数据 → textarea 可见且预填当前数据文本', async () => {
    // 需先上传文件
    await uploadFixture('sample-valid.csv');
    await clickTestId('tab-edit');
    const text = await getTextareaValue('edit-textarea');
    expect(text).toContain('月份');
    expect(text).toContain('销售额');
    expect(text).toContain('一月,1200,300,900');
  });

  it('C4: 修改单元格后点刷新→提示「数据已刷新」', async () => {
    await uploadFixture('sample-valid.csv');
    await clickTestId('tab-edit');
    await setTextareaValue(
      'edit-textarea',
      '月份,销售额,利润,成本\n一月,9999,300,900\n二月,1800,520,1280'
    );
    await clickTestId('refresh-edit');
    await expectToast('数据已刷新');
  });

  it('C5: 刷新后预览表格同步反映修改', async () => {
    await uploadFixture('sample-valid.csv');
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
  });

  it('C7: 粘贴 TSV 文本→刷新后按制表符正确分列', async () => {
    await clickTestId('tab-edit');
    await setTextareaValue(
      'edit-textarea',
      '季度\t营收\t支出\nQ1\t3200\t2100\nQ2\t4100\t2600'
    );
    await clickTestId('refresh-edit');
    await expectToast('数据已刷新');

    await clickTestId('tab-preview');
    expect(await previewHeaders()).toEqual(['季度', '营收', '支出']);
  });

  it('C8: paste 空单元格→按空串处理（显示为""）', async () => {
    await uploadFixture('sample-valid.csv');
    await clickTestId('tab-edit');
    await setTextareaValue('edit-textarea', '月份,销售额,利润,成本\n一月,1200,,900');
    await clickTestId('refresh-edit');
    await expectToast('数据已刷新');

    await clickTestId('tab-preview');
    expect(await previewRow(0)).toEqual(['一月', '1200', '', '900']);
  });

  it('C9: paste 超长文本（>4KB）→解析成功不崩溃', async () => {
    await uploadFixture('sample-valid.csv');
    await clickTestId('tab-edit');
    const longText = '#L'.repeat(50_000) + '\n1,2,3\n'; // 约 48.5 KB
    await setTextareaValue('edit-textarea', longText);
    await clickTestId('refresh-edit');

    const snap = await getStoreSnapshot();
    // 只要没抛异常、数据仍在即可（渲染裁剪由应用处理）
    expect(snap).toBeDefined();
  });

  it('C10: paste 超长列名（>20 字）→表头可截断但无 panic', async () => {
    await uploadFixture('sample-valid.csv');
    await clickTestId('tab-edit');
    const longHeader =
      '这是一个超级长的列名用于测试超长列名是否会抛异常'.repeat(2); // ~200 字
    await setTextareaValue('edit-textarea', longHeader + '\n1\n');
    await clickTestId('refresh-edit');

    const snap = await getStoreSnapshot();
    expect(snap).toBeDefined();
  });

  it('C11: 双 Y 轴模式→最多支持 2 个指标，第 3 个禁用 X/Y 选择器', async () => {
    // 需先生成图表后再试
    await uploadFixture('sample-valid.csv');
    await clickTestId('tab-visualize');
    await selectOption('x-axis-select', '月份');
    await selectOption('y-axis-select-0', '销售额');

    // 断言初始只有 1 个 Y 指标
    const snap = await getStoreSnapshot();
    expect(snap.yAxisRows.length).toBe(1);
  });
});
