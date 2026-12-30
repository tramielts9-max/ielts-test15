/**
 * js/bug-system/bug-admin-kanban.js
 * BẢNG TỔNG HỢP & XỬ LÝ BÁO LỖI HỌC VIÊN TRONG ADMIN.HTML
 * - Đồng bộ thời gian thực từ Firestore (bug_reports)
 * - Giao diện hoàn toàn bằng chữ (không icon)
 * - Nút 1-click sao chép toàn bộ lỗi Mới theo đúng định dạng để dán vào chat sửa hàng loạt
 */

import { bugStorageEngine } from './bug-storage.js';
import { showToast } from '../shared/ui-toast.js';

const STATUS_LABELS = {
  new: 'Mới',
  in_progress: 'Đang sửa',
  resolved: 'Đã xong'
};

class BugAdminBoard {
  constructor() {
    this.mountId = null;
    this.reports = [];
    this.filterStatus = 'all';
    this.searchQuery = '';
    this.unsub = null;
  }

  init(mountId) {
    this.mountId = mountId;
    if (this.unsub) {
      try { this.unsub(); } catch (e) {}
    }
    this.render();
    this.unsub = bugStorageEngine.subscribeAllReports((list) => {
      this.reports = Array.isArray(list) ? list : [];
      this.updateNavBadges();
      this.render();
    });
  }

  renderAdminBugDashboard(mountId) {
    this.init(mountId);
  }

  async reload() {
    this.reports = await bugStorageEngine.getAllReports();
    this.updateNavBadges();
    this.render();
    showToast('Đã làm mới danh sách báo lỗi từ Firestore.');
  }

  updateNavBadges() {
    const newCount = this.reports.filter(r => (r.status || 'new') === 'new').length;
    document.querySelectorAll('[data-bug-new-badge]').forEach(el => {
      el.textContent = newCount > 0 ? `(${newCount} mới)` : '';
    });
  }

  setFilter(status) {
    this.filterStatus = status;
    this.render();
  }

  setSearch(val) {
    this.searchQuery = String(val || '').trim().toLowerCase();
    this.render();
  }

  getFilteredReports() {
    return this.reports.filter(r => {
      const st = r.status || 'new';
      if (this.filterStatus !== 'all' && st !== this.filterStatus) return false;
      if (this.searchQuery) {
        const hay = `${r.featureName || ''} ${r.pagePath || ''} ${r.issueType || ''} ${r.description || ''} ${r.studentName || ''} ${r.studentEmail || ''} ${r.pickedElement?.selector || ''}`.toLowerCase();
        if (!hay.includes(this.searchQuery)) return false;
      }
      return true;
    });
  }

  formatReportBlock(r, idx) {
    const lines = [
      `--- LỖI #${idx + 1} [${STATUS_LABELS[r.status || 'new'] || r.status}] ---`,
      `- Thời gian: ${r.createdAtLabel || ''}`,
      `- Học viên: ${r.studentName || 'Học viên'} (${r.studentEmail || 'Không có email'})`,
      `- Trang / Tính năng: ${r.featureName || ''}`,
      `- Đường dẫn: ${r.pagePath || r.pageUrl || ''}`,
      `- Loại lỗi: ${r.issueType || ''}`,
      `- Mô tả của học viên: ${r.description || ''}`,
      `- Môi trường: Màn hình ${r.viewport || '?'} | Giao diện ${r.themeMode || '?'} | Thiết bị ${r.deviceInfo || '?'}`
    ];

    if (r.pickedElement) {
      const p = r.pickedElement;
      lines.push(`- Vị trí học viên chỉ thẳng: ${p.selector || ''}`);
      if (p.textSnippet) lines.push(`  + Nội dung phần tử: "${p.textSnippet}"`);
      if (p.rect) lines.push(`  + Tọa độ: left=${p.rect.left}, top=${p.rect.top}, width=${p.rect.width}, height=${p.rect.height}`);
      if (p.coveredBy) lines.push(`  + CẢNH BÁO VẬT CHE PHỦ: Bị đè bởi ${p.coveredBy}`);
    }

    if (Array.isArray(r.consoleErrors) && r.consoleErrors.length > 0) {
      lines.push(`- Lỗi kỹ thuật ghi nhận kèm (${r.consoleErrors.length}):`);
      r.consoleErrors.forEach(err => lines.push(`  + ${err}`));
    }

    if (r.screenshot) {
      lines.push(`- Ảnh minh họa: Có đính kèm ảnh khoanh đỏ trong trang Admin (ID: ${r.id})`);
    }
    return lines.join('\n');
  }

