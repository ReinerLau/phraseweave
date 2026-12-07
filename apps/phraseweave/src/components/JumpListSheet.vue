<script setup lang="ts">
import type { ContentMode, LessonItem } from "../lib/types";

import { computed, nextTick, ref, watch } from "vue";

import { itemBadge } from "../lib/format";

const props = defineProps<{
  open: boolean;
  items: LessonItem[];
  mode: ContentMode;
  currentIndex: number;
}>();

const emit = defineEmits<{ close: []; select: [index: number] }>();

const panel = ref<HTMLElement>();
const listBody = ref<HTMLElement>();

const title = computed(() => (props.mode === "sentence" ? "完整句列表" : "全部分句列表"));
const displayIndex = computed(() =>
  props.items.length ? Math.min(props.items.length, props.currentIndex + 1) : 0,
);

function badge(item: LessonItem) {
  return itemBadge(item.kind, item.segmentIndex, item.segmentCount);
}

function rowLabel(item: LessonItem, index: number) {
  const current = index === props.currentIndex ? "，当前" : "";
  return `第 ${index + 1} 条，${badge(item)}，${item.english}${current}`;
}

async function focusCurrentRow() {
  await nextTick();
  panel.value?.focus();
  const row = listBody.value?.querySelector<HTMLElement>(`[data-index="${props.currentIndex}"]`);
  if (row && typeof row.scrollIntoView === "function") {
    row.scrollIntoView({ block: "center" });
  }
}

watch(
  () => props.open,
  (open) => {
    if (open) void focusCurrentRow();
  },
  { immediate: true },
);
</script>

<template>
  <Transition name="sheet">
    <div
      v-if="open"
      class="sheet-backdrop"
      role="presentation"
      @click.self="emit('close')"
      @keydown.esc="emit('close')"
    >
      <section
        ref="panel"
        class="sheet-panel jump-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="jump-list-title"
        tabindex="-1"
      >
        <header class="sheet-header">
          <div>
            <p class="eyebrow">跳到</p>
            <h2 id="jump-list-title">{{ title }}</h2>
          </div>
          <button
            type="button"
            class="icon-button"
            aria-label="关闭句子列表"
            @click="emit('close')"
          >
            <span aria-hidden="true">×</span>
          </button>
        </header>

        <div
          ref="listBody"
          class="sheet-body jump-body"
        >
          <template v-if="items.length">
            <p class="jump-note">共 {{ items.length }} 条 · 当前第 {{ displayIndex }} 条</p>
            <p class="jump-hint">列表显示英文原文，仅用于定位。</p>

            <ol class="jump-list">
              <li
                v-for="(item, index) in items"
                :key="item.id"
              >
                <button
                  type="button"
                  class="jump-row"
                  :class="{ 'is-current': index === currentIndex }"
                  :data-index="index"
                  :aria-current="index === currentIndex ? 'true' : undefined"
                  :aria-label="rowLabel(item, index)"
                  @click="emit('select', index)"
                >
                  <span
                    class="jump-index"
                    aria-hidden="true"
                    >{{ index + 1 }}</span
                  >
                  <span class="jump-content">
                    <span class="jump-meta">
                      <span class="jump-badge">{{ badge(item) }}</span>
                      <span
                        v-if="index === currentIndex"
                        class="jump-current"
                        >当前</span
                      >
                    </span>
                    <span
                      class="jump-english"
                      lang="en"
                      >{{ item.english }}</span
                    >
                  </span>
                </button>
              </li>
            </ol>
          </template>

          <p
            v-else
            class="jump-empty"
          >
            这门课程没有可跳转的条目。
          </p>
        </div>
      </section>
    </div>
  </Transition>
</template>
