/**
 * writing-task-1/js/app-t1.js
 * BỘ ĐIỀU KHIỂN TASK 1 THEO PHONG CÁCH DUOLINGO X TRẠM IELTS
 * BẢN FULL ĐẦY ĐỦ 100% - AUTO-SAVE THỜI GIAN THỰC, NÚT LƯU TẠM DRAFT,
 * FIX DEEP-LINK XEM LẠI TỪ TRANG CHỦ & FIX HIỂN THỊ CÂU GỐC TRONG AI SỬA BÀI
 */
import '../../js/auth-lock.js';
import { CONFIG } from '../../js/config.js';
import { stateManager } from '../../js/state.js';
import { FirebaseSync } from '../../js/firebase-sync.js';
import { showToast } from '../../js/shared/ui-toast.js';
import { escapeHtml, sanitizeHtml } from '../../js/shared/sanitize.js';
import { syncAttemptToCloud } from '../../js/shared/cloud-sync.js';
import { streamGeminiTask1 } from './api-t1.js?v=20261229';

let manifestData = [];
let currentItemJson = null;
let currentBase64Image = null;
let imageLoadingPromise = null;
let currentCategory = "ALL";
let activeExerciseKey = null;

// Bộ đếm thời gian xem gợi ý
let guideTimerInterval = null;
let guideTotalOpenSeconds = 0;
let isGuideOpen = false;

// Bộ đếm thời gian làm bài (Stopwatch) để tính giờ tiếp tục khi mở lại bài dở
let task1TimerInterval = null;
let task1ElapsedSeconds = 0;
let isTask1TimerRunning = false;

const CATEGORIES = ["ALL", "Line Graph", "Bar Chart", "Pie Chart", "Table", "Mixed Charts", "Map", "Floor Plan", "Process"];
const CLOUD_SCRIPT_URL = CONFIG.DRIVE_STORAGE_URL;

if (typeof marked !== 'undefined') marked.setOptions({ breaks: true, gfm: true });

document.addEventListener('DOMContentLoaded', async () => {
  setupWorkspaceListeners();
  injectSaveDraftButton();
  await loadManifestAndInitPortal();
  handleUrlDeepLink();
});

// =========================================================================
// 1. QUẢN LÝ LƯU TRỮ BẢN NHÁP (DRAFT AUTO-SAVE & RESUME)
// =========================================================================
function getWT1DraftKey(key) {
  return `ielts_wt1_draft_${key}`;
}

function saveWT1Draft(key, text, elapsedSec = 0) {
  if (!key) return;
  const draftData = {
    text: text,
    elapsedSeconds: elapsedSec,
    guideSeconds: guideTotalOpenSeconds,
    updatedAt: new Date().toISOString()
  };
  localStorage.setItem(getWT1DraftKey(key), JSON.stringify(draftData));
}

function loadWT1Draft(key) {
  if (!key) return null;
  try {
    const raw = localStorage.getItem(getWT1DraftKey(key));
    return raw ? JSON.parse(raw) : null;
  } catch(e) {
    return null;
  }
}

function clearWT1Draft(key) {
  if (!key) return;
  localStorage.removeItem(getWT1DraftKey(key));
}

// Tự động chèn nút "💾 Lưu Tạm Bài Làm" vào giao diện kế bên nút Nộp Bài
function injectSaveDraftButton() {
  const submitBtn = document.getElementById('btnSubmitGrading');
  if (!submitBtn || document.getElementById('btnSaveDraftWT1')) return;

  const draftBtn = document.createElement('button');
  draftBtn.id = 'btnSaveDraftWT1';
  draftBtn.type = 'button';
  draftBtn.className = 'btn-3d btn-3d-white';
  draftBtn.style.cssText = 'padding: 12px 18px; font-size: 13.5px; font-weight: 900; margin-right: 10px; border-color: #86EFAC; color: #166534;';
  draftBtn.innerHTML = '💾 Lưu Tạm (Làm Tiếp Sau)';
  draftBtn.onclick = () => {
    const essay = document.getElementById('studentEssayInput')?.value || '';
    saveWT1Draft(activeExerciseKey, essay, task1ElapsedSeconds);
    showToast(`✅ Đã lưu tạm bài viết thành công (${task1ElapsedSeconds} giây làm bài). Lần sau mở bài này em sẽ được viết tiếp!`);
  };

  submitBtn.parentNode.insertBefore(draftBtn, submitBtn);
}

// Bộ đếm thời gian làm bài viết
function startTask1Timer() {
  if (isTask1TimerRunning) return;
  isTask1TimerRunning = true;
  task1TimerInterval = setInterval(() => {
    task1ElapsedSeconds++;
  }, 1000);
}

function pauseTask1Timer() {
  isTask1TimerRunning = false;
  if (task1TimerInterval) {
    clearInterval(task1TimerInterval);
    task1TimerInterval = null;
  }
}

function resetTask1Timer(initialSeconds = 0) {
  pauseTask1Timer();
  task1ElapsedSeconds = initialSeconds;
}

// =========================================================================
// 2. QUẢN LÝ LƯU TRỮ TỪNG LẦN LÀM (ATTEMPTS: LẦN 1, LẦN 2...)
// =========================================================================
function getWT1StorageKey(key) {
  return `ielts_wt1_attempts_${key}`;
}

