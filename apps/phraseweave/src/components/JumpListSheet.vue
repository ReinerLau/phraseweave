<script setup lang="ts">
import type { ContentMode, LessonItem } from "../lib/types";

import { computed, nextTick, ref, watch } from "vue";

import { itemBadge } from "../lib/format";
import Icon from "./Icon.vue";

const props = defineProps<{
  open: boolean;
  items: LessonItem[];
  mode: ContentMode;
  currentIndex: number;
}>();

const emit = defineEmits<{ close: []; select: [index: number] }>();

const panel = ref<HTMLElement>();
const listBody = ref<HTMLElement>();
const searchInput = ref<HTMLInputElement>();
const query = ref("");

const title = computed(() => (props.mode === "sentence" ? "完整句列表" : "全部分句列表"));
const displayIndex = computed(() =>
  props.items.length ? Math.min(props.items.length, props.currentIndex + 1) : 0,
);
const hasQuery = computed(() => query.value.trim().length > 0);
const results = computed(() => {
  const needle = query.value.trim().toLowerCase();
  return props.items
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => !needle || item.english.toLowerCase().includes(needle));
});

function badge(item: LessonItem) {
  return itemBadge(item.kind, item.segmentIndex, item.segmentCount);
}

function rowLabel(item: LessonItem, index: number) {
  const current = index === props.currentIndex ? "，当前" : "";
  return `第 ${index + 1} 条，${badge(item)}，${item.english}${current}`;
}

function scrollCurrentIntoView() {
  const row = listBody.value?.querySelector<HTMLElement>(`[data-index="${props.currentIndex}"]`);
  if (row && typeof row.scrollIntoView === "function") {
    row.scrollIntoView({ block: "center" });
  }
}

async function focusCurrentRow() {
  await nextTick();
  panel.value?.focus();
  scrollCurrentIntoView();
}

async function clearSearch() {
  query.value = "";
  await nextTick();
  searchInput.value?.focus();
}

function onSearchEscape(event: KeyboardEvent) {
  if (!hasQuery.value) return;
  event.preventDefault();
  event.stopPropagation();
  void clearSearch();
}

function jumpToFirstResult() {
  if (!hasQuery.value) return;
  const first = results.value[0];
  if (first) emit("select", first.index);
}

watch(query, async () => {
  await nextTick();
  if (!listBody.value) return;
  if (hasQuery.value) {
    listBody.value.scrollTop = 0;
    return;
  }
  scrollCurrentIntoView();
});

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    query.value = "";
    void focusCurrentRow();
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
          class="jump-search"
          role="search"
        >
          <Icon
            name="search"
            :size="17"
          />
          <input
            ref="searchInput"
            v-model="query"
            type="search"
            class="jump-search-input"
            placeholder="搜索英文原文"
            aria-label="搜索英文原文"
            :aria-controls="results.length ? 'jump-list-results' : undefined"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            inputmode="search"
            enterkeyhint="go"
            @keydown.enter.prevent="jumpToFirstResult"
            @keydown.esc="onSearchEscape"
          />
          <button
            v-if="query"
            type="button"
            class="jump-search-clear"
            aria-label="清除搜索"
            @click="clearSearch"
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>

        <div
          ref="listBody"
          class="sheet-body jump-body"
        >
          <template v-if="items.length">
            <p
              class="jump-note"
              aria-live="polite"
            >
              <template v-if="hasQuery"
                >找到 {{ results.length }} 条 · 共 {{ items.length }} 条</template
              >
              <template v-else>共 {{ items.length }} 条 · 当前第 {{ displayIndex }} 条</template>
            </p>
            <p class="jump-hint">列表显示英文原文；搜索按原文筛选，点一行跳过去。</p>

            <ol
              v-if="results.length"
              id="jump-list-results"
              class="jump-list"
            >
              <li
                v-for="result in results"
                :key="result.item.id"
              >
                <button
                  type="button"
                  class="jump-row"
                  :class="{ 'is-current': result.index === currentIndex }"
                  :data-index="result.index"
                  :aria-current="result.index === currentIndex ? 'true' : undefined"
                  :aria-label="rowLabel(result.item, result.index)"
                  @click="emit('select', result.index)"
                >
                  <span
                    class="jump-index"
                    aria-hidden="true"
                    >{{ result.index + 1 }}</span
                  >
                  <span class="jump-content">
                    <span class="jump-meta">
                      <span class="jump-badge">{{ badge(result.item) }}</span>
                      <span
                        v-if="result.index === currentIndex"
                        class="jump-current"
                        >当前</span
                      >
                    </span>
                    <span
                      class="jump-english"
                      lang="en"
                      >{{ result.item.english }}</span
                    >
                  </span>
                </button>
              </li>
            </ol>

            <p
              v-else
              class="jump-empty"
            >
              没有找到匹配的句子。
            </p>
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
