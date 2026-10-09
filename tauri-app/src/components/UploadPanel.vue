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
    <el-card v-if="store.fileName" shadow="never" class="file-card">
      <div class="file-info">
        <el-icon :size="22" color="var(--el-color-primary)"><Document /></el-icon>
        <div class="meta">
          <p class="name">{{ store.fileName }}</p>
          <p class="size">{{ store.fileSize }}</p>
        </div>
        <el-button text type="danger" @click="removeFile">
          <el-icon class="btn-icon"><Delete /></el-icon>
          {{ t("upload.remove") }}
        </el-button>
      </div>
    </el-card>

    <!-- 数据预览 -->
    <div v-if="store.table" class="preview">
      <h3>
        <el-icon><DataAnalysis /></el-icon>
        {{ t("upload.dataPreview") }}
      </h3>
      <el-table :data="previewRows" size="small" border max-height="280">
        <el-table-column
          v-for="(col, i) in header"
          :key="i"
          :prop="String(i)"
          :label="col"
          min-width="90"
          show-overflow-tooltip
        />
      </el-table>
      <p v-if="moreRows > 0" class="more">{{ t("upload.moreRows", { n: moreRows }) }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { UploadFile } from "element-plus";
import { store } from "../composables/store";
import { handleFile, removeFile } from "../composables/useFileUpload";

const { t } = useI18n();
const accept = ".xlsx,.xls,.csv";

async function onChange(file: UploadFile) {
  if (file.raw) {
    await handleFile(file.raw);
  }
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
.preview h3 {
  margin: 4px 0 8px;
  font-size: 15px;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 6px;
}
.more {
  margin: 6px 0 0;
  text-align: center;
  font-size: 12px;
  color: #909399;
}
</style>
