<script setup lang="ts">
import type { Lesson } from "../lib/types";

import EmptyState from "./EmptyState.vue";
import Icon from "./Icon.vue";
import LessonCard from "./LessonCard.vue";

defineProps<{
  lessons: Lesson[];
  busy: boolean;
}>();

const emit = defineEmits<{
  open: [lesson: Lesson];
  remove: [lesson: Lesson];
  import: [];
  settings: [];
  help: [];
}>();
</script>

<template>
  <div class="catalog-view">
    <header class="app-header">
      <div class="brand">
        <span
          class="brand-mark"
          aria-hidden="true"
          ><Icon
            name="loop"
            :size="20"
        /></span>
        <span>Phraseweave</span>
      </div>
      <div class="header-actions">
        <button
          type="button"
          class="icon-button"
          aria-label="使用说明"
          @click="emit('help')"
        >
          <Icon
            name="help"
            :size="21"
          />
        </button>
        <button
          type="button"
          class="icon-button"
          aria-label="设置"
          @click="emit('settings')"
        >
          <Icon
            name="settings"
            :size="21"
          />
        </button>
      </div>
    </header>

    <main class="catalog-main">
      <section class="catalog-intro">
        <p class="eyebrow">拆句 · Kokoro</p>
        <h1>一句一句，<br /><em>听进脑子里。</em></h1>
        <p class="catalog-lead">
          完整句或全部分句，循环到你说“下一句”。速度可调，每遍之间自动留出跟读时间；
          所有课程只保存在这台设备。
        </p>
        <div class="catalog-cta-row">
          <button
            type="button"
            class="primary-button import-cta"
            :disabled="busy"
            @click="emit('import')"
          >
            <Icon
              name="import"
              :size="20"
            />
            {{ busy ? "正在读取…" : "导入课程包" }}
          </button>
          <span class="local-note">本地导入 · 无账号 · 可离线</span>
        </div>
      </section>

      <div class="catalog-scroll">
        <EmptyState
          v-if="lessons.length === 0"
          @import="emit('import')"
        />

        <section
          v-else
          class="lesson-list"
          aria-label="课程列表"
        >
          <div class="section-heading">
            <h2>课程</h2>
            <span>{{ lessons.length }} 个</span>
          </div>
          <LessonCard
            v-for="(lesson, index) in lessons"
            :key="lesson.id"
            :lesson="lesson"
            :index="index"
            @open="emit('open', $event)"
            @remove="emit('remove', $event)"
          />
        </section>

        <footer class="catalog-footer">
          <p>课程内容不会上传到服务器；公开的只有这个空应用壳。</p>
        </footer>
      </div>
    </main>
  </div>
</template>
