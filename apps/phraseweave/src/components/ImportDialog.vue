<script setup lang="ts">
import type { PackPreview } from "../composables/usePackImport";

import { formatBytes } from "../lib/format";

defineProps<{
  preview: PackPreview | null;
  busy: boolean;
  error: string;
}>();

const emit = defineEmits<{ confirm: []; cancel: [] }>();
</script>

<template>
  <Transition name="fade">
    <div
      v-if="preview"
      class="modal-backdrop"
      role="presentation"
      @click.self="emit('cancel')"
    >
      <section
        class="modal-card import-card"
        role="dialog"
        aria-modal="true"
        aria-label="导入课程包"
      >
        <p class="eyebrow">课程包预览</p>
        <h2>{{ preview.lesson.title }}</h2>
        <p class="import-summary">
          {{ preview.lesson.items.filter((item) => item.kind === "sentence").length }} 个完整句 ·
          {{ preview.lesson.items.length }} 个条目 · {{ formatBytes(preview.totalBytes) }}
        </p>
        <p class="import-file">{{ preview.fileName }}</p>
        <p
          v-if="preview.existing"
          class="import-warning"
        >
          已有同 id 课程“{{ preview.existing.title }}”。导入会替换课程和音频，进度会尽量保留。
        </p>
        <p
          v-if="error"
          class="import-error"
        >
          {{ error }}
        </p>
        <div class="modal-actions">
          <button
            type="button"
            class="ghost-button"
            :disabled="busy"
            @click="emit('cancel')"
          >
            取消
          </button>
          <button
            type="button"
            class="primary-button"
            :disabled="busy"
            @click="emit('confirm')"
          >
            {{ busy ? "正在导入…" : preview.existing ? "替换并导入" : "导入" }}
          </button>
        </div>
      </section>
    </div>
  </Transition>
</template>
