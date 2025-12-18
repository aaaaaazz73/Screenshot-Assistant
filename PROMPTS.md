# 開發過程中的提示詞記錄

本文檔記錄了在開發「競品截圖助手 Chrome Extension」過程中使用的所有提示詞和請求。

## 📋 開發流程提示詞

### 1. 初始問題診斷

**提示詞：**
```
有三個錯誤請幫我除錯
```

**解決的問題：**
- popup.js 中錯誤使用 chrome.action API
- 權限請求時機不當（在 setTimeout 中調用）
- FileSystemHandle 錯誤處理不完整

**修復內容：**
- 將 chrome.action 調用改為通過 background script 處理
- 移除自動彈出資料夾選擇器，改為提示用戶手動點擊
- 增強 FileSystemHandle 的錯誤處理和日誌

---

### 2. 功能調整需求

**提示詞：**
```
請幫我調整：點擊截圖浮窗按鈕時，截圖可直接儲存至已選擇的資料夾，
若仍未選擇資料夾，跳出資料夾選擇器。
```

**實現方案：**
1. 在 manifest.json 中將 fileSystem.js 加入 content_scripts
2. 修改 content.js 的 handleFloatingBtnClick 函數
3. 實現邏輯：
   - 檢查是否已選擇資料夾
   - 未選擇 → 彈出選擇器 → 截圖 → 儲存
   - 已選擇 → 直接截圖 → 儲存

---

### 3. 第二輪錯誤排查

**提示詞：**
```
請幫我排除錯誤：[Request interrupted by user]
```

**發現的問題：**
- background.js 消息處理器沒有正確處理錯誤
- sender.tab 可能為 undefined
- content.js 消息發送缺少錯誤處理

**修復內容：**
1. background.js:
   - 添加 sender.tab 檢查
   - 使用 .then().catch() 處理異步錯誤
   - 確保所有情況都有響應

2. content.js:
   - 添加 try-catch 包裹消息發送
   - 增強資料夾選擇器的錯誤處理
   - 檢查響應完整性

---

### 4. fileSystem.js 優化

**提示詞：**
```
請協助除錯：[提供 fileSystem.js 代碼]
```

**優化內容：**
1. saveScreenshotToFolder 函數：
   - 調整執行順序（先轉換圖片再檢查權限）
   - 改善權限請求的錯誤處理
   - 添加更多錯誤類型的友善訊息
   - 確保 writable stream 正確關閉

2. getSelectedFolderInfo 函數：
   - 改為只查詢權限，不主動請求
   - 返回 needsPermission 標記
   - 改善 handle 驗證邏輯

3. 日誌改進：
   - 使用 emoji 標記不同類型的日誌
   - 添加詳細的執行流程追蹤

---

### 5. content.js 調試增強

**提示詞：**
```
請幫我除錯：[提供 content.js 代碼]
```

**改進內容：**
1. handleFloatingBtnClick 函數：
   - 添加完整的執行流程日誌
   - 使用 emoji 標記每個步驟
   - 添加 needsPermission 檢查
   - 選擇資料夾後添加延遲等待

2. 錯誤處理：
   - 每個關鍵步驟都有日誌
   - 錯誤發生時記錄堆疊追蹤
   - 更詳細的錯誤訊息

---

### 6. GitHub 部署

**提示詞：**
```
請幫我佈署上 github
```

**執行步驟：**
1. 初始化 Git 倉庫
2. 創建 .gitignore 文件
3. 創建 README.md 文件
4. 提交所有代碼
5. 設置遠端倉庫（SSH）
6. 推送到 GitHub

**使用的指令：**
```bash
git init
git branch -M main
git add .
git commit -m "✨ Initial commit: 競品截圖助手 v1.0.0"
git remote add origin git@github.com:aaaaaazz73/Screenshot-Assistant.git
git push -u origin main
```

---

### 7. 文檔整理

**提示詞：**
```
請幫我將 prompt 整理一版
```

**產出文檔：**
1. DEVELOPMENT.md - 完整開發指南
2. PROMPTS.md - 提示詞記錄（本文檔）

---

## 🎯 關鍵學習點

### 1. Chrome Extension 開發

**重要概念：**
- Manifest V3 架構
- Service Worker vs Background Page
- Content Script 和 Popup 的差異
- 消息傳遞機制

**常見錯誤：**
- API 使用上下文錯誤（如 chrome.action 只能在 background 使用）
- 權限請求必須在使用者手勢中
- 異步操作的錯誤處理

### 2. File System Access API

**關鍵知識：**
- FileSystemHandle 可以序列化到 IndexedDB
- 權限會在瀏覽器重啟後失效
- showDirectoryPicker() 必須在使用者手勢中調用
- 需要適當的錯誤處理和重試機制

### 3. 調試技巧

**最佳實踐：**
- 使用 emoji 標記不同類型的日誌
- 記錄完整的執行流程
- 捕獲並記錄錯誤堆疊
- 在不同上下文查看日誌（popup, background, content）

### 4. 錯誤處理

**策略：**
- 每個異步操作都要 try-catch
- 提供友善的中文錯誤訊息
- 針對不同錯誤類型提供對應的解決建議
- 確保資源正確釋放（如 writable stream）

---

## 💡 提示詞撰寫建議

### 1. 問題描述

**好的提示詞：**
```
請幫我除錯：點擊浮動按鈕時出現 "Request interrupted by user" 錯誤
[附上相關代碼或錯誤訊息]
```

**不好的提示詞：**
```
有錯誤
```

### 2. 功能需求

**好的提示詞：**
```
請調整功能：
1. 當前行為：[描述]
2. 期望行為：[描述]
3. 特殊情況：[描述]
```

**不好的提示詞：**
```
改一下功能
```

### 3. 代碼審查

**好的提示詞：**
```
請檢查這段代碼是否有問題：
[附上代碼]
重點關注：錯誤處理、性能、安全性
```

### 4. 文檔整理

**好的提示詞：**
```
請幫我整理一份完整的開發文檔，包含：
- 專案架構
- 關鍵技術點
- 開發步驟
- 常見問題
```

---

## 📊 開發統計

- **總開發時間：** ~4 小時
- **代碼行數：** 2345 行
- **文件數量：** 14 個
- **修復的錯誤：** 7 個主要問題
- **優化次數：** 3 次重大優化

---

## 🔄 迭代歷程

### v1.0.0 - 初始版本
- ✅ 基本截圖功能
- ✅ 自訂範圍選取
- ✅ 本地資料夾儲存
- ✅ 浮動截圖按鈕
- ✅ 快捷鍵支援
- ✅ 完整的錯誤處理
- ✅ 詳細的調試日誌

### 後續計劃
- [ ] 批次截圖功能
- [ ] 雲端同步
- [ ] 截圖標註
- [ ] 截圖管理介面

---

**文檔創建日期：** 2025-12-18
**最後更新：** 2025-12-18
