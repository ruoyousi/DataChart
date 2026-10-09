import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [vue()],
  // 使用相对路径，确保 file:// 直接打开和 Tauri 内嵌都能正确加载资源
  base: "./",

  // 关闭开发时的清屏，方便观察 Tauri 日志
  clearScreen: false,

  server: {
    port: 1420,
    strictPort: true,
    watch: {
      // 不监听 src-tauri，避免 Rust 变更触发前端热重载
      ignored: ["**/src-tauri/**"],
    },
  },

  // Tauri 前端构建产物
  build: {
    target: "es2021",
  },
});
