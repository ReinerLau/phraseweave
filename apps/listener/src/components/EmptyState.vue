<script setup lang="ts">
import Icon from "./Icon.vue";

const emit = defineEmits<{ import: [] }>();
</script>

<template>
  <section class="empty-state">
    <div
      class="empty-mark"
      aria-hidden="true"
    >
      <Icon
        name="loop"
        :size="44"
      />
    </div>
    <p class="eyebrow">还没有课程</p>
    <h2>先导入一个课程包</h2>
    <p class="empty-copy">
      课程内容不在本站。你在电脑上生成 <code>.listener.zip</code>，传到 iPhone 后在这里导入；
      原文、译文和音频都只保存在本机。
    </p>
    <ol class="empty-steps">
      <li><span>1</span> 用 <code>julebu-listener</code> 生成课程包</li>
      <li><span>2</span> AirDrop / iCloud 传到 iPhone</li>
      <li><span>3</span> 从“文件”导入并开始循环</li>
    </ol>
    <button
      type="button"
      class="primary-button import-cta"
      @click="emit('import')"
    >
      <Icon
        name="import"
        :size="20"
      />
      导入课程包
    </button>
  </section>
</template>
