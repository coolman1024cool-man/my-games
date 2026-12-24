# my-games 專案筆記 (NOTES.md)

## 📅 2026-12-24：新增「聖誕老公公來電專線（幼兒園親子互動版）」
### 已完成事項
- 新增純前端靜態遊戲／互動模組 `santa-call/`，供所有幼兒園家長與老師免費使用（無人數與次數限制）。
- 支援前端輸入「小朋友姓名／小名」、「幼兒園班別」（預設 8 種＋自訂）、「9 項幼兒園好習慣多選勾選卡片」、預約響鈴延遲與「班級設定分享連結」複製功能。
- 內建 12 段台灣國語低沉厚實聖誕老公公 MP3 語音包（含開場、問願望、9 項好習慣、溫暖稱讚），採用單一 `AudioContext` 預載 `AudioBuffer` 播放與本地端輕聲偵測自動接話，並於全部話題聊完後自動播放掛斷提示音。
- 整合至大廳首頁 `index.html` 與專案規範 `ANTIGRAVITY.md`。

## 📅 2026-12-21：專案初始化與整併＋音樂敲磚塊階段 A 升級
### 已完成事項
- 完成 `D:\Projects` 盤點與結構整併，將既有的 `christmas-beat-tap`（音樂敲磚塊）與 `whack-a-mole`（歡樂打地鼠）納入統一的 `my-games` 小遊戲合集專案。
- 建立根目錄規範與說明文件：`ANTIGRAVITY.md`、`README.md`、`.gitignore`、`NOTES.md`。
- 建立小遊戲合集大廳首頁 `index.html`，提供手機與電腦皆可快速點選遊玩的入口介面。
- 建立公開 GitHub Repository `coolman1024cool-man/my-games`，並設定 GitHub Pages 自動部署。
- **音樂敲磚塊階段 A 升級**：
  - `audio.js` 升級為 6 種主奏音色（bell / epiano / marimba / chiptune / synth / strings）、加入和弦鋪底、雙風格貝斯、拍手鼓組（clap），並串接動態壓縮器（防破音）與立體聲延遲殘響（Delay FX）。
  - `songs.js` 擴充完整十二平均律音階（`C2`–`C6` 含升降記號），新增 6 首不同風格的自編曲目與節奏譜面（共 8 首曲目）。

### 下一步研改方向
- **階段 B**：為 `christmas-beat-tap` 加入「玩家匯入本機 MP3 音樂」功能（本機 `decodeAudioData` 解碼＋自動節拍偵測生成譜面）。

### 踩坑與備忘
- 兩個子遊戲原先各自保有獨立的 `.git` 目錄，為避免嵌套 Git 影響合集部署，已於整併時移除子目錄 `.git`（原獨立 Repo 仍留存於 GitHub 作為歷史紀錄）。
- 子遊戲皆使用純相對路徑，可直接掛載於 GitHub Pages `/my-games/<遊戲資料夾>/` 下正常運行。
