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
      | "chevron"
      | "loop"
      | "list"
      | "search"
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
    "M20.99 14.92L19.02 18.32L16.63 17.32L14.3 18.67L13.96 21.24L10.04 21.24L9.7 18.67L7.37 17.32L4.98 18.32L3.01 14.92L5.08 13.35L5.08 10.65L3.01 9.08L4.98 5.68L7.37 6.68L9.7 5.33L10.04 2.76L13.96 2.76L14.3 5.33L16.63 6.68L19.02 5.68L20.99 9.08L18.92 10.65L18.92 13.35ZM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z",
  help: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M9.1 9.3a2.9 2.9 0 0 1 5.8 0c0 1.4-.6 2.1-1.4 2.8-.9.6-1.5 1-1.5 1.5M12 17v.01",
  import: "M12 3v11m0 0 4-4m-4 4-4-4M5 17v2.5h14V17",
  trash: "M5 7h14M9 7V4.5h6V7m-8 0 1 13h8l1-13M10 10.5v6m4-6v6",
  back: "M15 5l-7 7 7 7",
  chevron: "M9 6l6 6-6 6",
  loop: "M7 8a5 5 0 0 1 8.5-2.5L18 8m0 0V4m0 4h-4M17 16a5 5 0 0 1-8.5 2.5L6 16m0 0v4m0-4h4",
  list: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm5.3 12.3L21 21",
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
