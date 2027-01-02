/**
 * diagnostic/js-diag/diag-access-quota.js
 * PHỄU MỞ CÓ KHÓA (OPEN FUNNEL WITH GUARDRAILS)
 * - Bắt buộc lưu Số Zalo / SĐT trước khi vào kiểm tra đầu vào (gom lead tự động lên Firestore)
 * - Khóa cứng mỗi tài khoản được nộp tối đa 3 lượt / mỗi loại test (Test 1, Test 2, Test 3, Full Mock)
 * - Admin luôn bypass giới hạn & có thể bấm [+1 Lượt] / [Reset] trực tiếp trong admin.html
 */

import { CONFIG } from '../../js/config.js';
import { stateManager } from '../../js/state.js';
import { FirebaseSync } from '../../js/firebase-sync.js';
import { showToast } from '../../js/shared/ui-toast.js';

export const DIAG_BASE_LIMIT = 3;
const LOCAL_QUOTA_KEY = 'tram_diag_quota_local_v1';
const LOCAL_ZALO_KEY = 'tram_student_zalo_phone';

export class DiagAccessQuota {
  constructor() {
    this.cachedQuota = null;
  }

  isAdminUser() {
    const user = stateManager.getUser();
    const email = (user.email || localStorage.getItem('ielts_student_email') || '').toLowerCase().trim();
    if (!email) return false;
    return email.includes('admin') || (CONFIG.ADMIN_EMAILS || []).map(e => e.toLowerCase()).includes(email);
  }

  getActiveEmail() {
    const user = stateManager.getUser();
    return (user.email || localStorage.getItem('ielts_student_email') || '').toLowerCase().trim();
  }

