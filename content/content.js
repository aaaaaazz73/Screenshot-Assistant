/**
 * Content Script: 範圍選取介面 + 浮動截圖按鈕
 */

// 全域變數 - 範圍選取
let overlay = null;
let cropBox = null;
let dimensionsDisplay = null;
let isDragging = false;
let isResizing = false;
let currentHandle = null;
let startX = 0;
let startY = 0;
let startLeft = 0;
let startTop = 0;
let startWidth = 0;
let startHeight = 0;

// 全域變數 - 浮動按鈕
let floatingBtn = null;

// 監聽來自 popup 的訊息
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'showCropUI') {
    showCropInterface();
    sendResponse({ success: true });
  } else if (message.action === 'toggleFloatingBtn') {
    if (message.enabled) {
      showFloatingBtn();
    } else {
      hideFloatingBtn();
    }
    sendResponse({ success: true });
  }
  return true;
});

// 頁面載入時檢查是否需要顯示浮動按鈕
chrome.storage.local.get(['floatingBtnEnabled'], (result) => {
  if (result.floatingBtnEnabled) {
    showFloatingBtn();
  }
});

/**
 * 顯示範圍選取介面
 */
function showCropInterface() {
  // 如果已經存在，先移除
  if (overlay) {
    removeCropInterface();
  }

  // 建立遮罩
  overlay = document.createElement('div');
  overlay.className = 'screenshot-overlay';

  // 建立選取框
  cropBox = document.createElement('div');
  cropBox.className = 'crop-box';

  // 計算初始位置（螢幕中央，390x844）
  const defaultWidth = 390;
  const defaultHeight = 844;
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;

  const initialLeft = Math.max(0, (viewportWidth - defaultWidth) / 2);
  const initialTop = Math.max(0, (viewportHeight - defaultHeight) / 2);

  cropBox.style.left = initialLeft + 'px';
  cropBox.style.top = initialTop + 'px';
  cropBox.style.width = defaultWidth + 'px';
  cropBox.style.height = defaultHeight + 'px';

  // 建立控制點（四個角 + 四條邊）
  const handles = [
    'top-left', 'top', 'top-right',
    'left', 'right',
    'bottom-left', 'bottom', 'bottom-right'
  ];
  handles.forEach(position => {
    const handle = document.createElement('div');
    handle.className = `resize-handle ${position}`;
    handle.dataset.position = position;
    cropBox.appendChild(handle);
  });

  // 建立尺寸顯示
  dimensionsDisplay = document.createElement('div');
  dimensionsDisplay.className = 'crop-dimensions';
  updateDimensions();
  cropBox.appendChild(dimensionsDisplay);

  // 建立提示文字
  const hintText = document.createElement('div');
  hintText.className = 'crop-hint';
  hintText.textContent = '拖曳選取框移動位置，拖曳控制點調整大小';

  // 建立按鈕容器
  const buttonsContainer = document.createElement('div');
  buttonsContainer.className = 'crop-buttons';

  // 確認按鈕
  const confirmBtn = document.createElement('button');
  confirmBtn.className = 'crop-button confirm';
  confirmBtn.textContent = '✓ 確認';
  confirmBtn.addEventListener('click', handleConfirm);

  // 取消按鈕
  const cancelBtn = document.createElement('button');
  cancelBtn.className = 'crop-button cancel';
  cancelBtn.textContent = '✕ 取消';
  cancelBtn.addEventListener('click', removeCropInterface);

  buttonsContainer.appendChild(confirmBtn);
  buttonsContainer.appendChild(cancelBtn);

  // 組裝 DOM
  overlay.appendChild(cropBox);
  overlay.appendChild(hintText);
  overlay.appendChild(buttonsContainer);
  document.body.appendChild(overlay);

  // 綁定事件
  bindEvents();
}

/**
 * 綁定拖拉事件
 */
