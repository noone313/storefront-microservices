import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base نسبي ليعمل البناء الثابت على GitHub Pages دون تعديل المسار
export default defineConfig({
  plugins: [react()],
  base: "./",
  build: { outDir: "dist" },
});
