# 歡樂打地鼠專案規範 (ANTIGRAVITY.md)

## 📌 專案定位
專為手機瀏覽器與親子共玩設計的 HTML5 打地鼠（Whack-a-Mole）PWA 小遊戲。
核心特色：
- **年齡／難度分級**：3–5 歲（初級）、5–8 歲（中級）、成人（進階）。
- **盤面自由切換**：支援 `2×2`、`3×3`、`4×4`、`5×5` 洞口佈局，任何年齡皆可自由挑戰更高密度盤面。
- **純前端零依賴**：HTML5 + CSS Grid + Web Audio API 可愛即時音效，並支援 PWA 全螢幕安裝與離線遊玩。

## 🧱 技術架構
- `index.html`：入口選單（分級與盤面選擇）、HUD 計時／積分列、結算與暫停覆蓋層
- `css/style.css`：草地主題 UI、洞口彈出與敲擊動畫、防誤觸設定（`touch-action: none`）
- `js/audio.js`：Web Audio API 即時合成音效（地鼠冒出、敲擊命中、金色地鼠、炸彈、倒數與結算）
- `js/game.js`：難度參數表、盤面生成器、地鼠生命週期排程與觸控判定
- `manifest.webmanifest` / `sw.js`：PWA 安裝設定與 `Network-First` 自動更新離線快取

## ⚠️ 開發注意事項
1. 遊戲操作全程使用 Pointer Events（`pointerdown`），確保手機多指與快速點擊零延遲。
2. 每次收工請同步更新 `NOTES.md`，確認無敏感資料後再 commit & push。
