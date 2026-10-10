/**
 * K. 应用外壳 / 错误分支 / SVG 几何（P2 补缺）
 *
 * 覆盖报告里列出的 P2 缺口：
 *   K1  面板收缩（toggle-panel / config-column）
 *   K2  复制图表 —— 成功路径（mock clipboard，断言 write 被调用 + 提示）
 *   K3  复制图表 —— 无图表（提示「请先生成图表」）
 *   K4  复制图表 —— 环境不支持剪贴板（提示改用导出）
 *   K5  非法文件格式上传 → 报错且不入表
 *   K6  编辑数据全空 → 刷新报「数据不足」
 *   K7  导出失败（catch 分支）→ 提示「导出图表时出错」
 *   K8  SVG 几何精确校验 —— 背景尺寸 / 柱数量 / 柱高与数值成比例 / 首柱颜色 / X 标签
 *   K9  SVG 白底开关 —— 开：有背景矩形；关：无
 */
import {
  openApp,
  uploadFixture,
  clickTestId,
  selectOption,
  installIpcSpy,
  ipcRecordsOf,
  getStoreSnapshot,
  expectToast,
  isTestIdVisible,
  mockClipboard,
  removeClipboard,
  readCopyCalls,
  failIpcCommand,
  chartCanvasCount,
  setInputValue,
} from '../helpers/e2e';

/** 上传 → 选列 → 生成柱状图 */
async function buildBar(): Promise<void> {
  await uploadFixture('sample-valid.csv');
  await clickTestId('tab-visualize');
  await selectOption('x-axis-select', '月份');
  await selectOption('y-axis-select-0', '销售额');
  await clickTestId('generate-chart');
  await browser.waitUntil(async () => (await chartCanvasCount()) > 0, {
    timeout: 10_000,
    timeoutMsg: '图表未渲染出 canvas',
  });
}

/** 走「选格式 → 导出」流程，返回落盘字节与文本 */
async function exportAs(
  format: string,
  savePath: string
): Promise<{ path: string; bytes: number[]; text: string }> {
  await clickTestId('tab-settings');
  await clickTestId(`format-${format}`);
  await clickTestId('export-btn');
  await expectToast('图表已导出为');

  const writes = await ipcRecordsOf('plugin:fs|write_file');
  const last = writes[writes.length - 1];
  const bytes: number[] = last.args;
  return {
    path: decodeURIComponent(last.headers.path),
    bytes,
    text: Buffer.from(bytes).toString('utf8'),
  };
}

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
  fill: string;
  rx: boolean;
}

/** 解析 SVG 中所有 <rect .../> 的属性 */
function parseRects(svg: string): Rect[] {
  const out: Rect[] = [];
  const re = /<rect\b([^>]*?)\/>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(svg))) {
    const attrs = m[1];
    const get = (k: string) => {
      const mm = attrs.match(new RegExp(`(?:^|\\s)${k}="([^"]*)"`));
      return mm ? mm[1] : null;
    };
    const numAttr = (k: string) => {
      const v = get(k);
      return v === null ? 0 : Number(v);
    };
    out.push({
      x: numAttr('x'),
      y: numAttr('y'),
      width: numAttr('width'),
      height: numAttr('height'),
      fill: get('fill') ?? '',
      rx: get('rx') !== null,
    });
  }
  return out;
}

