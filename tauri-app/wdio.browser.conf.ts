import type { Options } from '@wdio/types';

// Browser Mode（L1 渲染层）配置：Chrome + Vite dev server，不需要 Tauri 二进制与任何原生驱动
export const config: Options.Testrunner = {
  runner: 'local',
  autoCompileOpts: {
    tsNodeOpts: { project: './tsconfig.json' },
  },

  specs: ['./e2e/specs/**/*.spec.ts', './e2e/spike/*.spec.ts'],
  exclude: [],

  maxInstances: 1,
  capabilities: [
    {
      browserName: 'tauri', // 服务在 browser mode 下会改写为 'chrome'
      'wdio:tauriServiceOptions': {
        mode: 'browser',
        devServerUrl: 'http://localhost:1420',
      },
    },
  ],

  services: [
    [
      '@wdio/tauri-service',
      {
        mode: 'browser',
        devServerUrl: 'http://localhost:1420',
        // 由服务自动起停 Vite；本地已有 dev server 时直接复用
        devServer: {
          command: 'npm run dev',
          cwd: './',
          reuseExistingServer: true,
          timeoutMs: 90_000,
        },
        captureFrontendLogs: true,
      },
    ],
  ],

  logLevel: 'info',
  bail: 0,
  waitforTimeout: 10_000,
  connectionRetryTimeout: 120_000,
  connectionRetryCount: 3,

  framework: 'mocha',
  reporters: ['spec'],

  mochaOpts: {
    ui: 'bdd',
    timeout: 120_000,
  },

  // 每条用例前清空语言持久化，避免文案断言漂移
  before: async () => {
    await browser.execute(() => {
      try {
        localStorage.removeItem('data-chart-lang');
      } catch {
        /* ignore */
      }
    });
  },

  afterTest: async function (test, _ctx, { error }) {
    if (error) {
      const name = test.title.replace(/\W+/g, '-').slice(0, 60);
      await browser.saveScreenshot(`./e2e/screenshots/fail-${name}.png`);
    }
  },
};