function bindEvents() {
  // 選取框移動
  cropBox.addEventListener('mousedown', handleMouseDown);

  // 控制點調整大小
  const handles = cropBox.querySelectorAll('.resize-handle');
  handles.forEach((handle) => {
    handle.addEventListener('mousedown', handleResizeStart, true);
  });

  // 全域滑鼠事件
  document.addEventListener('mousemove', handleMouseMove);
  document.addEventListener('mouseup', handleMouseUp);
}

/**
 * 解除綁定事件
 */
function unbindEvents() {
  document.removeEventListener('mousemove', handleMouseMove);
  document.removeEventListener('mouseup', handleMouseUp);
}

/**
 * 處理選取框拖拉開始
 */
function handleMouseDown(e) {
  // 如果點擊的是控制點，不處理
  if (e.target.classList.contains('resize-handle')) {
    return;
  }

  isDragging = true;
  startX = e.clientX;
  startY = e.clientY;
  startLeft = cropBox.offsetLeft;
  startTop = cropBox.offsetTop;

  e.preventDefault();
}

/**
 * 處理控制點調整大小開始
 */
function handleResizeStart(e) {
  isResizing = true;
  currentHandle = e.target.dataset.position;
  startX = e.clientX;
  startY = e.clientY;
  startLeft = cropBox.offsetLeft;
  startTop = cropBox.offsetTop;
  startWidth = cropBox.offsetWidth;
  startHeight = cropBox.offsetHeight;

  e.stopPropagation();
  e.preventDefault();
}

/**
 * 處理滑鼠移動
 */
function handleMouseMove(e) {
  if (isDragging) {
    // 移動選取框
    const deltaX = e.clientX - startX;
    const deltaY = e.clientY - startY;

    let newLeft = startLeft + deltaX;
    let newTop = startTop + deltaY;

    // 限制在視窗範圍內
    newLeft = Math.max(0, Math.min(newLeft, window.innerWidth - cropBox.offsetWidth));
    newTop = Math.max(0, Math.min(newTop, window.innerHeight - cropBox.offsetHeight));

    cropBox.style.left = newLeft + 'px';
    cropBox.style.top = newTop + 'px';

  } else if (isResizing) {
    // 調整大小
    const deltaX = e.clientX - startX;
    const deltaY = e.clientY - startY;

    let newLeft = startLeft;
    let newTop = startTop;
    let newWidth = startWidth;
    let newHeight = startHeight;

    switch (currentHandle) {
      case 'top-left':
        newLeft = startLeft + deltaX;
        newTop = startTop + deltaY;
        newWidth = startWidth - deltaX;
        newHeight = startHeight - deltaY;
        break;
      case 'top':
        newTop = startTop + deltaY;
        newHeight = startHeight - deltaY;
        break;
      case 'top-right':
        newTop = startTop + deltaY;
        newWidth = startWidth + deltaX;
        newHeight = startHeight - deltaY;
        break;
      case 'left':
        newLeft = startLeft + deltaX;
        newWidth = startWidth - deltaX;
        break;
      case 'right':
        newWidth = startWidth + deltaX;
        break;
      case 'bottom-left':
        newLeft = startLeft + deltaX;
        newWidth = startWidth - deltaX;
        newHeight = startHeight + deltaY;
        break;
      case 'bottom':
        newHeight = startHeight + deltaY;
        break;
      case 'bottom-right':
        newWidth = startWidth + deltaX;
        newHeight = startHeight + deltaY;
        break;
    }

    // 限制最小尺寸
    const minSize = 50;
    if (newWidth < minSize || newHeight < minSize) {
      return;
    }

    // 限制在視窗範圍內
    if (newLeft < 0 || newTop < 0 ||
        newLeft + newWidth > window.innerWidth ||
        newTop + newHeight > window.innerHeight) {
      return;
    }

    cropBox.style.left = newLeft + 'px';
    cropBox.style.top = newTop + 'px';
    cropBox.style.width = newWidth + 'px';
    cropBox.style.height = newHeight + 'px';

    updateDimensions();
  }
}