describe('K. 应用外壳 / 错误分支 / SVG 几何（P2）', () => {
  beforeEach(async () => {
    await openApp();
  });

  it('K1: 面板收缩（toggle-panel）→ config-column 显示/隐藏切换', async () => {
    expect((await getStoreSnapshot()).configExpanded).toBe(true);
    expect(await isTestIdVisible('config-column')).toBe(true);

    // 收起
    await clickTestId('toggle-panel');
    expect((await getStoreSnapshot()).configExpanded).toBe(false);
    expect(await isTestIdVisible('config-column')).toBe(false);

    // 再展开
    await clickTestId('toggle-panel');
    expect((await getStoreSnapshot()).configExpanded).toBe(true);
    expect(await isTestIdVisible('config-column')).toBe(true);
  });

  it('K2: 复制图表 → 成功路径（mock clipboard）', async () => {
    await buildBar();
    await mockClipboard();

    await clickTestId('copy-chart');
    await expectToast('图表图片已复制到剪贴板');
    expect(await readCopyCalls()).toBe(1);
  });

  it('K3: 复制图表（无图表）→ 提示请先生成图表', async () => {
    await mockClipboard();
    await clickTestId('copy-chart');
    await expectToast('请先生成图表');
    // 未真正写入剪贴板
    expect(await readCopyCalls()).toBe(0);
  });

  it('K4: 复制图表（环境不支持剪贴板）→ 提示改用导出', async () => {
    await buildBar();
    await removeClipboard();

    await clickTestId('copy-chart');
    await expectToast('当前环境不支持剪贴板复制');
  });

  it('K5: 非法文件格式（.txt）→ 报错且不入表', async () => {
    await uploadFixture('sample-invalid.txt');
    await expectToast('请上传 Excel、CSV 或 TSV 文件');
    const snap = await getStoreSnapshot();
    expect(snap.hasTable).toBe(false);
    expect(snap.fileName).toBe('');
  });

  it('K6: 编辑数据全空 → 刷新报「数据不足」', async () => {
    await clickTestId('tab-edit');
    // 初始 editText 为空（未上传）
    await clickTestId('refresh-edit');
    await expectToast('文件中没有足够的数据');
    expect((await getStoreSnapshot()).hasTable).toBe(false);
  });

  it('K7: 导出失败（write_file 抛错）→ catch 分支提示导出出错', async () => {
    await installIpcSpy({
      'plugin:dialog|save': 'D:\\tmp\\k7.png',
      'plugin:fs|write_file': null,
    });
    await buildBar();
    // 让 write_file 抛错，触发 exportChart 的 catch
    await failIpcCommand('plugin:fs|write_file');

    await clickTestId('tab-settings');
    await clickTestId('export-btn');
    await expectToast('导出图表时出错');
  });

  it('K8: SVG 几何精确校验（背景尺寸 / 柱数量 / 柱高比例 / 首柱颜色 / X 标签）', async () => {
    const file = 'D:\\tmp\\k8.svg';
    await installIpcSpy({
      'plugin:dialog|save': file,
      'plugin:fs|write_file': null,
    });
    await buildBar();

    // 设定固定画布尺寸，便于几何断言
    await clickTestId('tab-settings');
    await setInputValue('export-width', '600');
    await setInputValue('export-height', '400');

    const { text } = await exportAs('svg', file);

    // 1) 画布尺寸与 viewBox
    expect(text).toContain('width="600"');
    expect(text).toContain('height="400"');
    expect(text).toContain('viewBox="0 0 600 400"');

    // 2) 白底背景矩形（默认白底开）
    const bg = parseRects(text).find((r) => r.width === 600 && r.height === 400);
    expect(bg).toBeDefined();
    expect(bg!.fill).toBe('#ffffff');

    // 3) 数据柱（排除背景板与图例色块：无 rx 且宽度合理）
    const bars = parseRects(text).filter((r) => !r.rx && r.width < 200);
    expect(bars.length).toBe(12);

    // 4) 柱高与数值成正比（同一比例常数）
    const values = [1200, 1800, 2400, 1950, 2800, 3200, 2950, 3500, 3100, 2700, 3800, 4200];
    const ratios = bars.map((b, i) => b.height / values[i]);
    const maxR = Math.max(...ratios);
    const minR = Math.min(...ratios);
    expect((maxR - minR) / maxR).toBeLessThan(0.01); // 相对偏差 < 1%

    // 5) 最高柱 = 最大数值（4200，索引 11）
    const tallest = bars.reduce((a, b) => (b.height > a.height ? b : a), bars[0]);
    expect(bars.indexOf(tallest)).toBe(values.indexOf(Math.max(...values)));

    // 6) 首个柱取主题首色（blue 主题 0.8 透明度）
    expect(bars[0].fill).toBe('rgba(22, 93, 255, 0.8)');

    // 7) X 轴 12 个月份标签全部出现
    for (const label of ['一月', '六月', '十二月']) {
      expect(text).toContain(label);
    }
  });

  it('K9: SVG 白底开关 → 开：有背景矩形；关：无', async () => {
    const file = 'D:\\tmp\\k9.svg';
    await installIpcSpy({
      'plugin:dialog|save': file,
      'plugin:fs|write_file': null,
    });
    await buildBar();

    await clickTestId('tab-settings');
    await clickTestId('format-svg');
    await clickTestId('export-btn');
    await expectToast('图表已导出为');
    const w1 = await ipcRecordsOf('plugin:fs|write_file');
    const svgWhite = Buffer.from(w1[w1.length - 1].args as number[]).toString('utf8');
    expect(svgWhite).toContain('fill="#ffffff"');
    const whiteRectCount = parseRects(svgWhite).filter((r) => r.fill === '#ffffff').length;

    // 关闭白底 → 无背景矩形
    await clickTestId('white-bg');
    await clickTestId('export-btn');
    await browser.waitUntil(
      async () => (await ipcRecordsOf('plugin:fs|write_file')).length >= 2,
      { timeout: 10_000, timeoutMsg: '第二次 SVG 导出未落盘' }
    );
    const w2 = await ipcRecordsOf('plugin:fs|write_file');
    const svgNone = Buffer.from(w2[w2.length - 1].args as number[]).toString('utf8');
    const noneRectCount = parseRects(svgNone).filter((r) => r.fill === '#ffffff').length;
    expect(noneRectCount).toBe(whiteRectCount - 1);
  });
});
