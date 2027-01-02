/**
 * js/bug-system/bug-reporter-widget.js
 * BONG BÓNG BÁO LỖI TOÀN WEB — CHỈ DÙNG CHỮ (KHÔNG ICON)
 * - Tự động hiện trên mọi trang thông qua theme-manager.js
 * - Kéo thả tự do + nút Thu gọn thành tai nhỏ sát mép màn hình (lưu vị trí)
 * - Tự động nhận diện trang, tính năng, tab đang mở, thiết bị & 5 lỗi kỹ thuật gần nhất
 * - Chế độ "Chỉ thẳng chỗ bị lỗi trên trang": bấm đúng phần tử lỗi -> tự đọc selector,
 *   kiểm tra vật che phủ (coveredBy) và chụp ảnh khoanh viền đỏ bằng html2canvas cục bộ.
 */

import { bugStorageEngine } from './bug-storage.js';

const POS_STORAGE_KEY = 'tram_bug_bubble_pos_v3';
const COLLAPSE_STORAGE_KEY = 'tram_bug_bubble_collapsed_v3';
const CSS_URL = new URL('./bug-system.css?v=20270102', import.meta.url).href;
const H2C_URL = new URL('../shared/html2canvas.min.js', import.meta.url).href;

class BugReporterWidget {
  constructor() {
    if (typeof window === 'undefined' || window.__tramBugReporterMounted) return;
    window.__tramBugReporterMounted = true;

    this.isOpen = false;
    this.isPicking = false;
    this.currentScreenshot = null;
    this.pickedElement = null;
    this.recentErrors = [];
    this._hoveredEl = null;
    this._h2cPromise = null;

    this.installPassiveErrorHooks();

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => this.init());
    } else {
      this.init();
    }
  }

  // =========================================================================
  // 1. GHI NHẬN NGẦM TỐI ĐA 5 LỖI KỸ THUẬT GẦN NHẤT
  // =========================================================================
  pushError(entry) {
    const clean = String(entry || '').trim();
    if (!clean) return;
    const now = new Date();
    const ts = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    this.recentErrors.push(`[${ts}] ${clean.slice(0, 260)}`);
    if (this.recentErrors.length > 5) this.recentErrors.shift();
  }

  installPassiveErrorHooks() {
    window.addEventListener('error', (ev) => {
      if (!ev) return;
      const msg = ev.message || (ev.target && ev.target.src ? `Khong tai duoc tai nguyen: ${ev.target.src}` : '');
      if (msg) this.pushError(`JS/Asset: ${msg}`);
    }, true);

    window.addEventListener('unhandledrejection', (ev) => {
      const reason = ev?.reason?.message || String(ev?.reason || '');
      if (reason) this.pushError(`Promise: ${reason}`);
    });

    if (typeof window.fetch === 'function' && !window.__tramBugFetchWrapped) {
      window.__tramBugFetchWrapped = true;
      const origFetch = window.fetch.bind(window);
      window.fetch = async (...args) => {
        try {
          const res = await origFetch(...args);
          if (res && res.status >= 400) {
            const rawUrl = typeof args[0] === 'string' ? args[0] : (args[0]?.url || '');
            const safeUrl = rawUrl.replace(/key=[^&]+/gi, 'key=***');
            this.pushError(`HTTP ${res.status}: ${safeUrl.slice(0, 140)}`);
          }
          return res;
        } catch (err) {
          const rawUrl = typeof args[0] === 'string' ? args[0] : (args[0]?.url || '');
          const safeUrl = rawUrl.replace(/key=[^&]+/gi, 'key=***');
          this.pushError(`Fetch loi: ${safeUrl.slice(0, 120)} (${err?.message || 'network'})`);
          throw err;
        }
      };
    }
  }

  // =========================================================================
  // 2. KHỞI TẠO GIAO DIỆN
  // =========================================================================
  init() {
    try {
      this.ensureStylesheetLoaded();
      this.injectFloatingBubble();
      this.injectPickerHelpers();
      this.injectModal();
      this.setupGlobalClipboardPaste();
    } catch (e) {
      console.warn('BugReporterWidget init error:', e);
    }
  }

  ensureStylesheetLoaded() {
    if (document.getElementById('bugSystemCssLink')) return;
    const link = document.createElement('link');
    link.id = 'bugSystemCssLink';
    link.rel = 'stylesheet';
    link.href = CSS_URL;
    document.head?.appendChild(link);
  }

  showNotice(msg) {
    let box = document.getElementById('bugWidgetNoticeToast');
    if (!box) {
      box = document.createElement('div');
      box.id = 'bugWidgetNoticeToast';
      box.setAttribute('data-keep-color', 'true');
      box.style.cssText = 'position:fixed; bottom:24px; left:50%; transform:translateX(-50%); z-index:2147483646; background:#0F172A; color:#FFFFFF; padding:10px 18px; border-radius:10px; font-family:Be Vietnam Pro, system-ui, sans-serif; font-size:13px; font-weight:700; box-shadow:0 10px 24px rgba(0,0,0,0.28); max-width:90vw; text-align:center;';
      document.body.appendChild(box);
    }
    box.textContent = msg;
    box.style.display = 'block';
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      if (box) box.style.display = 'none';
    }, 3400);
  }

  // =========================================================================
  // 3. BONG BÓNG KÉO THẢ + THU GỌN (CHỈ CHỮ, KHÔNG ICON)
  // =========================================================================
  injectFloatingBubble() {
    if (document.getElementById('bugReporterWidgetWrap')) return;

    const isDarkNow = document.documentElement.classList.contains('dark-theme');
    const wrap = document.createElement('div');
    wrap.id = 'bugReporterWidgetWrap';
    wrap.setAttribute('data-keep-color', 'true');
    wrap.innerHTML = `
      <button type="button" class="bug-bubble-theme-btn" id="btnBugThemeToggle" title="Đổi giao diện sáng hoặc tối">${isDarkNow ? 'Chế độ sáng' : 'Chế độ tối'}</button>
      <button type="button" class="bug-bubble-open-btn" id="btnBugOpenBubble" title="Kéo để di chuyển hoặc bấm để báo lỗi">Báo lỗi</button>
      <button type="button" class="bug-bubble-collapse-btn" id="btnBugCollapseBubble" title="Thu gọn sát mép màn hình">Thu gọn</button>
    `;
    document.body.appendChild(wrap);

    // Mặc định thu gọn sát mép phải ('Tiện ích') để không bao giờ che nút làm bài
    try {
      const savedCollapsed = localStorage.getItem(COLLAPSE_STORAGE_KEY) !== '0';
      if (savedCollapsed) wrap.classList.add('is-collapsed');
      const savedPos = JSON.parse(localStorage.getItem(POS_STORAGE_KEY) || 'null');
      if (savedPos && typeof savedPos.top === 'number') {
        const clampedTop = Math.max(12, Math.min(window.innerHeight - 54, savedPos.top));
        wrap.style.top = `${clampedTop}px`;
        if (!savedCollapsed && typeof savedPos.left === 'number') {
          const clampedLeft = Math.max(8, Math.min(window.innerWidth - 230, savedPos.left));
          wrap.style.left = `${clampedLeft}px`;
          wrap.style.right = 'auto';
        }
      }
    } catch (e) {
      wrap.classList.add('is-collapsed');
    }

    const themeBtn = document.getElementById('btnBugThemeToggle');
    const openBtn = document.getElementById('btnBugOpenBubble');
    const collapseBtn = document.getElementById('btnBugCollapseBubble');

    themeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (typeof window.toggleIeltsTheme === 'function') {
        const next = window.toggleIeltsTheme();
        themeBtn.textContent = next === 'dark' ? 'Chế độ sáng' : 'Chế độ tối';
      } else {
        const isDark = document.documentElement.classList.toggle('dark-theme');
        document.body?.classList.toggle('dark-theme', isDark);
        try { localStorage.setItem('ielts_theme_mode', isDark ? 'dark' : 'light'); } catch (_) {}
        themeBtn.textContent = isDark ? 'Chế độ sáng' : 'Chế độ tối';
      }
    });

    collapseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      wrap.classList.add('is-collapsed');
      wrap.style.left = 'auto';
      wrap.style.right = '0px';
      openBtn.textContent = 'Tiện ích';
      try { localStorage.setItem(COLLAPSE_STORAGE_KEY, '1'); } catch (_) {}
    });
    if (wrap.classList.contains('is-collapsed')) {
      openBtn.textContent = 'Tiện ích';
    }

    // Kéo thả mượt (hỗ trợ cả chuột & cảm ứng), phân biệt rõ kéo vs bấm
    let dragging = false;
    let moved = false;
    let startX = 0;
    let startY = 0;
    let origLeft = 0;
    let origTop = 0;

    const onDown = (ev) => {
      const pt = ev.touches ? ev.touches[0] : ev;
      dragging = true;
      moved = false;
      startX = pt.clientX;
      startY = pt.clientY;
      const rect = wrap.getBoundingClientRect();
      origLeft = rect.left;
      origTop = rect.top;
    };

    const onMove = (ev) => {
      if (!dragging) return;
      const pt = ev.touches ? ev.touches[0] : ev;
      const dx = pt.clientX - startX;
      const dy = pt.clientY - startY;
      if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
        moved = true;
        wrap.classList.add('is-dragging');
        if (wrap.classList.contains('is-collapsed')) {
          const nextTop = Math.max(12, Math.min(window.innerHeight - 76, origTop + dy));
          wrap.style.top = `${nextTop}px`;
        } else {
          const w = wrap.offsetWidth || 130;
          const h = wrap.offsetHeight || 38;
          const nextLeft = Math.max(6, Math.min(window.innerWidth - w - 6, origLeft + dx));
          const nextTop = Math.max(8, Math.min(window.innerHeight - h - 8, origTop + dy));
          wrap.style.left = `${nextLeft}px`;
          wrap.style.top = `${nextTop}px`;
          wrap.style.right = 'auto';
        }
      }
    };

    const onUp = () => {
      if (!dragging) return;
      dragging = false;
      wrap.classList.remove('is-dragging');
      if (moved) {
        const rect = wrap.getBoundingClientRect();
        try {
          localStorage.setItem(POS_STORAGE_KEY, JSON.stringify({
            left: Math.round(rect.left),
            top: Math.round(rect.top)
          }));
        } catch (_) {}
      }
    };

    openBtn.addEventListener('mousedown', onDown);
    openBtn.addEventListener('touchstart', onDown, { passive: true });
    window.addEventListener('mousemove', onMove);
    window.addEventListener('touchmove', onMove, { passive: true });
    window.addEventListener('mouseup', onUp);
    window.addEventListener('touchend', onUp);

    openBtn.addEventListener('click', (e) => {
      if (moved) {
        e.preventDefault();
        return;
      }
      if (wrap.classList.contains('is-collapsed')) {
        wrap.classList.remove('is-collapsed');
        wrap.style.left = 'auto';
        wrap.style.right = '12px';
        openBtn.textContent = 'Báo lỗi';
        try { localStorage.setItem(COLLAPSE_STORAGE_KEY, '0'); } catch (_) {}
        return;
      }
      this.openModal();
    });
  }

  // =========================================================================
  // 4. TỰ ĐỘNG NHẬN DIỆN TRANG & TÍNH NĂNG ĐANG MỞ
  // =========================================================================
  getStudentInfo() {
    let name = '';
    let email = '';
    try {
      const raw = JSON.parse(localStorage.getItem('ielts_user_profile') || localStorage.getItem('tram_user') || 'null');
      if (raw) {
        name = raw.name || raw.displayName || '';
        email = raw.email || '';
      }
    } catch (e) {}
    if (!email) {
      try {
        email = localStorage.getItem('ielts_student_email') || localStorage.getItem('userEmail') || '';
        name = name || localStorage.getItem('ielts_student_name') || localStorage.getItem('userName') || '';
      } catch (e) {}
    }
    if (!email && window.stateManager && typeof window.stateManager.getUser === 'function') {
      const u = window.stateManager.getUser() || {};
      name = name || u.name || '';
      email = email || u.email || '';
    }
    return { name: name || 'Học viên', email: email || 'Chưa đăng nhập' };
  }

  getActiveTabLabel() {
    const selectors = [
      '.trial-tab-btn.active',
      '.diag-tab-btn.active',
      '.nav-btn.active',
      '.tab-btn.active',
      '.sub-pill.active',
      '.skill-tab.active',
      '[role="tab"][aria-selected="true"]'
    ];
    const parts = [];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el) {
        const txt = (el.innerText || '').replace(/\s+/g, ' ').trim();
        if (txt && !parts.includes(txt)) parts.push(txt.slice(0, 60));
      }
    }
    return parts.join(' / ');
  }

  detectDeviceInfo() {
    const ua = navigator.userAgent || '';
    let os = 'Khác';
    if (/Windows/i.test(ua)) os = 'Windows';
    else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
    else if (/Android/i.test(ua)) os = 'Android';
    else if (/Mac OS/i.test(ua)) os = 'macOS';
    else if (/Linux/i.test(ua)) os = 'Linux';

    let browser = 'Trình duyệt khác';
    if (/Edg\//i.test(ua)) browser = 'Edge';
    else if (/Chrome\//i.test(ua)) browser = 'Chrome';
    else if (/Safari\//i.test(ua)) browser = 'Safari';
    else if (/Firefox\//i.test(ua)) browser = 'Firefox';
    return `${os} / ${browser}`;
  }

  detectPageContext() {
    const path = (window.location.pathname || '').toLowerCase();
    const params = new URLSearchParams(window.location.search || '');
    const activeTab = this.getActiveTabLabel();

    let feature = 'Trang chính Trạm IELTS';
    if (path.includes('trial-tour')) {
      feature = 'Chế độ Trial (Xem Full đề thi thật Cam 21)';
    } else if (path.includes('runner-diag')) {
      const tid = params.get('testId') || '';
      const set = params.get('set') || '';
      feature = `Phòng thi Kiểm tra đầu vào (${tid || 'Diagnostic'}${set ? ' - Set ' + set : ''})`;
    } else if (path.includes('runner-fulltest')) {
      const set = params.get('set') || '1';
      feature = `Phòng thi Full Mock Test (Set ${set})`;
    } else if (path.includes('index-diag')) {
      feature = 'Cổng Khảo thí & Kiểm tra đầu vào';
    } else if (path.includes('writing-task-1')) {
      const t = params.get('test') || '';
      feature = `Luyện Writing Task 1${t ? ' (' + t + ')' : ''}`;
    } else if (path.includes('writing-task-2')) {
      const t = params.get('test') || '';
      feature = `Luyện Writing Task 2${t ? ' (' + t + ')' : ''}`;
    } else if (path.includes('pre-writing')) {
      feature = 'Luyện Tiền Writing (Pre-Writing)';
    } else if (path.includes('pre-reading')) {
      feature = 'Luyện Tiền Reading (Pre-Reading)';
    } else if (path.includes('pre-listening')) {
      feature = 'Luyện Tiền Listening (Pre-Listening)';
    } else if (path.includes('pre-speaking')) {
      feature = 'Luyện Tiền Speaking (Pre-Speaking)';
    } else if (path.includes('/reading/')) {
      const t = params.get('test') || params.get('file') || '';
      feature = `Luyện Reading${t ? ' (' + t + ')' : ''}`;
    } else if (path.includes('/listening/')) {
      const t = params.get('test') || params.get('file') || '';
      feature = `Luyện Listening${t ? ' (' + t + ')' : ''}`;
    } else if (path.includes('/speaking/')) {
      feature = 'Phòng luyện Speaking';
    } else if (path.includes('/grammar/')) {
      feature = 'Luyện Ngữ pháp (Grammar)';
    } else if (path.includes('/vocab/')) {
      feature = 'Luyện Từ vựng (Vocabulary)';
    } else if (path.includes('curriculum-system') || path.includes('roadmap')) {
      feature = 'Lộ trình học cá nhân hóa (Roadmap)';
    } else if (path.includes('parent-report')) {
      feature = 'Báo cáo học tập Phụ huynh';
    } else if (path.includes('error-notebook')) {
      feature = 'Sổ tay lỗi sai (Error Notebook)';
    } else if (path.includes('admin.html')) {
      feature = 'Trang Quản trị viên (Admin)';
    }

    if (activeTab) {
      feature += ` — Mục: ${activeTab}`;
    }

    return {
      featureName: feature,
      pagePath: (window.location.pathname || '') + (window.location.search || ''),
      pageUrl: window.location.href,
      pageTitle: document.title || '',
      activeTab,
      viewport: `${window.innerWidth}x${window.innerHeight}`,
      themeMode: document.documentElement.classList.contains('dark-theme') ? 'Tối' : 'Sáng',
      deviceInfo: this.detectDeviceInfo()
    };
  }

  // =========================================================================
  // 5. CHẾ ĐỘ "CHỈ THẲNG VÀO CHỖ BỊ LỖI" + CHỤP ẢNH KHOANH ĐỎ CỤC BỘ
  // =========================================================================
  injectPickerHelpers() {
    if (!document.getElementById('bugPickerOverlayBar')) {
      const bar = document.createElement('div');
      bar.id = 'bugPickerOverlayBar';
      bar.setAttribute('data-keep-color', 'true');
      bar.innerHTML = `
        <span>Đang chọn vị trí lỗi: rê chuột vào đúng chỗ gặp lỗi trên trang rồi bấm chọn (nhấn Esc để hủy).</span>
        <button type="button" class="bug-picker-cancel-btn" id="btnBugCancelPick">Hủy chọn</button>
      `;
      document.body.appendChild(bar);
      document.getElementById('btnBugCancelPick').addEventListener('click', (e) => {
        e.stopPropagation();
        this.stopElementPicker(true);
      });
    }

    if (!document.getElementById('bugPickerHighlightBox')) {
      const hl = document.createElement('div');
      hl.id = 'bugPickerHighlightBox';
      hl.setAttribute('data-keep-color', 'true');
      hl.innerHTML = `<div id="bugPickerHighlightTag">Phần tử</div>`;
      document.body.appendChild(hl);
    }
  }

  isOwnBugElement(el) {
    if (!el || !el.closest) return false;
    return Boolean(
      el.closest('#bugReporterWidgetWrap') ||
      el.closest('#bugReportModal') ||
      el.closest('#bugPickerOverlayBar') ||
      el.closest('#bugPickerHighlightBox') ||
      el.closest('#bugWidgetNoticeToast')
    );
  }

  buildCssSelector(el) {
    if (!el || el.nodeType !== 1) return '';
    const parts = [];
    let cur = el;
    let depth = 0;
    while (cur && cur.nodeType === 1 && depth < 4) {
      let seg = cur.tagName.toLowerCase();
      if (cur.id) {
        seg += `#${cur.id}`;
        parts.unshift(seg);
        break;
      }
      const cls = Array.from(cur.classList || [])
        .filter(c => c && !c.startsWith('is-') && c.length < 36)
        .slice(0, 2);
      if (cls.length) seg += '.' + cls.join('.');
      parts.unshift(seg);
      cur = cur.parentElement;
      depth++;
    }
    return parts.join(' > ');
  }

  detectCoveringElement(el, rect) {
    try {
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      if (cx < 0 || cy < 0 || cx > window.innerWidth || cy > window.innerHeight) {
        return 'Phần tử nằm ngoài khung nhìn màn hình';
      }
      const topEl = document.elementFromPoint(cx, cy);
      if (!topEl || topEl === el || el.contains(topEl) || topEl.contains(el) || this.isOwnBugElement(topEl)) {
        return '';
      }
      return this.buildCssSelector(topEl);
    } catch (e) {
      return '';
    }
  }

  ensureHtml2CanvasLoaded() {
    if (typeof window.html2canvas === 'function') return Promise.resolve(window.html2canvas);
    if (this._h2cPromise) return this._h2cPromise;
    this._h2cPromise = new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = H2C_URL;
      s.async = true;
      s.onload = () => resolve(typeof window.html2canvas === 'function' ? window.html2canvas : null);
      s.onerror = () => resolve(null);
      document.head.appendChild(s);
    });
    return this._h2cPromise;
  }

  async captureAnnotatedScreenshot(targetRect) {
    try {
      const h2c = await this.ensureHtml2CanvasLoaded();
      if (!h2c) return null;

      const canvas = await h2c(document.body, {
        useCORS: true,
        allowTaint: true,
        logging: false,
        scale: Math.min(window.devicePixelRatio || 1, 1.25),
        x: window.scrollX,
        y: window.scrollY,
        width: window.innerWidth,
        height: window.innerHeight,
        windowWidth: window.innerWidth,
        windowHeight: window.innerHeight,
        ignoreElements: (el) => this.isOwnBugElement(el)
      });

      if (targetRect && canvas.width > 0 && canvas.height > 0) {
        const sx = canvas.width / Math.max(window.innerWidth, 1);
        const sy = canvas.height / Math.max(window.innerHeight, 1);
        const rx = Math.max(2, targetRect.left * sx);
        const ry = Math.max(2, targetRect.top * sy);
        const rw = Math.max(12, targetRect.width * sx);
        const rh = Math.max(12, targetRect.height * sy);

        const ctx = canvas.getContext('2d');
        ctx.save();
        ctx.fillStyle = 'rgba(220, 38, 38, 0.14)';
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeStyle = '#DC2626';
        ctx.lineWidth = Math.max(3, 3.5 * sx);
        ctx.strokeRect(rx, ry, rw, rh);

        const label = 'Vi tri hoc vien chi';
        const fontSize = Math.max(13, Math.round(13 * sx));
        ctx.font = `bold ${fontSize}px sans-serif`;
        const tw = ctx.measureText(label).width + 14;
        const th = fontSize + 10;
        const ly = ry - th - 4 > 4 ? ry - th - 4 : Math.min(canvas.height - th - 4, ry + rh + 4);
        const lx = Math.min(canvas.width - tw - 4, rx);
        ctx.fillStyle = '#DC2626';
        ctx.fillRect(lx, ly, tw, th);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(label, lx + 7, ly + fontSize + 2);
        ctx.restore();
      }

      return canvas.toDataURL('image/jpeg', 0.72);
    } catch (e) {
      console.warn('Capture screenshot fallback:', e);
      return null;
    }
  }

  startElementPicker() {
    if (this.isPicking) return;
    this.isPicking = true;

    const modal = document.getElementById('bugReportModal');
    const bar = document.getElementById('bugPickerOverlayBar');
    const hl = document.getElementById('bugPickerHighlightBox');
    if (modal) modal.classList.remove('is-open');
    if (bar) bar.classList.add('is-active');
    if (hl) hl.style.display = 'none';
    document.body.style.cursor = 'crosshair';

    this._onPickMove = (ev) => {
      const target = document.elementFromPoint(ev.clientX, ev.clientY);
      if (!target || this.isOwnBugElement(target) || target === document.body || target === document.documentElement) {
        if (hl) hl.style.display = 'none';
        this._hoveredEl = null;
        return;
      }
      this._hoveredEl = target;
      const r = target.getBoundingClientRect();
      if (hl) {
        hl.style.display = 'block';
        hl.style.left = `${Math.max(0, r.left)}px`;
        hl.style.top = `${Math.max(0, r.top)}px`;
        hl.style.width = `${Math.max(8, r.width)}px`;
        hl.style.height = `${Math.max(8, r.height)}px`;
        const tagEl = document.getElementById('bugPickerHighlightTag');
        if (tagEl) {
          const snippet = (target.innerText || target.getAttribute('placeholder') || target.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 32);
          tagEl.textContent = snippet ? `${target.tagName.toLowerCase()}: "${snippet}"` : this.buildCssSelector(target);
        }
      }
    };

    this._onPickClick = async (ev) => {
      if (this.isOwnBugElement(ev.target)) return;
      ev.preventDefault();
      ev.stopPropagation();

      const el = this._hoveredEl || ev.target;
      const rect = el.getBoundingClientRect();
      const selector = this.buildCssSelector(el);
      const textSnippet = (el.innerText || el.value || el.getAttribute('placeholder') || el.getAttribute('alt') || '').replace(/\s+/g, ' ').trim().slice(0, 140);
      const coveredBy = this.detectCoveringElement(el, rect);

      this.pickedElement = {
        selector,
        tag: el.tagName.toLowerCase(),
        id: el.id || '',
        textSnippet,
        rect: {
          left: Math.round(rect.left),
          top: Math.round(rect.top),
          width: Math.round(rect.width),
          height: Math.round(rect.height)
        },
        coveredBy
      };

      this.stopElementPicker(false);
      this.showNotice('Đang chụp lại vị trí em vừa chỉ...');
      const shot = await this.captureAnnotatedScreenshot(rect);
      if (shot) {
        this.currentScreenshot = shot;
      }
      this.openModal(true);
      this.refreshPickedUI();
      this.showNotice(shot ? 'Đã ghi nhận vị trí lỗi kèm ảnh khoanh đỏ.' : 'Đã ghi nhận vị trí lỗi trên trang.');
    };

    this._onPickKey = (ev) => {
      if (ev.key === 'Escape') {
        this.stopElementPicker(true);
      }
    };

    document.addEventListener('mousemove', this._onPickMove, true);
    document.addEventListener('click', this._onPickClick, true);
    document.addEventListener('keydown', this._onPickKey, true);
  }

  stopElementPicker(reopenModal = true) {
    this.isPicking = false;
    document.body.style.cursor = '';
    const bar = document.getElementById('bugPickerOverlayBar');
    const hl = document.getElementById('bugPickerHighlightBox');
    if (bar) bar.classList.remove('is-active');
    if (hl) hl.style.display = 'none';

    if (this._onPickMove) document.removeEventListener('mousemove', this._onPickMove, true);
    if (this._onPickClick) document.removeEventListener('click', this._onPickClick, true);
    if (this._onPickKey) document.removeEventListener('keydown', this._onPickKey, true);
    this._hoveredEl = null;

    if (reopenModal) this.openModal(true);
  }

  // =========================================================================
  // 6. MODAL BÁO LỖI (100% CHỮ — KHÔNG ICON)
  // =========================================================================
  injectModal() {
    if (document.getElementById('bugReportModal')) return;

    const modal = document.createElement('div');
    modal.id = 'bugReportModal';
    modal.setAttribute('data-keep-color', 'true');
    modal.innerHTML = `
      <div class="bug-modal-card">
        <div class="bug-modal-header">
          <div>
            <h3 class="bug-modal-title">Báo cáo lỗi trên trang</h3>
            <p class="bug-modal-subtitle">Hệ thống tự ghi nhận trang đang mở và lỗi kỹ thuật đi kèm để thầy sửa nhanh.</p>
          </div>
          <button type="button" class="bug-modal-close-btn" id="btnBugCloseModal">Đóng</button>
        </div>

        <div class="bug-context-box" id="bugAutoContextBox">
          Đang nhận diện vị trí trang...
        </div>

        <div class="bug-form-group">
          <label class="bug-form-label" for="bugIssueTypeSelect">Loại lỗi gặp phải</label>
          <select id="bugIssueTypeSelect" class="bug-select">
            <option value="Lỗi giao diện / bị che nút">Lỗi giao diện / bị che nút không bấm được</option>
            <option value="Không chấm bài / không nộp được">Không chấm bài / không nộp được bài</option>
            <option value="Lỗi âm thanh / audio không chạy">Lỗi âm thanh / audio không phát được</option>
            <option value="Sai đề / sai đáp án / lỗi hiển thị câu hỏi">Sai đề / sai đáp án / lỗi hiển thị câu hỏi</option>
            <option value="Không lưu được bài làm / lịch sử">Không lưu được bài làm / lịch sử</option>
            <option value="Lỗi khác">Lỗi khác / góp ý</option>
          </select>
        </div>

        <div class="bug-form-group">
          <label class="bug-form-label" for="bugDescriptionInput">Mô tả ngắn lỗi em đang gặp</label>
          <textarea id="bugDescriptionInput" class="bug-textarea" placeholder="Ví dụ: Em làm xong câu 10 nhưng nút Nộp bài bị thanh khác che mất nên không bấm được..."></textarea>
        </div>

        <div class="bug-form-group">
          <label class="bug-form-label">Chỉ thẳng chỗ bị lỗi / ảnh minh họa (khuyến khích)</label>
          <div class="bug-pick-row">
            <button type="button" class="bug-btn-pick" id="btnBugStartPick">Chỉ thẳng chỗ bị lỗi trên trang</button>
            <button type="button" class="bug-btn-upload" id="btnBugUploadImg">Chọn ảnh từ máy</button>
            <input type="file" id="bugFileInput" accept="image/*" style="display:none;">
          </div>
          <div class="bug-paste-hint">Hoặc bấm Ctrl + V ngay trong khung này để dán ảnh màn hình em vừa chụp.</div>

          <div class="bug-picked-info" id="bugPickedInfoBox"></div>

          <div class="bug-preview-wrap" id="bugImgPreviewBox">
            <img id="bugImgPreview" alt="Ảnh minh họa lỗi">
            <div>
              <button type="button" class="bug-remove-img-btn" id="btnRemoveBugImg">Xóa ảnh này</button>
            </div>
          </div>
        </div>

        <div class="bug-modal-actions">
          <button type="button" class="bug-modal-close-btn" id="btnBugCancelModal">Hủy</button>
          <button type="button" class="bug-btn-submit" id="btnBugSubmitReport">Gửi báo cáo lỗi lên thầy</button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    modal.addEventListener('click', (e) => {
      if (e.target === modal) this.closeModal();
    });
    document.getElementById('btnBugCloseModal').addEventListener('click', () => this.closeModal());
    document.getElementById('btnBugCancelModal').addEventListener('click', () => this.closeModal());
    document.getElementById('btnBugStartPick').addEventListener('click', () => this.startElementPicker());

    const fileInput = document.getElementById('bugFileInput');
    document.getElementById('btnBugUploadImg').addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        this.currentScreenshot = ev.target.result;
        this.refreshPickedUI();
      };
      reader.readAsDataURL(file);
      fileInput.value = '';
    });

    document.getElementById('btnRemoveBugImg').addEventListener('click', () => {
      this.currentScreenshot = null;
      this.refreshPickedUI();
    });

    document.getElementById('btnBugSubmitReport').addEventListener('click', () => this.handleSubmit());
  }

  setupGlobalClipboardPaste() {
    window.addEventListener('paste', (e) => {
      if (!this.isOpen) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type && item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (!blob) continue;
          const reader = new FileReader();
          reader.onload = (ev) => {
            this.currentScreenshot = ev.target.result;
            this.refreshPickedUI();
            this.showNotice('Đã dán ảnh màn hình vào báo cáo lỗi.');
          };
          reader.readAsDataURL(blob);
          break;
        }
      }
    });
  }

  refreshContextBox() {
    const ctx = this.detectPageContext();
    const box = document.getElementById('bugAutoContextBox');
    if (!box) return;
    const errCount = this.recentErrors.length;
    box.innerHTML = `
      <div><b>Vị trí tự động nhận diện:</b> ${this.escapeHtml(ctx.featureName)}</div>
      <div style="margin-top:2px; font-size:11.5px; opacity:0.85;">
        Màn hình: ${this.escapeHtml(ctx.viewport)} | Giao diện: ${this.escapeHtml(ctx.themeMode)} | Thiết bị: ${this.escapeHtml(ctx.deviceInfo)}${errCount > 0 ? ` | Ghi nhận kèm ${errCount} lỗi hệ thống` : ''}
      </div>
    `;
  }

  refreshPickedUI() {
    const infoBox = document.getElementById('bugPickedInfoBox');
    if (infoBox) {
      if (this.pickedElement) {
        const p = this.pickedElement;
        const coverLine = p.coveredBy
          ? `<br><b>Phát hiện vật đang che phía trên:</b> ${this.escapeHtml(p.coveredBy)}`
          : '';
        infoBox.style.display = 'block';
        infoBox.innerHTML = `
          <b>Đã chỉ vào phần tử:</b> ${this.escapeHtml(p.selector)}
          ${p.textSnippet ? `<br><b>Nội dung chỗ đó:</b> "${this.escapeHtml(p.textSnippet)}"` : ''}
          ${coverLine}
        `;
      } else {
        infoBox.style.display = 'none';
      }
    }

    const previewWrap = document.getElementById('bugImgPreviewBox');
    const previewImg = document.getElementById('bugImgPreview');
    if (previewWrap && previewImg) {
      if (this.currentScreenshot) {
        previewImg.src = this.currentScreenshot;
        previewWrap.style.display = 'block';
      } else {
        previewImg.src = '';
        previewWrap.style.display = 'none';
      }
    }
  }

  openModal(keepDraft = false) {
    this.isOpen = true;
    const modal = document.getElementById('bugReportModal');
    if (!modal) return;
    if (!keepDraft) {
      this.pickedElement = null;
      this.currentScreenshot = null;
      const desc = document.getElementById('bugDescriptionInput');
      if (desc) desc.value = '';
    }
    this.refreshContextBox();
    this.refreshPickedUI();
    modal.classList.add('is-open');
  }

  closeModal() {
    this.isOpen = false;
    const modal = document.getElementById('bugReportModal');
    if (modal) modal.classList.remove('is-open');
  }

  async handleSubmit() {
    const descEl = document.getElementById('bugDescriptionInput');
    const typeEl = document.getElementById('bugIssueTypeSelect');
    const submitBtn = document.getElementById('btnBugSubmitReport');
    const description = (descEl?.value || '').trim();

    if (!description && !this.pickedElement && !this.currentScreenshot) {
      this.showNotice('Em hãy gõ ngắn gọn lỗi đang gặp hoặc bấm "Chỉ thẳng chỗ bị lỗi" trước khi gửi.');
      descEl?.focus();
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Đang gửi báo cáo...';

    try {
      const ctx = this.detectPageContext();
      const student = this.getStudentInfo();
      const res = await bugStorageEngine.saveReport({
        studentName: student.name,
        studentEmail: student.email,
        issueType: typeEl?.value || 'Lỗi khác',
        description: description || '(Học viên đã chỉ trực tiếp vị trí lỗi trên ảnh)',
        ...ctx,
        pickedElement: this.pickedElement,
        consoleErrors: this.recentErrors,
        screenshot: this.currentScreenshot
      });

      this.pickedElement = null;
      this.currentScreenshot = null;
      if (descEl) descEl.value = '';
      this.closeModal();
      this.showNotice(
        res.offlineQueued
          ? 'Đã lưu tạm báo cáo lỗi, hệ thống sẽ tự gửi khi có mạng.'
          : 'Đã gửi báo cáo lỗi thành công lên hệ thống quản trị của thầy.'
      );
    } catch (e) {
      this.showNotice('Không gửi được báo cáo lỗi lúc này, em thử lại giúp thầy.');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Gửi báo cáo lỗi lên thầy';
    }
  }

  escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}

export const bugReporterWidget = new BugReporterWidget();
if (typeof window !== 'undefined') {
  window.bugReporterWidget = bugReporterWidget;
}
