<template>
  <el-config-provider :locale="elLocale">
    <div class="app-root">
      <header class="app-header">
        <div class="brand">
          <h1 data-testid="app-title">{{ t("app.title") }}</h1>
          <p>{{ t("app.subtitle") }}</p>
        </div>
        <div class="lang-switch">
          <el-radio-group
            data-testid="lang-switch"
            :model-value="currentLocale"
            @update:model-value="setLocale"
          >
            <el-radio-button value="zh" data-testid="lang-zh">{{ t("lang.zh") }}</el-radio-button>
            <el-radio-button value="en" data-testid="lang-en">{{ t("lang.en") }}</el-radio-button>
          </el-radio-group>
        </div>
      </header>

      <div
        class="app-main"
        data-testid="app-main"
        :class="{ 'config-hidden': !store.configExpanded }"
      >
        <ChartDisplay class="chart-column" />
        <div class="config-column" data-testid="config-column" v-show="store.configExpanded">
          <div class="config-tabs panel-card">
            <el-tabs v-model="activeTab" stretch>
              <el-tab-pane name="upload">
                <template #label>
                  <span data-testid="tab-upload">{{ t('upload.tab') }}</span>
                </template>
                <UploadPanel />
              </el-tab-pane>
              <el-tab-pane name="visualize">
                <template #label>
                  <span data-testid="tab-visualize">{{ t('chartType.tab') }}</span>
                </template>
                <ChartConfigPanel />
              </el-tab-pane>
              <el-tab-pane name="settings">
                <template #label>
                  <span data-testid="tab-settings">{{ t('export.tab') }}</span>
                </template>
                <ExportPanel />
              </el-tab-pane>
            </el-tabs>
          </div>
        </div>
      </div>
    </div>
  </el-config-provider>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { useI18n } from "vue-i18n";
import zhCn from "element-plus/es/locale/lang/zh-cn";
import en from "element-plus/es/locale/lang/en";
import ChartDisplay from "./components/ChartDisplay.vue";
import UploadPanel from "./components/UploadPanel.vue";
import ChartConfigPanel from "./components/ChartConfigPanel.vue";
import ExportPanel from "./components/ExportPanel.vue";
import { i18n, loadSavedLocale, STORAGE_KEY } from "./i18n";
import { store } from "./composables/store";

const { t } = useI18n();
const activeTab = ref("upload");

const currentLocale = ref<string>(loadSavedLocale());
const elLocale = ref(zhCn);
// 初始化 Element Plus locale
if (currentLocale.value === "en") elLocale.value = en;
i18n.global.locale.value = currentLocale.value as "zh" | "en";

function setLocale(v: string) {
  // 语言切换时：若导出文件名为任一语言的默认值（用户未自定义），同步为新语言默认
  const prevDefault = i18n.global.t("export.defaultFilename");
  i18n.global.locale.value = v as "zh" | "en";
  if (
    store.exportFilename === prevDefault ||
    store.exportFilename === i18n.global.t("export.defaultFilename")
  ) {
    store.exportFilename = i18n.global.t("export.defaultFilename");
  }
  currentLocale.value = v;
  elLocale.value = v === "en" ? en : zhCn;
  try {
    localStorage.setItem(STORAGE_KEY, v);
  } catch {}
}
</script>

<style scoped>
.app-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 20px;
  border-bottom: 1px solid #ebeef5;
  background: #fff;
  flex-shrink: 0;
}
.brand h1 {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  color: #303133;
}
.brand p {
  margin: 4px 0 0;
  font-size: 13px;
  color: #909399;
  max-width: 720px;
}
.lang-switch {
  flex-shrink: 0;
}
.tab-icon {
  margin-right: 6px;
  vertical-align: -2px;
}
</style>
