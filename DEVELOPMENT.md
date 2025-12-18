# 競品截圖助手 Chrome Extension - 完整開發指南

## 📋 專案概述

本專案是一個 Chrome 擴充套件，專為快速截取競品網站畫面而設計。使用 Manifest V3、File System Access API、IndexedDB 等現代 Web 技術實現。

## 🎯 核心功能需求

### 1. 截圖功能
- 一鍵截取當前頁面可見區域
- 支援自訂截圖範圍（固定區域）
- 自動以「網站名稱_時間戳」命名
- 支援快捷鍵 `Ctrl+Shift+X`

### 2. 本地儲存
- 使用 File System Access API 直接儲存到本地資料夾
- 使用 IndexedDB 儲存資料夾 handle
- 智能權限管理

### 3. 使用者介面
- Popup 彈出視窗（選擇資料夾、設定範圍）
- Content Script（範圍選取介面、浮動按鈕）
- 浮動截圖按鈕（可開關）

## 🏗️ 專案結構

```
.
├── manifest.json           # Manifest V3 配置
├── background.js          # Service Worker（處理截圖、快捷鍵）
├── popup/
│   ├── popup.html        # 彈出視窗 HTML
│   ├── popup.css         # 彈出視窗樣式
│   └── popup.js          # 彈出視窗邏輯
├── content/
│   ├── content.js        # 內容腳本（範圍選取、浮動按鈕）
│   └── content.css       # 內容腳本樣式
├── utils/
│   ├── screenshot.js     # 截圖工具函數
│   └── fileSystem.js     # File System Access API 工具
└── icons/
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

## 🔧 開發步驟

### 步驟 1：初始化專案

1. **創建專案目錄結構**
```bash
mkdir -p chrome-extension/{popup,content,utils,icons}
cd chrome-extension
```

2. **創建 manifest.json**
- 使用 Manifest V3
- 配置權限：activeTab, downloads, storage, scripting
- 設定 popup、background、content_scripts

### 步驟 2：實現核心功能

#### 2.1 截圖功能 (utils/screenshot.js)

**關鍵函數：**
- `formatTimestamp(siteName)` - 生成檔名
- `cropImage(imageDataUrl, cropArea)` - 裁切圖片
- `downloadImage(dataUrl, filename, folderPath)` - 下載圖片
- `saveCropArea(cropArea)` / `getCropArea()` - 儲存/讀取範圍設定

**注意事項：**
- 使用 Canvas API 進行圖片裁切
- 檔名需清理非法字元
- 限制檔名長度（50 字元）

#### 2.2 檔案系統功能 (utils/fileSystem.js)

**File System Access API 使用：**

```javascript
// 選擇資料夾
const handle = await window.showDirectoryPicker({
  mode: 'readwrite',
  startIn: 'downloads'
});

// 儲存到 IndexedDB
await saveFolderHandle(handle);

// 寫入檔案
const fileHandle = await handle.getFileHandle(filename, { create: true });
const writable = await fileHandle.createWritable();
await writable.write(blob);
await writable.close();
```

**重要提醒：**
- FileSystemHandle 可以序列化到 IndexedDB
- 權限可能在瀏覽器重啟後失效
- `showDirectoryPicker()` 必須在使用者手勢上下文中調用
- 權限請求 `requestPermission()` 也必須在使用者手勢中

#### 2.3 Background Service Worker (background.js)

**功能：**
1. 監聽快捷鍵命令
2. 處理截圖請求（從 content script）
3. 在 Service Worker 環境中使用 OffscreenCanvas 裁切圖片
4. 管理徽章顯示

**關鍵實現：**

```javascript
// 監聽快捷鍵
chrome.commands.onCommand.addListener(async (command) => {
  if (command === 'capture-screenshot') {
    await captureScreenshot();
  }
});

