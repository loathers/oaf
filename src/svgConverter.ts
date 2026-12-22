import puppeteer, { type Browser } from "puppeteer";

const IDLE_TIMEOUT = 60_000;

let browser: Promise<Browser> | null = null;
let idleTimer: ReturnType<typeof setTimeout> | null = null;
let active = 0;

function getBrowser() {
  if (browser) return browser;
  const launching = puppeteer.launch({ args: ["--no-sandbox"] });
  browser = launching;
  void launching.then(
    (b) =>
      b.once("disconnected", () => {
        if (browser === launching) browser = null;
      }),
    () => {
      if (browser === launching) browser = null;
    },
  );
  return launching;
}

function closeWhenIdle() {
  if (idleTimer !== null) clearTimeout(idleTimer);
  idleTimer = setTimeout(async () => {
    idleTimer = null;
    if (active > 0 || !browser) return;
    const closing = browser;
    browser = null;
    try {
      await (await closing).close();
    } catch {
      // Already gone
    }
  }, IDLE_TIMEOUT);
}

export async function renderSvg(svg: string) {
  active++;
  try {
    const page = await (await getBrowser()).newPage();
    try {
      await page.setContent(
        `<!DOCTYPE html><html><head><style>html,body{margin:0;background:transparent}</style></head><body>${svg}</body></html>`,
        { waitUntil: "load" },
      );
      const element = await page.$("svg");
      if (!element) throw new Error("No <svg> element found to render");
      return Buffer.from(
        await element.screenshot({ type: "png", omitBackground: true }),
      );
    } finally {
      await page.close();
    }
  } finally {
    active--;
    closeWhenIdle();
  }
}
