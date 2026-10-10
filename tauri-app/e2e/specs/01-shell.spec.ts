/**
 * A 组：应用启动与外壳
 * 覆盖 P0：A2（三主 tab + 默认激活）、A3（tab 切换）
 */
import { openApp, clickTestId } from '../helpers/e2e';

describe('A. 应用外壳', () => {
  beforeEach(async () => {
    await openApp();
  });

  it('A2: 三个主 tab 存在，且默认激活「上传数据」', async () => {
    for (const id of ['tab-upload', 'tab-visualize', 'tab-settings']) {
      const el = await $(`[data-testid="${id}"]`);
      await expect(el).toBeDisplayed();
    }

    const active = await browser.execute(() => {
      const el = document.querySelector(
        '.config-tabs > .el-tabs > .el-tabs__header .el-tabs__item.is-active'
      );
      return el ? (el.textContent ?? '').trim() : '';
    });
    expect(active).toBe('上传数据');

    // 默认激活上传面板
    await expect(await $('[data-testid="upload-dropzone"]')).toBeDisplayed();
    await expect(await $('[data-testid="chart-type-group"]')).not.toBeDisplayed();
  });

  it('A3: tab 切换正常，内容区随之切换', async () => {
    // 切到「可视化设置」
    await clickTestId('tab-visualize');
    await expect(await $('[data-testid="chart-type-group"]')).toBeDisplayed();
    await expect(await $('[data-testid="generate-chart"]')).toBeDisplayed();
    await expect(await $('[data-testid="upload-dropzone"]')).not.toBeDisplayed();

    // 切到「导出设置」
    await clickTestId('tab-settings');
    await expect(await $('[data-testid="export-btn"]')).toBeDisplayed();
    await expect(await $('[data-testid="format-group"]')).toBeDisplayed();
    await expect(await $('[data-testid="generate-chart"]')).not.toBeDisplayed();

    // 切回「上传数据」
    await clickTestId('tab-upload');
    await expect(await $('[data-testid="upload-dropzone"]')).toBeDisplayed();
    await expect(await $('[data-testid="export-btn"]')).not.toBeDisplayed();
  });
});
