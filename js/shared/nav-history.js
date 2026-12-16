/**
 * js/shared/nav-history.js
 * HỆ THỐNG ĐIỀU HƯỚNG & NÚT "QUAY LẠI ĐÚNG BƯỚC TRƯỚC ĐÓ" TOÀN CỤC
 *
 * Nguyên lý hoạt động:
 * 1. Lưu chuỗi các trang đã đi qua vào sessionStorage ('tram_nav_stack').
 * 2. Khi F5 (reload cùng URL) hoặc đổi hash nhẹ trên cùng trang: cập nhật đỉnh stack,
 *    KHÔNG tạo bước trùng lặp -> bấm Quay lại vẫn về đúng bước trước đó.
 * 3. Khi bấm nút Quay lại (có thuộc tính [data-tram-back] hoặc gọi window.tramGoBack):
 *    - Nếu đang ở trang làm bài thi (data-tram-confirm="true") -> hỏi xác nhận trước khi rời.
 *    - Pop trang hiện tại khỏi stack và đi thẳng về URL bước trước đó (kèm đúng hash/query).
 *    - Nếu mở trực tiếp link (không có bước trước trong stack) -> về URL fallback thông minh
 *      (VD: reading/reading.html -> ../index.html#practice/reading, docs-library -> index.html#library).
 */

const NAV_STACK_KEY = 'tram_nav_stack_v1';
const MAX_STACK_LEN = 30;

function getCurrentFullUrl() {
  return window.location.pathname + window.location.search + window.location.hash;
}

function getBasePath(urlStr) {
  try {
    const u = new URL(urlStr, window.location.origin);
    return u.pathname;
  } catch (e) {
    return String(urlStr || '').split('#')[0].split('?')[0];
  }
}

function readStack() {
  try {
    const raw = sessionStorage.getItem(NAV_STACK_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function writeStack(stack) {
  try {
    const trimmed = stack.slice(-MAX_STACK_LEN);
    sessionStorage.setItem(NAV_STACK_KEY, JSON.stringify(trimmed));
  } catch (e) {}
}

function recordCurrentLocation() {
  const current = getCurrentFullUrl();
  const currentBase = getBasePath(current);
  const stack = readStack();

  if (stack.length === 0) {
    // Nếu vào thẳng từ document.referrer cùng origin, giữ referrer làm bước trước
    if (document.referrer) {
      try {
        const refUrl = new URL(document.referrer);
        if (refUrl.origin === window.location.origin) {
          const refFull = refUrl.pathname + refUrl.search + refUrl.hash;
          if (getBasePath(refFull) !== currentBase) {
            stack.push(refFull);
          }
        }
      } catch (e) {}
    }
    stack.push(current);
    writeStack(stack);
    return;
  }

  const top = stack[stack.length - 1];
  const topBase = getBasePath(top);

  if (topBase === currentBase) {
    // Cùng 1 file HTML (VD: F5 reload hoặc đổi tab/hash trên cùng trang) -> cập nhật đỉnh stack
    stack[stack.length - 1] = current;
    writeStack(stack);
    return;
  }

  // Nếu người dùng bấm nút Back của trình duyệt quay về đúng trang kế cuối -> pop đỉnh
  if (stack.length >= 2 && getBasePath(stack[stack.length - 2]) === currentBase) {
    stack.pop();
    stack[stack.length - 1] = current;
    writeStack(stack);
    return;
  }

  stack.push(current);
  writeStack(stack);
}

/**
 * Resolve fallback URL chuẩn theo đường dẫn trang hiện tại nếu stack rỗng
 */
function inferSmartFallback(explicitFallback) {
  if (explicitFallback) return explicitFallback;

  const path = (window.location.pathname || '').toLowerCase();
  if (path.includes('/reading/runner-reading.html')) return 'reading.html';
  if (path.includes('/reading/')) return '../index.html#practice/reading';
  if (path.includes('/pre-reading/')) return '../index.html#practice/reading';
  if (path.includes('/listening/runner-listening.html')) return 'listening.html';
  if (path.includes('/listening/')) return '../index.html#practice/listening';
  if (path.includes('/pre-listening/')) return '../index.html#practice/listening';
  if (path.includes('/writing-task-1/') || path.includes('/writing-task-2/') || path.includes('/pre-writing/')) {
    return '../index.html#practice/writing';
  }
  if (path.includes('/speaking/') || path.includes('/pre-speaking/')) {
    return '../index.html#practice/speaking';
  }
  if (path.includes('/vocab/')) return '../index.html#practice/vocab';
  if (path.includes('/grammar/lesson-g.html')) return 'index-g.html';
  if (path.includes('/grammar/')) return '../index.html#practice/grammar';
  if (path.includes('/diagnostic/runner-')) return 'index-diag.html';
  if (path.includes('/diagnostic/')) return '../index.html#practice';
  if (path.includes('/curriculum-system/')) return '../index.html#progress';

  if (
    path.endsWith('/theory-studio.html') ||
    path.endsWith('/docs-library.html') ||
    path.endsWith('/error-notebook.html') ||
    path.endsWith('/netflix-advisor.html')
  ) {
    return 'index.html#library';
  }

  return 'index.html#today';
}

/**
 * Quay lại đúng bước trước đó
 */
export function tramGoBack(fallbackUrl = '', options = {}) {
  const { confirmLeave = false, confirmMessage = 'Em có chắc muốn rời khỏi bài làm hiện tại để quay lại bước trước không?' } = options;

  if (confirmLeave) {
    if (!window.confirm(confirmMessage)) return false;
  }

  const stack = readStack();
  const currentBase = getBasePath(getCurrentFullUrl());

  // Bỏ các entry trùng với trang hiện tại ở đỉnh stack
  while (stack.length > 0 && getBasePath(stack[stack.length - 1]) === currentBase) {
    stack.pop();
  }

  if (stack.length > 0) {
    const prevUrl = stack[stack.length - 1];
    writeStack(stack);
    window.location.href = prevUrl;
    return true;
  }

  const target = inferSmartFallback(fallbackUrl);
  window.location.href = target;
  return true;
}

/**
 * Gắn tự động hành vi quay lại cho các nút có thuộc tính [data-tram-back]
 */
function bindBackButtons() {
  document.querySelectorAll('[data-tram-back]').forEach((el) => {
    if (el.dataset.tramBackBound === '1') return;
    el.dataset.tramBackBound = '1';

    el.addEventListener('click', (e) => {
      e.preventDefault();
      const fallback = el.getAttribute('data-tram-back') || el.getAttribute('href') || '';
      const confirmLeave = el.getAttribute('data-tram-confirm') === 'true';
      tramGoBack(fallback, { confirmLeave });
    });
  });
}

function initNavHistory() {
  recordCurrentLocation();

  // Cập nhật đỉnh stack mỗi khi đổi hash (ví dụ #practice/reading, #cam19...)
  window.addEventListener('hashchange', () => {
    const stack = readStack();
    const current = getCurrentFullUrl();
    if (stack.length > 0 && getBasePath(stack[stack.length - 1]) === getBasePath(current)) {
      stack[stack.length - 1] = current;
      writeStack(stack);
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindBackButtons);
  } else {
    bindBackButtons();
  }
}

if (typeof window !== 'undefined') {
  window.tramGoBack = tramGoBack;
  initNavHistory();
}