  async copyBatchForFix(onlyNew = true) {
    const targets = onlyNew
      ? this.reports.filter(r => (r.status || 'new') === 'new')
      : this.getFilteredReports();

    if (targets.length === 0) {
      showToast(onlyNew ? 'Hiện không có báo lỗi Mới nào cần sao chép.' : 'Không có báo lỗi nào trong bộ lọc hiện tại.');
      return;
    }

    const header = [
      `DANH SÁCH BÁO LỖI HỌC VIÊN TRẠM IELTS (${targets.length} lỗi${onlyNew ? ' - trạng thái Mới' : ''})`,
      `Xuất lúc: ${new Date().toLocaleString('vi-VN')}`,
      `Yêu cầu: Kiểm tra từng lỗi bên dưới theo đúng đường dẫn, vị trí phần tử và lỗi kỹ thuật đính kèm rồi sửa giúp tao.\n`
    ].join('\n');

    const body = targets.map((r, i) => this.formatReportBlock(r, i)).join('\n\n');
    const fullText = header + '\n' + body;

    try {
      await navigator.clipboard.writeText(fullText);
      showToast(`Đã sao chép ${targets.length} báo lỗi. Mày chỉ cần dán thẳng vào khung chat để sửa.`);
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = fullText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      showToast(`Đã sao chép ${targets.length} báo lỗi.`);
    }
  }

