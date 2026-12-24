# my-games 小遊戲合集專案規範 (ANTIGRAVITY.md)

## 📌 專案定位
個人 HTML5 / PWA 小遊戲研發與遊玩合集，整合多款手機優先、即開即玩的瀏覽器小遊戲，並透過 GitHub Pages 公開部署。

### 目前收錄遊戲
1. **`christmas-beat-tap/`（音樂敲磚塊／聖誕節奏方塊）**：四軌道節奏點擊遊戲，支援通關後加速不變調與多聲部 Web Audio API 合成器。（**近期研發重點：音樂與譜面擴充研發**）
2. **`whack-a-mole/`（歡樂打地鼠）**：親子共玩分級打地鼠 PWA 小遊戲，支援 `2×2` 至 `5×5` 盤面自由切換。
3. **`santa-call/`（聖誕老公公來電專線）**：幼兒園通用版親子互動模擬電話，支援填寫姓名與班別、勾選 9 項好習慣、純前端離線語音包免費互動與班級設定連結分享。

## 🧱 專案架構
- `index.html`：小遊戲合集大廳首頁（提供各款遊戲入口卡片）
- `christmas-beat-tap/`：音樂敲磚塊遊戲專案目錄（詳細架構見該目錄下 `ANTIGRAVITY.md`）
- `whack-a-mole/`：歡樂打地鼠遊戲專案目錄（詳細架構見該目錄下 `ANTIGRAVITY.md`）
- `santa-call/`：幼兒園通用版聖誕老公公來電專線（純前端靜態網頁＋離線語音包）
- `NOTES.md`：全專案開發進度、研改筆記與踩坑紀錄

## ⚠️ 開發注意事項
1. **純前端相對路徑規範**：所有頁面與資源引用一律維持相對路徑（如 `./css/style.css`），確保部署至 GitHub Pages 子路徑 `/my-games/` 時正常運作。
2. **音樂版權與音訊架構**：
   - 嚴禁將未授權商用流行歌曲 MP3 直接放入公開儲存庫。
   - 節奏遊戲時間軸基準必須鎖定 `AudioContext.currentTime`，確保音畫同步與加速不變調。
3. **手機觸控最佳化**：遊戲頁面需保持防誤觸捲動縮放（`touch-action: none`）與低延遲點擊（Pointer Events / Canvas 觸控）。
4. **收工規範**：每次研改結束請同步更新 `NOTES.md`，確認無敏感資料（API Key、Token 等）後再 commit & push 至 GitHub。