// 監聽來自 content script 的訊息
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'captureFromFloatingBtn') {
    handleFloatingBtnCaptureAndSave(sender.tab)
      .then(sendResponse)
      .catch(error => {
        sendResponse({ success: false, error: error.message });
      });
    return true; // 保持訊息通道開啟
  }
});
```

#### 2.4 Popup 介面 (popup/)

**功能：**
1. 顯示當前設定（截圖範圍、資料夾）
2. 立即截圖按鈕
3. 設定範圍按鈕
4. 選擇資料夾按鈕
5. 浮動按鈕開關
6. 處理待儲存的截圖（來自快捷鍵）

**狀態管理：**
- 使用 `chrome.storage.local` 儲存設定
- 檢查並顯示資料夾權限狀態
- 處理 `pendingScreenshot`

#### 2.5 Content Script (content/)

**範圍選取介面：**
- 全螢幕遮罩
- 可拖曳、可調整大小的選取框
- 即時尺寸顯示
- 確認/取消按鈕
- ESC 鍵取消

**浮動按鈕：**
- 固定在頁面右側
- 點擊觸發截圖流程
- 自動檢查資料夾，未選擇時彈出選擇器
- 顯示浮動提示訊息

### 步驟 3：錯誤處理和調試

#### 3.1 常見錯誤和解決方案

**錯誤 1：chrome.action API 在 popup 中無法使用**
- **原因：** `chrome.action` 只能在 background script 中使用
- **解決：** 透過 `chrome.runtime.sendMessage` 發送訊息給 background

**錯誤 2：權限請求失敗 (NotAllowedError)**
- **原因：** 不在使用者手勢上下文中調用
- **解決：** 確保 `showDirectoryPicker()` 和 `requestPermission()` 在點擊事件中調用

**錯誤 3：FileSystemHandle 失效**
- **原因：** 瀏覽器重啟或資料夾被移動/刪除
- **解決：** 檢查 handle 有效性，失效時提示重新選擇

**錯誤 4：截圖請求失敗**
- **原因：** sender.tab 為 undefined 或截圖權限不足
- **解決：** 添加 sender.tab 檢查，處理特殊頁面（chrome://, edge://）

#### 3.2 調試技巧

**查看不同上下文的日誌：**
```javascript
// Popup 日誌
右鍵點擊擴充套件圖示 → 檢查彈出式視窗 → Console

// Background 日誌
chrome://extensions/ → Service Worker → Console

// Content Script 日誌
頁面 → F12 → Console
```

**使用 emoji 標記日誌：**
```javascript
console.log('🎬 === 開始執行 ===');
console.log('📂 檢查資料夾...');
console.log('✅ 成功!');
console.log('❌ 失敗:', error);
```

### 步驟 4：權限和安全性

#### 4.1 Manifest 權限配置

```json
{
  "permissions": [
    "activeTab",      // 截取當前分頁
    "downloads",      // 備用下載功能
    "storage",        // 儲存設定
    "scripting"       // 注入 content script
  ],
  "host_permissions": [
    "<all_urls>"      // 在所有網站運作
  ]
}
```

#### 4.2 Content Security Policy

Manifest V3 預設使用嚴格的 CSP，不需要額外配置。

#### 4.3 權限最佳實踐

1. **最小權限原則** - 只請求必要的權限
2. **延遲權限請求** - 在需要時才請求（如資料夾選擇）
3. **清晰說明** - 向使用者解釋為何需要權限
4. **錯誤處理** - 優雅處理權限被拒絕的情況

### 步驟 5：性能優化

#### 5.1 圖片處理優化

```javascript
// 優化：先轉換圖片，再檢查權限
const blob = await response.blob();
if (blob.size === 0) {
  throw new Error('圖片資料為空');
}
// 然後再檢查權限
```

#### 5.2 IndexedDB 連接管理

```javascript
// 使用完立即關閉
request.onsuccess = () => {
  db.close();
  resolve(request.result);
};
```

#### 5.3 Background Script 優化

- 使用 Service Worker（Manifest V3）
- 避免長時間運行的操作
- 適當使用 OffscreenCanvas

### 步驟 6：測試

#### 6.1 功能測試清單

- [ ] 基本截圖功能
- [ ] 自訂範圍截圖
- [ ] 資料夾選擇和儲存
- [ ] 快捷鍵觸發
- [ ] 浮動按鈕截圖
- [ ] 權限重新授予
- [ ] 錯誤處理
- [ ] 特殊頁面處理（chrome://）

#### 6.2 瀏覽器相容性測試

- Chrome 102+
- Edge 102+
- 測試不同操作系統（Windows, macOS, Linux）

#### 6.3 邊界情況測試

- 資料夾被刪除
- 磁碟空間不足
- 網路中斷（截圖本身不受影響）
- 瀏覽器重啟
- 無痕模式

### 步驟 7：部署到 GitHub

#### 7.1 準備工作

**創建 .gitignore:**
```
.DS_Store
Thumbs.db
node_modules/
*.zip
*.crx
*.pem
.env
```

**創建 README.md:**
- 功能說明
- 安裝步驟
- 使用說明
- 常見問題
- 開發指南

#### 7.2 Git 操作

```bash
# 初始化
git init
git branch -M main

# 提交
git add .
git commit -m "✨ Initial commit: 競品截圖助手 v1.0.0"

