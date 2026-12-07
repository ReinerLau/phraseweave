import { registerSW } from "virtual:pwa-register";
import { createApp } from "vue";

import App from "./App.vue";
import { initAudioDebug } from "./lib/audioDebug";

import "./styles.css";

initAudioDebug();
registerSW({ immediate: true });

createApp(App).mount("#app");
