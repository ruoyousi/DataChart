/**
 * E2E 通用 helpers（L1 Browser Mode）
 *
 * 关键约定（踩坑总结，务必遵守）：
 * 1. 断言表格/任意文本一律用 browser.execute() 读 textContent ——
 *    WebDriver 的 getText()/getElementText 对被横向裁剪或滚出视口的元素返回空串。
 * 2. 每条用例开始前导航到首页，保证 store 干净（Browser Mode 下刷新即重置 Vue 应用）。
 * 3. 拦截原生 IPC 用 installIpcSpy()：直接接管 window.__TAURI_INTERNALS__.invoke，
 *    不依赖服务内部实现，且能精确断言入参与字节。
 */
import path from 'node:path';

export const DEV_SERVER_URL = 'http://localhost:1420/';

/** 导航到首页并等待应用挂载 */
export async function openApp(): Promise<void> {
  await browser.url(DEV_SERVER_URL);
  await browser.waitUntil(
    async () => browser.execute(() => !!document.querySelector('.app-root')),
    { timeout: 30_000, timeoutMsg: '应用未在 30s 内挂载（dev server 是否就绪？）' }
  );
}

/** fixture 绝对路径 */
export function fixture(name: string): string {
  return path.resolve(process.cwd(), 'e2e/fixtures', name);
}

/**
 * 上传 fixture 文件。
 * el-upload 渲染的 file input 是 display:none，WDIO 的 setValue 会做可见性校验，
 * 因此先临时改运行时内联样式把它暴露出来（不动业务代码）。
 */
export async function uploadFixture(name: string): Promise<void> {
  const input = await $('.drop-zone input[type="file"]');
  await input.waitForExist({ timeout: 15_000 });
  await browser.execute((el: HTMLInputElement) => {
    el.style.setProperty('display', 'block', 'important');
    el.style.setProperty('visibility', 'visible', 'important');
    el.style.setProperty('opacity', '1', 'important');
    el.style.setProperty('width', '220px', 'important');
    el.style.setProperty('height', '32px', 'important');
    el.style.setProperty('position', 'fixed', 'important');
    el.style.setProperty('top', '0', 'important');
    el.style.setProperty('left', '0', 'important');
    el.style.setProperty('z-index', '2147483647', 'important');
    el.style.setProperty('pointer-events', 'auto', 'important');
  }, input);
  await input.setValue(fixture(name));
}

/** 点击带 data-testid 的元素 */
export async function clickTestId(testid: string): Promise<void> {
  const el = await $(`[data-testid="${testid}"]`);
  await el.waitForExist({ timeout: 15_000 });
  await el.waitForClickable({ timeout: 15_000 });
  await el.click();
}

/** 文本是否包含（在浏览器侧读 textContent，避开可见性裁剪问题） */
export async function textOf(testid: string): Promise<string> {
  return browser.execute((tid: string) => {
    const el = document.querySelector(`[data-testid="${tid}"]`);
    return el ? (el.textContent ?? '').trim() : '';
  }, testid);
}

/** 等待出现包含指定文案的 ElMessage 提示 */
export async function expectToast(text: string, timeout = 6000): Promise<void> {
  await browser.waitUntil(
    async () => {
      const texts: string[] = await browser.execute(() =>
        Array.from(document.querySelectorAll('.el-message__content')).map((e) =>
          (e.textContent ?? '').trim()
        )
      );
      return texts.some((t) => t.includes(text));
    },
    { timeout, timeoutMsg: `未出现提示文案「${text}」` }
  );
}

/** 读取关键 store 状态快照（依赖 DEV 构建暴露的 window.__DATACHART__） */
export async function getStoreSnapshot(): Promise<any> {
  return browser.execute(() => {
    const hook = (window as any).__DATACHART__;
    const s = hook?.store;
    if (!s) return { hookPresent: false };
    const plain = (v: any) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));
    return {
      hookPresent: true,
      hasTable: !!s.table,
      table: s.table ? plain(s.table) : null,
      rowCount: s.table ? s.table.length : 0,
      fileName: s.fileName,
      editText: s.editText,
      xAxisIndex: s.xAxisIndex,
      yAxisRows: plain(s.yAxisRows),
      chartType: s.chartType,
      theme: s.theme,
      customColor: s.customColor,
      chartTitle: s.chartTitle,
      showLegend: s.showLegend,
      showGrid: s.showGrid,
      dualYAxis: s.dualYAxis,
      locale: hook?.i18n?.global?.locale?.value ?? null,
      exportFormat: s.exportFormat,
      exportFilename: s.exportFilename,
      exportWidth: s.exportWidth,
      exportHeight: s.exportHeight,
      whiteBg: s.whiteBg,
      configExpanded: !!s.configExpanded,
      hasChart: !!s.chart,
      chartTypeActual: s.chart?.config?.type ?? null,
      multiChartCount: s.multiCharts.length,
    };
  });
}