/**
 * 處理滑鼠放開
 */
function handleMouseUp(e) {
  if (isDragging || isResizing) {
    updateDimensions();
  }

  isDragging = false;
  isResizing = false;
  currentHandle = null;
}

/**
 * 更新尺寸顯示
 */
function updateDimensions() {
  if (dimensionsDisplay && cropBox) {
    const width = Math.round(cropBox.offsetWidth);
    const height = Math.round(cropBox.offsetHeight);
    dimensionsDisplay.textContent = `${width} × ${height}`;
  }
}

/**
 * 處理確認按鈕
 */
async function handleConfirm() {
  // 取得選取範圍
  const cropArea = {
    x: Math.round(cropBox.offsetLeft),
    y: Math.round(cropBox.offsetTop),
    width: Math.round(cropBox.offsetWidth),
    height: Math.round(cropBox.offsetHeight)
  };

  // 儲存到 chrome.storage
  await chrome.storage.local.set({ cropArea });

  // 發送訊息給 popup（如果 popup 還開著）
  chrome.runtime.sendMessage({
    action: 'cropAreaSet',
    cropArea: cropArea
  }).catch(() => {
    // popup 可能已關閉，忽略錯誤
  });

  // 移除介面
  removeCropInterface();
}

/**
 * 移除範圍選取介面
 */
function removeCropInterface() {
  if (overlay && overlay.parentNode) {
    unbindEvents();
    overlay.parentNode.removeChild(overlay);
    overlay = null;
    cropBox = null;
    dimensionsDisplay = null;
  }
}

// 按 ESC 鍵取消
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && overlay) {
    removeCropInterface();
  }
});

/**
 * 顯示浮動截圖按鈕
 */
function showFloatingBtn() {
  // 如果已經存在，不重複建立
  if (floatingBtn) {
    return;
  }

  // 建立浮動按鈕
  floatingBtn = document.createElement('button');
  floatingBtn.className = 'floating-capture-btn';
  floatingBtn.textContent = '📸';
  floatingBtn.title = '立即截圖';

  // 綁定點擊事件
  floatingBtn.addEventListener('click', handleFloatingBtnClick);

  // 添加到頁面
  document.body.appendChild(floatingBtn);
}

/**
 * 隱藏浮動截圖按鈕
 */
function hideFloatingBtn() {
  if (floatingBtn && floatingBtn.parentNode) {
    floatingBtn.removeEventListener('click', handleFloatingBtnClick);
    floatingBtn.parentNode.removeChild(floatingBtn);
    floatingBtn = null;
  }
}

/**
 * 處理浮動按鈕點擊
 */
