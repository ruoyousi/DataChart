/**
 * J. 配置项 P1 补缺
 *
 * 覆盖此前报告里列出的 P1 缺口（与导出无关的配置面）：
 *   J1  语言切换 zh ↔ en —— UI 文案 + localStorage 持久化 + 默认导出文件名同步
 *   J2  自定义导出文件名不随语言切换
 *   J3  主题色（6 预设 + 自定义色）
 *   J4  网格 / 图例显示开关 —— store 与图表 option 双向同步
 *   J5  图表标题 —— 注入图表 option.title
 *   J6  混合图（柱 + 折线）—— 系列级类型各自生效
 *   J7  指标增删与单 Y 上限（最多 5）
 *   J8  双 Y 启用路径 —— 上限降为 2 且超出自动裁剪
 */
import {
  openApp,
  uploadFixture,
  clickTestId,
  selectOption,
  getStoreSnapshot,
  setInputValue,
  expectToast,
  textOf,
  isTestIdDisabled,
  currentLocale,
  savedLocale,
  chartDatasetTypes,
  chartOptionProbe,
  chartCanvasCount,
} from '../helpers/e2e';

/** 归一化语言为中文（避免上一条用例切到英文后污染后续文案断言） */
async function ensureZh(): Promise<void> {
  if ((await currentLocale()) !== 'zh') {
    await clickTestId('lang-zh');
    await browser.waitUntil(async () => (await currentLocale()) === 'zh', {
      timeout: 5000,
      timeoutMsg: '语言未能归一到中文',
    });
  }
}

/** 上传并进入可视化设置，选好 X 轴 */
async function prepareChart(): Promise<void> {
  await uploadFixture('sample-valid.csv');
  await clickTestId('tab-visualize');
  await selectOption('x-axis-select', '月份');
}

/** 等待图表 canvas 渲染完成（柱/折/雷达/饼/环的成功文案不同，统一以 canvas 为准） */
async function waitCanvas(): Promise<void> {
  await browser.waitUntil(async () => (await chartCanvasCount()) > 0, {
    timeout: 10_000,
    timeoutMsg: '图表未渲染出 canvas',
  });
}

