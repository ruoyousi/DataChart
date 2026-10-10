<template>
  <div class="config-panel">
    <!-- 图表类型 -->
    <div class="section">
      <h3>{{ t("chartType.label") }}</h3>
      <el-radio-group
        class="chart-type-group"
        data-testid="chart-type-group"
        :model-value="store.chartType"
        @update:model-value="(v: any) => (store.chartType = v)"
      >
        <el-radio-button
          v-for="ct in chartTypes"
          :key="ct.key"
          :value="ct.key"
          :data-testid="`chart-type-${ct.key}`"
        >
          <el-icon class="type-icon"><component :is="ct.icon" /></el-icon>
          {{ t(ct.labelKey) }}
        </el-radio-button>
      </el-radio-group>
    </div>

    <!-- 数据列 -->
    <div class="section">
      <h3>{{ t("config.dataCol") }}</h3>
      <div class="field">
        <label>{{ t("config.xAxis") }}</label>
        <el-select
          :model-value="store.xAxisIndex"
          @update:model-value="(v: any) => (store.xAxisIndex = v)"
          :placeholder="t('config.select')"
          clearable
          :disabled="!store.table"
          data-testid="x-axis-select"
        >
          <el-option
            v-for="(col, i) in columns"
            :key="i"
            :value="i"
            :label="col"
          />
        </el-select>
      </div>

      <div class="field">
        <label>{{ t("config.yAxis") }}</label>
        <div v-for="(row, ri) in store.yAxisRows" :key="ri" class="y-row">
          <el-select
            :model-value="row.col"
            @update:model-value="setYCol(ri, $event)"
            :placeholder="t('config.select')"
            clearable
            :disabled="!store.table"
            :data-testid="`y-axis-select-${ri}`"
          >
            <el-option
              v-for="(col, i) in columns"
              :key="i"
              :value="i"
              :label="col"
            />
          </el-select>
          <el-select
            v-if="isCartesian"
            :model-value="row.type"
            @update:model-value="setYType(ri, $event)"
            class="y-type-select"
            :data-testid="`y-type-select-${ri}`"
          >
            <el-option value="bar" :label="t('chartType.bar')" />
            <el-option value="line" :label="t('chartType.line')" />
          </el-select>
          <el-button
            v-if="store.yAxisRows.length > 1"
            text
            type="danger"
            @click="removeYRow(ri)"
            class="del-btn"
            :data-testid="`remove-metric-${ri}`"
          >
            <el-icon><Delete /></el-icon>
          </el-button>
        </div>
        <div class="row-actions">
          <el-button size="small" :disabled="yFull" data-testid="add-metric" @click="addYRow">
            <el-icon class="btn-icon"><Plus /></el-icon>
            {{ t("config.addMetric") }}
          </el-button>
          <el-checkbox
            :model-value="store.dualYAxis"
            @update:model-value="toggleDual"
            data-testid="dual-y-axis"
          >
            {{ t("config.dualYAxis") }}
          </el-checkbox>
        </div>
      </div>
    </div>

    <!-- 图表选项 -->
    <div class="section">
      <h3>{{ t("config.chartOptions") }}</h3>
      <div class="field">
        <label>{{ t("config.title") }}</label>
        <el-input v-model="store.chartTitle" clearable data-testid="chart-title" />
      </div>
      <div class="field">
        <label>{{ t("config.colorTheme") }}</label>
        <div class="themes">
          <div
            v-for="th in themes"
            :key="th.key"
            class="theme"
            :class="{ active: store.theme === th.key }"
            :style="{ background: th.color }"
            :title="t(th.labelKey)"
            :data-testid="`theme-${th.key}`"
            @click="setTheme(th.key)"
          />
          <div
            class="theme custom"
            :class="{ active: store.theme === 'custom' }"
            :title="t('config.customColor')"
            data-testid="theme-custom"
            @click="setTheme('custom')"
          >
            <input
              type="color"
              v-model="store.customColor"
              data-testid="custom-color"
              @input="onCustomInput"
            />
          </div>
        </div>
      </div>
      <div class="field check-row">
        <el-checkbox v-model="store.showLegend" data-testid="show-legend">
          {{ t("config.legend") }}
        </el-checkbox>
      </div>
      <div class="field check-row">
        <el-checkbox v-model="store.showGrid" data-testid="show-grid">
          {{ t("config.grid") }}
        </el-checkbox>
      </div>
    </div>

    <!-- 生成按钮 -->
    <el-button
      type="primary"
      size="large"
      class="generate"
      data-testid="generate-chart"
      @click="generateChart"
    >
      <el-icon class="btn-icon"><MagicStick /></el-icon>
      {{ t("config.generate") }}
    </el-button>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { ElMessage } from "element-plus";
