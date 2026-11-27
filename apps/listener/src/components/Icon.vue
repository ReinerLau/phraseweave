<script setup lang="ts">
import { computed } from "vue";

const props = withDefaults(
  defineProps<{
    name:
      | "play"
      | "pause"
      | "next"
      | "prev"
      | "settings"
      | "help"
      | "import"
      | "trash"
      | "back"
      | "loop"
      | "check"
      | "close"
      | "warning";
    size?: number;
  }>(),
  { size: 22 },
);

const paths: Record<string, string> = {
  play: "M8 5.5v13l11-6.5-11-6.5Z",
  pause: "M7 5h4v14H7V5Zm6 0h4v14h-4V5Z",
  next: "M6 5.5v13l9-6.5-9-6.5Zm11 0h2v13h-2v-13Z",
  prev: "M18 5.5v13l-9-6.5 9-6.5ZM5 5.5h2v13H5v-13Z",
  settings:
    "M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Zm8.5 3.5c0 .5 0 .9-.1 1.3l2 1.6-2 3.4-2.4-1a7.7 7.7 0 0 1-2.2 1.3l-.4 2.5h-4l-.4-2.5a7.7 7.7 0 0 1-2.2-1.3l-2.4 1-2-3.4 2-1.6a8.6 8.6 0 0 1 0-2.6l-2-1.6 2-3.4 2.4 1a7.7 7.7 0 0 1 2.2-1.3l.4-2.5h4l.4 2.5a7.7 7.7 0 0 1 2.2 1.3l2.4-1 2 3.4-2 1.6c.1.4.1.8.1 1.3Z",
  help: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 14.6a1.2 1.2 0 1 1 0-2.4 1.2 1.2 0 0 1 0 2.4Zm1.7-5.3c-.9.7-1.2 1.1-1.2 1.9h-2c0-1.5.5-2.2 1.7-3 .9-.7 1.2-1.1 1.2-1.8 0-.8-.6-1.3-1.4-1.3-.9 0-1.5.5-1.6 1.4H8.5c.1-1.9 1.5-3.1 3.5-3.1 2 0 3.4 1.1 3.4 2.8 0 1.1-.5 1.8-1.7 2.6Z",
  import: "M12 3v11m0 0 4-4m-4 4-4-4M5 17v2.5h14V17",
  trash: "M5 7h14M9 7V4.5h6V7m-8 0 1 13h8l1-13M10 10.5v6m4-6v6",
  back: "M15 5l-7 7 7 7",
  loop: "M7 8a5 5 0 0 1 8.5-2.5L18 8m0 0V4m0 4h-4M17 16a5 5 0 0 1-8.5 2.5L6 16m0 0v4m0-4h4",
  check: "M5 12.5 10 17l9-10",
  close: "M6 6l12 12M18 6 6 18",
  warning: "M12 4 3 20h18L12 4Zm0 6v5m0 3v.5",
};

const filled = computed(() => ["play", "pause", "next", "prev"].includes(props.name));
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    :fill="filled ? 'currentColor' : 'none'"
    :stroke="filled ? 'none' : 'currentColor'"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path :d="paths[name]" />
  </svg>
</template>