describe('J. 配置项补缺（P1）', () => {
  beforeEach(async () => {
    await openApp();
    await ensureZh();
  });

  it('J1: 语言切换 zh ↔ en（UI 文案 + 持久化 + 默认导出文件名同步）', async () => {
    // --- 初始中文 ---
    expect(await textOf('app-title')).toContain('数据可视化工具');
    expect((await getStoreSnapshot()).exportFilename).toBe('数据图表');

    // --- 切英文 ---
    await clickTestId('lang-en');
    await browser.waitUntil(async () => (await currentLocale()) === 'en', {
      timeout: 5000,
      timeoutMsg: '未切到英文',
    });
    expect(await textOf('app-title')).toContain('Data Visualization Tool');
    expect(await textOf('tab-upload')).toContain('Upload Data');
    expect(await savedLocale()).toBe('en'); // localStorage 持久化
    expect((await getStoreSnapshot()).exportFilename).toBe('Data Chart');

    // --- 切回中文 ---
    await clickTestId('lang-zh');
    await browser.waitUntil(async () => (await currentLocale()) === 'zh', {
      timeout: 5000,
      timeoutMsg: '未切回中文',
    });
    expect(await textOf('app-title')).toContain('数据可视化工具');
    expect(await savedLocale()).toBe('zh');
    expect((await getStoreSnapshot()).exportFilename).toBe('数据图表');
  });

  it('J2: 自定义导出文件名不随语言切换（仅默认值同步）', async () => {
    await clickTestId('tab-settings');
    await setInputValue('export-filename', 'MyReport');
    expect((await getStoreSnapshot()).exportFilename).toBe('MyReport');

    await clickTestId('lang-en');
    await browser.waitUntil(async () => (await currentLocale()) === 'en', { timeout: 5000 });
    // 用户自定义过 → 不覆盖
    expect((await getStoreSnapshot()).exportFilename).toBe('MyReport');
  });

  it('J3: 主题色切换（6 预设 + 自定义色）', async () => {
    await prepareChart();

    const cases: [string, string][] = [
      ['theme-purple', 'purple'],
      ['theme-red', 'red'],
      ['theme-yellow', 'yellow'],
      ['theme-gray', 'gray'],
      ['theme-green', 'green'],
      ['theme-blue', 'blue'],
    ];
    for (const [tid, key] of cases) {
      await clickTestId(tid);
      expect((await getStoreSnapshot()).theme).toBe(key);
    }

    // 自定义颜色（设置 input[type=color] 会触发 theme='custom'）
    await setInputValue('custom-color', '#ff5722');
    const snap = await getStoreSnapshot();
    expect(snap.theme).toBe('custom');
    expect(String(snap.customColor).toLowerCase()).toBe('#ff5722');
  });

  it('J4: 网格 / 图例开关 → store 与图表 option 同步', async () => {
    await prepareChart();
    await selectOption('y-axis-select-0', '销售额');

    // 默认均开启
    let snap = await getStoreSnapshot();
    expect(snap.showLegend).toBe(true);
    expect(snap.showGrid).toBe(true);

    // 关闭
    await clickTestId('show-legend');
    await clickTestId('show-grid');
    snap = await getStoreSnapshot();
    expect(snap.showLegend).toBe(false);
    expect(snap.showGrid).toBe(false);

    await clickTestId('generate-chart');
    await waitCanvas();
    let opt = await chartOptionProbe();
    expect(opt.legendDisplay).toBe(false);
    expect(opt.xGridDisplay).toBe(false);

    // 再开回来（验证双向）
    await clickTestId('show-legend');
    await clickTestId('show-grid');
    snap = await getStoreSnapshot();
    expect(snap.showLegend).toBe(true);
    expect(snap.showGrid).toBe(true);
  });

  it('J5: 图表标题 → 注入图表 option.title', async () => {
    await prepareChart();
    await selectOption('y-axis-select-0', '销售额');
    await setInputValue('chart-title', '我的销售报表');
    expect((await getStoreSnapshot()).chartTitle).toBe('我的销售报表');

    await clickTestId('generate-chart');
    await waitCanvas();
    const opt = await chartOptionProbe();
    expect(opt.titleText).toBe('我的销售报表');
  });

  it('J6: 混合图（柱 + 折线）系列类型各自生效', async () => {
    await prepareChart();
    await selectOption('y-axis-select-0', '销售额');
    await clickTestId('add-metric');
    await selectOption('y-axis-select-1', '利润');
    await selectOption('y-type-select-1', '折线图');

    const snap = await getStoreSnapshot();
    expect(snap.yAxisRows.length).toBe(2);
    expect(snap.yAxisRows[0].type).toBe('bar'); // 默认柱
    expect(snap.yAxisRows[1].type).toBe('line'); // 手动改折线

    await clickTestId('generate-chart');
    await waitCanvas();
    // 同一张图内两个系列类型不同 → 真混合图
    expect(await chartDatasetTypes()).toEqual(['bar', 'line']);
  });

  it('J7: 指标增删与单 Y 上限（最多 5）', async () => {
    await prepareChart();

    // 默认 1 行 → 连点 4 次到 5 行（单 Y 上限）
    for (let i = 0; i < 4; i++) await clickTestId('add-metric');
    expect((await getStoreSnapshot()).yAxisRows.length).toBe(5);
    // 达上限后按钮禁用
    expect(await isTestIdDisabled('add-metric')).toBe(true);

    // 删掉第 2 行 → 4 行，按钮恢复可用
    await clickTestId('remove-metric-1');
    expect((await getStoreSnapshot()).yAxisRows.length).toBe(4);
    expect(await isTestIdDisabled('add-metric')).toBe(false);
  });

  it('J8: 双 Y 启用路径 → 上限降为 2 且超出自动裁剪', async () => {
    await prepareChart();

    // 先加到 3 行（单 Y 上限 5 内）
    await clickTestId('add-metric');
    await clickTestId('add-metric');
    expect((await getStoreSnapshot()).yAxisRows.length).toBe(3);

    // 启用双 Y → 自动裁剪到 2 并提示
    await clickTestId('dual-y-axis');
    await expectToast('最多支持2个指标');
    let snap = await getStoreSnapshot();
    expect(snap.dualYAxis).toBe(true);
    expect(snap.yAxisRows.length).toBe(2);

    // 双 Y 下配好两个指标 → 生成 → 图表应有两个 Y 轴
    await selectOption('y-axis-select-0', '销售额');
    await selectOption('y-axis-select-1', '利润');
    await clickTestId('generate-chart');
    await waitCanvas();
    expect((await chartOptionProbe()).yScaleCount).toBe(2);

    // 双 Y 上限 = 2 → add 按钮禁用
    expect(await isTestIdDisabled('add-metric')).toBe(true);

    // 关闭双 Y → 上限恢复 5，按钮可用
    await clickTestId('dual-y-axis');
    snap = await getStoreSnapshot();
    expect(snap.dualYAxis).toBe(false);
    expect(await isTestIdDisabled('add-metric')).toBe(false);
  });
});
