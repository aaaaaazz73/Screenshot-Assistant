/**
 * Background Service Worker
 * 處理快捷鍵觸發的截圖
 */

// 監聽快捷鍵命令
chrome.commands.onCommand.addListener(async (command) => {
  if (command === 'capture-screenshot') {
    await captureScreenshot();
  }
});

// 監聽來自content script的訊息
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'captureFromFloatingBtn') {
    // 處理浮動按鈕的截圖請求
    if (!sender.tab) {
      sendResponse({ success: false, error: '無法取得分頁資訊' });
      return false;
    }

    handleFloatingBtnCaptureAndSave(sender.tab)
      .then(result => {
        sendResponse(result);
      })
      .catch(error => {
        console.error('截圖處理失敗:', error);
        sendResponse({ success: false, error: error.message });
      });
    return true; // 保持訊息通道開啟
  } else if (message.action === 'showBadge') {
    // 設定徽章提示使用者開啟擴充套件
    chrome.action.setBadgeText({ text: '1' });
    chrome.action.setBadgeBackgroundColor({ color: '#4CAF50' });

    // 5秒後清除徽章
    setTimeout(() => {
      chrome.action.setBadgeText({ text: '' });
    }, 5000);

    sendResponse({ success: true });
  } else if (message.action === 'clearBadge') {
    // 清除徽章
    chrome.action.setBadgeText({ text: '' });
    sendResponse({ success: true });
  }
});

/**
 * 執行截圖（快捷鍵觸發）
 */
async function captureScreenshot() {
  try {
    // 取得當前活動分頁
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    if (!tab) {
      console.error('找不到活動分頁');
      return;
    }

    // 截取並處理圖片
    const result = await handleFloatingBtnCaptureAndSave(tab);

    if (result.success) {
      // 將截圖資料儲存到 storage，由 popup 處理儲存
      await chrome.storage.local.set({
        pendingScreenshot: {
          dataUrl: result.dataUrl,
          filename: result.filename
        }
      });

      // 設定徽章提示使用者開啟擴充套件
      chrome.action.setBadgeText({ text: '1' });
      chrome.action.setBadgeBackgroundColor({ color: '#4CAF50' });

      // 5秒後清除徽章
      setTimeout(() => {
        chrome.action.setBadgeText({ text: '' });
      }, 5000);

      console.log('截圖已準備，請打開擴充套件儲存');
    } else {
      console.error('截圖失敗:', result.error);
    }

  } catch (error) {
    console.error('截圖失敗:', error);
  }
}

/**
 * 在 background 中裁切圖片
 * 使用 OffscreenCanvas（Service Worker 環境）
 */
async function cropImageInBackground(imageDataUrl, cropArea) {
  return new Promise((resolve, reject) => {
    // 在 Service Worker 中，我們需要使用 OffscreenCanvas
    // 但為了簡化，我們先用 fetch + blob 的方式處理

    fetch(imageDataUrl)
      .then(res => res.blob())
      .then(blob => createImageBitmap(blob))
      .then(imageBitmap => {
        // 建立 OffscreenCanvas
        const canvas = new OffscreenCanvas(cropArea.width, cropArea.height);
        const ctx = canvas.getContext('2d');

        // 裁切並繪製
        ctx.drawImage(
          imageBitmap,
          cropArea.x, cropArea.y,           // 來源起點
          cropArea.width, cropArea.height,  // 來源尺寸
          0, 0,                              // 目標起點
          cropArea.width, cropArea.height   // 目標尺寸
        );

        // 轉換為 blob
        return canvas.convertToBlob({ type: 'image/png' });
      })
      .then(blob => {
        // 轉換為 data URL
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      })
      .catch(reject);
  });
}

/**
 * 生成時間戳記檔名
 */
function formatTimestamp(siteName = '') {
  const now = new Date();

  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');

  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');

  const timestamp = `${year}-${month}-${day}_${hours}-${minutes}-${seconds}`;

  // 如果有提供網站名稱，清理並使用它
  if (siteName) {
    const cleanName = siteName
      .replace(/[<>:"/\\|?*]/g, '')
      .replace(/\s+/g, '_')
      .substring(0, 50);

    return `${cleanName}_${timestamp}.png`;
  }

  return `screenshot_${timestamp}.png`;
}

/**
 * 處理浮動按鈕的截圖請求
 * 截圖後返回資料給 content script 直接儲存
 */
async function handleFloatingBtnCaptureAndSave(tab) {
  try {
    // 驗證 tab 參數
    if (!tab) {
      throw new Error('無效的分頁資訊');
    }

    // 截取畫面
    const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });

    // 讀取範圍設定
    const settings = await chrome.storage.local.get(['cropArea']);
    const cropArea = settings.cropArea;

    let finalDataUrl = dataUrl;

    // 如果有設定範圍，進行裁切
    if (cropArea) {
      finalDataUrl = await cropImageInBackground(dataUrl, cropArea);
    }

    // 生成檔名（使用網站名稱）
    const siteName = (tab && tab.title) ? tab.title : 'screenshot';
    const filename = formatTimestamp(siteName);

    return {
      success: true,
      dataUrl: finalDataUrl,
      filename: filename
    };

  } catch (error) {
    console.error('浮動按鈕截圖失敗:', error);
    return {
      success: false,
      error: error.message
    };
  }
}
