<script setup lang="ts">
import type { Lesson } from "../lib/types";

import { computed } from "vue";

import { loadProgress } from "../lib/progress";
import Icon from "./Icon.vue";

const props = defineProps<{ lesson: Lesson }>();
const emit = defineEmits<{ open: [lesson: Lesson] }>();

/**
 * The list is a chooser, not a progress dashboard: the only state it shows is
 * whether the course has been started. Exact position and mode live in the
 * player, which resumes the last-used mode.
 */
const started = computed(() => {
  const sentence = loadProgress(props.lesson.id, "sentence");
  const all = loadProgress(props.lesson.id, "all");
  return sentence.index > 0 || sentence.updatedAt > 0 || all.index > 0 || all.updatedAt > 0;
});

const statusLabel = computed(() => (started.value ? "继续" : "开始"));
</script>

<template>
  <article
    class="lesson-card"
    @click="emit('open', lesson)"
  >
    <h2 class="lesson-card-title">{{ lesson.title }}</h2>
    <button
      type="button"
      class="lesson-open"
      :class="{ 'is-continue': started }"
      :aria-label="`${statusLabel}：${lesson.title}`"
      @click.stop="emit('open', lesson)"
    >
      {{ statusLabel }}
      <Icon
        name="chevron"
        :size="14"
      />
    </button>
  </article>
</template>
