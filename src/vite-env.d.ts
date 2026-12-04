/// <reference types="vite/client" />

/** A file shipped beside the page (the `separate-files` plugin in vite.config.ts): its path, or a data URL in dev. */
declare module "*?separate" {
  const url: string;
  export default url;
}
