# 專案筆記 (NOTES.md)

## ✅ 已完成事項（2026-12-19）
- 初始化 `D:\Projects\whack-a-mole` 專案並建立完整架構（`index.html`, `css/style.css`, `js/audio.js`, `js/game.js`）。
- 實作三級年齡難度（3–5 歲初級 / 5–8 歲中級 / 成人進階）與 `2×2`、`3×3`、`4×4`、`5×5` 盤面自由切換。
- 加入 3 秒準備倒數、普通地鼠／金色皇冠地鼠／炸彈機制、連擊特效與 Web Audio API 即時音效。
- 建立專屬地鼠 App 圖示與 PWA（`manifest.webmanifest` + `sw.js` Network-First 自動更新快取），並部署至 GitHub Pages。
- 新增 Web Audio API 歡樂和弦背景音樂（C → G → Am → F 四小節循環，含彈跳貝斯、三和弦伴奏、木琴主旋律與輕快鼓點，依年齡分級調整 BPM），並於 HUD 加入 🔊/🔇 一鍵靜音按鈕。
- 新增炸彈爆炸視覺特效（洞口火光衝擊波、飛散火星、全螢幕紅橘閃光、紅色方形邊框與畫面震動）、低頻爆炸音效並強化扣分提示（5–8 歲 `-15` 分、成人 `-30` 分）。

## 🔜 下一步建議
1. 依小朋友實際試玩手感，微調各年齡層地鼠停留時間（`stayMs`）與同時出現上限（`maxActive`）。
2. 可擴充更多可愛角色造型（例如戴聖誕帽的地鼠、胡蘿蔔獎勵等）。

## 🪨 踩坑與注意事項
- iOS Safari / PWA 不支援 Web Vibration API（`navigator.vibrate` 僅於 Android 生效），iPhone 端需搭配重低音音效與畫面搖晃營造爆炸回饋。
