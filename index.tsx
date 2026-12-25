// 少年歌行 · 红白机 — 原生壳：读存档 → WebView 全屏游戏 → 关闭后回收存档
// 游戏本体基于开源 Alienix + Retroix（MIT）移植，见 LICENSE.md 与 build.py
import { Script } from "scripting"
import { GAME_HTML } from "./game-html"

const SAVE_STORAGE_KEY = "whale-nes-save-v1"

declare const Storage: {
  get<T>(key: string): T | undefined
  set(key: string, value: unknown): void
}
declare const WebViewController: new () => {
  loadHTML(html: string): Promise<void>
  present(options: { fullscreen: boolean; navigationTitle: string }): Promise<void>
  evaluateJavaScript(script: string): Promise<unknown>
}

function loadInitialSave(): string {
  try {
    const saved = Storage.get<string>(SAVE_STORAGE_KEY)
    if (typeof saved === "string" && saved.trim().startsWith("{")) {
      JSON.parse(saved)
      return saved
    }
  } catch {}
  return "{}"
}

function persistSave(raw: unknown): void {
  if (typeof raw !== "string" || !raw.trim().startsWith("{")) return
  try {
    JSON.parse(raw)
    Storage.set(SAVE_STORAGE_KEY, raw)
  } catch {}
}

async function main() {
  const controller = new WebViewController()
  try {
    const html = GAME_HTML.replace("__YUEHUA_SAVE_JSON__", loadInitialSave())
    await controller.loadHTML(html)
    await controller.present({ fullscreen: true, navigationTitle: "少年歌行 · 红白机" })
    try {
      const latest = await controller.evaluateJavaScript(
        "return typeof window.__EXPORT_SAVE__ === 'function' ? window.__EXPORT_SAVE__() : null"
      )
      persistSave(latest)
    } catch {}
  } finally {
    Script.exit()
  }
}

main()
