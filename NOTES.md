# my-games 專案筆記 (NOTES.md)

## 📅 2026-12-21：專案初始化與整併
### 已完成事項
- 完成 `D:\Projects` 盤點與結構整併，將既有的 `christmas-beat-tap`（音樂敲磚塊）與 `whack-a-mole`（歡樂打地鼠）納入統一的 `my-games` 小遊戲合集專案。
- 建立根目錄規範與說明文件：`ANTIGRAVITY.md`、`README.md`、`.gitignore`、`NOTES.md`。
- 建立小遊戲合集大廳首頁 `index.html`，提供手機與電腦皆可快速點選遊玩的入口介面。
- 建立公開 GitHub Repository `coolman1024cool-man/my-games`，並設定 GitHub Pages 自動部署。

### 下一步研改方向
- 針對 **`christmas-beat-tap`（音樂敲磚塊）** 進行音樂與節奏研發（例如：擴充曲目、音色合成優化、譜面設計或本機匯入音樂功能）。

### 踩坑與備忘
- 兩個子遊戲原先各自保有獨立的 `.git` 目錄，為避免嵌套 Git 影響合集部署，已於整併時移除子目錄 `.git`（原獨立 Repo 仍留存於 GitHub 作為歷史紀錄）。
- 子遊戲皆使用純相對路徑，可直接掛載於 GitHub Pages `/my-games/<遊戲資料夾>/` 下正常運行。
