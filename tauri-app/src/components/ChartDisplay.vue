<template>
  <div class="panel-card chart-display">
    <div class="head">
      <h2>
        {{ t("chartDisplay.label") }}
      </h2>
      <div class="head-actions">
        <el-button size="small" data-testid="copy-chart" @click="copyChart">
          <el-icon class="btn-icon"><CopyDocument /></el-icon>
          {{ t("chartDisplay.copy") }}
        </el-button>
        <el-button
          size="small"
          text
          class="toggle-btn"
          data-testid="toggle-panel"
          :title="store.configExpanded ? t('config.collapsePanel') : t('config.expandPanel')"
          @click="store.configExpanded = !store.configExpanded"
        >
          <el-icon>
            <Expand v-if="!store.configExpanded" />
            <Fold v-else />
          </el-icon>
        </el-button>
      </div>
    </div>

    <div class="chart-area">
      <!-- 图表容器（由 useChart 渲染） -->
      <div ref="containerEl" class="chart-box" data-testid="chart-box"></div>
      <!-- 空状态提示（覆盖层，不占用容器） -->
      <div v-if="!hasChart" class="empty" data-testid="chart-empty">
        <el-icon :size="48"><TrendCharts /></el-icon>
        <p>{{ t("chartDisplay.empty") }}</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { store } from "../composables/store";
import { copyChart } from "../composables/useChart";

const { t } = useI18n();
const containerEl = ref<HTMLElement>();

const hasChart = computed(
  () => !!store.chart || store.multiCharts.length > 0
);

onMounted(() => {
  store.chartContainer = containerEl.value ?? null;
});
onBeforeUnmount(() => {
  if (store.chartContainer === containerEl.value) store.chartContainer = null;
});
</script>

<style scoped>
.chart-display {
  display: flex;
  flex-direction: column;
  height: 100%;
  box-sizing: border-box;
}
.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}
.head-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}
.toggle-btn {
  padding: 0 4px;
  font-size: 15px;
  color: #606266;
}
.head h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 8px;
}
.chart-area {
  position: relative;
  flex: 1;
  min-height: 300px;
}
.chart-box {
  position: relative;
  height: 100%;
  min-height: 300px;
}
.btn-icon {
  margin-right: 6px;
}
.empty {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: #909399;
  gap: 8px;
}
.empty p {
  margin: 0;
  font-size: 14px;
}
</style>