function getWT1Attempts(key) {
  try {
    const raw = localStorage.getItem(getWT1StorageKey(key));
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function saveWT1Attempt(key, attemptData) {
  try {
    const attempts = getWT1Attempts(key);
    attempts.unshift(attemptData); // Lần mới nhất lên đầu
    localStorage.setItem(getWT1StorageKey(key), JSON.stringify(attempts));
  } catch (e) {
    console.warn("Lỗi lưu lần làm WT1:", e);
  }
}

function getCompletedRecord(title) {
  try {
    const list = stateManager.getLocalHistory();
    return list.find(item => item.testTitle && item.testTitle.includes(title));
  } catch (e) {
    return null;
  }
}

// =========================================================================
// 3. XỬ LÝ DEEP-LINK NÚT "XEM LẠI" TỪ TRANG CHỦ
// =========================================================================
async function handleUrlDeepLink() {
  const urlParams = new URLSearchParams(window.location.search);
  const attemptId = urlParams.get('attemptId');
  const emailParam = urlParams.get('email') || '';
  const testParam = urlParams.get('test') || urlParams.get('file');

  // Trường hợp 1: Nhấp "Xem lại" có attemptId từ trang chủ / báo cáo / admin
  if (attemptId) {
    try {
      let foundAttempt = null;
      const targetEmail = emailParam || stateManager.getUser()?.email || '';
      if (targetEmail && typeof FirebaseSync?.getAttemptById === 'function') {
        foundAttempt = await FirebaseSync.getAttemptById(targetEmail, attemptId).catch(() => null);
      }
      if (!foundAttempt) {
        const localHist = stateManager.getLocalHistory();
        foundAttempt = localHist.find(a => a.id === attemptId) || null;
      }

      if (foundAttempt) {
        // Tìm bài tương ứng trong manifest
        const titleStr = foundAttempt.testTitle || '';
        const matchedItem = manifestData.find(item => 
          titleStr.includes(item.id) || 
          titleStr.includes(item.title) ||
          (foundAttempt.details && foundAttempt.details.includes(item.title))
        ) || manifestData[0];

        if (matchedItem) {
          const itemKey = matchedItem.id || matchedItem.title;
          await window.startLessonTask1(matchedItem.file, matchedItem.image || '', matchedItem.type, itemKey);
          restoreAttemptToWorkspace(foundAttempt);
          return;
        }
      }
    } catch(e) {
      console.warn("Lỗi xử lý deep-link attemptId:", e);
    }
  }

  // Trường hợp 2: Có test/file trực tiếp trên URL
  if (testParam) {
    const matchedItem = manifestData.find(item => item.file.includes(testParam) || item.id === testParam);
    if (matchedItem) {
      const itemKey = matchedItem.id || matchedItem.title;
      window.startLessonTask1(matchedItem.file, matchedItem.image || '', matchedItem.type, itemKey);
    }
  }
}

function restoreAttemptToWorkspace(attempt) {
  const essayInput = document.getElementById('studentEssayInput');
  const resultBox = document.getElementById('resultBox');
  const resultMarkdown = document.getElementById('resultMarkdown');
  const statusBar = document.getElementById('statusBar');

  let essayText = '';
  let aiText = '';

  if (attempt.details && attempt.details.includes('BÀI LÀM HỌC VIÊN:')) {
    const parts = attempt.details.split('BÀI LÀM HỌC VIÊN:');
    if (parts[1]) {
      const subParts = parts[1].split('BÀI CHẤM AI:');
      essayText = subParts[0].trim();
      aiText = subParts[1] ? subParts[1].trim() : '';
    }
  } else if (attempt.studentEssay) {
    essayText = attempt.studentEssay;
    aiText = attempt.aiFeedback || '';
  }

  if (essayInput) {
    essayInput.value = essayText;
    document.getElementById('wordCounter').innerText = `${essayText ? essayText.split(/\s+/).length : 0} từ`;
  }

  if (resultBox && resultMarkdown) {
    resultBox.style.display = 'block';
    statusBar.innerHTML = `📜 ĐANG XEM LẠI BÀI LÀM: <b>${attempt.testTitle}</b> (Nộp lúc: ${attempt.timestamp}) — Điểm: <b>${attempt.score}</b>`;
    resultMarkdown.innerHTML = marked.parse(aiText || '<i>Chưa có dữ liệu bài chấm chi tiết.</i>');
    resultBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

// ==================== MÀN HÌNH 1: PORTAL LOGIC ====================
async function loadManifestAndInitPortal() {
  try {
    const res = await fetch('data/manifest-t1.json');
    manifestData = await res.json();
    renderTabs();
    renderCards();
  } catch (err) {
    console.error("Lỗi manifest Task 1:", err);
  }
}

function renderTabs() {
  const container = document.getElementById('categoryTabsContainer');
  if (!container) return;
  container.innerHTML = CATEGORIES.map(cat => {
    const isActive = cat === currentCategory;
    return `
      <button onclick="window.switchTask1Category('${cat}')" class="t1-tab-btn ${isActive ? 'active' : ''}">
        ${cat === 'ALL' ? `Tất cả ${manifestData.length} đề` : cat}
      </button>
    `;
  }).join('');
}

window.switchTask1Category = (cat) => {
  currentCategory = cat;
  renderTabs();
  renderCards();
};

function renderCards() {
  const container = document.getElementById('portalCardsGrid');
  const search = (document.getElementById('portalSearchInput')?.value || '').toLowerCase().trim();
  if (!container) return;

  let completedCount = 0;
  manifestData.forEach(item => {
    const attempts = getWT1Attempts(item.id || item.title);
    if (attempts.length > 0 || getCompletedRecord(item.title)) completedCount++;
  });
  
  const progBadge = document.getElementById('portalProgressBadge');
  if (progBadge) {
    progBadge.innerText = `${completedCount}/${manifestData.length} Đã viết`;
  }

  const filtered = manifestData.filter(item => {
    const matchCat = (currentCategory === "ALL") || item.type === currentCategory;
    const matchSearch = item.title.toLowerCase().includes(search) || item.id.toLowerCase().includes(search);
    return matchCat && matchSearch;
  });

  if (filtered.length === 0) {
    container.innerHTML = `
      <div style="grid-column: 1 / -1; padding: 40px; text-align: center; color: var(--text-muted); font-weight: 800; font-size: 16px; background: #FFFFFF; border-radius: 22px; border: 2.5px dashed var(--border-color);">
        Không tìm thấy đề thi phù hợp!
      </div>
    `;
    return;
  }

  container.innerHTML = filtered.map(item => {
    const itemKey = item.id || item.title;
    const attempts = getWT1Attempts(itemKey);
    const rec = getCompletedRecord(item.title);
    const draft = loadWT1Draft(itemKey);
    const isDone = attempts.length > 0 || !!rec;
    const count = attempts.length > 0 ? attempts.length : (isDone ? 1 : 0);
    const latestScore = attempts.length > 0 ? attempts[0].score : (rec?.score || 'Đã viết');

    return `
      <div class="t1-lesson-card ${isDone ? 'is-done' : ''}">
        <div>
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 10px;">
            <span class="badge" style="background: ${isDone ? '#DCFCE7' : '#CCFBF1'}; color: ${isDone ? '#166534' : '#0F766E'};">
              ${item.type}
            </span>
            ${isDone 
              ? `<span style="font-size: 12.5px; font-weight: 900; background: #DCFCE7; color: #166534; padding: 2px 8px; border-radius: 6px; border: 1px solid #86EFAC;">
                   ✓ Đã viết ${count} lần (${latestScore})
                 </span>` 
              : (draft ? `<span style="font-size: 12px; font-weight: 800; background: #FEF3C7; color: #92400E; padding: 2px 6px; border-radius: 6px;">● Đang viết dở</span>` : `<span style="font-size: 12.5px; font-weight: 800; color: var(--text-muted);">● Chưa làm</span>`)
            }
          </div>
          <h4 style="font-size: 16.5px; font-weight: 900; color: var(--text-main); margin: 6px 0 16px 0; line-height: 1.4;" title="${item.title}">
            ${item.title}
          </h4>
        </div>

        <div style="display: flex; gap: 8px; margin-top: 10px;">
          <button onclick="window.startLessonTask1('${item.file}', '${item.image || ''}', '${item.type}', '${itemKey}')" class="btn-3d ${isDone ? 'btn-3d-green' : 'btn-3d-teal'}" style="flex: 1; padding: 10px 14px; font-size: 13px;">
            ${isDone ? `+ Viết tiếp lần ${count + 1}` : (draft ? 'Viết tiếp bài dở →' : 'Vào phòng thi viết →')}
          </button>
          ${isDone ? `
            <button onclick="window.openPastAttemptsTask1('${item.file}', '${item.image || ''}', '${item.type}', '${itemKey}')" class="btn-3d btn-3d-white" style="padding: 10px 12px; font-size: 13px;" title="Xem lại bài viết và nhận xét AI">
              👁️ Xem (${count})
            </button>
          ` : ''}
        </div>
      </div>
    `;
  }).join('');
}

window.filterTask1Cards = () => renderCards();

// ==================== CHUYỂN QUA LẠI WORKSPACE ====================
window.startLessonTask1 = async (filePath, imageSrc, chartType, itemKey) => {
  activeExerciseKey = itemKey || filePath;
  document.getElementById('portalScreen').classList.add('hidden');
  document.getElementById('workspaceScreen').classList.remove('hidden');
  window.scrollTo({ top: 0, behavior: 'smooth' });

  document.getElementById('chartTypeBadge').innerText = chartType;

  // Khôi phục bản nháp dở dang nếu có
  const draft = loadWT1Draft(activeExerciseKey);
  const essayInput = document.getElementById('studentEssayInput');
  if (draft && essayInput) {
    essayInput.value = draft.text || '';
    resetTask1Timer(draft.elapsedSeconds || 0);
    guideTotalOpenSeconds = draft.guideSeconds || 0;
    updateTimerBadge();
    const count = draft.text.trim() ? draft.text.trim().split(/\s+/).length : 0;
    document.getElementById('wordCounter').innerText = `${count} từ (Bản nháp)`;
  } else {
    if (essayInput) essayInput.value = '';
    resetTask1Timer(0);
    resetGuideTimer();
    document.getElementById('wordCounter').innerText = `0 từ`;
  }

  startTask1Timer();

  try {
    const res = await fetch(filePath);
    currentItemJson = await res.json();
    document.getElementById('promptDisplayText').innerText = currentItemJson.prompt || "The graph below shows...";
    const finalImg = currentItemJson.image || imageSrc;
    if (finalImg) {
      showImage(finalImg);
      loadRemoteImageToBase64(finalImg);
    } else {
      removeImage();
    }
    renderGuideContent(currentItemJson.guide);
    renderWorkspacePastAttemptsBar();
    resetQAChatBox();
  } catch (err) {
    console.warn("Lỗi tải chi tiết:", err.message);
    if (imageSrc) {
      showImage(imageSrc);
      loadRemoteImageToBase64(imageSrc);
    } else {
      removeImage();
    }
    renderGuideContent(null);
  }
};

window.openPastAttemptsTask1 = async (filePath, imageSrc, chartType, itemKey) => {
  await window.startLessonTask1(filePath, imageSrc, chartType, itemKey);
  setTimeout(() => {
    window.viewPastAttemptDetailWT1(0);
  }, 400);
};

window.backToPortalTask1 = () => {
  // Lưu tạm trước khi thoát ra danh mục
  const essay = document.getElementById('studentEssayInput')?.value || '';
  if (essay.trim()) {
    saveWT1Draft(activeExerciseKey, essay, task1ElapsedSeconds);
  }
  pauseTask1Timer();

  document.getElementById('workspaceScreen').classList.add('hidden');
  document.getElementById('portalScreen').classList.remove('hidden');
  renderCards();
};

// ==================== WORKSPACE LISTENERS & AUTO-SAVE ====================
function setupWorkspaceListeners() {
  const essayInput = document.getElementById('studentEssayInput');
  let autoSaveTimeout = null;

  essayInput?.addEventListener('input', () => {
    const text = essayInput.value;
    const count = text.trim() ? text.trim().split(/\s+/).length : 0;
    document.getElementById('wordCounter').innerText = `${count} từ`;

    // Tự động kích hoạt bộ đếm thời gian khi bắt đầu gõ
    if (!isTask1TimerRunning) startTask1Timer();

    // Auto-save sau mỗi 1.5 giây dừng gõ phím
    clearTimeout(autoSaveTimeout);
    autoSaveTimeout = setTimeout(() => {
      saveWT1Draft(activeExerciseKey, text, task1ElapsedSeconds);
    }, 1500);
  });

  document.getElementById('btnToggleGuide')?.addEventListener('click', toggleGuide);
  const fileInput = document.getElementById('chartFileInput');
  fileInput?.addEventListener('change', (e) => handleImageUpload(e.target.files[0]));
  document.getElementById('btnRemoveImage')?.addEventListener('click', removeImage);

  window.addEventListener('paste', (e) => {
    const items = (e.clipboardData || window.clipboardData).items;
    for (let item of items) {
      if (item.type.includes('image')) {
        handleImageUpload(item.getAsFile());
        break;
      }
    }
  });

  document.getElementById('btnSubmitGrading')?.addEventListener('click', submitEssay);
}

// =========================================================================
// 4. THANH HIỂN THỊ CÁC LẦN NỘP BÀI CŨ
// =========================================================================
function renderWorkspacePastAttemptsBar() {
  let bar = document.getElementById('wt1PastAttemptsBar');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'wt1PastAttemptsBar';
    const workspace = document.querySelector('.workspace-t1');
    if (workspace) workspace.parentNode.insertBefore(bar, workspace);
  }

  const attempts = getWT1Attempts(activeExerciseKey);
  if (attempts.length === 0) {
    bar.innerHTML = '';
    return;
  }

  let html = `
    <div style="background: #F0FDF4; border: 2px solid #86EFAC; border-radius: 16px; padding: 12px 18px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
      <div>
        <b style="color: #166534; font-size: 14px;">📜 Đề này Em đã viết ${attempts.length} lần trước đây:</b>
        <div style="display: flex; gap: 8px; margin-top: 6px; flex-wrap: wrap;">
  `;

  attempts.forEach((att, idx) => {
    html += `
      <button type="button" onclick="window.viewPastAttemptDetailWT1(${idx})" style="background: #FFFFFF; border: 1.5px solid #86EFAC; border-bottom: 3px solid #22C55E; padding: 4px 10px; border-radius: 8px; font-weight: 800; font-size: 12.5px; cursor: pointer; color: #166534;">
        Lần ${att.attemptNum || (attempts.length - idx)}: <b>${att.score}</b> (${att.timestamp.split(' - ')[0]})
      </button>
    `;
  });

  html += `
        </div>
      </div>
      <span style="font-size: 12px; color: #15803D; font-weight: 700;">Nhấp vào lần làm để xem lại bản chấm cũ</span>
    </div>
  `;

  bar.innerHTML = html;
}

window.viewPastAttemptDetailWT1 = (idx) => {
  const attempts = getWT1Attempts(activeExerciseKey);
  const att = attempts[idx];
  if (!att) return;

  document.getElementById('studentEssayInput').value = att.studentEssay || '';
  const text = att.studentEssay || '';
  document.getElementById('wordCounter').innerText = `${text.trim() ? text.trim().split(/\s+/).length : 0} từ`;

  const resultBox = document.getElementById('resultBox');
  const resultMarkdown = document.getElementById('resultMarkdown');
  const statusBar = document.getElementById('statusBar');

  resultBox.style.display = 'block';
  statusBar.innerHTML = `📜 ĐANG XEM LẠI BÀI CHẤM: <b>LẦN ${att.attemptNum || 1}</b> (${att.timestamp}) — Điểm: <b>${att.score}</b>`;
  resultMarkdown.innerHTML = marked.parse(att.aiFeedback || '');
  resultBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

function renderGuideContent(guideMarkdown) {
  const box = document.getElementById('guideContentBox');
  if (guideMarkdown) {
    box.innerHTML = marked.parse(guideMarkdown);
  } else {
    box.innerHTML = `<p>Đề bài này chưa có phần hướng dẫn chi tiết. Em hãy chủ động quan sát hình và viết bài nhé!</p>`;
  }
}

function toggleGuide() {
  const box = document.getElementById('guideCollapsibleBox');
  const toggleText = document.getElementById('guideToggleText');
  const icon = document.getElementById('guideIcon');
  isGuideOpen = !isGuideOpen;

  if (isGuideOpen) {
    box.style.display = 'block';
    toggleText.innerText = 'THU GỌN HƯỚNG DẪN VIẾT';
    icon.innerText = '▲';
    startGuideTimer();
  } else {
    box.style.display = 'none';
    toggleText.innerText = 'MỞ HƯỚNG DẪN CHI TIẾT (TRẠM IELTS)';
    icon.innerText = '📖';
    stopGuideTimer();
  }
}

function startGuideTimer() {
  if (guideTimerInterval) clearInterval(guideTimerInterval);
  guideTimerInterval = setInterval(() => {
    guideTotalOpenSeconds++;
    updateTimerBadge();
  }, 1000);
}

function stopGuideTimer() {
  if (guideTimerInterval) {
    clearInterval(guideTimerInterval);
    guideTimerInterval = null;
  }
}

function resetGuideTimer() {
  stopGuideTimer();
  guideTotalOpenSeconds = 0;
  isGuideOpen = false;
  document.getElementById('guideCollapsibleBox').style.display = 'none';
  document.getElementById('guideToggleText').innerText = 'MỞ HƯỚNG DẪN CHI TIẾT (TRẠM IELTS)';
  document.getElementById('guideIcon').innerText = '📖';
  updateTimerBadge();
}

function updateTimerBadge() {
  const badge = document.getElementById('guideTimerBadge');
  if (!badge) return;
  if (guideTotalOpenSeconds > 30) {
    badge.className = 'timer-tag assisted';
    badge.innerHTML = `⚠️ Có trợ giúp (${guideTotalOpenSeconds}s > 30s)`;
  } else {
    badge.className = 'timer-tag independent';
    badge.innerHTML = `🛡️ Tự lực (${guideTotalOpenSeconds}s / tối đa 30s)`;
  }
}

function showImage(src) {
  const img = document.getElementById('chartImage');
  const fallback = document.getElementById('imageFallback');
  const removeBtn = document.getElementById('btnRemoveImage');

  img.onerror = () => {
    if (src.endsWith('.jpg')) img.src = src.replace('.jpg', '.jpeg');
    else if (src.endsWith('.jpeg')) img.src = src.replace('.jpeg', '.jpg');
    else { img.style.display = 'none'; fallback.style.display = 'block'; }
  };
  img.onload = () => { img.style.display = 'block'; fallback.style.display = 'none'; removeBtn.style.display = 'inline-block'; };
  img.src = src;
}

function updateAiVisionBadge(state) {
  let badge = document.getElementById('wt1AiVisionBadge');
  const img = document.getElementById('chartImage');
  if (!badge && img && img.parentNode) {
    badge = document.createElement('div');
    badge.id = 'wt1AiVisionBadge';
    badge.style.cssText = 'margin-top: 8px; display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 800; padding: 4px 10px; border-radius: 999px;';
    img.parentNode.appendChild(badge);
  }
  if (!badge) return;
  if (state === 'ready') {
    badge.style.background = '#DCFCE7';
    badge.style.color = '#166534';
    badge.style.border = '1px solid #86EFAC';
    badge.innerHTML = '👁️ AI đã nhận biểu đồ (Sẽ đối chiếu số liệu trực tiếp trên hình)';
    badge.style.display = 'inline-flex';
  } else if (state === 'loading') {
    badge.style.background = '#FEF3C7';
    badge.style.color = '#92400E';
    badge.style.border = '1px solid #FDE68A';
    badge.innerHTML = '⏳ Đang nạp ảnh biểu đồ cho AI...';
    badge.style.display = 'inline-flex';
  } else if (state === 'missing') {
    badge.style.background = '#FEE2E2';
    badge.style.color = '#991B1B';
    badge.style.border = '1px solid #FCA5A5';
    badge.innerHTML = '⚠️ Chưa có ảnh biểu đồ (Em có thể dán/tải ảnh lên để AI chấm chuẩn số liệu)';
    badge.style.display = 'inline-flex';
  } else {
    badge.style.display = 'none';
  }
}

function removeImage() {
  currentBase64Image = null;
  imageLoadingPromise = null;
  const img = document.getElementById('chartImage');
  img.src = '';
  img.style.display = 'none';
  document.getElementById('imageFallback').style.display = 'block';
  document.getElementById('btnRemoveImage').style.display = 'none';
  document.getElementById('chartFileInput').value = '';
  updateAiVisionBadge('missing');
}

function handleImageUpload(file) {
  if (!file || !file.type.startsWith('image/')) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    currentBase64Image = { mimeType: file.type, data: e.target.result.split(',')[1] };
    showImage(e.target.result);
    updateAiVisionBadge('ready');
  };
  reader.readAsDataURL(file);
}

async function loadRemoteImageToBase64(url) {
  currentBase64Image = null;
  if (!url) {
    updateAiVisionBadge('missing');
    return null;
  }
  updateAiVisionBadge('loading');
  const candidates = [url];
  if (url.endsWith('.jpg')) candidates.push(url.replace(/\.jpg$/i, '.jpeg'));
  else if (url.endsWith('.jpeg')) candidates.push(url.replace(/\.jpeg$/i, '.jpg'));

  imageLoadingPromise = (async () => {
    for (const candidateUrl of candidates) {
      try {
        const res = await fetch(candidateUrl);
        if (!res.ok) continue;
        const blob = await res.blob();
        if (!blob.type || !blob.type.startsWith('image/')) continue;
        const dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result);
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
        const base64Part = String(dataUrl).split(',')[1];
        if (base64Part) {
          currentBase64Image = { mimeType: blob.type || 'image/jpeg', data: base64Part };
          updateAiVisionBadge('ready');
          return currentBase64Image;
        }
      } catch (e) {}
    }
    updateAiVisionBadge('missing');
    return null;
  })();

  return imageLoadingPromise;
}

window.openImageModal = (src) => window.open(src, '_blank');

// =========================================================================
// 5. CHẤM BÀI AI (BẮT BUỘC TRÍCH DẪN CÂU GỐC CỦA HỌC SINH)
// =========================================================================
async function submitEssay() {
  const essay = document.getElementById('studentEssayInput').value.trim();
  if (!essay) {
    showToast("⚠️ Em vui lòng viết bài trước khi nộp nhé!");
    return;
  }

  stopGuideTimer();
  pauseTask1Timer();

  // Đảm bảo ảnh biểu đồ (nếu đang tải) đã sẵn sàng 100% trước khi gửi AI
  if (imageLoadingPromise) {
    await imageLoadingPromise.catch(() => null);
  }

  const isAssisted = guideTotalOpenSeconds > 30;
  const modeStatus = isAssisted 
    ? `Có trợ giúp từ gợi ý mẫu (${guideTotalOpenSeconds} giây xem hướng dẫn)`
    : `Tự lực làm bài hoàn toàn (${guideTotalOpenSeconds} giây)`;

  const prompt = currentItemJson?.prompt || document.getElementById('promptDisplayText').innerText;
  const submitBtn = document.getElementById('btnSubmitGrading');
  const resultBox = document.getElementById('resultBox');
  const resultMarkdown = document.getElementById('resultMarkdown');
  const statusBar = document.getElementById('statusBar');

  submitBtn.disabled = true;
  resultBox.style.display = 'block';
  resultMarkdown.innerHTML = '';
  statusBar.innerHTML = `⏳ Thầy đang phân tích và sửa bài 2 tầng cho em... (Thời gian làm bài: <b>${Math.round(task1ElapsedSeconds / 60)} phút</b> | Chế độ: <b>${modeStatus}</b>)`;

  const promptPayload = [{
    text: `
Bạn là Giám khảo IELTS chính thức & Giáo viên luyện thi Writing Task 1 kỳ cựu.
QUY TẮC XƯNG HÔ: Bắt buộc xưng "Thầy" và gọi học sinh là "Em".
THÔNG TIN LÀM BÀI: ${modeStatus}.

====================================================================
BẢNG TIÊU CHÍ CHẤM ĐIỂM CHUẨN IELTS WRITING TASK 1 (UPDATED MAY 2023)
====================================================================
NGUYÊN TẮC CỐT LÕI: Bài viết phải đáp ứng ĐẦY ĐỦ các đặc điểm tích cực ở một mức Band để đạt mức đó; bất kỳ hạn chế tiêu cực nào sẽ kéo điểm tiêu chí xuống mức thấp hơn.
- **Task Achievement (TA)**:
  + Band 9: Đáp ứng đầy đủ và chuẩn xác mọi yêu cầu đề; chọn lọc, làm nổi bật mọi đặc điểm chính xác đáng; hiếm có sai sót nhỏ về nội dung.
  + Band 8: Bao quát toàn bộ yêu cầu đề một cách phù hợp, đầy đủ; (Academic) chọn lọc khéo léo, trình bày, làm nổi bật và minh họa số liệu rõ ràng; đôi khi có vài thiếu sót nhỏ.
  + Band 7: Bao quát yêu cầu đề, nội dung phù hợp và chính xác; (Academic) có **overview rõ ràng**, phân nhóm dữ liệu hợp lý, nêu bật xu hướng/khác biệt chính nhưng minh họa/mở rộng có thể đầy đủ hơn.
  + Band 6: Tập trung vào yêu cầu đề, định dạng phù hợp; có cố gắng viết overview nhưng có thể thiếu sắc nét; chọn lọc và minh họa bằng số liệu tương đối ổn nhưng đôi chỗ chi tiết chưa chính xác/thiếu/thừa.
  + Band 5: Chỉ đáp ứng chung chung; tường thuật máy móc, thiên về liệt kê chi tiết mà thiếu bức tranh tổng thể (không có overview rõ ràng hoặc thiếu số liệu minh họa); có thông tin không liên quan/sai lệch ở chỗ trọng yếu.
  + Band 4 trở xuống: Chỉ mới cố gắng trả lời, chọn được rất ít đặc điểm chính, sai định dạng, lặp lại hoặc sai lệch dữ liệu nghiêm trọng. (<= 20 từ: Band 1).
- **Coherence & Cohesion (CC)**:
  + Band 9: Đọc trôi chảy tự nhiên, liên kết vô hình không gượng gạo, chia đoạn khéo léo.
  + Band 8: Dễ theo dõi, sắp xếp thông tin logic, quản lý liên kết tốt, chia đoạn hợp lý.
  + Band 7: Tổ chức logic, có mạch tiến triển rõ ràng suốt bài; dùng đa dạng phép nối, quy chiếu (reference) và thay thế (substitution) nhưng đôi chỗ hơi cứng hoặc lạm dụng/thiếu nhẹ.
  + Band 6: Sắp xếp nhìn chung mạch lạc; dùng từ nối có hiệu quả nhưng đôi chỗ máy móc, lặp hoặc sai/thiếu; quy chiếu chưa thật linh hoạt.
  + Band 5: Có tổ chức nhưng thiếu mạch lạc tổng thể; câu chưa nối mượt; lạm dụng/hạn chế từ nối; lặp từ do thiếu quy chiếu.
- **Lexical Resource (LR)**:
  + Band 9: Linh hoạt hoàn toàn, chính xác, tự nhiên và tinh tế; lỗi chính tả cực hiếm.
  + Band 8: Vốn từ rộng, diễn đạt chính xác, dùng khéo từ ít gặp/collocation phù hợp dù đôi lúc có sai sót nhỏ về chọn từ/chính tả.
  + Band 7: Vốn từ đủ để diễn đạt linh hoạt và chính xác; biết dùng từ ít gặp, có ý thức về văn phong và collocation dù còn vài lỗi nhỏ; ít lỗi chính tả.
  + Band 6: Đủ dùng cho bài; nghĩa nhìn chung rõ dù vốn từ hơi hạn chế hoặc thiếu chính xác; nếu mạo hiểm dùng từ khó có thể sai nhiều hơn; có vài lỗi chính tả nhưng không gây khó hiểu.
  + Band 5: Vốn từ hạn chế ở mức tối thiểu, lặp từ nhiều, hay sai văn phong/chọn từ; lỗi chính tả gây chút khó khăn cho người đọc.
- **Grammatical Range & Accuracy (GRA)**:
  + Band 9: Đa dạng cấu trúc, kiểm soát hoàn toàn, dấu câu chuẩn xác.
  + Band 8: Đa dạng cấu trúc linh hoạt và chính xác; đa số câu không lỗi; chỉ có vài lỗi nhỏ không mang tính hệ thống.
  + Band 7: Dùng đa dạng câu phức tương đối linh hoạt và chính xác; câu đúng ngữ pháp xuất hiện thường xuyên; còn vài lỗi nhỏ nhưng không cản trở hiểu.
  + Band 6: Kết hợp câu đơn và câu phức nhưng linh hoạt hạn chế; câu phức hay mắc lỗi hơn câu đơn; lỗi ngữ pháp/dấu câu có xuất hiện nhưng hiếm khi gây khó hiểu.
  + Band 5: Cấu trúc hạn chế, lặp lại; cố viết câu phức nhưng hay sai; lỗi ngữ pháp/dấu câu thường xuyên gây khó đọc.
- **TÍNH ĐIỂM OVERALL**: Mỗi tiêu chí chấm theo thang số nguyên hoặc 0.5 tùy mức độ khớp, sau đó tính trung bình cộng 4 tiêu chí và làm tròn đến 0.5 gần nhất (ví dụ: .25 làm tròn lên .5; .75 làm tròn lên nguyên kế tiếp; .125 làm tròn xuống).

====================================================================
QUY TẮC BẮT BUỘC KHI SỬA BÀI & ĐỐI CHIẾU (TRÁNH MÂU THUẪN ĐIỂM)
====================================================================
1. **KHÔNG BAO GIỜ NUỐT CÂU GỐC**: Ở mỗi câu trong Phần 1, BẮT BUỘC trích dẫn **nguyên văn 100%** câu học sinh đã viết ngay trong mục \`📝 Câu gốc của em\`. Tuyệt đối không tự ý sửa hoặc rút gọn câu gốc.
2. **KHÔNG LẶP LẠI 2 CÂU SỬA GIỐNG NHAU**: Mỗi bước chỉ xuất hiện **1 câu hoàn chỉnh duy nhất** kèm phần giải thích chi tiết lý do sửa.
3. **BỘ TRẦN KHÓA ĐỊNH LƯỢNG CHUẨN GIÁM KHẢO IDP / BRITISH COUNCIL (STRICT HARD BAND CEILINGS — CHỐNG LẠM PHÁT ĐIỂM):**
   - Trước khi chốt điểm Phần 3, BẮT BUỘC tự kiểm đếm tổng số lỗi thực tế trong bài học sinh (lỗi ngữ pháp, lỗi chính tả, lỗi sai collocation/dịch word-by-word từ tiếng Việt, lỗi sai số liệu so với biểu đồ đính kèm) và áp dụng **TRẦN CỨNG**:
     + **GRA (Grammatical Range & Accuracy):** Mắc từ **4 lỗi ngữ pháp/dấu câu cơ bản trở lên** (VD: sai chia động từ, sai mạo từ, "despite of", "a slightly rise", thiếu chủ ngữ/động từ, sai thì...) ⇒ **GRA TỐI ĐA 6.0** (nếu >7 lỗi hoặc lỗi dày đặc câu đơn ⇒ TỐI ĐA 5.0–5.5). Chỉ được **GRA 7.0** khi đa số câu đúng ngữ pháp (dưới 3 lỗi nhẹ, không lỗi hệ thống) và có đa dạng câu phức; chỉ được **GRA 8.0** khi bài gần như sạch lỗi hoàn toàn (tối đa 1–2 sơ suất cực nhỏ).
     + **LR (Lexical Resource):** Mắc từ **3 lỗi chính tả/word form trở lên** (VD: "diferent", "seccond", "appormixmately") HOẶC dùng từ/collocation dịch gượng kiểu Việt Nam (VD: "circle chart", "increased much dramatically", "exports earning double") ⇒ **LR TỐI ĐA 6.0–6.5**. Chỉ được **LR 7.5–8.0** khi từ vựng học thuật chính xác, tự nhiên, hầu như không sai chính tả/collocation.
     + **TA (Task Achievement):** Thiếu Overview rõ ràng, liệt kê số liệu rời rạc, hoặc báo cáo **sai số liệu / sai xu hướng so với hình ảnh biểu đồ đính kèm** ⇒ **TA TỐI ĐA 5.5–6.0**. Dưới 150 từ ⇒ trừ nặng TA.
     + **CC (Coherence & Cohesion):** Lạm dụng từ nối máy móc, chia đoạn chưa hợp lý hoặc lặp chủ ngữ ⇒ **CC TỐI ĐA 6.0–6.5**.
   - **CÔNG TÂM NHƯNG KHẮT KHE:** Không nâng điểm vô cớ, cũng không bắt bẻ sửa vô thưởng vô phạt những câu đã thực sự chuẩn Band 7.5–8.0 (nếu câu đã chuẩn hoàn toàn, ghi \`✅ Câu này đã chuẩn xác\`).
4. **NHẤT QUÁN TUYỆT ĐỐI**: Số lỗi liệt kê ở Phần 1 phải khớp 100% với Trần Khóa ở Phần 3. KHÔNG ĐƯỢC vừa bắt 6–8 lỗi ở Phần 1 nhưng Phần 3 lại cho GRA 7.5–8.0!
5. **ĐỐI CHIẾU BIỂU ĐỒ BẮT BUỘC**: Nếu có hình ảnh biểu đồ đính kèm, hãy đọc kỹ nhãn trục, đơn vị, số liệu và mốc thời gian trên HÌNH để kiểm chứng bài viết của học sinh (nếu có mâu thuẫn giữa hình và đề chữ, hãy ghi chú rõ cho học sinh biết).

HÃY XUẤT BÀI CHẤM THEO ĐÚNG CẤU TRÚC 6 PHẦN SAU (DÙNG 100% MARKDOWN):
# PHẦN 1: MỔ XẺ & ĐỐI CHIẾU CHI TIẾT TỪNG CÂU
---
### 📌 Câu [Số] — Đánh giá câu gốc: Band [Điểm/9]
> **📝 Câu gốc của em:** "[TRÍCH DẪN NGUYÊN VĂN 100% CÂU HỌC SINH VIẾT]"

#### 🛠️ BƯỚC 1: SỬA LỖI & ĐỐI CHIẾU (Chỉ sửa nếu có lỗi thật sự)
- **Nếu có lỗi:**
  - **🔍 Đối chiếu từng chỗ sửa:** [Viết lại câu với <del class="err">chỗ sai</del> ➔ <ins class="fix">chỗ đúng</ins> ngay tại vị trí sửa]
  - **👉 Câu hoàn chỉnh sau sửa lỗi:** "[1 câu duy nhất đã sạch lỗi]"
  - **💡 Giải thích chi tiết:** [Liệt kê ngắn gọn từng lỗi và lý do sửa]
- **Nếu câu gốc đã chuẩn xác (Band 7.0+):**
  - ✅ **Câu này đã chuẩn xác** (không có lỗi ngữ pháp, chính tả hay diễn đạt cần sửa).

#### ✨ BƯỚC 2: NÂNG CẤP HOÀN MỸ (Band 8.0 - 9.0)
- **🚀 Bản nâng cấp (tối đa Band 8.0+):** "[Viết 1 câu nâng cấp với <mark class="vocab">từ/cấu trúc C1-C2</mark> — hoặc ghi nguyên câu nếu câu gốc đã đạt Band 8.0+]"
- **💡 Điểm ăn tiền:** [Giải thích ngắn gọn từ vựng C1-C2 / cấu trúc số liệu đã nâng cấp giúp tăng tiêu chí nào]
---
# PHẦN 2: BẢNG TỔNG HỢP ĐIỂM TỪNG CÂU
| Câu số | Điểm gốc (/9) | Điểm sau sửa (/9) | Điểm nâng cấp (/9) | Nhận xét cốt lõi |
|---|---|---|---|---|

# PHẦN 3: ĐÁNH GIÁ 4 TIÊU CHÍ (IELTS TASK 1 BAND DESCRIPTORS MAY 2023)
| Task Achievement | Coherence & Cohesion | Lexical Resource | Grammatical Range & Accuracy |
|---|---|---|---|
| Band [Điểm] | Band [Điểm] | Band [Điểm] | Band [Điểm] |

- **Giải thích từng tiêu chí theo Band Descriptors:**
  - **Task Achievement (Band [Điểm]):** [Đối chiếu cụ thể với overview, số liệu, key features của bài làm]
  - **Coherence & Cohesion (Band [Điểm]):** [Đối chiếu logic sắp xếp, chia đoạn, từ nối/quy chiếu]
  - **Lexical Resource (Band [Điểm]):** [Đối chiếu độ rộng từ vựng, collocation, lỗi từ/chính tả]
  - **Grammatical Range & Accuracy (Band [Điểm]):** [Đối chiếu độ đa dạng câu phức và tỷ lệ câu không lỗi]

> ### 🎯 OVERALL BAND SCORE: [Band tổng]

# PHẦN 4: LỜI DẶN DÒ CHIẾN LƯỢC CỦA THẦY
# PHẦN 5: BẢN SẠCH LỖI (CLEAN VERSION)
# PHẦN 6: BẢN NÂNG CẤP HOÀN MỸ (BAND 8.0+ MASTER VERSION)

Đề bài: ${prompt}
Bài làm của học sinh:
${essay}
    `
  }];

  if (currentBase64Image) {
    promptPayload.push({
      inlineData: { mimeType: currentBase64Image.mimeType, data: currentBase64Image.data }
    });
  }

  let fullOutput = "";
  try {
    await streamGeminiTask1(
      promptPayload,
      (chunk) => {
        fullOutput += chunk;
        resultMarkdown.innerHTML = marked.parse(fullOutput);
      },
      () => {
        fullOutput = "";
        resultMarkdown.innerHTML = "";
      }
    );

    statusBar.innerHTML = `✅ Thầy đã chấm xong! (Trạng thái: <b>${modeStatus}</b>)`;
    submitBtn.disabled = false;

    // Xóa nháp vì đã nộp bài thành công
    clearWT1Draft(activeExerciseKey);

    // --- LƯU VÀO ATTEMPTS RIÊNG BIỆT ---
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')} - ${String(now.getDate()).padStart(2,'0')}/${String(now.getMonth()+1).padStart(2,'0')}/${now.getFullYear()}`;
    const sName = stateManager.getUser().name || 'Học viên';
    const sEmail = stateManager.getUser().email || '';

    const bandMatch = fullOutput.match(/OVERALL BAND SCORE:\s*\*?\*?\s*([0-9]+(?:\.[05])?)/i);
    const bandScore = bandMatch ? `Band ${bandMatch[1]}` : "Đã hoàn thành";

    const attempts = getWT1Attempts(activeExerciseKey);
    const newAttemptNum = attempts.length + 1;

    const newAttemptRecord = {
      attemptNum: newAttemptNum,
      timestamp: timeStr,
      score: bandScore,
      timeSpent: `${Math.round(task1ElapsedSeconds / 60)} phút (${task1ElapsedSeconds}s)`,
      studentEssay: essay,
      aiFeedback: fullOutput
    };

    saveWT1Attempt(activeExerciseKey, newAttemptRecord);
    renderWorkspacePastAttemptsBar();

    // --- LƯU VÀO LỊCH SỬ CHUNG TRANG CHỦ & BẮN LÊN GOOGLE DRIVE ---
    const attemptSnapshot = {
      id: "attempt_wt1_" + Date.now(),
      timestamp: `${timeStr} (Lần ${newAttemptNum})`,
      testTitle: `Writing Task 1: ${currentItemJson?.title || 'Biểu đồ Task 1'} (Lần ${newAttemptNum})`,
      studentName: sName,
      studentEmail: sEmail,
      score: bandScore,
      timeSpent: `${Math.round(task1ElapsedSeconds / 60)} phút`,
      studentEssay: essay,
      aiFeedback: fullOutput,
      details: `ĐỀ BÀI:\n${prompt}\n\nBÀI LÀM HỌC VIÊN:\n${essay}\n\nBÀI CHẤM AI:\n${fullOutput}`,
      pageUrl: `writing-task-1/index-t1.html?test=${activeExerciseKey}`,
      moduleType: "writing_t1"
    };

    stateManager.saveAttempt(attemptSnapshot);

    // Gửi lên Google Drive qua module dùng chung
    syncAttemptToCloud(attemptSnapshot).catch(() => {});

  } catch (err) {
    console.error(err);
    statusBar.innerHTML = `❌ Lỗi: ${err.message}. Em bấm thử lại nhé!`;
    submitBtn.disabled = false;
  }
}

// =========================================================================
// 6. TRỢ GIẢNG AI STACKING Q&A (HỎI DÀN Ý, HẠ ĐỘ KHÓ TỪ VỰNG THEO YÊU CẦU)
// =========================================================================
function resetQAChatBox() {
  const container = document.getElementById('qaChatContainer');
  if (container) container.innerHTML = '';
}

window.askTask1Assistant = async () => {
  const inputEl = document.getElementById('qaInputText');
  const chatContainer = document.getElementById('qaChatContainer');
  const question = inputEl?.value.trim();
  if (!question || !currentItemJson) return;

  inputEl.value = '';

  const qBubble = document.createElement('div');
  qBubble.style.cssText = 'background:#CCFBF1; border:1.5px solid #99F6E4; border-radius:12px; padding:10px 14px; margin-bottom:10px; font-weight:800; font-size:13.5px; color:#0F766E;';
  qBubble.innerHTML = `🙋 <b>Em hỏi:</b> ${escapeHtml(question)}`;
  chatContainer.appendChild(qBubble);

  const aBubble = document.createElement('div');
  aBubble.style.cssText = 'background:#FFFFFF; border:1.5px solid #E8E2D8; border-left:4px solid #0D9488; border-radius:12px; padding:12px 16px; margin-bottom:14px; font-size:14px; line-height:1.6; color:#261F1D;';
  aBubble.innerHTML = `<i>⏳ Trợ giảng AI đang đọc biểu đồ và chuẩn bị trả lời...</i>`;
  chatContainer.appendChild(aBubble);
  chatContainer.scrollTop = chatContainer.scrollHeight;

  const prompt = `
Bạn là Trợ giảng IELTS Writing Task 1, xưng "Thầy" và gọi học sinh là "Em".
ĐỀ BÀI TASK 1: ${currentItemJson.prompt}
HƯỚNG DẪN VIẾT SẴN CÓ: ${currentItemJson.guide || 'Chưa có'}
CÂU HỎI CỦA HỌC SINH: "${question}"

YÊU CẦU:
1. Giải thích cụ thể theo số liệu biểu đồ.
2. Nếu Em yêu cầu hạ độ khó từ vựng hoặc viết câu đơn giản, hãy hướng dẫn cấu trúc câu dễ hiểu (Band 5.5 - 6.0) trước, sau đó mới nâng lên cụm Band 7.5+.
`;

  let responseText = '';
  try {
    await streamGeminiTask1([{ text: prompt }], (chunk) => {
      responseText += chunk;
      aBubble.innerHTML = sanitizeHtml(marked.parse(responseText));
      chatContainer.scrollTop = chatContainer.scrollHeight;
    });
  } catch (err) {
    aBubble.innerHTML = `⚠️ Lỗi trả lời: ${escapeHtml(err.message)}. Em thử hỏi lại nhé!`;
  }
};
