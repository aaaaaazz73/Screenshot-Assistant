/**
 * 工具函數：截圖處理相關
 */

/**
 * 生成時間戳記檔名
 * @param {string} siteName - 網站名稱（選填）
 * @returns {string} 格式：網站名稱_YYYY-MM-DD_HH-mm-ss.png 或 screenshot_YYYY-MM-DD_HH-mm-ss.png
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
    // 移除或替換不能作為檔名的字元
    const cleanName = siteName
      .replace(/[<>:"/\\|?*]/g, '') // 移除非法字元
      .replace(/\s+/g, '_') // 空白替換為底線
      .substring(0, 50); // 限制長度

    return `${cleanName}_${timestamp}.png`;
  }

  return `screenshot_${timestamp}.png`;
}

/**
 * 裁切圖片
 * @param {string} imageDataUrl - 原始圖片的 Data URL
 * @param {Object} cropArea - 裁切區域 { x, y, width, height }
 * @returns {Promise<string>} 裁切後的圖片 Data URL
 */
function cropImage(imageDataUrl, cropArea) {
  return new Promise((resolve, reject) => {
    const img = new Image();

    img.onload = () => {
      try {
        // 建立 canvas
        const canvas = document.createElement('canvas');
        canvas.width = cropArea.width;
        canvas.height = cropArea.height;
        const ctx = canvas.getContext('2d');

        // 裁切並繪製圖片
        ctx.drawImage(
          img,
          cropArea.x, cropArea.y,           // 來源起點
          cropArea.width, cropArea.height,  // 來源尺寸
          0, 0,                              // 目標起點
          cropArea.width, cropArea.height   // 目標尺寸
        );

        // 輸出為 PNG
        resolve(canvas.toDataURL('image/png'));
      } catch (error) {
        reject(error);
      }
    };

    img.onerror = () => {
      reject(new Error('圖片載入失敗'));
    };

    img.src = imageDataUrl;
  });
}

/**
 * 下載圖片
 * @param {string} dataUrl - 圖片 Data URL
 * @param {string} filename - 檔案名稱
 * @param {string} folderPath - 資料夾路徑（相對於下載資料夾）
 * @returns {Promise<void>}
 */
async function downloadImage(dataUrl, filename, folderPath = '') {
  try {
    // 組合完整的檔案路徑
    let fullPath = filename;
    if (folderPath) {
      // 移除路徑開頭的斜線（如果有的話）
      const cleanPath = folderPath.replace(/^[\/\\]+/, '');
      fullPath = `${cleanPath}/${filename}`;
    }

    await chrome.downloads.download({
      url: dataUrl,
      filename: fullPath,
      saveAs: false
    });
  } catch (error) {
    console.error('下載失敗:', error);
    throw error;
  }
}

/**
 * 儲存截圖範圍設定
 * @param {Object} cropArea - 範圍設定 { x, y, width, height }
 * @returns {Promise<void>}
 */
async function saveCropArea(cropArea) {
  await chrome.storage.local.set({ cropArea });
}

/**
 * 讀取截圖範圍設定
 * @returns {Promise<Object|null>} 範圍設定或 null
 */
async function getCropArea() {
  const result = await chrome.storage.local.get('cropArea');
  return result.cropArea || null;
}

// 如果在 Node.js 環境（用於測試），匯出函數
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    formatTimestamp,
    cropImage,
    downloadImage,
    saveCropArea,
    getCropArea
  };
}
