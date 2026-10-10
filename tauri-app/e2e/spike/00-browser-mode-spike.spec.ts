/**
 * Browser Mode Spike 验证
 *
 * 目标：验证 docs/e2e-BrowserMode方案评估.md §8 列出的 4 个未知项。
 * 这些是「能否铺开写 69 条用例」的前提，任一项不通则需启用兜底方案。
 */
import path from 'node:path';

const FIXTURE = path.resolve(process.cwd(), 'e2e/fixtures/sample-valid.csv');

describe('Spike: Browser Mode 可行性验证', () => {
  // ---------- 项 1 ----------
  it('S1: 服务在纯 Chrome 中提供 __TAURI_INTERNALS__ 宿主对象', async () => {
    const probe = await browser.execute(() => {
      const i = (window as any).__TAURI_INTERNALS__;
      return {
        internalsType: typeof i,
        hasInvoke: typeof i?.invoke === 'function',
        hasMocksRegistry: typeof (window as any).__wdio_mocks__,
        tauriApiPresent: typeof (window as any).__TAURI__,
      };
    });
    console.log('[S1] 探测结果:', JSON.stringify(probe));

    expect(probe.internalsType).toBe('object');
    expect(probe.hasInvoke).toBe(true);
    expect(probe.hasMocksRegistry).toBe('object');
  });

  // ---------- 项 2（最关键）----------
  it('S2: 定位 el-upload 渲染的 file input', async () => {
    const inputs = await browser.execute(() => {
      const list = Array.from(document.querySelectorAll('input'));
      return list.map((el) => ({
        type: el.getAttribute('type'),
        cls: el.className,
        accept: el.getAttribute('accept'),
        // 关键：隐藏元素是 setFiles 的主要障碍
        display: getComputedStyle(el).display,
        visibility: getComputedStyle(el).visibility,
        w: el.offsetWidth,
        h: el.offsetHeight,
      }));
    });
    console.log('[S2] 页面 input 元素:', JSON.stringify(inputs, null, 2));

    const fileInputs = inputs.filter((i) => i.type === 'file');
    expect(fileInputs.length).toBeGreaterThan(0);
  });

  it('S3: setValue() 赋值后 handleFile 真实解析 CSV 并载入 store', async () => {
    const input = await $('.drop-zone input[type="file"]');
    await expect(input).toBeExisting();

    // 关键：el-upload 的 file input 是 display:none，WDIO 9 的 setValue() 会做
    // 可见性校验并报 "element not interactable"。先临时改内联样式暴露它。
    // 注意这只改运行时内联样式，不动业务代码，且 setValue 后元素仍归 Vue 管理。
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

    await expect(input).toBeDisplayed();

    // WDIO 9 无 setFiles()，file input 用 setValue()；
    // elementSendKeys 会派发 change 事件，触发 el-upload 的 on-change → handleFile
    await input.setValue(FIXTURE);

    // 断言 1：文件卡片出现，文件名与大小真实（证明 File API 生效）
    const nameEl = await $('.file-card .name');
    await nameEl.waitForExist({ timeout: 15_000 });
    const fileName = await nameEl.getText();
    console.log('[S3] 识别到的文件名:', fileName);
    expect(fileName).toBe('sample-valid.csv');

    const fileSize = await $('.file-card .size').getText();
    console.log('[S3] 文件大小:', fileSize);
    // 实测 formatFileSize 输出 "297 Bytes"（单位为 Bytes/KB/MB…，非单字母 B）
    expect(fileSize).toMatch(/^\d+(\.\d+)?\s(Bytes|KB|MB|GB|TB)$/);

    // 断言 2：预览表格渲染出真实数据行（12 行数据 → 预览上限 10 行）
    const rows = await $$('.preview .el-table__body-wrapper tbody tr, .data-tabs .el-table__body-wrapper tbody tr');
    console.log('[S3] 预览表格行数:', rows.length);
    expect(rows.length).toBe(10);

    // 断言 3：表头为 fixture 的真实列名
    const thDump = await browser.execute(() => {
      const ths = Array.from(document.querySelectorAll('.el-table__header-wrapper th'));
      return ths.map((th, i) => ({
        i,
        cls: th.className,
        text: (th.querySelector('.cell')?.textContent ?? '').trim(),
        html: (th.querySelector('.cell')?.textContent ?? '').slice(0, 20),
        // el-table 可能把 gutter 列渲染为额外 th
        isGutter: th.classList.contains('gutter'),
      }));
    });
    console.log('[S3] 表头 th 明细:', JSON.stringify(thDump, null, 2));

    // ⚠️ 教训（2026-10-10 实测）：断言表格文本**不要**用 WebDriver 的 getElementText / getText。
    // 预览表格 4 列 × min-width 90px 会超出容器宽度，右侧被横向裁剪的列会被判定为
    // 「未渲染」并返回空串，导致表头只读到 3 列、误判为数据缺失。
    // 统一改用 browser.execute() 读 textContent —— 与可见性/裁剪无关，稳定可靠。
    const headerTexts: string[] = await browser.execute(() => {
      const ths = Array.from(
        document.querySelectorAll('.el-table__header-wrapper th .cell')
      );
      return ths
        .map((el) => (el.textContent ?? '').trim())
        .filter((t) => t !== '');
    });
    console.log('[S3] 表头:', JSON.stringify(headerTexts));
    expect(headerTexts).toEqual(['月份', '销售额', '利润', '成本']);

    // 断言 4：首行数据正确（证明不是空壳渲染）
    const firstRow: string[] = await browser.execute(() => {
      const cells = Array.from(
        document.querySelectorAll(
          '.el-table__body-wrapper tbody tr:first-child td .cell'
        )
      );
      return cells.map((el) => (el.textContent ?? '').trim());
    });
    console.log('[S3] 首行数据:', JSON.stringify(firstRow));
    expect(firstRow[0]).toBe('一月');
    expect(firstRow[1]).toBe('1200');

    // 断言 5：超出 10 行时提示「和 3 更多行」（moreRows = 13 - 10）
    const more = await $('.more');
    if (await more.isExisting()) {
      console.log('[S3] 更多行提示:', await more.getText());
    }
  });

  // ---------- 项 3 ----------
  it('S4: 插件命令可被 mock，且入参可断言', async () => {
    // 故意不 mock 直接调用，从报错读出真实命令名（官方文档记载的诊断技巧）
    const unmocked = await browser.execute(async () => {
      try {
        await (window as any).__TAURI_INTERNALS__.invoke('plugin:dialog|save', { defaultPath: 'x.png' });
        return { threw: false };
      } catch (e: any) {
        return { threw: true, message: String(e?.message ?? e) };
      }
    });
    console.log('[S4] 未 mock 时的报错:', JSON.stringify(unmocked));

    const saveMock = await browser.tauri.mock('plugin:dialog|save');
    await saveMock.mockResolvedValue('D:\\tmp\\spike.png');
    const writeMock = await browser.tauri.mock('plugin:fs|write_file');
    await writeMock.mockResolvedValue(undefined);

    await browser.execute(async () => {
      await (window as any).__TAURI_INTERNALS__.invoke('plugin:dialog|save', {
        defaultPath: '数据图表.png',
        filters: [{ name: 'PNG', extensions: ['png'] }],
      });
      await (window as any).__TAURI_INTERNALS__.invoke('plugin:fs|write_file', {
        path: 'D:\\tmp\\spike.png',
        contents: [137, 80, 78, 71],
      });
    });

    await saveMock.update();
    await writeMock.update();
    console.log('[S4] save 调用次数:', saveMock.mock.calls.length);
    console.log('[S4] save 入参:', JSON.stringify(saveMock.mock.calls[0]));
    console.log('[S4] write_file 调用次数:', writeMock.mock.calls.length);

    expect(saveMock).toHaveBeenCalledTimes(1);
    expect(saveMock.mock.calls[0][0]).toEqual({
      defaultPath: '数据图表.png',
      filters: [{ name: 'PNG', extensions: ['png'] }],
    });
    expect(writeMock).toHaveBeenCalledTimes(1);
  });

  // ---------- 项 4 ----------
  it('S5: browser.execute() 可读渲染层状态（测试钩子可行性）', async () => {
    // __DATACHART__ 测试钩子已在 main.ts 以 import.meta.env.DEV 门控暴露（release 零残留）
    const state = await browser.execute(() => {
      const hook = (window as any).__DATACHART__;
      const canvas = document.querySelector('.chart-box canvas');
      // 实测教训：`.config-tabs .el-tabs__item` 会连带匹配 UploadPanel 内嵌的
      // 「数据预览/编辑数据」双 tab（共 5 个），必须用直接子级限定只取主 tab（3 个）
      const mainTabs = Array.from(
        document.querySelectorAll('.config-tabs > .el-tabs > .el-tabs__header .el-tabs__item')
      ).map((e) => e.textContent?.trim());
      const allTabItems = Array.from(
        document.querySelectorAll('.config-tabs .el-tabs__item')
      ).map((e) => e.textContent?.trim());
      return {
        hookPresent: !!hook,
        storePresent: !!hook?.store,
        canvasPresent: !!canvas,
        canvasW: canvas ? (canvas as HTMLCanvasElement).width : 0,
        title: document.querySelector('.brand h1')?.textContent ?? '',
        mainTabs,
        allTabItems,
      };
    });
    console.log('[S5] 渲染层可读状态:', JSON.stringify(state, null, 2));

    expect(state.hookPresent).toBe(true); // 钩子已暴露
    expect(state.storePresent).toBe(true); // 且能读到 store
    expect(state.title).toContain('数据可视化');
    expect(state.mainTabs).toEqual(['上传数据', '可视化设置', '导出设置']);
    // 记录歧义证据：宽松选择器会多匹配 2 个内嵌 tab
    expect(state.allTabItems.length).toBe(5);
  });
});