/** 预览表格表头（真实列名，按顺序、去空） */
export async function previewHeaders(): Promise<string[]> {
  return browser.execute(() => {
    const root = document.querySelector('[data-testid="preview-table"]');
    if (!root) return [];
    return Array.from(root.querySelectorAll('.el-table__header-wrapper th .cell'))
      .map((e) => (e.textContent ?? '').trim())
      .filter((t) => t !== '');
  });
}

/** 预览表格第 n 行数据（0-based，第 0 行为首条数据） */
export async function previewRow(n: number): Promise<string[]> {
  return browser.execute((idx: number) => {
    const root = document.querySelector('[data-testid="preview-table"]');
    if (!root) return [];
    const tr = root.querySelectorAll('.el-table__body-wrapper tbody tr')[idx];
    if (!tr) return [];
    return Array.from(tr.querySelectorAll('td .cell')).map((e) =>
      (e.textContent ?? '').trim()
    );
  }, n);
}

/** 图表容器内 canvas 数量 */
export async function chartCanvasCount(): Promise<number> {
  return browser.execute(
    () => document.querySelectorAll('[data-testid="chart-box"] canvas').length
  );
}

/** el-select 是否处于 disabled（Element Plus 会给根节点加 is-disabled） */
export async function isSelectDisabled(testid: string): Promise<boolean> {
  return browser.execute((tid: string) => {
    const root = document.querySelector(`[data-testid="${tid}"]`);
    if (!root) throw new Error(`未找到 select: ${tid}`);
    const input = root.querySelector('input');
    return root.classList.contains('is-disabled') || !!input?.disabled;
  }, testid);
}

/** 元素是否处于禁用态（el-button 的 is-disabled / disabled 属性） */
export async function isTestIdDisabled(testid: string): Promise<boolean> {
  return browser.execute((tid: string) => {
    const root = document.querySelector(`[data-testid="${tid}"]`) as HTMLElement | null;
    if (!root) throw new Error(`未找到元素: ${tid}`);
    return (
      root.classList.contains('is-disabled') ||
      (root as HTMLButtonElement).disabled === true ||
      !!root.querySelector('button[disabled]')
    );
  }, testid);
}

/** 元素是否可见（offsetParent 不为 null 且 display 非 none，兼容 v-show） */
export async function isTestIdVisible(testid: string): Promise<boolean> {
  return browser.execute((tid: string) => {
    const el = document.querySelector(`[data-testid="${tid}"]`) as HTMLElement | null;
    if (!el) return false;
    return el.offsetParent !== null && getComputedStyle(el).display !== 'none';
  }, testid);
}

/**
 * 用假实现替换 navigator.clipboard（浏览器 headless 下真实剪贴板有权限限制）。
 * 返回后可通过 readCopyCalls() 读取 write() 收到的 ClipboardItem 数量。
 */
export async function mockClipboard(): Promise<void> {
  await browser.execute(() => {
    const w = window as any;
    w.__COPY_CALLS__ = 0;
    if (!w.ClipboardItem) {
      w.ClipboardItem = class {
        constructor(_items: any) {}
      };
    }
    const fake = {
      write: async (items: any[]) => {
        w.__COPY_CALLS__ += Array.isArray(items) ? items.length : 1;
      },
    };
    try {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: fake });
    } catch {
      (navigator as any).clipboard = fake;
    }
  });
}

/** 取消 navigator.clipboard（模拟不支持剪贴板的环境） */
export async function removeClipboard(): Promise<void> {
  await browser.execute(() => {
    try {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    } catch {
      (navigator as any).clipboard = undefined;
    }
  });
}

/** 读取剪贴板 mock 记录到的 write 次数 */
export async function readCopyCalls(): Promise<number> {
  return browser.execute(() => (window as any).__COPY_CALLS__ ?? 0);
}

/** 让指定 IPC 命令在调用时抛错（用于验证 catch 分支） */
export async function failIpcCommand(cmd: string): Promise<void> {
  await browser.execute((bad: string) => {
    const w = window as any;
    const inner = w.__TAURI_INTERNALS__;
    const orig = inner.invoke;
    inner.invoke = async (c: string, a: any, o: any) => {
      if (c === bad) throw new Error('E2E forced failure: ' + bad);
      return orig(c, a, o);
    };
  }, cmd);
}

