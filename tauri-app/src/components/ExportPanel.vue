<template>
  <div class="export-panel">
    <!-- 导出格式 -->
    <div class="section">
      <h3>{{ t("export.format") }}</h3>
      <el-radio-group
        :model-value="store.exportFormat"
        @update:model-value="(v: any) => (store.exportFormat = v)"
        class="format-group"
        data-testid="format-group"
      >
        <el-radio-button
          v-for="f in formats"
          :key="f.key"
          :value="f.key"
          :data-testid="`format-${f.key}`"
        >
          <el-icon class="type-icon"><component :is="f.icon" /></el-icon>
          {{ t(f.labelKey) }}
        </el-radio-button>
      </el-radio-group>
    </div>

    <!-- 导出选项 -->
    <div class="section">
      <h3>{{ t("export.options") }}</h3>
      <div class="field">
        <label>{{ t("export.filename") }}</label>
        <el-input v-model="store.exportFilename" clearable data-testid="export-filename" />
      </div>
      <div class="field row2">
        <div class="half">
          <label>{{ t("export.width") }}</label>
          <el-input-number
            v-model="store.exportWidth"
            :min="200"
            :max="4000"
            :step="50"
            controls-position="right"
            style="width: 100%"
            data-testid="export-width"
          />
        </div>
        <div class="half">
          <label>{{ t("export.height") }}</label>
          <el-input-number
            v-model="store.exportHeight"
            :min="200"
            :max="4000"
            :step="50"
            controls-position="right"
            style="width: 100%"
            data-testid="export-height"
          />
        </div>
      </div>
      <div class="field check-row">
        <el-checkbox
          :model-value="store.whiteBg"
          @update:model-value="(v: any) => (store.whiteBg = !!v)"
          data-testid="white-bg"
        >
          {{ t("export.whiteBg") }}
        </el-checkbox>
      </div>
    </div>

    <!-- 导出按钮 -->
    <el-button
      type="primary"
      size="large"
      class="export-btn"
      data-testid="export-btn"
      @click="exportChart"
    >
      <el-icon class="btn-icon"><Download /></el-icon>
      {{ t("export.export") }}
    </el-button>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from "vue-i18n";
import { store } from "../composables/store";
import { exportChart } from "../composables/useExport";

const { t } = useI18n();

const formats: { key: string; labelKey: string; icon: string }[] = [
  { key: "png", labelKey: "export.png", icon: "Picture" },
  { key: "jpg", labelKey: "export.jpg", icon: "Picture" },
  { key: "svg", labelKey: "export.svg", icon: "Tickets" },
  { key: "pdf", labelKey: "export.pdf", icon: "Document" },
  { key: "html", labelKey: "export.html", icon: "Files" },
];
</script>

<style scoped>
.export-panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.section h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: #303133;
  padding-bottom: 6px;
  border-bottom: 1px solid #f0f2f5;
}
.format-group {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.format-group :deep(.el-radio-button) {
  display: inline-flex;
}
.format-group :deep(.el-radio-button__inner),
.format-group :deep(.el-radio-button:first-child .el-radio-button__inner),
.format-group :deep(.el-radio-button:last-child .el-radio-button__inner) {
  border-radius: 4px;
  border-left: 1px solid var(--el-border-color);
  box-shadow: none;
}
.type-icon {
  margin-right: 6px;
  vertical-align: -2px;
}
.btn-icon {
  margin-right: 6px;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.field > label {
  font-size: 13px;
  color: #606266;
}
.row2 {
  flex-direction: row;
  gap: 12px;
}
.half {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}
.half > label {
  font-size: 13px;
  color: #606266;
}
.check-row {
  flex-direction: row;
  align-items: center;
}
.export-btn {
  width: 100%;
  margin-top: 4px;
}
</style>
