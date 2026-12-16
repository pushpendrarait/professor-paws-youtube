import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";
import { createPluginBundlerPresets } from "@paperclipai/plugin-sdk";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const presets = createPluginBundlerPresets({
  pluginRoot: __dirname,
  manifestEntry: path.join(__dirname, "src", "manifest.ts"),
  workerEntry: path.join(__dirname, "src", "worker.ts"),
  uiEntry: path.join(__dirname, "src", "ui", "index.tsx"),
  outdir: path.join(__dirname, "dist"),
  sourcemap: false,
});

await esbuild.build(presets.esbuild.manifest);
await esbuild.build(presets.esbuild.worker);
if (presets.esbuild.ui) {
  await esbuild.build(presets.esbuild.ui);
}

console.log("Built Paperclip YouTube Studio plugin cleanly into paperclip-plugin/dist/");