import { store, getMaxYAxis, MAX_DUAL_Y_AXIS } from "../composables/store";
import { generateChart } from "../composables/useChart";
import type { ChartType, ThemeKey } from "../types";

const { t } = useI18n();

const chartTypes: { key: ChartType; labelKey: string; icon: string }[] = [
  { key: "bar", labelKey: "chartType.bar", icon: "Histogram" },
  { key: "line", labelKey: "chartType.line", icon: "TrendCharts" },
  { key: "pie", labelKey: "chartType.pie", icon: "PieChart" },
  { key: "doughnut", labelKey: "chartType.doughnut", icon: "Odometer" },
  { key: "radar", labelKey: "chartType.radar", icon: "Aim" },
];

const themes: { key: Exclude<ThemeKey, "custom">; color: string; labelKey: string }[] = [
  { key: "blue", color: "#165DFF", labelKey: "config.themeBlue" },
  { key: "green", color: "#00BFA5", labelKey: "config.themeGreen" },
  { key: "purple", color: "#9C27B0", labelKey: "config.themePurple" },
  { key: "red", color: "#FF5252", labelKey: "config.themeRed" },
  { key: "yellow", color: "#FFC107", labelKey: "config.themeYellow" },
  { key: "gray", color: "#6C757D", labelKey: "config.themeGray" },
];

const columns = computed(() =>
  store.table ? store.table[0].map((c) => String(c)) : []
);

// 仅柱状/折线支持系列级类型（混合图）
const isCartesian = computed(
  () => store.chartType === "bar" || store.chartType === "line"
);

const yFull = computed(
  () => store.yAxisRows.length >= getMaxYAxis()
);

function setYCol(ri: number, val: any) {
  store.yAxisRows[ri].col =
    val === undefined || val === "" ? null : (val as number);
}
function setYType(ri: number, val: any) {
  store.yAxisRows[ri].type = val === "line" ? "line" : "bar";
}

function removeYRow(ri: number) {
  if (store.yAxisRows.length > 1) {
    store.yAxisRows.splice(ri, 1);
  }
}

function addYRow() {
  const max = getMaxYAxis();
  if (store.yAxisRows.length >= max) {
    ElMessage.info(t("config.maxMetric", { n: max }));
    return;
  }
  // 默认系列类型跟随全局图表类型（柱/折线）
  const seriesType = store.chartType === "line" ? "line" : "bar";
  store.yAxisRows.push({ col: null, type: seriesType });
}

function toggleDual(v: any) {
  store.dualYAxis = !!v;
  if (store.dualYAxis && store.yAxisRows.length > MAX_DUAL_Y_AXIS) {
    const removed = store.yAxisRows.length - MAX_DUAL_Y_AXIS;
    store.yAxisRows = store.yAxisRows.slice(0, MAX_DUAL_Y_AXIS);
    ElMessage.info(t("config.dualRemoved", { n: MAX_DUAL_Y_AXIS, m: removed }));
  }
}

function setTheme(key: ThemeKey) {
  store.theme = key;
}

function onCustomInput() {
  store.theme = "custom";
}
</script>

<style scoped>
.config-panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.type-icon {
  margin-right: 6px;
  vertical-align: -2px;
}
.btn-icon {
  margin-right: 6px;
}
.chart-type-group {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.chart-type-group :deep(.el-radio-button) {
  display: inline-flex;
}
.chart-type-group :deep(.el-radio-button__inner),
.chart-type-group :deep(.el-radio-button:first-child .el-radio-button__inner),
.chart-type-group :deep(.el-radio-button:last-child .el-radio-button__inner) {
  border-radius: 4px;
  border-left: 1px solid var(--el-border-color);
  box-shadow: none;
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
.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.field > label {
  font-size: 13px;
  color: #606266;
}
.y-row {
  display: flex;
  align-items: center;
  gap: 6px;
}
.y-row .el-select {
  flex: 1;
}
.y-row .y-type-select {
  flex: 0 0 104px;
  width: 104px;
}
.del-btn {
  padding: 0;
}
.row-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}
.themes {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  align-items: center;
}
.theme {
  width: 28px;
  height: 28px;
  border-radius: 6px;
  cursor: pointer;
  border: 2px solid transparent;
  box-sizing: border-box;
}
.theme.active {
  border-color: #165dff;
  box-shadow: 0 0 0 2px rgba(22, 93, 255, 0.15);
}
.theme.custom {
  background: #fff;
  border-color: #dcdfe6;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}
.theme.custom input[type="color"] {
  width: 22px;
  height: 22px;
  border: none;
  padding: 0;
  background: transparent;
  cursor: pointer;
}
.check-row {
  flex-direction: row;
  align-items: center;
}
.generate {
  width: 100%;
  margin-top: 4px;
}
</style>
