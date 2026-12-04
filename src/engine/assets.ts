/**
 * Files that ship beside the page instead of inside it (`import.meta.glob(..., { query: "?separate" })`, see the
 * `separate-files` plugin in vite.config.ts and scripts/separate-files.mjs): 시대 전쟁's models and pictures, which
 * would otherwise push the single html past what GitHub takes. In a build each is a relative path under `assets/`
 * (resolved against the page, so the same in `vite preview`, on GitHub Pages and at `file:///android_asset/` in the
 * app); in dev, in tests and in the one-file export (`EXPORT_ONE_FILE=1`) it is a data URL, read as it is.
 *
 * The code that reads them is synchronous (a view is built in one go), so a game fetches its files first with
 * `preload` and reads them afterwards with `fileBytes` (models, through `unpack` in packed.ts) and `pictureUrl`.
 */

const files = new Map<string, Uint8Array>();
const pictures = new Map<string, string>();
const loading = new Map<string, Promise<void>>();

const isPicture = (url: string) => /\.(webp|png|jpe?g)$/i.test(url);
const MIME: Record<string, string> = { webp: "image/webp", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg" };

/** A file's bytes as `preload` fetched them, or undefined when it has not been fetched. */
export function fileBytes(url: string): Uint8Array | undefined {
  return files.get(url);
}

/**
 * The address to give an `<img>` for a picture: the blob URL `preload` made of it (no file:// or cross-origin
 * question for WebGL), or the URL as it is (a data URL, or a picture not preloaded).
 */
export function pictureUrl(url: string): string {
  return pictures.get(url) ?? url;
}

/** Whether every one of these is ready to be read synchronously (data URLs always are). */
export function preloaded(urls: Iterable<string>): boolean {
  for (const url of urls) if (!url.startsWith("data:") && !files.has(url) && !pictures.has(url)) return false;
  return true;
}

/**
 * One file's bytes. XMLHttpRequest rather than fetch: fetch does not read file:// (the app's page lives at
 * file:///android_asset/, and an exported folder may be opened from disk), where a request that worked has status 0.
 */
function load(url: string): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("GET", url);
    request.responseType = "arraybuffer";
    request.onload = () => {
      const ok = request.status === 200 || (request.status === 0 && request.response instanceof ArrayBuffer && request.response.byteLength > 0);
      if (ok) resolve(request.response as ArrayBuffer);
      else reject(new Error(`${url}: ${request.status}`));
    };
    request.onerror = () => reject(new Error(`${url}: could not be read`));
    request.send();
  });
}

/**
 * Fetches every file of the list that is not a data URL and not yet here (models kept as bytes, pictures made blob
 * URLs), telling `progress` how many of them are done. Each is fetched once; one that failed is asked for again the
 * next time.
 */
export async function preload(urls: Iterable<string>, progress?: (done: number, total: number) => void): Promise<void> {
  const wanted = [...new Set(urls)].filter((url) => !url.startsWith("data:"));
  let done = 0;
  const tell = () => progress?.(done, wanted.length);
  tell();
  await Promise.all(
    wanted.map((url) => {
      let job = files.has(url) || pictures.has(url) ? Promise.resolve() : loading.get(url);
      if (!job) {
        job = load(url).then(
          (buffer) => {
            if (isPicture(url)) {
              const ext = url.slice(url.lastIndexOf(".") + 1).toLowerCase();
              pictures.set(url, URL.createObjectURL(new Blob([buffer], { type: MIME[ext] })));
            } else files.set(url, new Uint8Array(buffer));
            loading.delete(url);
          },
          (error) => {
            loading.delete(url);
            throw error;
          },
        );
        loading.set(url, job);
      }
      return job.then(() => {
        done++;
        tell();
      });
    }),
  );
}
