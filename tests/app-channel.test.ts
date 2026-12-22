import { afterEach, expect, test, vi } from "vitest";

const page = "file:///android_asset/index.html";

async function launch(href: string, embedded = false) {
  let receive: ((event: object) => void) | undefined;
  const host = {
    top: null as unknown,
    addEventListener: (_: string, listener: typeof receive) => { receive = listener; },
    removeEventListener: () => { receive = undefined; },
  };
  host.top = embedded ? {} : host;
  const activation = { isActive: true };
  vi.stubGlobal("window", host);
  vi.stubGlobal("location", { href });
  vi.stubGlobal("navigator", { userActivation: activation });
  await import("../src/ui/app-update");
  const port = { postMessage: vi.fn(), onmessage: null as null | ((event: {data: string}) => void) };
  const connect = (fields = {}) => receive?.({ isTrusted: true, data: "wtg-android-v1", ports: [port], ...fields });
  return { activation, connect, port };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

test("only the exact, top-level packaged game accepts an Android channel", async () => {
  for (const href of ["https://example.org/", "file:///android_asset/other.html", page + "?intro=1", page]) {
    vi.resetModules();
    const { connect } = await launch(href, href === page);
    connect();
    expect(window.wtgShare).toBeUndefined();
    expect(window.wtgHaptic).toBeUndefined();
  }
});

test("a trusted handoff accepts only a tapped four-digit code and known impacts", async () => {
  const { activation, connect, port } = await launch(page);
  connect({ isTrusted: false });
  connect({ source: {} });
  connect({ ports: [] });
  connect({ data: "update-available" });
  expect(window.wtgShare).toBeUndefined();
  connect();
  connect({ ports: [{ postMessage: vi.fn() }] }); // cannot replace the port
  for (const pin of ["123", "12345", "1234\n", "012x", "１２３４", "download"]) window.wtgShare!.code(pin);
  activation.isActive = false;
  window.wtgShare!.code("0000");
  activation.isActive = true;
  window.wtgShare!.code("0123");
  window.wtgHaptic!.tap("heavy");
  port.onmessage!({ data: "https://example.org/" });
  expect(port.postMessage.mock.calls).toEqual([["share-0123"], ["tap-heavy"]]);
});

test.each(["later", "download"])("update waits for an idle library and respects %s", async choice => {
  const { connect, port } = await launch(page);
  connect();
  let check = () => {};
  let busy = true, library = false;
  const later = { onclick: vi.fn() }, download = { onclick: vi.fn() };
  const dialog = {
    addEventListener: vi.fn(), setAttribute: vi.fn(), showModal: vi.fn(), close: vi.fn(),
    querySelector: (selector: string) => selector === "button" ? later : download,
  };
  vi.stubGlobal("MutationObserver", class {
    constructor(handler: () => void) { check = handler; }
    observe() {}
    disconnect() {}
  });
  vi.stubGlobal("document", {
    body: { append: vi.fn() }, addEventListener: vi.fn(), removeEventListener: vi.fn(),
    createElement: () => dialog, getElementById: vi.fn(),
    querySelector: (selector: string) => selector.includes(".library") ? library : busy,
  });
  port.onmessage!({ data: "update-available" });
  busy = false;
  check();
  expect(dialog.showModal).not.toHaveBeenCalled();
  library = true;
  check();
  expect(dialog.showModal).toHaveBeenCalledOnce();
  download.onclick({ isTrusted: false });
  expect(port.postMessage).not.toHaveBeenCalled();
  if (choice === "later") later.onclick();
  else download.onclick({ isTrusted: true });
  expect(dialog.close).toHaveBeenCalledOnce();
  expect(port.postMessage.mock.calls).toEqual(choice === "later" ? [] : [["download"]]);
});
