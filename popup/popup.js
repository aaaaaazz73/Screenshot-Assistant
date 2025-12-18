// 載入工具函數（需要在 popup.html 中先引入 utils/screenshot.js 和 utils/fileSystem.js）

// DOM 元素
const captureBtn = document.getElementById('captureBtn');
const setCropBtn = document.getElementById('setCropBtn');
const cropInfo = document.getElementById('cropInfo');
const cropDimensions = document.getElementById('cropDimensions');
const statusDiv = document.getElementById('status');
const selectFolderBtn = document.getElementById('selectFolderBtn');
const folderPathDisplay = document.getElementById('folderPathDisplay');
const folderInfo = document.getElementById('folderInfo');
const folderPathText = document.getElementById('folderPathText');
const floatingBtnToggle = document.getElementById('floatingBtnToggle');

// 初始化
document.addEventListener('DOMContentLoaded', async () => {
  await loadCropAreaInfo();
  await loadFolderInfo();
  await loadFloatingBtnState();
  await checkAndSavePendingScreenshot();

  // 綁定事件
  captureBtn.addEventListener('click', handleCapture);
  setCropBtn.addEventListener('click', handleSetCrop);
  selectFolderBtn.addEventListener('click', handleSelectFolder);
  floatingBtnToggle.addEventListener('change', handleFloatingBtnToggle);
});

/**
 * 載入並顯示當前範圍設定
 */
async function loadCropAreaInfo() {
  const cropArea = await getCropArea();

  if (cropArea) {
    cropInfo.style.display = 'block';
    cropDimensions.textContent = `${cropArea.width} × ${cropArea.height} px`;
  } else {
    cropInfo.style.display = 'none';
  }
}

/**
 * 載入資料夾資訊
 */
async function loadFolderInfo() {
  const folderData = await getSelectedFolderInfo();

  if (folderData) {
    folderPathDisplay.textContent = `📂 ${folderData.name}`;
    selectFolderBtn.classList.add('selected');
    folderInfo.style.display = 'block';
    folderPathText.textContent = `已選擇：${folderData.name}`;
  } else {
    folderPathDisplay.textContent = '點擊選擇資料夾';
    selectFolderBtn.classList.remove('selected');
    folderInfo.style.display = 'none';
  }
}

/**
 * 載入浮動按鈕狀態
 */
async function loadFloatingBtnState() {
  const result = await chrome.storage.local.get(['floatingBtnEnabled']);
  floatingBtnToggle.checked = result.floatingBtnEnabled || false;
}

/**
 * 檢查並儲存待處理的截圖（來自浮動按鈕或快捷鍵）
 */
async function checkAndSavePendingScreenshot() {
  try {
    console.log('🔍 檢查待處理的截圖...');
    const result = await chrome.storage.local.get(['pendingScreenshot']);

    if (result.pendingScreenshot) {
      console.log('✓ 發現待處理的截圖:', result.pendingScreenshot.filename);
      const { dataUrl, filename } = result.pendingScreenshot;
      const folderData = await getSelectedFolderInfo();

      if (folderData) {
        console.log('✓ 已有選擇的資料夾:', folderData.name);
        // 有選擇資料夾，使用 File System Access API 儲存
        showStatus('正在儲存截圖...', 'info');
        const saveResult = await saveScreenshotToFolder(dataUrl, filename);

        if (saveResult.success) {
          showStatus(`✓ 截圖已儲存至 ${folderData.name}！`, 'success');
          // 清除已處理的截圖
          await chrome.storage.local.remove(['pendingScreenshot']);
          // 清除徽章（透過 background script）
          chrome.runtime.sendMessage({ action: 'clearBadge' });
          setTimeout(() => showStatus('', ''), 3000);
        } else {
          showStatus(`✗ 儲存失敗: ${saveResult.message}`, 'error');
        }
      } else {
        console.log('⚠️ 未選擇資料夾，需要使用者選擇');
        // 沒有選擇資料夾，提示使用者點擊按鈕選擇
        showStatus('⚠️ 請先選擇儲存資料夾！', 'error');
        // 高亮顯示選擇資料夾按鈕
        selectFolderBtn.classList.add('highlight');
        // 10秒後移除高亮
        setTimeout(() => {
          selectFolderBtn.classList.remove('highlight');
        }, 10000);
      }
    } else {
      console.log('ℹ️ 沒有待處理的截圖');
    }
  } catch (error) {
    console.error('處理待儲存截圖時發生錯誤:', error);
    showStatus(`✗ 儲存失敗: ${error.message}`, 'error');
  }
}

/**
 * 儲存待處理的截圖（在選擇資料夾後呼叫）
 */
async function savePendingScreenshotAfterFolderSelection() {
  try {
    const result = await chrome.storage.local.get(['pendingScreenshot']);

    if (result.pendingScreenshot) {
      const { dataUrl, filename } = result.pendingScreenshot;

      // 儲存截圖
      showStatus('正在儲存截圖...', 'info');
      const saveResult = await saveScreenshotToFolder(dataUrl, filename);

      if (saveResult.success) {
        const folderData = await getSelectedFolderInfo();
        showStatus(`✓ 截圖已儲存至 ${folderData.name}！`, 'success');
        // 清除已處理的截圖
        await chrome.storage.local.remove(['pendingScreenshot']);
        // 清除徽章（透過 background script）
        chrome.runtime.sendMessage({ action: 'clearBadge' });
        setTimeout(() => showStatus('', ''), 3000);
      } else {
        showStatus(`✗ 儲存失敗: ${saveResult.message}`, 'error');
      }
    }
  } catch (error) {
    console.error('儲存待處理截圖失敗:', error);
    showStatus(`✗ 儲存失敗: ${error.message}`, 'error');
  }
}