  async copySingle(id) {
    const r = this.reports.find(item => item.id === id);
    if (!r) return;
    const text = this.formatReportBlock(r, 0);
    try {
      await navigator.clipboard.writeText(text);
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    showToast('Đã sao chép chi tiết lỗi này.');
  }

  downloadTextSummary() {
    const targets = this.getFilteredReports();
    if (targets.length === 0) {
      showToast('Không có báo lỗi nào để xuất file.');
      return;
    }
    const content = targets.map((r, i) => this.formatReportBlock(r, i)).join('\n\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tram-ielts-bao-loi-${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async changeStatus(id, nextStatus) {
    const res = await bugStorageEngine.updateStatus(id, nextStatus);
    if (res && res.ok) {
      showToast(`Đã chuyển trạng thái sang: ${STATUS_LABELS[nextStatus] || nextStatus}`);
    } else {
      showToast('Không cập nhật được trạng thái lúc này.');
    }
  }

  async removeReport(id) {
    if (!confirm('Xóa vĩnh viễn báo lỗi này khỏi hệ thống?')) return;
    const res = await bugStorageEngine.deleteReport(id);
    if (res && res.ok) {
      showToast('Đã xóa báo lỗi.');
    } else {
      showToast('Không xóa được báo lỗi lúc này.');
    }
  }

  openImagePreview(id) {
    const r = this.reports.find(item => item.id === id);
    if (!r || !r.screenshot) return;
    let overlay = document.getElementById('adminBugImgLightbox');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'adminBugImgLightbox';
      overlay.style.cssText = 'position:fixed; inset:0; z-index:2147483645; background:rgba(15,23,42,0.88); display:flex; flex-direction:column; align-items:center; justify-content:center; padding:20px; gap:12px;';
      overlay.onclick = () => { overlay.style.display = 'none'; };
      document.body.appendChild(overlay);
    }
    overlay.innerHTML = `
      <div style="color:#FFFFFF; font-size:13px; font-weight:700;">Bấm ra ngoài để đóng ảnh</div>
      <img src="${r.screenshot}" alt="Ảnh lỗi" style="max-width:94vw; max-height:85vh; border-radius:10px; background:#FFFFFF; padding:6px;">
    `;
    overlay.style.display = 'flex';
  }

  escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  render() {
    const mount = this.mountId ? document.getElementById(this.mountId) : null;
    if (!mount) return;

    const total = this.reports.length;
    const cntNew = this.reports.filter(r => (r.status || 'new') === 'new').length;
    const cntProg = this.reports.filter(r => r.status === 'in_progress').length;
    const cntDone = this.reports.filter(r => r.status === 'resolved').length;
    const visible = this.getFilteredReports();

    const cardsHtml = visible.length === 0
      ? `<div class="bug-admin-card" style="text-align:center; padding:32px; color:var(--text-muted); font-weight:700;">Chưa có báo lỗi nào trong mục này.</div>`
      : visible.map((r) => {
          const st = r.status || 'new';
          const stLabel = STATUS_LABELS[st] || st;
          const p = r.pickedElement || null;
          const errs = Array.isArray(r.consoleErrors) ? r.consoleErrors : [];

          const pickedBlock = p ? `
            <div style="margin-top:8px; background:#FEF2F2; border:1px solid #FCA5A5; border-radius:9px; padding:8px 11px; font-size:12.5px; color:#7F1D1D; line-height:1.5;">
              <b>Vị trí học viên chỉ thẳng:</b> <code>${this.escapeHtml(p.selector || '')}</code>
              ${p.textSnippet ? `<br><b>Nội dung phần tử:</b> "${this.escapeHtml(p.textSnippet)}"` : ''}
              ${p.rect ? `<br><b>Tọa độ:</b> left=${p.rect.left}, top=${p.rect.top}, width=${p.rect.width}, height=${p.rect.height}` : ''}
              ${p.coveredBy ? `<br><b>Cảnh báo vật che phủ phía trên:</b> <code>${this.escapeHtml(p.coveredBy)}</code>` : ''}
            </div>
          ` : '';

          const consoleBlock = errs.length > 0 ? `
            <div style="margin-top:8px; background:#F8FAFC; border:1px solid #CBD5E1; border-radius:9px; padding:8px 11px; font-size:12px; color:#334155; line-height:1.5;">
              <b>Lỗi kỹ thuật hệ thống ghi nhận kèm (${errs.length}):</b>
              ${errs.map(e => `<div style="font-family:monospace; margin-top:2px;">- ${this.escapeHtml(e)}</div>`).join('')}
            </div>
          ` : '';

          const imgBlock = r.screenshot ? `
            <div style="margin-top:10px;">
              <button type="button" class="duo-btn duo-btn-sm" onclick="window.bugAdminBoard.openImagePreview('${r.id}')">Xem ảnh khoanh đỏ kích thước lớn</button>
              <div style="margin-top:6px;">
                <img src="${r.screenshot}" alt="Ảnh lỗi" onclick="window.bugAdminBoard.openImagePreview('${r.id}')" style="max-width:320px; max-height:170px; object-fit:contain; border:1.5px solid #CBD5E1; border-radius:8px; cursor:zoom-in; background:#FFFFFF;">
              </div>
            </div>
          ` : '';

          return `
            <div class="bug-admin-card is-status-${st}">
              <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
                <div>
                  <span class="bug-status-pill status-${st}">${stLabel}</span>
                  <strong style="margin-left:8px; font-size:14.5px; color:var(--text-strong);">${this.escapeHtml(r.issueType || 'Lỗi')}</strong>
                  <span style="margin-left:8px; font-size:12px; color:var(--text-muted); font-weight:700;">${this.escapeHtml(r.createdAtLabel || '')}</span>
                </div>
                <div style="font-size:12.5px; font-weight:700; color:var(--text-muted);">
                  Học viên: <b style="color:var(--text-strong);">${this.escapeHtml(r.studentName || 'Học viên')}</b> (${this.escapeHtml(r.studentEmail || '')})
                </div>
              </div>

              <div style="font-size:13px; color:var(--text-main); margin-bottom:6px; line-height:1.5;">
                <b>Trang / Tính năng:</b> ${this.escapeHtml(r.featureName || '')}
                ${r.pagePath ? ` — <a href="${this.escapeHtml(r.pageUrl || r.pagePath)}" target="_blank" style="color:#0284C7; font-weight:700;">Mở đúng trang này</a>` : ''}
                <div style="font-size:11.5px; color:var(--text-muted); margin-top:2px;">
                  Đường dẫn: <code>${this.escapeHtml(r.pagePath || '')}</code> | Màn hình: ${this.escapeHtml(r.viewport || '')} | Giao diện: ${this.escapeHtml(r.themeMode || '')} | Thiết bị: ${this.escapeHtml(r.deviceInfo || '')}
                </div>
              </div>

              <div style="background:var(--bg-subtle, #F7F7F7); border-radius:10px; padding:10px 12px; font-size:13.5px; font-weight:600; color:var(--text-strong); white-space:pre-wrap; line-height:1.55;">
                ${this.escapeHtml(r.description || '')}
              </div>

              ${pickedBlock}
              ${consoleBlock}
              ${imgBlock}

              <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:12px; padding-top:10px; border-top:1px solid var(--border, #E5E5E5);">
                ${st !== 'in_progress' ? `<button type="button" class="duo-btn duo-btn-sm" onclick="window.bugAdminBoard.changeStatus('${r.id}', 'in_progress')">Chuyển Đang sửa</button>` : ''}
                ${st !== 'resolved' ? `<button type="button" class="duo-btn duo-btn-sm duo-btn-green" onclick="window.bugAdminBoard.changeStatus('${r.id}', 'resolved')">Đánh dấu Đã xong</button>` : ''}
                ${st === 'resolved' ? `<button type="button" class="duo-btn duo-btn-sm" onclick="window.bugAdminBoard.changeStatus('${r.id}', 'new')">Mở lại thành Mới</button>` : ''}
                <button type="button" class="duo-btn duo-btn-sm duo-btn-outline-blue" onclick="window.bugAdminBoard.copySingle('${r.id}')">Sao chép lỗi này</button>
                <button type="button" class="duo-btn duo-btn-sm" style="color:#B91C1C;" onclick="window.bugAdminBoard.removeReport('${r.id}')">Xóa</button>
              </div>
            </div>
          `;
        }).join('');

    mount.innerHTML = `
      <div class="kpi-grid" style="margin-bottom:18px;">
        <div class="kpi-card">
          <div>
            <div class="kpi-val" style="color:#B91C1C;">${cntNew}</div>
            <div class="kpi-lbl">Lỗi mới chưa xử lý</div>
          </div>
        </div>
        <div class="kpi-card">
          <div>
            <div class="kpi-val" style="color:#B45309;">${cntProg}</div>
            <div class="kpi-lbl">Đang sửa</div>
          </div>
        </div>
        <div class="kpi-card">
          <div>
            <div class="kpi-val" style="color:#15803D;">${cntDone}</div>
            <div class="kpi-lbl">Đã sửa xong</div>
          </div>
        </div>
        <div class="kpi-card">
          <div>
            <div class="kpi-val">${total}</div>
            <div class="kpi-lbl">Tổng báo lỗi ghi nhận</div>
          </div>
        </div>
      </div>

      <div class="toolbar" style="margin-bottom:14px;">
        <div class="filter-pills" style="display:flex; gap:6px; flex-wrap:wrap;">
          <button type="button" class="filter-pill ${this.filterStatus === 'all' ? 'active' : ''}" onclick="window.bugAdminBoard.setFilter('all')">Tất cả (${total})</button>
          <button type="button" class="filter-pill ${this.filterStatus === 'new' ? 'active' : ''}" onclick="window.bugAdminBoard.setFilter('new')">Mới (${cntNew})</button>
          <button type="button" class="filter-pill ${this.filterStatus === 'in_progress' ? 'active' : ''}" onclick="window.bugAdminBoard.setFilter('in_progress')">Đang sửa (${cntProg})</button>
          <button type="button" class="filter-pill ${this.filterStatus === 'resolved' ? 'active' : ''}" onclick="window.bugAdminBoard.setFilter('resolved')">Đã xong (${cntDone})</button>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
          <input type="text" class="duo-input" placeholder="Tìm theo trang, học viên, mô tả..." value="${this.escapeHtml(this.searchQuery)}" oninput="window.bugAdminBoard.setSearch(this.value)" style="min-width:240px; padding:8px 12px; font-size:13px;">
          <button type="button" class="duo-btn duo-btn-sm duo-btn-blue" onclick="window.bugAdminBoard.copyBatchForFix(true)">Sao chép toàn bộ lỗi Mới (định dạng gửi sửa)</button>
          <button type="button" class="duo-btn duo-btn-sm" onclick="window.bugAdminBoard.downloadTextSummary()">Tải file tổng hợp (.txt)</button>
          <button type="button" class="duo-btn duo-btn-sm" onclick="window.bugAdminBoard.reload()">Làm mới</button>
        </div>
      </div>

      <div class="bug-admin-grid">
        ${cardsHtml}
      </div>
    `;
  }
}

export const bugAdminBoard = new BugAdminBoard();
export const bugAdminKanban = bugAdminBoard;
if (typeof window !== 'undefined') {
  window.bugAdminBoard = bugAdminBoard;
  window.bugAdminKanban = bugAdminBoard;
}