# 推送
git remote add origin git@github.com:username/repo.git
git push -u origin main
```

### 步驟 8：發布

#### 8.1 打包擴充套件

```bash
# 創建 zip 檔案（排除開發檔案）
zip -r extension.zip . -x "*.git*" "*.DS_Store" "node_modules/*"
```

#### 8.2 發布到 Chrome Web Store

1. 前往 [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole)
2. 支付一次性開發者註冊費（$5 USD）
3. 上傳 zip 檔案
4. 填寫商店資訊（描述、截圖、分類）
5. 提交審核

## 🎓 關鍵技術點

### 1. Manifest V3 vs V2

**主要差異：**
- Background Script → Service Worker
- 更嚴格的 CSP
- 移除 `chrome.browserAction` → `chrome.action`
- Host permissions 獨立配置

### 2. File System Access API

**優點：**
- 直接讀寫本地檔案
- 保持資料夾權限
- 更好的使用者體驗

**限制：**
- 僅支援 Chrome/Edge
- 需要使用者手勢
- 權限可能失效

### 3. Chrome Extension 訊息傳遞

**類型：**
```javascript
// 一次性請求
chrome.runtime.sendMessage({action: 'capture'}, response => {});

// 長連接
const port = chrome.runtime.connect({name: 'screenshot'});

// 向特定分頁發送
chrome.tabs.sendMessage(tabId, {action: 'showUI'});
```

**注意事項：**
- 異步操作必須 `return true`
- 使用 Promise 包裝更清晰
- 處理連接斷開的情況

### 4. Canvas API 圖片處理

```javascript
const canvas = document.createElement('canvas');
const ctx = canvas.getContext('2d');

// 裁切
ctx.drawImage(
  img,
  sourceX, sourceY, sourceWidth, sourceHeight,
  destX, destY, destWidth, destHeight
);

// 轉換為 Data URL
const dataUrl = canvas.toDataURL('image/png');
```

## 🐛 常見問題排查

### 問題 1：擴充套件無法載入

**檢查：**
- manifest.json 格式是否正確
- 所有引用的檔案是否存在
- 權限配置是否正確

### 問題 2：Content Script 未注入

**檢查：**
- URL 是否匹配 matches 規則
- 是否為特殊頁面（chrome://, about:）
- 是否需要重新載入擴充套件

### 問題 3：截圖儲存失敗

**檢查：**
- 資料夾權限是否有效
- 磁碟空間是否充足
- 檔名是否包含非法字元
- 查看 Console 錯誤訊息

### 問題 4：快捷鍵不工作

**檢查：**
- manifest.json 中是否配置 commands
- 是否與其他擴充套件衝突
- 在 chrome://extensions/shortcuts 檢查

## 📚 延伸學習資源

### 官方文檔
- [Chrome Extensions 官方文檔](https://developer.chrome.com/docs/extensions/)
- [Manifest V3 遷移指南](https://developer.chrome.com/docs/extensions/mv3/intro/)
- [File System Access API](https://web.dev/file-system-access/)

### 最佳實踐
- [Extension Best Practices](https://developer.chrome.com/docs/extensions/mv3/security/)
- [Performance Tips](https://developer.chrome.com/docs/extensions/mv3/performance/)

## 🔄 版本更新流程

### 更新代碼
```bash
# 修改代碼
git add .
git commit -m "feat: 新增功能說明"
git push

# 更新版本號（manifest.json）
"version": "1.1.0"

# 創建 Tag
git tag -a v1.1.0 -m "Release v1.1.0"
git push origin v1.1.0
```

### 發布新版本
1. 打包新版本
2. 在 Chrome Web Store Developer Dashboard 上傳
3. 更新變更日誌
4. 提交審核

## 💡 進階功能建議

### 1. 批次截圖
- 設定多個 URL
- 自動依序截圖
- 儲存到不同資料夾

### 2. 雲端同步
- 整合 Google Drive API
- 自動備份截圖
- 跨裝置同步設定

### 3. 截圖標註
- 添加箭頭、文字
- 馬賽克處理
- 裁切工具

### 4. 截圖管理
- 建立截圖庫
- 標籤分類
- 搜尋功能

---

## 📝 開發檢查清單

開發完成前，請確認：

- [ ] 所有功能正常運作
- [ ] 錯誤處理完善
- [ ] 程式碼註釋清楚
- [ ] README 文檔完整
- [ ] 圖示和截圖準備好
- [ ] 測試多種情境
- [ ] 優化性能
- [ ] 檢查記憶體洩漏
- [ ] 程式碼格式統一
- [ ] Git commit message 清晰

---

**最後更新：** 2025-12-18
**文檔版本：** 1.0.0