  getLocalQuota() {
    try {
      const raw = localStorage.getItem(LOCAL_QUOTA_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return {
      used: { test_01: 0, test_02: 0, test_03: 0, fulltest: 0 },
      extraAllowance: { test_01: 0, test_02: 0, test_03: 0, fulltest: 0 }
    };
  }

  saveLocalQuota(q) {
    try {
      localStorage.setItem(LOCAL_QUOTA_KEY, JSON.stringify(q));
    } catch (e) {}
  }

  async loadQuota() {
    const email = this.getActiveEmail();
    const localQ = this.getLocalQuota();
    if (!email || email === 'guest') {
      this.cachedQuota = {
        ...localQ,
        zaloPhone: localStorage.getItem(LOCAL_ZALO_KEY) || '',
        accessStatus: 'pending'
      };
      return this.cachedQuota;
    }

    const remote = await FirebaseSync.getDiagnosticQuota(email).catch(() => null);
    if (remote) {
      const merged = {
        used: {
          test_01: Math.max(Number(remote.used?.test_01 || 0), Number(localQ.used?.test_01 || 0)),
          test_02: Math.max(Number(remote.used?.test_02 || 0), Number(localQ.used?.test_02 || 0)),
          test_03: Math.max(Number(remote.used?.test_03 || 0), Number(localQ.used?.test_03 || 0)),
          fulltest: Math.max(Number(remote.used?.fulltest || 0), Number(localQ.used?.fulltest || 0))
        },
        extraAllowance: {
          test_01: Number(remote.extraAllowance?.test_01 || 0),
          test_02: Number(remote.extraAllowance?.test_02 || 0),
          test_03: Number(remote.extraAllowance?.test_03 || 0),
          fulltest: Number(remote.extraAllowance?.fulltest || 0)
        },
        zaloPhone: remote.zaloPhone || localStorage.getItem(LOCAL_ZALO_KEY) || '',
        accessStatus: remote.accessStatus || 'pending'
      };
      // Nếu admin vừa reset trên Firestore (remote.used == 0) thì tôn trọng Firestore
      ['test_01', 'test_02', 'test_03', 'fulltest'].forEach(k => {
        if (Number(remote.used?.[k] || 0) === 0 && Number(remote.extraAllowance?.[k] || 0) === 0) {
          merged.used[k] = 0;
        }
      });
      this.cachedQuota = merged;
      this.saveLocalQuota({ used: merged.used, extraAllowance: merged.extraAllowance });
      if (merged.zaloPhone) {
        try { localStorage.setItem(LOCAL_ZALO_KEY, merged.zaloPhone); } catch (e) {}
      }
      return merged;
    }

    this.cachedQuota = {
      ...localQ,
      zaloPhone: localStorage.getItem(LOCAL_ZALO_KEY) || '',
      accessStatus: 'pending'
    };
    return this.cachedQuota;
  }

  getStatusForTest(testKey) {
    if (this.isAdminUser()) {
      return { allowed: true, used: 0, limit: 999, remaining: 999, isAdmin: true };
    }
    const q = this.cachedQuota || this.getLocalQuota();
    const used = Number(q.used?.[testKey] || 0);
    const limit = DIAG_BASE_LIMIT + Number(q.extraAllowance?.[testKey] || 0);
    const remaining = Math.max(0, limit - used);
    return { allowed: remaining > 0, used, limit, remaining, isAdmin: false };
  }

  async consumeAttempt(testKey) {
    if (this.isAdminUser()) return { ok: true, isAdmin: true };
    const localQ = this.getLocalQuota();
    localQ.used[testKey] = Number(localQ.used?.[testKey] || 0) + 1;
    this.saveLocalQuota(localQ);
    if (this.cachedQuota) {
      this.cachedQuota.used[testKey] = localQ.used[testKey];
    }
    const email = this.getActiveEmail();
    if (email && email !== 'guest') {
      await FirebaseSync.incrementDiagnosticAttemptUsed(email, testKey).catch(() => {});
    }
    return { ok: true };
  }

  ensureZaloLeadCaptured(onReady) {
    if (this.isAdminUser()) {
      if (typeof onReady === 'function') onReady();
      return true;
    }
    const savedPhone = (this.cachedQuota?.zaloPhone || localStorage.getItem(LOCAL_ZALO_KEY) || '').trim();
    const email = this.getActiveEmail();
    const isValidEmail = !!(email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email));
    if (savedPhone && savedPhone.length >= 9 && isValidEmail) {
      if (typeof onReady === 'function') onReady();
      return true;
    }
    this.openZaloLeadModal(onReady);
    return false;
  }

  openZaloLeadModal(onSuccess) {
    let modal = document.getElementById('diagZaloLeadModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'diagZaloLeadModal';
      modal.className = 'boost-modal-overlay';
      modal.style.zIndex = '1000001';
      document.body.appendChild(modal);
    }

    const user = stateManager.getUser();
    const existingName = user.name || localStorage.getItem('ielts_student_name') || '';
    const existingEmail = this.getActiveEmail();
    const isValidExistingEmail = !!(existingEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(existingEmail));
    const existingPhone = localStorage.getItem(LOCAL_ZALO_KEY) || '';
    const inputStyle = 'width:100%; box-sizing:border-box; padding:10px 13px; border:2px solid #CBD5E1; border-radius:10px; font-size:14px; font-weight:700; font-family:inherit; outline:none; background:#FFFFFF; color:#0F172A; margin-top:0;';

    modal.style.display = 'flex';
    modal.innerHTML = `
      <div class="boost-modal-shell" style="max-width:520px; max-height:92vh;">
        <div style="padding:18px 22px; background:linear-gradient(135deg, #8B1518, #B91C1C); color:#FFFFFF;">
          <div style="font-size:11px; font-weight:900; opacity:0.95; letter-spacing:0.5px; color:#FEF08A;">BƯỚC 1 TRƯỚC KHI VÀO PHÒNG KIỂM TRA MIỄN PHÍ</div>
          <h3 style="margin:4px 0 0 0; font-size:18px; font-weight:900; color:#FFFFFF !important;">Xác nhận thông tin nhận Báo cáo 4 Kỹ năng</h3>
        </div>
        <div style="padding:20px 22px; overflow-y:auto;">
          <p style="margin:0 0 14px 0; font-size:13.5px; line-height:1.6; color:var(--diag-muted); font-weight:700;">
            Nhập <b>Số Zalo (của học sinh hoặc Ba/Mẹ)</b> để hệ thống lưu trọn bộ kết quả bài làm và mở ngay <b>3 lượt làm bài miễn phí</b> cho mỗi cấp độ kiểm tra.
          </p>

          <div style="margin-bottom:12px;">
            <label style="font-size:12.5px; font-weight:900; display:block; margin-bottom:5px;">Họ và tên học sinh *</label>
            <input type="text" id="leadInputName" class="diag-input" style="${inputStyle}" value="${existingName.replace(/"/g, '&quot;')}" placeholder="Ví dụ: Nguyễn Minh Anh">
          </div>

          ${!isValidExistingEmail ? `
            <div style="margin-bottom:12px;">
              <label style="font-size:12.5px; font-weight:900; display:block; margin-bottom:5px;">Email lưu kết quả <span style="font-weight:700; color:#64748B;">(nếu chưa có Gmail cứ để trống)</span></label>
              <input type="email" id="leadInputEmail" class="diag-input" style="${inputStyle}" value="" placeholder="Ví dụ: minhanh@gmail.com">
              ${existingEmail ? `<div style="font-size:11.5px; color:#B45309; font-weight:700; margin-top:4px;">Lưu ý: Trước đó em nhập "${existingEmail}" chưa đúng định dạng email — hãy nhập Gmail đầy đủ hoặc để trống để dùng số Zalo làm tài khoản.</div>` : ''}
            </div>
          ` : `
            <div style="margin-bottom:12px; font-size:12.5px; font-weight:700; color:#166534; background:#F0FDF4; border:1.5px solid #86EFAC; border-radius:10px; padding:8px 12px; display:flex; justify-content:space-between; align-items:center; gap:8px;">
              <span>✓ Tài khoản đang dùng: <b>${existingEmail}</b></span>
              <button type="button" id="btnSwitchLeadEmail" style="border:none; background:transparent; color:#0284C7; font-size:12px; font-weight:800; cursor:pointer; text-decoration:underline; padding:0;">Đổi email</button>
            </div>
            <div id="leadEmailEditWrap" style="display:none; margin-bottom:12px;">
              <label style="font-size:12.5px; font-weight:900; display:block; margin-bottom:5px;">Nhập Email mới</label>
              <input type="email" id="leadInputEmail" class="diag-input" style="${inputStyle}" value="${existingEmail.replace(/"/g, '&quot;')}" placeholder="Ví dụ: minhanh@gmail.com">
            </div>
          `}

          <div style="margin-bottom:12px;">
            <label style="font-size:12.5px; font-weight:900; display:block; margin-bottom:5px;">Số Zalo nhận bảng điểm & lộ trình *</label>
            <input type="tel" id="leadInputZalo" class="diag-input" style="${inputStyle}" value="${existingPhone.replace(/"/g, '&quot;')}" placeholder="Ví dụ: 0912345678">
          </div>

          <div style="margin-bottom:14px;">
            <label style="font-size:12.5px; font-weight:900; display:block; margin-bottom:5px;">Người đang thao tác là:</label>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
              <label style="display:flex; align-items:center; gap:6px; background:var(--diag-subsurface); border:1.5px solid var(--diag-border); border-radius:10px; padding:9px 12px; font-size:13px; font-weight:800; cursor:pointer;">
                <input type="radio" name="leadRole" value="Học sinh" checked> 🎓 Học sinh
              </label>
              <label style="display:flex; align-items:center; gap:6px; background:var(--diag-subsurface); border:1.5px solid var(--diag-border); border-radius:10px; padding:9px 12px; font-size:13px; font-weight:800; cursor:pointer;">
                <input type="radio" name="leadRole" value="Phụ huynh"> 👨‍👩‍👧 Phụ huynh
              </label>
            </div>
          </div>

          <div id="leadModalError" style="display:none; color:#DC2626; font-size:12.5px; font-weight:800; margin-bottom:10px;"></div>

          <button type="button" id="btnConfirmZaloLead" class="btn-3d btn-3d-red" style="width:100%; padding:13px; font-size:14px;">
            ✅ Xác nhận & Mở phòng kiểm tra ngay &rarr;
          </button>
          <div style="font-size:11.5px; color:var(--diag-muted); text-align:center; margin-top:10px; font-weight:700;">
            🔒 Trạm IELTS bảo mật tuyệt đối thông tin, không gọi spam quảng cáo.
          </div>
        </div>
      </div>
    `;

