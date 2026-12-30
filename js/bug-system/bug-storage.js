/**
 * js/bug-system/bug-storage.js
 * BỘ LƯU TRỮ BÁO LỖI HỌC VIÊN ĐỒNG BỘ TRỰC TIẾP FIRESTORE (bug_reports)
 * - Tự nén ảnh JPEG (< 160 KB) trước khi ghi Firestore để không tràn giới hạn 1MB/doc.
 * - Có hàng đợi dự phòng localStorage nếu học sinh tạm mất mạng, tự đẩy lên khi có mạng.
 */

import { FirebaseSync } from '../firebase-sync.js';

const PENDING_QUEUE_KEY = 'tram_bug_pending_queue_v2';

class BugStorageEngine {
  constructor() {
    this.flushPendingQueue().catch(() => {});
  }

  compressImage(dataUrlOrBlob, maxWidth = 1200, quality = 0.68) {
    return new Promise((resolve) => {
      try {
        const img = new Image();
        const handleSource = (src) => {
          img.onload = () => {
            let w = img.width || 1;
            let h = img.height || 1;
            if (w > maxWidth) {
              h = Math.round((h * maxWidth) / w);
              w = maxWidth;
            }
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);

            let out = canvas.toDataURL('image/jpeg', quality);
            if (out.length > 220000) {
              out = canvas.toDataURL('image/jpeg', 0.5);
            }
            if (out.length > 260000) {
              const sCanvas = document.createElement('canvas');
              sCanvas.width = Math.round(w * 0.72);
              sCanvas.height = Math.round(h * 0.72);
              const sCtx = sCanvas.getContext('2d');
              sCtx.fillStyle = '#FFFFFF';
              sCtx.fillRect(0, 0, sCanvas.width, sCanvas.height);
              sCtx.drawImage(canvas, 0, 0, sCanvas.width, sCanvas.height);
              out = sCanvas.toDataURL('image/jpeg', 0.5);
            }
            resolve(out);
          };
          img.onerror = () => resolve(typeof dataUrlOrBlob === 'string' ? dataUrlOrBlob : null);
          img.src = src;
        };

        if (dataUrlOrBlob instanceof Blob) {
          const reader = new FileReader();
          reader.onload = (e) => handleSource(e.target.result);
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(dataUrlOrBlob);
        } else if (typeof dataUrlOrBlob === 'string') {
          handleSource(dataUrlOrBlob);
        } else {
          resolve(null);
        }
      } catch (e) {
        resolve(null);
      }
    });
  }

  async saveReport(payload) {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const timeLabel = `${pad(now.getHours())}:${pad(now.getMinutes())} - ${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`;
    const id = `bug_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    let compressedImg = '';
    if (payload.screenshot) {
      compressedImg = (await this.compressImage(payload.screenshot)) || '';
    }

    const record = {
      id,
      status: 'new',
      createdAtMs: Date.now(),
      createdAtLabel: timeLabel,
      studentName: String(payload.studentName || 'Học viên'),
      studentEmail: String(payload.studentEmail || ''),
      issueType: String(payload.issueType || 'Khác'),
      description: String(payload.description || '').trim(),
      featureName: String(payload.featureName || document.title || 'Trang web'),
      pagePath: String(payload.pagePath || ''),
      pageUrl: String(payload.pageUrl || ''),
      pageTitle: String(payload.pageTitle || ''),
      activeTab: String(payload.activeTab || ''),
      viewport: String(payload.viewport || ''),
      themeMode: String(payload.themeMode || ''),
      deviceInfo: String(payload.deviceInfo || ''),
      pickedElement: payload.pickedElement || null,
      consoleErrors: Array.isArray(payload.consoleErrors) ? payload.consoleErrors.slice(-5) : [],
      screenshot: compressedImg,
      adminNote: ''
    };

    const res = await FirebaseSync.saveBugReport(record);
    if (!res || !res.ok) {
      this.enqueuePending(record);
      return { ok: true, offlineQueued: true, id, record };
    }
    return { ok: true, offlineQueued: false, id, record };
  }

  enqueuePending(record) {
    try {
      const list = JSON.parse(localStorage.getItem(PENDING_QUEUE_KEY) || '[]');
      // Bỏ ảnh nếu localStorage gần đầy
      const lite = { ...record };
      list.push(lite);
      while (list.length > 10) list.shift();
      localStorage.setItem(PENDING_QUEUE_KEY, JSON.stringify(list));
    } catch (e) {
      try {
        const list = JSON.parse(localStorage.getItem(PENDING_QUEUE_KEY) || '[]');
        list.push({ ...record, screenshot: '' });
        localStorage.setItem(PENDING_QUEUE_KEY, JSON.stringify(list.slice(-10)));
      } catch (_) {}
    }
  }

  async flushPendingQueue() {
    let list = [];
    try {
      list = JSON.parse(localStorage.getItem(PENDING_QUEUE_KEY) || '[]');
    } catch (e) {
      return;
    }
    if (!Array.isArray(list) || list.length === 0) return;

    const remaining = [];
    for (const item of list) {
      const res = await FirebaseSync.saveBugReport(item);
      if (!res || !res.ok) remaining.push(item);
    }
    try {
      if (remaining.length === 0) {
        localStorage.removeItem(PENDING_QUEUE_KEY);
      } else {
        localStorage.setItem(PENDING_QUEUE_KEY, JSON.stringify(remaining));
      }
    } catch (e) {}
  }

  async getAllReports() {
    return await FirebaseSync.getBugReports(200);
  }

  async getUnresolvedCount() {
    try {
      const list = await this.getAllReports();
      return list.filter(r => (r.status || 'new') !== 'resolved').length;
    } catch (e) {
      return 0;
    }
  }

  subscribeAllReports(cb) {
    return FirebaseSync.subscribeBugReports(cb, 200);
  }

  async updateStatus(id, status, adminNote) {
    return await FirebaseSync.updateBugReportStatus(id, status, adminNote);
  }

  async deleteReport(id) {
    return await FirebaseSync.deleteBugReport(id);
  }
}

export const bugStorageEngine = new BugStorageEngine();