async function handleFloatingBtnClick() {
  console.log('🎬 === 浮動按鈕點擊開始 ===');

  try {
    // 添加點擊動畫
    if (floatingBtn) {
      floatingBtn.classList.add('capturing');
    }

    // 檢查是否已經選擇資料夾
    console.log('📂 檢查資料夾狀態...');
    let folderData = await getSelectedFolderInfo();
    console.log('📂 資料夾檢查結果:', folderData);

    // 如果沒有選擇資料夾，提示使用者選擇
    if (!folderData) {
      console.log('⚠️ 未選擇資料夾，開啟選擇器');

      // 移除動畫
      if (floatingBtn) {
        floatingBtn.classList.remove('capturing');
      }

      showFloatingMessage('請選擇儲存資料夾...', 2000);

      // 呼叫資料夾選擇器
      let selectResult;
      try {
        selectResult = await selectFolder();
        console.log('📁 選擇器結果:', selectResult);
      } catch (error) {
        console.error('❌ 資料夾選擇失敗:', error);
        showFloatingMessage('✗ 無法開啟資料夾選擇器', 2000);
        return;
      }

      if (!selectResult || !selectResult.success) {
        if (selectResult && selectResult.message && selectResult.message !== '已取消選擇') {
          showFloatingMessage(`✗ ${selectResult.message}`, 3000);
        } else {
          console.log('ℹ️ 使用者取消選擇');
          showFloatingMessage('已取消截圖', 2000);
        }
        return;
      }

      // 重新獲取資料夾資訊
      console.log('🔄 重新獲取資料夾資訊...');
      folderData = await getSelectedFolderInfo();

      if (!folderData) {
        console.error('❌ 無法取得資料夾資訊');
        showFloatingMessage('✗ 無法取得資料夾資訊', 2000);
        return;
      }

      console.log('✓ 資料夾已選擇:', folderData.name);
      showFloatingMessage('✓ 資料夾已選擇，正在截圖...', 1500);

      // 重新添加動畫
      if (floatingBtn) {
        floatingBtn.classList.add('capturing');
      }

      // 等待一下讓訊息顯示
      await new Promise(resolve => setTimeout(resolve, 500));
    } else {
      console.log('✓ 已有資料夾:', folderData.name);
      if (folderData.needsPermission) {
        console.log('⚠️ 資料夾需要權限授予');
        showFloatingMessage('需要授予資料夾權限...', 1500);
      }
    }

    // 發送截圖請求給 background script
    console.log('📸 發送截圖請求...');
    let response;
    try {
      response = await chrome.runtime.sendMessage({
        action: 'captureFromFloatingBtn'
      });
      console.log('📸 截圖響應:', response);
    } catch (error) {
      console.error('❌ 發送截圖請求失敗:', error);
      if (floatingBtn) {
        floatingBtn.classList.remove('capturing');
      }
      showFloatingMessage('✗ 截圖請求失敗，請重試', 2000);
      return;
    }

    // 移除動畫
    setTimeout(() => {
      if (floatingBtn) {
        floatingBtn.classList.remove('capturing');
      }
    }, 800);

    if (response && response.success) {
      const { dataUrl, filename } = response;
      console.log('✓ 截圖成功，檔名:', filename);

      // 直接儲存到選擇的資料夾
      showFloatingMessage('正在儲存截圖...', 1000);
      console.log('💾 開始儲存到資料夾...');

      const saveResult = await saveScreenshotToFolder(dataUrl, filename);
      console.log('💾 儲存結果:', saveResult);

      if (saveResult.success) {
        console.log('✅ 儲存成功!');
        showFloatingMessage(`✓ 截圖已儲存至 ${folderData.name}！`, 3000);
      } else {
        console.error('❌ 儲存失敗:', saveResult.message);
        showFloatingMessage(`✗ 儲存失敗: ${saveResult.message}`, 3000);
      }
    } else {
      const errorMsg = response?.error || '未知錯誤';
      console.error('❌ 截圖失敗:', errorMsg);
      showFloatingMessage(`✗ 截圖失敗: ${errorMsg}`, 3000);
    }

    console.log('🎬 === 浮動按鈕點擊結束 ===');

  } catch (error) {
    console.error('❌ 浮動按鈕截圖發生異常:', error);
    console.error('📋 錯誤堆疊:', error.stack);

    if (floatingBtn) {
      floatingBtn.classList.remove('capturing');
    }
    showFloatingMessage('✗ 截圖失敗，請重試', 2000);
  }
}

/**
 * 顯示浮動提示訊息
 */
function showFloatingMessage(message, duration = 2000) {
  // 建立提示元素
  const messageEl = document.createElement('div');
  messageEl.className = 'floating-message';
  messageEl.textContent = message;
  document.body.appendChild(messageEl);

  // 動畫顯示
  setTimeout(() => messageEl.classList.add('show'), 10);

  // 自動移除
  setTimeout(() => {
    messageEl.classList.remove('show');
    setTimeout(() => {
      if (messageEl.parentNode) {
        messageEl.parentNode.removeChild(messageEl);
      }
    }, 300);
  }, duration);
}
