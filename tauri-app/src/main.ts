import { createApp } from "vue";
import ElementPlus from "element-plus";
import "element-plus/dist/index.css";
import * as ElementPlusIconsVue from "@element-plus/icons-vue";
import App from "./App.vue";
import { i18n } from "./i18n";
import { store } from "./composables/store";
import "./assets/main.css";

const app = createApp(App);

// 全局注册 Element Plus 图标
for (const [key, component] of Object.entries(ElementPlusIconsVue)) {
  app.component(key, component);
}

app.use(ElementPlus);
app.use(i18n);
app.mount("#app");

// 仅开发/测试构建暴露内部状态，供 e2e 断言 store / i18n（release 构建会被静态剔除，零残留）
if (import.meta.env.DEV) {
  (window as any).__DATACHART__ = { store, i18n };
}

