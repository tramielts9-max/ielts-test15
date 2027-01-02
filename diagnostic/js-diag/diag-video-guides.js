/**
 * diagnostic/js-diag/diag-video-guides.js
 * BỘ QUẢN LÝ KHUNG VIDEO HƯỚNG DẪN TỪNG BƯỚC (TẬP TRUNG TẠI data-diag/video-guides.json)
 * - Tự đổi mọi định dạng link YouTube (watch?v=, youtu.be/, shorts/, embed/) sang iframe chuẩn
 * - Nếu chưa gắn link, hiện khung gọn lịch sự để thầy chỉ cần dán link vào video-guides.json
 */

export class DiagVideoGuides {
  constructor() {
    this.config = null;
    this.loadPromise = null;
  }

  async load() {
    if (this.config) return this.config;
    if (!this.loadPromise) {
      this.loadPromise = fetch(`data-diag/video-guides.json?t=${Date.now()}`)
        .then(r => (r.ok ? r.json() : null))
        .then(data => {
          this.config = data || { steps: {}, boostMethodIntros: {}, boostQuestionVideos: {} };
          return this.config;
        })
        .catch(() => {
          this.config = { steps: {}, boostMethodIntros: {}, boostQuestionVideos: {} };
          return this.config;
        });
    }
    return this.loadPromise;
  }

  toEmbedUrl(rawUrl) {
    const u = String(rawUrl || '').trim();
    if (!u) return '';
    if (u.includes('youtube.com/embed/')) return u;
    let id = '';
    const m1 = u.match(/[?&]v=([a-zA-Z0-9_-]{6,})/);
    const m2 = u.match(/youtu\.be\/([a-zA-Z0-9_-]{6,})/);
    const m3 = u.match(/youtube\.com\/shorts\/([a-zA-Z0-9_-]{6,})/);
    id = (m1 && m1[1]) || (m2 && m2[1]) || (m3 && m3[1]) || '';
    if (id) return `https://www.youtube.com/embed/${id}?rel=0`;
    return u;
  }

  getStep(stepKey) {
    return this.config?.steps?.[stepKey] || { title: 'Video hướng dẫn bước này', duration: '30–60 giây', url: '' };
  }

  getMethodIntro(packKey, groupKey) {
    const fullKey = `${packKey}__${groupKey}`;
    return this.config?.boostMethodIntros?.[fullKey] || {
      title: 'Video thầy Phúc hướng dẫn phương pháp dạng bài này',
      duration: '2–3 phút',
      url: ''
    };
  }

  getQuestionVideoUrl(packKey, qId) {
    const key = `${packKey}_${qId}`;
    return this.config?.boostQuestionVideos?.[key] || '';
  }

  buildVideoBoxHtml(meta = {}, options = {}) {
    const title = meta.title || 'Video hướng dẫn từ thầy Phúc';
    const duration = meta.duration || '';
    const embedUrl = this.toEmbedUrl(meta.url || '');
    const height = options.height || 230;
    const slotLabel = options.slotCode || '';

    // Khi ĐÃ gắn link video thật -> mặc định mở sẵn (open) để học sinh thấy ngay
    if (embedUrl) {
      return `
        <details open class="diag-video-guide-box" style="background:var(--diag-subsurface, #F8FAFC); border:2px solid #93C5FD; border-radius:14px; padding:10px 14px; margin-bottom:14px;">
          <summary style="cursor:pointer; font-size:13px; font-weight:900; color:#1E40AF; display:flex; align-items:center; justify-content:space-between; gap:8px; list-style:none;">
            <span>🎬 ${title} ${duration ? `<span style="font-weight:700; color:#64748B;">(${duration})</span>` : ''}</span>
            <span style="font-size:11.5px; background:#DBEAFE; color:#1E40AF; padding:3px 9px; border-radius:999px;">Thu gọn / Mở video</span>
          </summary>
          <div style="margin-top:10px;">
            <iframe src="${embedUrl}" style="width:100%; height:${height}px; border:none; border-radius:10px;" allowfullscreen></iframe>
          </div>
        </details>
      `;
    }

    // Khi CHƯA gắn link video -> vẫn hiện nhưng MẶC ĐỊNH THU GỌN (học sinh chủ động bấm mới mở ra)
    const email = (typeof localStorage !== 'undefined' ? (localStorage.getItem('ielts_student_email') || '') : '').toLowerCase();
    const isAdmin = email === 'tramielts9@gmail.com' || email === 'dinhnguyenphuc019.2@gmail.com';
    const adminHint = isAdmin && slotLabel ? ` <span style="opacity:0.7;">(mã ô: ${slotLabel})</span>` : '';

    return `
      <details class="diag-video-guide-box" style="background:var(--diag-subsurface, #F8FAFC); border:1.5px solid #CBD5E1; border-radius:11px; padding:7px 12px; margin-bottom:12px;">
        <summary style="cursor:pointer; font-size:12.5px; font-weight:800; color:#475569; display:flex; align-items:center; justify-content:space-between; gap:8px; list-style:none;">
          <span>🎬 ${title} ${duration ? `<span style="color:#94A3B8; font-weight:700;">(${duration})</span>` : ''}</span>
          <span style="font-size:11px; font-weight:800; color:#0369A1; background:#E0F2FE; padding:2px 9px; border-radius:999px;">Xem hướng dẫn ▾</span>
        </summary>
        <div style="margin-top:8px; padding:10px 12px; background:#FFFFFF; border:1px dashed #CBD5E1; border-radius:9px; font-size:12.5px; color:#475569; line-height:1.55;">
          Video hướng dẫn ngắn từ thầy Phúc cho bước này đang được cập nhật.${adminHint}
        </div>
      </details>
    `;
  }

  async mountStepGuide(containerId, stepKey, options = {}) {
    await this.load();
    const el = document.getElementById(containerId);
    if (!el) return;
    const meta = this.getStep(stepKey);
    el.innerHTML = this.buildVideoBoxHtml(meta, { compact: true, slotCode: stepKey, ...options });
  }
}

export const diagVideoGuides = new DiagVideoGuides();
window.diagVideoGuides = diagVideoGuides;
