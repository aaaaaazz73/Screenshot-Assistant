/**
 * File System Access API 工具函數
 * 處理本機資料夾選擇和檔案寫入
 */

// IndexedDB 資料庫名稱和版本
const DB_NAME = 'ScreenshotDB';
const DB_VERSION = 1;
const STORE_NAME = 'folderHandles';

/**
 * 檢查是否支援 File System Access API
 */
function isFileSystemAccessSupported() {
  return 'showDirectoryPicker' in window;
}

/**
 * 開啟 IndexedDB 資料庫
 */
function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
  });
}

/**
 * 儲存資料夾 handle 到 IndexedDB
 */
async function saveFolderHandle(handle) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.put(handle, 'selectedFolder');

    transaction.oncomplete = () => {
      db.close();
      resolve();
    };

    transaction.onerror = () => {
      db.close();
      reject(transaction.error);
    };

    request.onerror = () => {
      db.close();
      reject(request.error);
    };
  });
}

/**
 * 從 IndexedDB 讀取資料夾 handle
 */
async function getFolderHandle() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readonly');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.get('selectedFolder');

    request.onsuccess = () => {
      db.close();
      resolve(request.result);
    };

    request.onerror = () => {
      db.close();
      reject(request.error);
    };
  });
}

/**
 * 顯示資料夾選擇器並儲存選擇的資料夾
 */
async function selectFolder() {
  try {
    // 檢查瀏覽器是否支援 File System Access API
    if (!('showDirectoryPicker' in window)) {
      throw new Error('您的瀏覽器不支援資料夾選擇功能，請使用最新版的 Chrome 或 Edge');
    }

    // 顯示資料夾選擇器
    const handle = await window.showDirectoryPicker({
      mode: 'readwrite',
      startIn: 'downloads'
    });

    // 儲存到 IndexedDB
    await saveFolderHandle(handle);

    return {
      success: true,
      name: handle.name,
      handle: handle
    };
  } catch (error) {
    if (error.name === 'AbortError') {
      return { success: false, message: '已取消選擇' };
    }
    console.error('選擇資料夾失敗:', error);
    return { success: false, message: error.message };
  }
}

/**
 * 取得已選擇的資料夾資訊
 * 注意：如果需要請求權限，此函數必須在使用者手勢上下文中呼叫
 */
async function getSelectedFolderInfo() {
  try {
    console.log('🔍 檢查資料夾資訊...');

    if (!isFileSystemAccessSupported()) {
      console.warn('⚠️ File System Access API 不支援');
      return null;
    }

    const handle = await getFolderHandle();
    if (!handle) {
      console.log('ℹ️ 尚未選擇資料夾');
      return null;
    }

    // 驗證 handle 是否仍然有效
    let folderName;
    try {
      folderName = handle.name;
      if (!folderName) {
        console.warn('⚠️ 資料夾 handle 無效（name 為空）');
        return null;
      }
    } catch (e) {
      console.warn('⚠️ 資料夾 handle 已失效:', e.message);
      return null;
    }

    // 檢查權限（不主動請求，只查詢）
    let permission;
    try {
      permission = await handle.queryPermission({ mode: 'readwrite' });
      console.log('🔐 資料夾權限狀態:', permission);
    } catch (permError) {
      console.warn('⚠️ 無法查詢權限:', permError.message);
      return null;
    }

    // 如果沒有權限，返回 handle 但標記為需要權限
    // 實際的權限請求會在儲存時進行（必須在使用者手勢上下文中）
    if (permission !== 'granted') {
      console.log('ℹ️ 資料夾需要授予權限');
      return {
        name: folderName,
        handle: handle,
        needsPermission: true
      };
    }

    console.log('✓ 資料夾資訊有效:', folderName);
    return {
      name: folderName,
      handle: handle,
      needsPermission: false
    };

  } catch (error) {
    console.error('❌ 取得資料夾資訊失敗:', error);
    console.error('📋 錯誤詳情:', {
      name: error.name,
      message: error.message,
      stack: error.stack
    });
    return null;
  }
}

/**
 * 將截圖寫入選擇的資料夾
 * 注意：此函數必須在使用者互動（點擊等）的上下文中呼叫
 */
async function saveScreenshotToFolder(dataUrl, filename) {
  let writable = null;
  try {
    console.log('🔵 開始儲存截圖:', filename);

    if (!isFileSystemAccessSupported()) {
      throw new Error('瀏覽器不支援 File System Access API');
    }

    const handle = await getFolderHandle();
    if (!handle) {
      throw new Error('未選擇資料夾');
    }

    console.log('📂 資料夾 handle:', handle.name);

    // 先轉換圖片資料（在權限檢查前，避免浪費時間）
    console.log('🔄 轉換圖片資料...');
    const response = await fetch(dataUrl);
    if (!response.ok) {
      throw new Error('圖片資料無效');
    }
    const blob = await response.blob();
    if (blob.size === 0) {
      throw new Error('圖片資料為空');
    }
    console.log('✓ Blob 大小:', blob.size, 'bytes');

    // 驗證並請求權限（如果需要）
    let permission = await handle.queryPermission({ mode: 'readwrite' });
    console.log('🔐 當前權限狀態:', permission);

    if (permission !== 'granted') {
      console.log('⚠️ 權限未授予，嘗試請求權限...');

      // 權限請求必須在使用者手勢上下文中
      try {
        permission = await handle.requestPermission({ mode: 'readwrite' });
        console.log('✓ 權限請求結果:', permission);
      } catch (permError) {
        console.error('❌ 權限請求失敗:', permError);
        throw new Error('無法取得寫入權限，請重新選擇資料夾');
      }

      if (permission !== 'granted') {
        throw new Error('使用者拒絕授予寫入權限');
      }
    }

    // 建立並寫入檔案
    console.log('📝 建立檔案:', filename);
    const fileHandle = await handle.getFileHandle(filename, { create: true });
    writable = await fileHandle.createWritable();

    console.log('💾 寫入檔案...');
    await writable.write(blob);
    await writable.close();
    writable = null; // 標記已關閉

    console.log('✅ 檔案儲存成功!');
    return { success: true };

  } catch (error) {
    // 確保 writable stream 被關閉
    if (writable) {
      try {
        await writable.abort();
      } catch (abortError) {
        console.warn('⚠️ 中止寫入時發生錯誤:', abortError);
      }
    }

    console.error('❌ 儲存檔案失敗:', error);
    console.error('📋 錯誤詳情:', {
      name: error.name,
      message: error.message,
      stack: error.stack
    });

    // 提供更友善的錯誤訊息
    let friendlyMessage = error.message;
    if (error.name === 'NotAllowedError') {
      friendlyMessage = '沒有寫入權限，請重新選擇資料夾';
    } else if (error.name === 'SecurityError') {
      friendlyMessage = '安全性限制，無法存取該資料夾';
    } else if (error.name === 'QuotaExceededError') {
      friendlyMessage = '儲存空間不足';
    } else if (error.name === 'InvalidStateError') {
      friendlyMessage = '資料夾狀態無效，請重新選擇';
    } else if (error.name === 'NotFoundError') {
      friendlyMessage = '找不到資料夾，請重新選擇';
    }

    return { success: false, message: friendlyMessage };
  }
}