/** 读取 i18n 当前 locale（依赖 DEV hook） */
export async function currentLocale(): Promise<string | null> {
  return browser.execute(
    () => (window as any).__DATACHART__?.i18n?.global?.locale?.value ?? null
  );
}

/** 读取 localStorage 中持久化的语言 */
export async function savedLocale(): Promise<string | null> {
  return browser.execute(() => {
    try {
      return localStorage.getItem('data-chart-lang');
    } catch {
      return null;
    }
  });
}

/** 读取当前图表实例的 series 类型数组（混合图断言用） */
export async function chartDatasetTypes(): Promise<string[] | null> {
  return browser.execute(() => {
    const c = (window as any).__DATACHART__?.store?.chart;
    if (!c) return null;
    return c.data.datasets.map((d: any) => d.type ?? c.config.type);
  });
}

/** 读取当前图表实例的若干 option（图例/网格/标题是否生效） */
export async function chartOptionProbe(): Promise<any> {
  return browser.execute(() => {
    const c = (window as any).__DATACHART__?.store?.chart;
    if (!c) return null;
    const o = c.options;
    return {
      legendDisplay: o?.plugins?.legend?.display ?? null,
      titleText: o?.plugins?.title?.text ?? null,
      xGridDisplay: o?.scales?.x?.grid?.display ?? null,
      yScaleCount: Object.keys(o?.scales ?? {}).filter((k) => k.startsWith('y')).length,
    };
  });
}

/** 当前所有 el-select 下拉的可见状态 */
async function dropdownState(): Promise<{ i: number; shown: boolean }[]> {
  return browser.execute(() => {
    const dds = Array.from(
      document.querySelectorAll('.el-select-dropdown')
    ) as HTMLElement[];
    return dds.map((d, i) => {
      const popper = (d.closest('.el-popper') as HTMLElement) ?? d;
      return {
        i,
        shown: popper.offsetParent !== null && getComputedStyle(popper).display !== 'none',
      };
    });
  });
}

/**
 * 选中 el-select 的某个选项。
 *
 * 三个必须处理的点（否则会出现「选 A 下拉却改了 B」的诡异错位）：
 * 1. 下拉 teleport 到 body，popper 有渐隐动画 → WebDriver hit-test 会报
 *    "element click intercepted / not interactable"，故定位后走 JS click。
 * 2. 多个 el-select 的下拉**同时存在于 DOM**，且选项文案可能完全相同 →
 *    必须按「本次点击后新出现的那一个下拉」限定作用域，不能全局按文案找。
 * 3. 选中后下拉是异步渐隐的 → 必须等它真正关闭再返回，否则下一个选择的
 *    查找会命中上一个未消失的下拉。
 */
export async function selectOption(testid: string, optionText: string): Promise<void> {
  const sel = await $(`[data-testid="${testid}"]`);
  await sel.waitForExist({ timeout: 15_000 });
  await browser.execute((tid: string) => {
    const el = document.querySelector(`[data-testid="${tid}"]`) as HTMLElement | null;
    el?.scrollIntoView({ block: 'center' });
  }, testid);
  await sel.waitForClickable({ timeout: 15_000 });

  const before = (await dropdownState()).filter((d) => d.shown).map((d) => d.i);
  await sel.click();

  // 等待「新出现」的下拉
  await browser.waitUntil(
    async () => {
      const now = (await dropdownState()).filter((d) => d.shown).map((d) => d.i);
      return now.some((i) => !before.includes(i));
    },
    { timeout: 6000, timeoutMsg: `下拉未打开（select: ${testid}）` }
  );
  const opened = (await dropdownState())
    .filter((d) => d.shown)
    .map((d) => d.i)
    .filter((i) => !before.includes(i));
  const dropdownIdx = opened[opened.length - 1];

  // 在该下拉内点选目标项
  const clicked = await browser.execute(
    (idx: number, text: string) => {
      const dds = Array.from(
        document.querySelectorAll('.el-select-dropdown')
      ) as HTMLElement[];
      const d = dds[idx];
      if (!d) return false;
      const items = Array.from(
        d.querySelectorAll('.el-select-dropdown__item')
      ) as HTMLElement[];
      const target = items.find((e) => (e.textContent ?? '').trim() === text);
      if (!target) return false;
      target.click();
      return true;
    },
    dropdownIdx,
    optionText
  );
  if (!clicked) throw new Error(`下拉项「${optionText}」不存在（select: ${testid}）`);

  // 等下拉真正关闭，避免影响下一次选择
  await browser.waitUntil(
    async () => {
      const shown = (await dropdownState()).filter((d) => d.shown).map((d) => d.i);
      return !shown.includes(dropdownIdx);
    },
    { timeout: 6000, timeoutMsg: `下拉未关闭（select: ${testid}）` }
  );
}

