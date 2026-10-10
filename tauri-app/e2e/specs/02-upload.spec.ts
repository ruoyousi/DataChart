/**
 * B 组：数据上传与解析
 * 覆盖 P0：B1、B2、B3、B5、B7、B12
 */
import {
  openApp,
  uploadFixture,
  clickTestId,
  textOf,
  previewHeaders,
  previewRow,
  getStoreSnapshot,
  isSelectDisabled,
  expectToast,
} from '../helpers/e2e';

describe('B. 数据上传与解析', () => {
  beforeEach(async () => {
    await openApp();
  });

  it('B1: 上传合法 CSV，文件卡片显示文件名与格式化大小', async () => {
    await uploadFixture('sample-valid.csv');

    await expect(await $('[data-testid="file-card"]')).toBeDisplayed();
    expect(await textOf('file-name')).toBe('sample-valid.csv');
    // formatFileSize 输出形如 "297 Bytes"
    expect(await textOf('file-size')).toMatch(/^\d+(\.\d+)?\s(Bytes|KB|MB|GB|TB)$/);
  });

  it('B2: 上传后预览表格渲染表头与数据行（含「更多行」提示）', async () => {
    await uploadFixture('sample-valid.csv');
    await $('[data-testid="preview-table"]').waitForExist({ timeout: 15_000 });

    expect(await previewHeaders()).toEqual(['月份', '销售额', '利润', '成本']);
    expect(await previewRow(0)).toEqual(['一月', '1200', '300', '900']);
    // 13 行数据 → 预览 10 行 → 「和 3 更多行」
    expect(await textOf('more-rows')).toBe('和 3 更多行');
  });

  it('B3: 上传 xlsx，正确解析首个工作表', async () => {
    await uploadFixture('sample.xlsx');
    await $('[data-testid="preview-table"]').waitForExist({ timeout: 15_000 });

    expect(await previewHeaders()).toEqual(['月份', '销售额', '利润', '成本']);
    expect(await previewRow(0)).toEqual(['一月', '1200', '300', '900']);

    const snap = await getStoreSnapshot();
    expect(snap.hasTable).toBe(true);
    expect(snap.rowCount).toBe(13);
  });

  it('B5: 制表符分隔的内容按 TSV 正确分列（detectDelimiter 优先制表符）', async () => {
    // 注意：应用 accept 与 handleFile 只接受 .xlsx/.xls/.csv，**上传 .tsv 会被直接拒绝**；
    // TSV 分列能力实际存在于「内容含制表符」的解析路径（文件或编辑数据粘贴）。
    // 这里用 .csv 扩展名 + 制表符内容验证 detectDelimiter；纯 .tsv 的粘贴路径见 C5。
    await uploadFixture('sample-tab.csv');
    await $('[data-testid="preview-table"]').waitForExist({ timeout: 15_000 });

    expect(await previewHeaders()).toEqual(['季度', '营收', '支出']);
    expect(await previewRow(0)).toEqual(['Q1', '3200', '2100']);
  });

  it('B7: 仅含表头的单行文件提示「数据不足」且不载入', async () => {
    await uploadFixture('sample-single-row.csv');
    await expectToast('文件中没有足够的数据');

    const snap = await getStoreSnapshot();
    expect(snap.hasTable).toBe(false);
    await expect(await $('[data-testid="file-card"]')).not.toBeExisting();
    await expect(await $('[data-testid="chart-empty"]')).toBeDisplayed();
  });

  it('B12: 移除文件后卡片消失、预览回空态、列选择禁用、editText 清空', async () => {
    await uploadFixture('sample-valid.csv');
    await $('[data-testid="file-card"]').waitForExist({ timeout: 15_000 });

    await clickTestId('remove-file');

    await expect(await $('[data-testid="file-card"]')).not.toBeExisting();
    await expect(await $('[data-testid="chart-empty"]')).toBeDisplayed();
    expect(await isSelectDisabled('x-axis-select')).toBe(true);

    const snap = await getStoreSnapshot();
    expect(snap.hasTable).toBe(false);
    expect(snap.editText).toBe('');
  });
});
