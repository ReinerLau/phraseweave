<script setup lang="ts">
import { computed } from "vue";

import type { LessonItem } from "../lib/types";
import { itemBadge } from "../lib/format";

const props = defineProps<{
  item?: LessonItem;
  showChinese: boolean;
  playing: boolean;
}>();

const emit = defineEmits<{ toggleChinese: [] }>();

const badge = computed(() =>
  props.item ? itemBadge(props.item.kind, props.item.segmentIndex, props.item.segmentCount) : "",
);

function activate() {
  emit("toggleChinese");
}
</script>

<template>
  <section
    v-if="item"
    class="subtitle-card"
    :class="{ 'is-playing': playing }"
    role="button"
    tabindex="0"
    :aria-label="showChinese ? '隐藏中文翻译' : '显示中文翻译'"
    @click="activate"
    @keydown.enter.prevent="activate"
    @keydown.space.prevent="activate"
  >
    <div class="subtitle-meta">
      <span class="subtitle-badge">{{ badge }}</span>
      <span class="subtitle-hint">{{ showChinese ? "点击隐藏中文" : "点击显示中文" }}</span>
    </div>
    <p
      class="subtitle-english"
      lang="en"
    >
      {{ item.english }}
    </p>
    <p
      v-if="showChinese && item.chinese"
      class="subtitle-chinese"
      lang="zh-CN"
    >
      {{ item.chinese }}
    </p>
    <p
      v-else-if="showChinese"
      class="subtitle-chinese is-muted"
      lang="zh-CN"
    >
      （无译文）
    </p>
    <div
      class="subtitle-status"
      aria-hidden="true"
    >
      <span
        v-if="playing"
        class="sound-wave"
        ><i></i><i></i><i></i><i></i
      ></span>
      <span
        v-else
        class="sound-idle"
        >点击开始后循环</span
      >
    </div>
  </section>
  <section
    v-else
    class="subtitle-card is-empty"
  >
    <p class="subtitle-english">这一组没有可朗读的内容。</p>
  </section>
</template>
