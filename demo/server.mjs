import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.DEMO_PORT || 8081);

createServer(async (_req, res) => {
  try {
    const html = await readFile(join(dir, "index.html"));
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.end(html);
  } catch {
    res.statusCode = 500;
    res.end("failed to load demo page");
  }
}).listen(port, () => {
  console.log(`demo page on http://localhost:${port}`);
});
