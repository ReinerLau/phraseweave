<script setup lang="ts">
import type { LessonItem } from "../lib/types";

import { computed, ref, watch } from "vue";

import { itemBadge } from "../lib/format";

const props = defineProps<{
  item?: LessonItem;
  alwaysShowEnglish: boolean;
  alwaysShowChinese: boolean;
  playing: boolean;
  status: string;
}>();

const revealed = ref(false);

const badge = computed(() =>
  props.item ? itemBadge(props.item.kind, props.item.segmentIndex, props.item.segmentCount) : "",
);

const englishVisible = computed(() => props.alwaysShowEnglish || revealed.value);
const chineseVisible = computed(() => props.alwaysShowChinese || revealed.value);

const canReveal = computed(
  () => !revealed.value && (!props.alwaysShowEnglish || !props.alwaysShowChinese),
);

const hint = computed(() => {
  if (props.alwaysShowEnglish && props.alwaysShowChinese) return "设置中常驻显示";
  if (revealed.value) return "切句后自动收起";
  return "点卡片看答案";
});

watch(
  () => props.item?.id,
  () => {
    revealed.value = false;
  },
);

watch([() => props.alwaysShowEnglish, () => props.alwaysShowChinese], () => {
  // A persistent-display change starts a fresh reveal state.
  revealed.value = false;
});

function reveal() {
  if (canReveal.value) revealed.value = true;
}

function onKeydown(event: KeyboardEvent) {
  if (!canReveal.value || (event.key !== "Enter" && event.key !== " ")) return;
  event.preventDefault();
  revealed.value = true;
}
</script>

<template>
  <section
    v-if="item"
    class="subtitle-card"
    :class="{ 'is-playing': playing, 'is-revealable': canReveal }"
    :role="canReveal ? 'button' : undefined"
    :tabindex="canReveal ? 0 : undefined"
    :aria-label="canReveal ? '显示本句原文和中文' : undefined"
    @click="reveal"
    @keydown="onKeydown"
  >
    <div class="subtitle-meta">
      <span class="subtitle-badge">{{ badge }}</span>
      <span class="subtitle-hint">{{ hint }}</span>
    </div>

    <div class="subtitle-card-scroll">
      <div class="subtitle-card-content">
        <div
          v-if="!englishVisible && !chineseVisible"
          class="subtitle-masked"
        >
          <p class="subtitle-masked-title">原文和中文已隐藏</p>
          <p class="subtitle-masked-note">点一下卡片查看本句答案</p>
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
      </div>
    </div>

    <div
      class="subtitle-status"
      aria-hidden="true"
    >
      <span
        class="loop-dot"
        :class="{ 'is-active': playing }"
      ></span>
      <span>{{ status }}</span>
    </div>
  </section>
  <section
    v-else
    class="subtitle-card is-empty"
  >
    <p class="subtitle-english">这一组没有可朗读的内容。</p>
  </section>
</template>