/**
 * 處理浮動按鈕勾選框變更
 */
async function handleFloatingBtnToggle() {
  const enabled = floatingBtnToggle.checked;

  // 儲存狀態
  await chrome.storage.local.set({ floatingBtnEnabled: enabled });

  // 通知所有分頁更新浮動按鈕
  const tabs = await chrome.tabs.query({});
  for (const tab of tabs) {
    // 跳過 chrome:// 等特殊頁面
    if (tab.url && !tab.url.startsWith('chrome://') && !tab.url.startsWith('edge://')) {
      try {
        await chrome.tabs.sendMessage(tab.id, {
          action: 'toggleFloatingBtn',
          enabled: enabled
        });
      } catch (error) {
        // 忽略無法發送訊息的分頁（可能還沒載入 content script）
      }
    }
  }

  showStatus(enabled ? '✓ 已啟用浮動按鈕' : '✓ 已關閉浮動按鈕', 'success');
  setTimeout(() => showStatus('', ''), 2000);
}

/**
 * 處理資料夾選擇按鈕點擊
 */
async function handleSelectFolder() {
  try {
    showStatus('正在開啟資料夾選擇器...', 'info');

    const result = await selectFolder();

    if (result.success) {
      folderPathDisplay.textContent = `📂 ${result.name}`;
      selectFolderBtn.classList.add('selected');
      selectFolderBtn.classList.remove('highlight');
      folderInfo.style.display = 'block';
      folderPathText.textContent = `已選擇：${result.name}`;
      showStatus('✓ 已選擇資料夾', 'success');

      // 檢查是否有待處理的截圖，如果有就自動儲存
      const pendingResult = await chrome.storage.local.get(['pendingScreenshot']);
      if (pendingResult.pendingScreenshot) {
        // 有待處理的截圖，立即儲存
        await savePendingScreenshotAfterFolderSelection();
      } else {
        setTimeout(() => showStatus('', ''), 2000);
      }
    } else if (result.message && result.message !== '已取消選擇') {
      showStatus(`✗ ${result.message}`, 'error');
    } else {
      // 使用者取消選擇
      const pendingResult = await chrome.storage.local.get(['pendingScreenshot']);
      if (pendingResult.pendingScreenshot) {
        // 有待處理的截圖，提示使用者
        showStatus('已取消，截圖仍在等待儲存', 'info');
        setTimeout(() => showStatus('', ''), 3000);
      } else {
        showStatus('', '');
      }
    }
  } catch (error) {
    console.error('選擇資料夾失敗:', error);
    showStatus('✗ 選擇資料夾失敗', 'error');
  }
}

/**
 * 處理截圖按鈕點擊
 */
async function handleCapture() {
  try {
    showStatus('截圖中...', 'info');

    // 取得當前分頁
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    // 截取畫面
    const dataUrl = await chrome.tabs.captureVisibleTab(null, { format: 'png' });

    // 檢查是否有設定範圍
    const cropArea = await getCropArea();

    let finalDataUrl = dataUrl;

    // 如果有設定範圍，進行裁切
    if (cropArea) {
      showStatus('裁切中...', 'info');
      finalDataUrl = await cropImage(dataUrl, cropArea);
    }

    // 生成檔名（使用網站名稱）
    const siteName = tab.title || 'screenshot';
    const filename = formatTimestamp(siteName);

    // 檢查是否有選擇資料夾
    const folderData = await getSelectedFolderInfo();

    if (folderData) {
      // 儲存到選擇的資料夾
      showStatus('儲存中...', 'info');
      const result = await saveScreenshotToFolder(finalDataUrl, filename);

      if (result.success) {
        showStatus('✓ 截圖成功！', 'success');
      } else {
        showStatus(`✗ 儲存失敗: ${result.message}`, 'error');
      }
    } else {
      // 沒有選擇資料夾，使用預設下載
      showStatus('儲存中...', 'info');
      await downloadImage(finalDataUrl, filename, '');
      showStatus('✓ 截圖成功！', 'success');
    }

    // 3 秒後清除狀態
    setTimeout(() => {
      showStatus('', '');
    }, 3000);

  } catch (error) {
    console.error('截圖失敗:', error);
    showStatus(`✗ 截圖失敗: ${error.message}`, 'error');
  }
}

/**
 * 處理設定範圍按鈕點擊
 */
async function handleSetCrop() {
  try {
    // 取得當前分頁
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    // 檢查是否能注入 content script
    if (tab.url.startsWith('chrome://') || tab.url.startsWith('edge://')) {
      showStatus('✗ 無法在此頁面使用範圍選取功能', 'error');
      return;
    }

    showStatus('正在開啟範圍選取介面...', 'info');

    // 發送訊息給 content script
    const response = await chrome.tabs.sendMessage(tab.id, {
      action: 'showCropUI'
    });

    if (response && response.success) {
      showStatus('', '');
      // 關閉 popup（讓使用者專注於選取範圍）
      window.close();
    }

  } catch (error) {
    console.error('開啟範圍選取失敗:', error);
    showStatus('✗ 請重新整理頁面後再試', 'error');
  }
}

/**
 * 顯示狀態訊息
 */
function showStatus(message, type) {
  statusDiv.textContent = message;
  statusDiv.className = `status ${type}`;
}

// 監聽來自 content script 和 background 的訊息
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'cropAreaSet') {
    // 範圍設定完成，重新載入資訊
    loadCropAreaInfo();
    showStatus('✓ 範圍設定完成！', 'success');
    setTimeout(() => showStatus('', ''), 3000);
  } else if (message.action === 'screenshotReady') {
    // 浮動按鈕截圖完成，自動儲存
    checkAndSavePendingScreenshot();
  }
});
