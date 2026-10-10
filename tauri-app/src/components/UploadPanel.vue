<template>
  <div class="upload-panel">
    <!-- 拖放上传区 -->
    <el-upload
      drag
      :auto-upload="false"
      :show-file-list="false"
      :accept="accept"
      :on-change="onChange"
      class="drop-zone"
      data-testid="upload-dropzone"
    >
      <div class="drop-inner">
        <el-icon :size="42" color="var(--el-color-primary)"><UploadFilled /></el-icon>
        <p class="drop-text">{{ t("upload.drop") }}</p>
        <el-button type="primary" plain @click.prevent>
          <el-icon class="btn-icon"><FolderOpened /></el-icon>
          {{ t("upload.browse") }}
        </el-button>
        <p class="hint">{{ t("upload.support") }}</p>
      </div>
    </el-upload>

    <!-- 文件信息 -->
    <el-card v-if="store.fileName" shadow="never" class="file-card" data-testid="file-card">
      <div class="file-info">
        <el-icon :size="22" color="var(--el-color-primary)"><Document /></el-icon>
        <div class="meta">
          <p class="name" data-testid="file-name">{{ store.fileName }}</p>
          <p class="size" data-testid="file-size">{{ store.fileSize }}</p>
        </div>
        <el-button text type="danger" data-testid="remove-file" @click="removeFile">
          <el-icon class="btn-icon"><Delete /></el-icon>
          {{ t("upload.remove") }}
        </el-button>
      </div>
    </el-card>

    <!-- 数据预览 / 编辑数据 双 tab -->
    <el-tabs v-model="previewTab" class="data-tabs" data-testid="data-tabs">
      <el-tab-pane name="preview">
        <template #label>
          <span data-testid="tab-preview">{{ t('upload.dataPreview') }}</span>
        </template>
        <el-empty v-if="!store.table" :description="t('upload.empty')" />
        <template v-else>
          <el-table
            :data="previewRows"
            size="small"
            border
            max-height="280"
            data-testid="preview-table"
          >
            <el-table-column
              v-for="(col, i) in header"
              :key="i"
              :prop="String(i)"
              :label="col"
              min-width="90"
              show-overflow-tooltip
            />
          </el-table>
          <p v-if="moreRows > 0" class="more" data-testid="more-rows">
            {{ t("upload.moreRows", { n: moreRows }) }}
          </p>
        </template>
      </el-tab-pane>
      <el-tab-pane name="edit">
        <template #label>
          <span data-testid="tab-edit">{{ t('upload.editData') }}</span>
        </template>
        <div class="edit-body">
          <div class="edit-toolbar">
            <el-button size="small" type="primary" data-testid="refresh-edit" @click="applyEdit">
              <el-icon class="btn-icon"><RefreshRight /></el-icon>
              {{ t("upload.refresh") }}
            </el-button>
          </div>
          <el-input
            v-model="store.editText"
            type="textarea"
            class="edit-area"
            ref="taRef"
            data-testid="edit-textarea"
            :placeholder="t('upload.editPlaceholder')"
          />
          <p class="edit-hint">{{ t("upload.delimiterHint") }}</p>
        </div>
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch, onMounted, onBeforeUnmount } from "vue";
import { useI18n } from "vue-i18n";
import type { UploadFile } from "element-plus";
import { store } from "../composables/store";
import { handleFile, removeFile, applyEditText } from "../composables/useFileUpload";

const { t } = useI18n();
const accept = ".xlsx,.xls,.csv,.tsv";
const previewTab = ref("preview");

// 多行编辑框自适应窗口高度：底部撑到窗口（扣除下方提示文案、间隔与底部留白），随窗口缩放
const taRef = ref<{ $el: HTMLElement } | null>(null);
function syncTaHeight() {
  const ta = taRef.value?.$el?.querySelector("textarea");
  if (!ta) return;
  const body = ta.closest(".edit-body") as HTMLElement | null;
  const hintH = body?.querySelector(".edit-hint")?.clientHeight ?? 0;
  const hintGap = 8; // textarea 与 hint 的间隔
  const bottomPad = 8; // 底部留白
  const h = Math.max(
    80,
    window.innerHeight - ta.getBoundingClientRect().top - 12 - hintH - hintGap - bottomPad
  );
  ta.style.height = h + "px";
}
onMounted(() => {
  syncTaHeight();
  window.addEventListener("resize", syncTaHeight);
});
onBeforeUnmount(() => {
  window.removeEventListener("resize", syncTaHeight);
});
// 切到编辑数据 tab 时布局刚激活，延迟到稳定后再计算高度
watch(previewTab, (v) => {
  if (v === "edit") {
    setTimeout(syncTaHeight, 60);
    setTimeout(syncTaHeight, 220);
  }
});

async function onChange(file: UploadFile) {
  if (file.raw) {
    await handleFile(file.raw);
  }
}

function applyEdit() {
  applyEditText();
}

const header = computed(() =>
  store.table ? store.table[0].map((c) => String(c)) : []
);

const previewRows = computed(() => {
  if (!store.table) return [];
  return store.table.slice(1, 11).map((row) => {
    const obj: Record<string, any> = {};
    row.forEach((cell, i) => {
      obj[String(i)] = cell ?? "";
    });
    return obj;
  });
});

const moreRows = computed(() =>
  store.table && store.table.length > 11 ? store.table.length - 10 : 0
);
</script>

<style scoped>
.upload-panel {
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.drop-zone :deep(.el-upload-dragger) {
  padding: 18px 8px;
}
.drop-inner {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}
.btn-icon {
  margin-right: 6px;
}
.drop-text {
  margin: 0;
  color: #606266;
}
.hint {
  margin: 0;
  font-size: 12px;
  color: #909399;
}
.file-card {
  padding: 0;
}
.file-info {
  display: flex;
  align-items: center;
  gap: 12px;
}
.meta {
  flex: 1;
  min-width: 0;
}
.meta .name {
  margin: 0;
  font-weight: 500;
  color: #303133;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.meta .size {
  margin: 0;
  font-size: 12px;
  color: #909399;
}
.data-tabs :deep(.el-tabs__header) {
  margin-bottom: 10px;
}
.data-tabs :deep(.el-tabs__item) {
  font-weight: 500;
}
.data-tabs {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.data-tabs :deep(.el-tabs) {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.data-tabs :deep(.el-tabs__content) {
  flex: 1;
  min-height: 0;
  overflow: auto;
}
.data-tabs :deep(.el-tab-pane[name="edit"]) {
  height: 100%;
}
.edit-body {
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 0;
}
.edit-toolbar {
  display: flex;
  justify-content: flex-end;
}
.edit-area {
  flex: 1;
  min-height: 0;
}
.edit-area :deep(.el-textarea__inner) {
  resize: none;
  font-family: Consolas, "Microsoft YaHei", monospace;
  line-height: 1.5;
}
.edit-hint {
  flex-shrink: 0;
  font-size: 12px;
  color: #909399;
}
.more {
  margin: 6px 0 0;
  text-align: center;
  font-size: 12px;
  color: #909399;
}
</style>