/**
 * 读取/设置 textarea（用原生 setter + input 事件，保证 v-model 生效）。
 * 注意：Element Plus 的 el-input 用 inheritAttrs:false，data-testid 会落到内层
 * <textarea> 上而非包裹层，这里两种形态都兼容。
 */
export async function getTextareaValue(testid: string): Promise<string> {
  return browser.execute((tid: string) => {
    const node = document.querySelector(`[data-testid="${tid}"]`);
    const el = (node && node.tagName === 'TEXTAREA'
      ? node
      : node?.querySelector('textarea')) as HTMLTextAreaElement | null;
    return el ? el.value : '';
  }, testid);
}

export async function setTextareaValue(testid: string, value: string): Promise<void> {
  await browser.execute(
    (tid: string, val: string) => {
      const node = document.querySelector(`[data-testid="${tid}"]`);
      const el = (node && node.tagName === 'TEXTAREA'
        ? node
        : node?.querySelector('textarea')) as HTMLTextAreaElement | null;
      if (!el) throw new Error(`未找到 textarea: ${tid}`);
      const setter = Object.getOwnPropertyDescriptor(
        HTMLTextAreaElement.prototype,
        'value'
      )!.set!;
      setter.call(el, val);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    },
    testid,
    value
  );
}

/**
 * 设置 el-input / el-input-number 的值（用原生 setter + input/change 事件，
 * 保证 v-model 生效；el-input-number 需要 change + blur 才提交）。
 */
export async function setInputValue(testid: string, value: string): Promise<void> {
  await browser.execute(
    (tid: string, val: string) => {
      const node = document.querySelector(`[data-testid="${tid}"]`);
      const el = (node && node.tagName === 'INPUT'
        ? node
        : node?.querySelector('input')) as HTMLInputElement | null;
      if (!el) throw new Error(`未找到 input: ${tid}`);
      const setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value'
      )!.set!;
      setter.call(el, val);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      el.blur();
    },
    testid,
    value
  );
}

/**
 * 安装原生 IPC 拦截（Browser Mode 下替代真实 Tauri 后端）。
 * 直接接管 window.__TAURI_INTERNALS__.invoke，记录每次调用并返回预设值。
 * 注意：页面导航会重置 window，必须在 openApp() 之后调用。
 */
export async function installIpcSpy(handlers: Record<string, unknown>): Promise<void> {
  await browser.execute((h: Record<string, unknown>) => {
    const w = window as any;
    w.__E2E_CALLS__ = { calls: [] as any[] };
    const plain = (v: any) =>
      JSON.parse(
        JSON.stringify(v ?? null, (_k, val) => (ArrayBuffer.isView(val) ? Array.from(val as any) : val))
      );
    const existing = w.__TAURI_INTERNALS__ ?? {};
    const orig = typeof existing.invoke === 'function' ? existing.invoke.bind(existing) : null;
    w.__TAURI_INTERNALS__ = Object.assign({}, existing, {
      invoke: async (cmd: string, args: any, opts: any) => {
        (w.__E2E_CALLS__.calls as any[]).push({
          cmd,
          args: plain(args),
          headers: plain(opts?.headers ?? null),
        });
        if (Object.prototype.hasOwnProperty.call(h, cmd)) return (h as any)[cmd];
        if (orig) return orig(cmd, args);
        throw new Error('unmocked command: ' + cmd);
      },
    });
  }, handlers);
}

/** 读取 IPC 调用记录 */
export async function getIpcCalls(): Promise<{ cmd: string; args: any; headers: any }[]> {
  return browser.execute(() => (window as any).__E2E_CALLS__?.calls ?? []);
}

/** 取某个命令的完整调用记录（args + headers） */
export async function ipcRecordsOf(
  cmd: string
): Promise<{ cmd: string; args: any; headers: any }[]> {
  const calls = await getIpcCalls();
  return calls.filter((c) => c.cmd === cmd);
}

/** 取某个命令的全部调用入参 */
export async function ipcCallsOf(cmd: string): Promise<any[]> {
  return (await ipcRecordsOf(cmd)).map((c) => c.args);
}
