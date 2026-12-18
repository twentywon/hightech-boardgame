import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import { packGlb, PACKED_MIME } from "../scripts/pack-glb.mjs";
import { separateFile } from "../scripts/separate-files.mjs";
import { fileBytes, pictureUrl, preload, preloaded } from "../src/engine/assets";
import { unpack } from "../src/engine/packed";

/*
 * Files shipped beside the page (models and pictures): how a build names them, how the page fetches them
 * before its table is laid and reads them synchronously afterwards, and how scripts/export-html.mjs ships them (a
 * folder by default, one file with EXPORT_ONE_FILE=1).
 */
const GLB = "src/assets/models/claw/toy0.glb",
  WEBP = "src/assets/models/claw/toy0.webp";

describe("separate files (scripts/separate-files.mjs, src/engine/assets.ts)", () => {
  it("are named by their path and their bytes, a GLB packed losslessly and a picture as it is", () => {
    const glb = separateFile(resolve(GLB), readFileSync(GLB), resolve("src/assets")),
      webp = separateFile(resolve(WEBP), readFileSync(WEBP), resolve("src/assets"));
    expect(glb.fileName).toMatch(/^assets\/models\/claw\/toy0-[0-9a-f]{8}\.pglb$/);
    expect(glb.mime).toBe(PACKED_MIME);
    expect(glb.source.equals(packGlb(readFileSync(GLB)))).toBe(true);
    expect(webp.fileName).toMatch(/^assets\/models\/claw\/toy0-[0-9a-f]{8}\.webp$/);
    expect(webp.mime).toBe("image/webp");
    expect(webp.source.equals(readFileSync(WEBP))).toBe(true);
    // A new version is a new name, so a browser never keeps an old one.
    const changed = Buffer.from(readFileSync(WEBP));
    changed[changed.length - 1] ^= 1;
    expect(separateFile(resolve(WEBP), changed, resolve("src/assets")).fileName).not.toBe(webp.fileName);
  });

  it("are fetched once with XMLHttpRequest (file:// answers status 0), then read synchronously", async () => {
    const glb = separateFile(resolve(GLB), readFileSync(GLB), resolve("src/assets")),
      webp = separateFile(resolve(WEBP), readFileSync(WEBP), resolve("src/assets"));
    const served = new Map<string, Buffer>([
      [glb.fileName, glb.source],
      [webp.fileName, webp.source],
    ]);
    const asked: string[] = [];
    let failing = true;
    class FakeRequest {
      url = "";
      status = 0;
      response: ArrayBuffer | null = null;
      responseType = "";
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      open(_method: string, url: string) {
        this.url = url;
      }
      send() {
        asked.push(this.url);
        setTimeout(() => {
          const body = served.get(this.url);
          if (this.url.endsWith(".webp") && failing) return this.onerror?.();
          if (!body) return this.onerror?.();
          this.response = body.buffer.slice(body.byteOffset, body.byteOffset + body.length) as ArrayBuffer;
          this.onload?.();
        });
      }
    }
    vi.stubGlobal("XMLHttpRequest", FakeRequest);
    try {
      expect(() => unpack(glb.fileName)).toThrow(/not preloaded/);
      expect(preloaded([glb.fileName, "data:image/webp;base64,AA=="])).toBe(false);
      // A failure is told, and the file is asked for again the next time.
      await expect(preload([glb.fileName, webp.fileName])).rejects.toThrow();
      failing = false;
      const steps: [number, number][] = [];
      await preload([glb.fileName, webp.fileName, "data:image/webp;base64,AA=="], (done, total) => steps.push([done, total]));
      expect(steps.at(-1)).toEqual([2, 2]);
      expect(preloaded([glb.fileName, webp.fileName])).toBe(true);
      expect(Buffer.from(unpack(glb.fileName)).equals(readFileSync(GLB))).toBe(true);
      expect(fileBytes(glb.fileName)!.length).toBe(glb.source.length);
      expect(pictureUrl(webp.fileName)).toMatch(/^blob:/);
      expect(pictureUrl("data:image/webp;base64,AA==")).toBe("data:image/webp;base64,AA==");
      const before = asked.length;
      await preload([glb.fileName, webp.fileName]);
      expect(asked.length).toBe(before);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("export (scripts/export-html.mjs)", () => {
  const root = mkdtempSync(join(tmpdir(), "wtg-export-"));
  afterAll(() => rmSync(root, { recursive: true, force: true }));
  const model = separateFile(resolve(GLB), readFileSync(GLB), resolve("src/assets")),
    picture = separateFile(resolve(WEBP), readFileSync(WEBP), resolve("src/assets"));
  function build() {
    rmSync(root, { recursive: true, force: true });
    mkdirSync(join(root, "assets/models/claw"), { recursive: true });
    writeFileSync(
      join(root, "index.html"),
      '<!doctype html><html><head><script type="module" crossorigin src="./assets/index-a.js"></script><link rel="stylesheet" crossorigin href="./assets/index-b.css"></head><body></body></html>',
    );
    writeFileSync(
      join(root, "assets/index-a.js"),
      `const w=new Worker(new URL(new URL(\`worker-c.js\`,import.meta.url).href,\`\`+import.meta.url),{type:\`module\`});const m=\`${model.fileName}\`,p=\`${picture.fileName}\`;`,
    );
    writeFileSync(join(root, "assets/worker-c.js"), "self.onmessage=()=>{};");
    writeFileSync(join(root, "assets/index-b.css"), "body{margin:0}");
    writeFileSync(join(root, model.fileName), model.source);
    writeFileSync(join(root, picture.fileName), picture.source);
    for (const n of ["chess", "cards", "sound", "emoji", "textures", "map", "qr", "models"]) writeFileSync(join(root, `${n}-license.txt`), `${n} notice`);
  }
  const run = (env: Record<string, string> = {}) =>
    execFileSync(process.execPath, ["scripts/export-html.mjs"], { env: { ...process.env, EXPORT_DIR: root, EXPORT_NAME: "page.html", ...env }, stdio: "pipe" });

  it("by default writes a folder: the page with its code inside, and the separate files beside it, byte for byte", () => {
    build();
    mkdirSync(join(root, "page/assets"), { recursive: true });
    writeFileSync(join(root, "page/assets/stale.pglb"), "old");
    run();
    const html = readFileSync(join(root, "page/index.html"), "utf8");
    expect(html).toContain("<script type=\"module\">");
    expect(html).toContain("<style>body{margin:0}</style>");
    expect(html).not.toContain("qr notice");
    expect(html).toContain("map notice");
    expect(html).toContain("models notice");
    expect(html).toContain(`\`${model.fileName}\``);
    expect(html).not.toContain("data:image/webp");
    expect(readFileSync(join(root, "page", model.fileName)).equals(model.source)).toBe(true);
    expect(readFileSync(join(root, "page", picture.fileName)).equals(picture.source)).toBe(true);
    // Made afresh: nothing of an earlier export stays, and neither the script nor the Worker is copied.
    expect(existsSync(join(root, "page/assets/stale.pglb"))).toBe(false);
    expect(readdirSync(join(root, "page/assets"))).toEqual(["models"]);
    expect(existsSync(join(root, "page.html"))).toBe(false);
  });

  it("with EXPORT_ONE_FILE=1 writes the one html, the separate files inside as data URLs", () => {
    build();
    run({ EXPORT_ONE_FILE: "1" });
    const html = readFileSync(join(root, "page.html"), "utf8");
    expect(html).toContain(`"data:${PACKED_MIME};base64,${model.source.toString("base64")}"`);
    expect(html).toContain(`"data:image/webp;base64,${picture.source.toString("base64")}"`);
    expect(html).not.toContain("assets/models");
  });

  it("refuses a build file the code does not ask for, and a file the code asks for that is missing", () => {
    build();
    writeFileSync(join(root, "assets/models/claw/extra-00000000.webp"), "x");
    expect(() => run()).toThrow(/not one the code asks for/);
    build();
    rmSync(join(root, picture.fileName));
    expect(() => run()).toThrow(/which the build does not have/);
  });
});
