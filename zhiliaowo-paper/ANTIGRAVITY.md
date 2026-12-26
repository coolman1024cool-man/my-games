# 紙寮窩《抄紙與石輪節奏王》子專案規範 (ANTIGRAVITY.md)

## 📌 專案定位
專為新竹縣芎林鄉「紙寮窩造紙文化」與大學博覽會展示設計的純前端 HTML5 節奏技巧小遊戲，適合國中小學生與一般大眾體驗傳統手工竹造紙的「石輪輾料」與「竹簾抄紙」工序。

## 🧱 檔案架構
- `index.html`：遊戲主介面（選關大廳、關前職人筆記、HUD＋Canvas 舞台、結算與文化加分題、歷史圖鑑彈窗）
- `css/style.css`：紙寮窩竹青／竹紙暖黃視覺主題與 RWD 觸控優化樣式
- `js/audio.js`：Web Audio API 即時音效合成器（竹擊聲、水波抄紙聲、五聲音階過關旋律）
- `js/data.js`：三階段計分關卡設定、歷史圖鑑庫與文化快問快答題庫
- `js/game.js`：Canvas 雙模式核心迴圈、節奏／平衡判定、連擊計分與 `localStorage` 存檔

## ⚠️ 維護注意事項
- 全數資源引用維持純相對路徑（`./css/style.css`、`../index.html`），確保部署於 GitHub Pages `/my-games/zhiliaowo-paper/` 正常運作。
- 嚴禁引入未授權外部音樂，所有音效維持 Web Audio API 即時合成。