    const switchBtn = document.getElementById('btnSwitchLeadEmail');
    if (switchBtn) {
      switchBtn.onclick = () => {
        const wrap = document.getElementById('leadEmailEditWrap');
        if (wrap) wrap.style.display = 'block';
        document.getElementById('leadInputEmail')?.focus();
      };
    }

    const btn = document.getElementById('btnConfirmZaloLead');
    if (btn) {
      btn.onclick = async () => {
        const nameVal = (document.getElementById('leadInputName')?.value || '').trim();
        const emailInputEl = document.getElementById('leadInputEmail');
        const typedEmail = (emailInputEl?.value || '').toLowerCase().trim();
        const phoneVal = (document.getElementById('leadInputZalo')?.value || '').replace(/[\s.-]/g, '').trim();
        const roleVal = document.querySelector('input[name="leadRole"]:checked')?.value || 'Học sinh';
        const errBox = document.getElementById('leadModalError');

        if (!nameVal) {
          if (errBox) { errBox.style.display = 'block'; errBox.innerText = '⚠️ Vui lòng nhập họ và tên học sinh.'; }
          return;
        }
        if (!/^(\+?84|0)\d{8,10}$/.test(phoneVal)) {
          if (errBox) { errBox.style.display = 'block'; errBox.innerText = '⚠️ Số Zalo chưa đúng định dạng (cần 9–11 chữ số, bắt đầu bằng 0 hoặc +84).'; }
          return;
        }

        let emailVal = isValidExistingEmail ? (typedEmail || existingEmail) : typedEmail;
        if (emailVal && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
          if (errBox) { errBox.style.display = 'block'; errBox.innerText = '⚠️ Email chưa đúng định dạng (VD: ten@gmail.com) — em có thể sửa lại hoặc xóa trống để dùng số Zalo làm tài khoản.'; }
          return;
        }
        if (!emailVal) {
          // Tự động tạo tài khoản gắn với số Zalo để học sinh không có Gmail vẫn vào thi mượt
          const cleanPhone = phoneVal.replace(/^\+/, '');
          emailVal = `zalo_${cleanPhone}@tramielts.vn`;
        }

        btn.disabled = true;
        btn.innerText = '⏳ Đang lưu hồ sơ...';

        try {
          localStorage.setItem('ielts_student_name', nameVal);
          localStorage.setItem('ielts_student_email', emailVal);
          localStorage.setItem(LOCAL_ZALO_KEY, phoneVal);
          if (stateManager.setUser) {
            stateManager.setUser(nameVal, emailVal);
          }
          await FirebaseSync.saveLeadZalo(emailVal, phoneVal, nameVal, roleVal);
          if (this.cachedQuota) this.cachedQuota.zaloPhone = phoneVal;
        } catch (e) {}

        modal.style.display = 'none';
        showToast('✅ Đã lưu thông tin! Chào mừng em đến với Cổng Khảo Thí Trạm IELTS.');
        if (typeof onSuccess === 'function') onSuccess();
      };
    }
  }

  showQuotaExhaustedNotice(testLabel = 'bài kiểm tra này') {
    showToast(`⚠️ Em đã dùng hết 3 lượt miễn phí cho ${testLabel}. Nhắn Zalo thầy Phúc (0967.561.243) để thầy mở thêm lượt ngay nếu gặp lỗi kỹ thuật nhé!`);
  }
}

export const diagAccessQuota = new DiagAccessQuota();
window.diagAccessQuota = diagAccessQuota;
