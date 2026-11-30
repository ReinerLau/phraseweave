<script setup lang="ts">
import { computed, ref, watch } from "vue";

import type { LessonItem } from "../lib/types";
import { itemBadge } from "../lib/format";

const props = defineProps<{
  item?: LessonItem;
  alwaysShowEnglish: boolean;
  alwaysShowChinese: boolean;
  playing: boolean;
}>();

const peekEnglish = ref(false);
const peekChinese = ref(false);

const badge = computed(() =>
  props.item ? itemBadge(props.item.kind, props.item.segmentIndex, props.item.segmentCount) : "",
);

const englishVisible = computed(() => props.alwaysShowEnglish || peekEnglish.value);
const chineseVisible = computed(() => props.alwaysShowChinese || peekChinese.value);

const hint = computed(() => {
  if (props.alwaysShowEnglish && props.alwaysShowChinese) return "设置中常驻显示";
  if (peekEnglish.value || peekChinese.value) return "切句后自动收起";
  return "可临时查看";
});

watch(
  () => props.item?.id,
  () => {
    peekEnglish.value = false;
    peekChinese.value = false;
  },
);

watch(
  () => props.alwaysShowEnglish,
  (enabled) => {
    if (enabled) peekEnglish.value = false;
  },
);

watch(
  () => props.alwaysShowChinese,
  (enabled) => {
    if (enabled) peekChinese.value = false;
  },
);

function toggleEnglish() {
  peekEnglish.value = !peekEnglish.value;
}

function toggleChinese() {
  peekChinese.value = !peekChinese.value;
}
</script>

<template>
  <section
    v-if="item"
    class="subtitle-card"
    :class="{ 'is-playing': playing }"
  >
    <div class="subtitle-meta">
      <span class="subtitle-badge">{{ badge }}</span>
      <span class="subtitle-hint">{{ hint }}</span>
    </div>

    <div
      v-if="!englishVisible && !chineseVisible"
      class="subtitle-masked"
    >
      <p class="subtitle-masked-title">原文和中文已隐藏</p>
      <p class="subtitle-masked-note">先盲听，需要时点下面的按钮</p>
    </div>

    <p
      v-if="englishVisible"
      class="subtitle-english"
      lang="en"
    >
      {{ item.english }}
    </p>

    <p
      v-if="chineseVisible && item.chinese"
      class="subtitle-chinese"
      lang="zh-CN"
    >
      {{ item.chinese }}
    </p>
    <p
      v-else-if="chineseVisible"
      class="subtitle-chinese is-muted"
      lang="zh-CN"
    >
      （无译文）
    </p>

    <div
      v-if="!alwaysShowEnglish || !alwaysShowChinese"
      class="subtitle-reveal"
    >
      <button
        v-if="!alwaysShowEnglish"
        type="button"
        class="ghost-button compact"
        @click="toggleEnglish"
      >
        {{ peekEnglish ? "收起原文" : "看原文" }}
      </button>
      <button
        v-if="!alwaysShowChinese"
        type="button"
        class="ghost-button compact"
        @click="toggleChinese"
      >
        {{ peekChinese ? "收起中文" : "看中文" }}
      </button>
    </div>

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
