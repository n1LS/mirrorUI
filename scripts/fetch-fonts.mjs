// Downloads the font PNGs from n1LS/copingTracker into src/assets.
// On network failure, keeps the existing committed files and warns.
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const BASE = "https://raw.githubusercontent.com/n1LS/copingTracker/main/tools/fonts/";
const FILES = ["font_bold.png", "font_graphics.png", "font_light.png"];
const OUT = new URL("../src/assets/", import.meta.url);

for (const name of FILES) {
  try {
    const res = await fetch(BASE + name);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    // PNG signature check
    if (buf.length < 8 || buf.readUInt32BE(0) !== 0x89504e47) throw new Error("not a PNG");
    await writeFile(new URL(name, OUT), buf);
    console.log(`updated ${fileURLToPath(new URL(name, OUT))}`);
  } catch (e) {
    console.warn(`warning: could not update ${name} (${e.message}); using existing file`);
  }
}
