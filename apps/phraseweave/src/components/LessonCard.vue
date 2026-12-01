<script setup lang="ts">
import type { Lesson } from "../lib/types";

import { computed } from "vue";

import { formatBytes, formatDate } from "../lib/format";
import { itemsForMode } from "../lib/pack";
import { clampProgress, loadProgress } from "../lib/progress";
import Icon from "./Icon.vue";

const props = defineProps<{ lesson: Lesson; index: number }>();
const emit = defineEmits<{ open: [lesson: Lesson]; remove: [lesson: Lesson] }>();

const counts = computed(() => ({
  sentence: itemsForMode(props.lesson.items, "sentence").length,
  all: props.lesson.items.length,
}));

const sentenceProgress = computed(() =>
  clampProgress(loadProgress(props.lesson.id, "sentence"), counts.value.sentence),
);
const allProgress = computed(() =>
  clampProgress(loadProgress(props.lesson.id, "all"), counts.value.all),
);

function percent(index: number, count: number) {
  if (count <= 0) return 0;
  return Math.max(0, Math.min(100, ((index + 1) / count) * 100));
}

const statusLabel = computed(() => {
  if (sentenceProgress.value.index > 0 || allProgress.value.index > 0) return "继续";
  return "开始";
});
</script>

<template>
  <article
    class="lesson-card"
    @click="emit('open', lesson)"
  >
    <div class="lesson-card-main">
      <div
        class="lesson-index"
        aria-hidden="true"
      >
        {{ String(index + 1).padStart(2, "0") }}
      </div>
      <div class="lesson-card-copy">
        <h2>{{ lesson.title }}</h2>
        <p class="lesson-meta">
          {{ counts.sentence }} 个完整句 · {{ counts.all }} 个条目 ·
          {{ formatBytes(lesson.totalBytes) }} · {{ formatDate(lesson.importedAt) }}
        </p>
        <div class="lesson-progress">
          <div class="progress-row">
            <span>整句</span>
            <div class="progress-track">
              <i :style="{ width: `${percent(sentenceProgress.index, counts.sentence)}%` }"></i>
            </div>
            <span class="progress-count"
              >{{ sentenceProgress.index + 1 }}/{{ counts.sentence }}</span
            >
          </div>
          <div class="progress-row">
            <span>分句</span>
            <div class="progress-track">
              <i :style="{ width: `${percent(allProgress.index, counts.all)}%` }"></i>
            </div>
            <span class="progress-count">{{ allProgress.index + 1 }}/{{ counts.all }}</span>
          </div>
        </div>
      </div>
      <div class="lesson-actions">
        <button
          type="button"
          class="primary-button compact"
          @click.stop="emit('open', lesson)"
        >
          {{ statusLabel }}
        </button>
        <button
          type="button"
          class="icon-button subtle"
          aria-label="删除课程"
          @click.stop="emit('remove', lesson)"
        >
          <Icon
            name="trash"
            :size="19"
          />
        </button>
      </div>
    </div>
  </article>
</template>
