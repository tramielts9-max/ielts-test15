/**
 * diagnostic/js-diag/engine-diag/diag-result-banner.js
 * BÁO CÁO CHẨN ĐOÁN ĐIỀU HÀNH 1 TRANG (EXECUTIVE DIAGNOSTIC REPORT)
 * - Luật Mặt Tiền: 0 chữ "AI" / "Gemini"
 * - Cơ chế "Ủ Lộ Trình" tự nhiên: khách mới (pending) xem điểm & soi lỗi ngay; hoàn thành 20p Thực hành VOL->CAM
 *   sẽ mở khóa toàn bộ Khung Lộ Trình Cứng (có ổ khóa 🔒 bài học) + Số buổi dự kiến + Học phí minh bạch (300k/250k)
 * - Gắn sẵn khung Video hướng dẫn đọc kết quả (result_overview)
 */

import { stateManager } from '../../../js/state.js';
import { showToast } from '../../../js/shared/ui-toast.js';
import { diagAccessQuota } from '../diag-access-quota.js';
import { diagVideoGuides } from '../diag-video-guides.js';

export class DiagResultBanner {
  constructor() {
    this.lastRenderPayload = null;
  }

  computeRealityCheck(currentBandNum, intake = {}) {
    const rawTarget = parseFloat(String(intake.targetBand || '6.5').replace('+', '')) || 6.5;
    const gap = Math.max(0, rawTarget - (parseFloat(currentBandNum) || 0));
    const dl = String(intake.deadline || '').toLowerCase();
    const hrs = String(intake.dailyStudyHours || '').toLowerCase();

    const monthsAvail = dl.includes('3') ? 3 : (dl.includes('9') || dl.includes('12') ? 10 : (dl.includes('chưa') ? 9 : 5));
    const dailyH = hrs.includes('2') || hrs.includes('3') ? 2.5 : (hrs.includes('1.5') ? 1.5 : 1.0);
    const neededHours = Math.round(gap * 190);
    const availHours = Math.round(monthsAvail * 26 * dailyH);

    if (gap <= 0.5) {
      return {
        color: '#166534', bg: '#DCFCE7', border: '#86EFAC',
        badge: '✅ RẤT KHẢ THI',
        text: `Mục tiêu Band ${rawTarget} chỉ cách năng lực hiện tại ${gap.toFixed(1)} Band. Chỉ cần rèn đề chuẩn & vá đúng lỗi sai là chạm đích nhẹ nhàng.`
      };
    }
    if (availHours >= neededHours * 0.85) {
      return {
        color: '#1E40AF', bg: '#DBEAFE', border: '#93C5FD',
        badge: '🎯 KHẢ THI (ĐÚNG NHỊP)',
        text: `Cần tăng +${gap.toFixed(1)} Band (~${neededHours}h thực học). Với quỹ ${dailyH}h/ngày trong ${monthsAvail} tháng (~${availHours}h), em hoàn toàn đủ lực đạt mục tiêu nếu bám đều lộ trình.`
      };
    }
    return {
      color: '#991B1B', bg: '#FEE2E2', border: '#FCA5A5',
      badge: '⚡ DEADLINE GẤP — CẦN TĂNG TỐC',
      text: `Khoảng cách +${gap.toFixed(1)} Band cần khoảng ${neededHours}h thực học, trong khi quỹ hiện tại chỉ ~${availHours}h (${dailyH}h/ngày × ${monthsAvail} tháng). Khuyến nghị nâng lên ≥2h/ngày hoặc kèm sát 1-1 các kỹ năng kéo điểm.`
    };
  }

  estimateRoadmapPlan(data = {}, boostResult = null) {
    const officialBand = parseFloat(data.officialResult?.band || data.potentialResult?.band || 4.0) || 4.0;
    const intake = data.intakeProfile || {};
    const targetBand = parseFloat(String(intake.targetBand || '6.5').replace('+', '')) || 6.5;
    const bp = data.blueprintProfile || {};
    const gap = Math.max(0.5, targetBand - officialBand);

    // Ước lượng số buổi thực tế (1 buổi = 2 tiếng, trung bình ~12–16 buổi cho mỗi 1.0 Band; nếu bài CAM bật nhanh giảm nhẹ ~10%)
    let baseSessions = Math.round(gap * 14);
    if (bp.includeCore3000) baseSessions += 6;
    if (boostResult && parseFloat(boostResult.deltaBand) >= 1.0) {
      baseSessions = Math.max(8, Math.round(baseSessions * 0.9));
    }
    baseSessions = Math.max(8, Math.min(48, Math.ceil(baseSessions / 4) * 4));

    const stages = [];
    if (bp.includeCore3000 || officialBand < 4.5) {
      stages.push({
        name: 'Trạm 1 · Xây gốc Ngữ pháp & 3000 Từ Cơ Bản',
        sessions: Math.min(12, Math.max(6, Math.round(baseSessions * 0.28))),
        focus: (bp.wrongGrammarTags || []).length > 0
          ? `Vá đúng các chủ điểm vừa sai (${(bp.wrongGrammarTags || []).slice(0, 4).join(', ')}) + nạp 3000 từ nền tảng.`
          : 'Củng cố cấu trúc câu nền tảng, phát âm chuẩn /IPA/ và vốn từ cốt lõi.'
      });
    }
    stages.push({
      name: 'Trạm 2 · Nắm trọn Phương pháp 4 Kỹ năng (Nghe · Đọc · Viết · Nói)',
      sessions: Math.max(8, Math.round(baseSessions * 0.36)),
      focus: 'Thuần thục quy trình đọc đối chiếu, nghe bắt bẫy, khung viết Task 1 & Task 2 và phản xạ Speaking Part 1–2.'
    });
    stages.push({
      name: 'Trạm 3 · Luyện đề Cambridge & Bứt phá Band mục tiêu',
      sessions: Math.max(6, baseSessions - stages.reduce((s, st) => s + st.sessions, 0)),
      focus: `Bấm giờ chuẩn thi thật, mổ xẻ riêng từng lỗi sai lặp lại để chốt vững Band ${targetBand.toFixed(1)}.`
    });

    const total1on1 = baseSessions * 300000;
    const totalGroup = baseSessions * 250000;
    const formatVnd = (n) => n.toLocaleString('vi-VN') + 'đ';

    return {
      officialBand,
      targetBand,
      baseSessions,
      stages,
      total1on1Text: formatVnd(total1on1),
      totalGroupText: formatVnd(totalGroup),
      chunk8OneOnOne: formatVnd(8 * 300000),
      chunk8Group: formatVnd(8 * 250000)
    };
  }

  buildUnlockedRoadmapHtml(boostResult = null) {
    const data = this.lastRenderPayload || {};
    const plan = this.estimateRoadmapPlan(data, boostResult);
    const bp = data.blueprintProfile || {};
    const wrongG = (bp.wrongGrammarTags || []).slice(0, 5);
    const core3000Msg = bp.includeCore3000
      ? '🔴 <b>BẬT Bộ 3000 Từ Cơ Bản</b> (Vốn từ nền dưới ngưỡng an toàn 75%)'
      : '🟢 <b>MIỄN Bộ 3000 Từ Cơ Bản</b> (Đã vững nền ➔ đi thẳng IELTS 300/540)';

    return `
      <div style="background:#FFFFFF; border:2.5px solid #16A34A; border-radius:18px; padding:18px 20px; text-align:left;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; border-bottom:2px dashed #DCFCE7; padding-bottom:10px; margin-bottom:12px;">
          <div>
            <span style="font-size:11px; font-weight:900; background:#DCFCE7; color:#166534; padding:3px 10px; border-radius:999px;">🗺️ ĐÃ MỞ KHÓA LỘ TRÌNH CÁ NHÂN HÓA & DỰ TOÁN HỌC PHÍ</span>
            <h4 style="margin:6px 0 0 0; font-size:17px; font-weight:900; color:#15803D;">
              Lộ trình từ Band ${plan.officialBand.toFixed(1)} ➔ Mục tiêu Band ${plan.targetBand.toFixed(1)} (~${plan.baseSessions} buổi · 2 tiếng/buổi)
            </h4>
          </div>
          ${boostResult ? `<span style="font-size:11.5px; font-weight:800; color:#0369A1; background:#E0F2FE; padding:4px 10px; border-radius:999px;">⚡ Đã tối ưu theo tốc độ tiếp thu (${boostResult.volScore}/${boostResult.volTotal} ➔ ${boostResult.camScore}/${boostResult.camTotal})</span>` : ''}
        </div>

        <div style="font-size:12.5px; line-height:1.6; margin-bottom:12px; color:#334155;">
          <div>• ${core3000Msg}</div>
          ${wrongG.length > 0 ? `<div>• <b>Chuyên đề Ngữ pháp cần vá gấp:</b> ${wrongG.join(', ')}</div>` : '<div>• 🟢 Ngữ pháp nền tảng khá vững — giảm tải phần sơ cấp.</div>'}
        </div>

        <div style="display:flex; flex-direction:column; gap:8px; margin-bottom:14px;">
          ${plan.stages.map((st) => `
            <div style="background:#F8FAFC; border:1.5px solid #E2E8F0; border-radius:12px; padding:10px 14px; display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
              <div style="flex:1; min-width:220px;">
                <b style="font-size:13.5px; color:#0F172A;">${st.name} (${st.sessions} buổi)</b>
                <div style="font-size:12px; color:#475569; margin-top:2px;">${st.focus}</div>
              </div>
              <span style="font-size:11.5px; font-weight:800; color:#64748B; background:#E2E8F0; padding:4px 10px; border-radius:999px; white-space:nowrap;">🔒 Bài học mở khi nhập học</span>
            </div>
          `).join('')}
        </div>

        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(220px, 1fr)); gap:10px; margin-bottom:10px;">
          <div style="background:#FEF2F2; border:1.5px solid #FCA5A5; border-radius:12px; padding:11px 13px;">
            <div style="font-size:11.5px; font-weight:900; color:#991B1B;">GÓI KÈM 1-1 ONLINE (300k / ca 2h)</div>
            <div style="font-size:16px; font-weight:900; color:#8B1518; margin:3px 0;">Dự toán trọn tuyến: ${plan.total1on1Text}</div>
            <div style="font-size:11.5px; color:#7F1D1D; font-weight:700;">Đóng gọn từng chặng 8 buổi: ${plan.chunk8OneOnOne}</div>
          </div>
          <div style="background:#EFF6FF; border:1.5px solid #93C5FD; border-radius:12px; padding:11px 13px;">
            <div style="font-size:11.5px; font-weight:900; color:#1E40AF;">NHÓM SIÊU NHỎ 2–4 BẠN (250k / ca 2h)</div>
            <div style="font-size:16px; font-weight:900; color:#0284C7; margin:3px 0;">Dự toán trọn tuyến: ${plan.totalGroupText}</div>
            <div style="font-size:11.5px; color:#1E3A8A; font-weight:700;">Đóng gọn từng chặng 8 buổi: ${plan.chunk8Group}</div>
          </div>
        </div>

        <div style="font-size:12px; color:#475569; font-weight:700; line-height:1.5;">
          🛡️ <b>Chính sách minh bạch:</b> Hoàn 100% học phí số buổi chưa học nếu 4 buổi đầu thấy không phù hợp. Thầy Đinh Nguyên Phúc sẽ rà lại bản lộ trình này lần cuối cùng Ba/Mẹ trong buổi trao đổi 20 phút để khớp lịch thi ở trường của con.
        </div>
      </div>
    `;
  }

  unlockRoadmapPreview(boostResult = null) {
    const slot = document.getElementById('diagRoadmapPreviewMount');
    if (!slot) return;
    slot.innerHTML = this.buildUnlockedRoadmapHtml(boostResult);
  }

  renderSkillBar(label, currentBand, targetBand, color, extraText = '') {
    const curr = Math.max(0, Math.min(9, parseFloat(currentBand) || 0));
    const tgt = Math.max(1, Math.min(9, parseFloat(targetBand) || 6.5));
    const currPct = Math.round((curr / 9) * 100);
    const tgtPct = Math.round((tgt / 9) * 100);

    return `
      <div class="diag-bar-row">
        <div class="diag-bar-meta">
          <span>${label} ${extraText ? `<span style="font-weight:700; color:var(--diag-muted);">(${extraText})</span>` : ''}</span>
          <span><b style="color:${color};">Band ${curr.toFixed(1)}</b> <span style="color:var(--diag-muted);">/ Mục tiêu ${tgt.toFixed(1)}</span></span>
        </div>
        <div class="diag-bar-track">
          <div class="diag-bar-current" style="width:${currPct}%; background:${color};"></div>
          <div class="diag-bar-target-pin" style="left:${tgtPct}%;" title="Mục tiêu Band ${tgt.toFixed(1)}"></div>
        </div>
      </div>
    `;
  }

  renderInPlaceDualResultBanner(data = {}) {
    this.lastRenderPayload = data;
    let banner = document.getElementById('diagStickyResultBanner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'diagStickyResultBanner';
      const container = document.querySelector('.runner-container') || document.querySelector('.container') || document.body;
      if (container.firstChild) container.insertBefore(banner, container.firstChild);
      else container.appendChild(banner);
    }

    const official = data.officialResult || {};
    const potential = data.potentialResult || {};
    const timeSpentStr = data.timeSpent || "N/A";
    const snapshotLabel = data.snapshotTimeLabel || "45 phút";
    const intake = data.intakeProfile || {};
    const targetBandNum = parseFloat(String(intake.targetBand || '6.5').replace('+', '')) || 6.5;
    const reflex = data.reflexSummary || null;
    const lisReplay = data.listeningReplaySummary || null;
    const bp = data.blueprintProfile || {};
    const vp = bp.vocabProfile || {};
    const rc = this.computeRealityCheck(official.band || potential.band, intake);

    // Kiểm tra trạng thái mở khóa lộ trình (Active/Admin hoặc đã hoàn thành bài thực hành VOL->CAM)
    const testId = window.diagEngine?.testId || 'test_01';
    const isAdmin = diagAccessQuota.isAdminUser();
    const isActiveStudent = (diagAccessQuota.cachedQuota?.accessStatus === 'active');
    let savedBoost = null;
    try {
      const raw = localStorage.getItem(`tram_boost_completed_${testId}`);
      if (raw) savedBoost = JSON.parse(raw);
    } catch (e) {}
    const shouldShowUnlockedRoadmap = isAdmin || isActiveStudent || !!savedBoost;

    const reflexHtml = reflex ? `
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(125px, 1fr)); gap:8px; margin-top:8px;">
        <div style="background:#F0FDF4; border:1.5px solid #86EFAC; border-radius:10px; padding:8px; text-align:center;">
          <div style="font-size:11px; font-weight:800; color:#166534;">🟢 VỮNG CHẮC</div>
          <b style="font-size:18px; color:#15803D;">${reflex.solid || 0} câu</b>
        </div>
        <div style="background:#FFFBEB; border:1.5px solid #FDE68A; border-radius:10px; padding:8px; text-align:center;">
          <div style="font-size:11px; font-weight:800; color:#92400E;">🟡 PHÂN VÂN</div>
          <b style="font-size:18px; color:#D97706;">${reflex.hesitant || 0} câu</b>
        </div>
        <div style="background:#FFF7ED; border:1.5px solid #FDBA74; border-radius:10px; padding:8px; text-align:center;">
          <div style="font-size:11px; font-weight:800; color:#9A3412;">🟠 KHOANH VỘI</div>
          <b style="font-size:18px; color:#EA580C;">${reflex.rushed || 0} câu</b>
        </div>
        <div style="background:#FEF2F2; border:1.5px solid #FCA5A5; border-radius:10px; padding:8px; text-align:center;">
          <div style="font-size:11px; font-weight:800; color:#991B1B;">🔴 HỔNG THẬT</div>
          <b style="font-size:18px; color:#DC2626;">${reflex.realGap || 0} câu</b>
        </div>
      </div>
      ${(() => {
        if (lisReplay && (lisReplay.count > 0 || lisReplay.unlocked)) {
          const items = (lisReplay.logs || []).slice(0, 8).map(l =>
            `<li><b>${l.partTitle || `Part ${l.partNum}`}</b>: tua từ <b>${l.fromLabel || '00:00'}</b> ➔ <b>${l.toLabel || '00:00'}</b> (${l.reason || 'Tua lại'}${l.at ? ` lúc ${l.at}` : ''})</li>`
          ).join('');
          return `
            <div style="margin-top:8px; padding:9px 12px; background:#FFFBEB; border:1.5px solid #F59E0B; border-radius:10px; font-size:12px; color:#92400E;">
              <b>🎧 Listening — Đã mở khóa tua lại (${lisReplay.count || 0} lần):</b>
              ${items ? `<ul style="margin:5px 0 0 18px; padding:0; line-height:1.55;">${items}</ul>` : '<div style="margin-top:3px;">Học viên đã mở khóa tua lại trong quá trình nghe.</div>'}
            </div>
          `;
        }
        return `<div style="margin-top:8px; padding:7px 11px; background:#F0FDF4; border:1.5px solid #86EFAC; border-radius:10px; font-size:12px; font-weight:800; color:#166534;">🎧 Listening: Nghe chuẩn phòng thi 1 lượt (0 lần tua lại).</div>`;
      })()}
    ` : '';

    // Khối Lộ Trình: ủ trong lúc chờ làm 20p Thực hành VOL->CAM đối với khách mới
    const roadmapBoxHtml = shouldShowUnlockedRoadmap
      ? this.buildUnlockedRoadmapHtml(savedBoost)
      : `
        <div style="background:linear-gradient(135deg, #FFFBEB, #FEF3C7); border:2.5px solid #F59E0B; border-radius:16px; padding:16px 18px;">
          <div style="font-size:12px; font-weight:900; color:#92400E; margin-bottom:4px;">⏳ ĐANG HOÀN THIỆN LỘ TRÌNH CÁ NHÂN HÓA & DỰ TOÁN SỐ BUỔI</div>
          <div style="font-size:13.5px; line-height:1.65; color:#78350F; font-weight:700; margin-bottom:12px;">
            Hệ thống đã chấm xong điểm 4 kỹ năng của em. Để tính chính xác số buổi (không tính dư buổi!), hệ thống cần đo thêm <b>tốc độ tiếp thu thực tế</b> của em qua phần <b>Thực hành Đọc hiểu 20 phút</b> ngay bên dưới — hoàn thành xong là <b>mở khóa ngay Khung Lộ trình chi tiết & Dự toán học phí</b>!
          </div>
          <button type="button" onclick="window.diagBoostTutorial && window.diagBoostTutorial.openFromCurrentTest()" class="btn-3d btn-3d-red" style="padding:11px 20px; font-size:13.5px; background:linear-gradient(135deg, #D97706, #EA580C); border-bottom-color:#9A3412;">
            📘 Bắt đầu 20 phút Thực hành & Mở khóa Lộ trình ngay &rarr;
          </button>
        </div>
      `;

    const topRightActionBtn = (isAdmin || isActiveStudent)
      ? `<a href="../curriculum-system/roadmap.html" class="btn-3d btn-3d-blue" style="padding:8px 16px; font-size:12.5px;">🚀 Vào Lộ trình học &rarr;</a>`
      : `<a href="https://zalo.me/0967561243" target="_blank" class="btn-3d btn-3d-blue" style="padding:8px 16px; font-size:12.5px;">💬 Nhắn Zalo thầy Phúc &rarr;</a>`;

    banner.innerHTML = `
      <div class="diag-exec-report">
        <div id="resultVideoGuideMount"></div>

        <!-- TOP HEADER -->
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; border-bottom:2px dashed var(--diag-border); padding-bottom:14px; margin-bottom:16px;">
          <div>
            <span style="font-size:11.5px; font-weight:900; background:#D1FAE5; color:#065F46; padding:3px 10px; border-radius:999px; text-transform:uppercase;">
              📊 BÁO CÁO CHẨN ĐOÁN 4 KỸ NĂNG — TRẠM IELTS
            </span>
            <div style="font-size:13.5px; font-weight:800; color:var(--diag-muted); margin-top:6px;">
              ⏱️ Thời gian làm bài: <b>${timeSpentStr}</b> ${data.isOvertime
                ? `<span style="color:#DC2626; font-weight:900;">(Vượt mốc chuẩn ${snapshotLabel} — đã chấm riêng 2 bản!)</span>`
                : '<span style="color:#059669; font-weight:900;">(Hoàn thành trong giờ chuẩn)</span>'}
            </div>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <a href="index-diag.html" class="btn-3d btn-3d-white" style="padding:8px 14px; font-size:12.5px;">← Cổng Khảo Thí</a>
            <a href="../parent-report.html" class="btn-3d btn-3d-white" style="padding:8px 14px; font-size:12.5px;">📄 Báo cáo Phụ huynh</a>
            ${topRightActionBtn}
          </div>
        </div>

        <!-- BẢN 1 (CHUẨN GIỜ) VS BẢN 2 (TOÀN DIỆN) -->
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(290px, 1fr)); gap:14px; margin-bottom:18px;">
          <div style="background:#F0FDF4; border:2px solid #86EFAC; border-radius:16px; padding:16px;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <b style="color:#166534; font-size:13.5px;">🎯 BẢN 1: CHUẨN GIỜ PHÒNG THI</b>
              <span style="font-size:11px; font-weight:900; background:#DCFCE7; color:#166534; padding:2px 8px; border-radius:6px;">CHỐT TẠI 00:00 (${snapshotLabel})</span>
            </div>
            <div style="display:flex; align-items:baseline; gap:10px; margin:8px 0 4px 0;">
              <span style="font-size:32px; font-weight:900; color:#15803D;">Band ${official.band || "0.0"}</span>
              <span style="font-size:13px; font-weight:800; color:#475569;">(${official.score || "0/100"})</span>
            </div>
            <div style="font-size:12px; color:#166534; font-weight:700;">
              L: <b>${official.lBand || potential.lBand || '0.0'}</b> • R: <b>${official.rBand || potential.rBand || '0.0'}</b> • W: <b>${official.wBand || '0.0'}</b> • S: <b>${official.sBand || '0.0'}</b>
            </div>
          </div>

          <div style="background:#EFF6FF; border:2px solid #BFDBFE; border-radius:16px; padding:16px;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <b style="color:#1E40AF; font-size:13.5px;">🚀 BẢN 2: NĂNG LỰC TOÀN DIỆN</b>
              <span style="font-size:11px; font-weight:900; background:#DBEAFE; color:#1E40AF; padding:2px 8px; border-radius:6px;">KHI BẤM NỘP</span>
            </div>
            <div style="display:flex; align-items:baseline; gap:10px; margin:8px 0 4px 0;">
              <span style="font-size:32px; font-weight:900; color:#2563EB;">Band ${potential.band || "0.0"}</span>
              <span style="font-size:13px; font-weight:800; color:#475569;">(${potential.score || "0/100"})</span>
            </div>
            <div style="font-size:12px; color:#1E40AF; font-weight:700;">
              L: <b>${potential.lBand || '0.0'}</b> • R: <b>${potential.rBand || '0.0'}</b> • W: <b>${potential.wBand || '0.0'}</b> • S: <b>${potential.sBand || '0.0'}</b>
            </div>
          </div>
        </div>

        <!-- BIỂU ĐỒ CURRENT VS TARGET + REALITY CHECK -->
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(300px, 1fr)); gap:16px; margin-bottom:16px;">
          <div style="background:var(--diag-subsurface); border:1.5px solid var(--diag-border); border-radius:16px; padding:14px 16px;">
            <b style="font-size:13.5px; color:var(--diag-text); display:block; margin-bottom:10px;">📈 Bản đồ 4 Kỹ năng (Hiện tại vs Mục tiêu Band ${targetBandNum.toFixed(1)}):</b>
            ${this.renderSkillBar('🎧 Listening', potential.lBand, targetBandNum, '#0284C7', potential.lScore)}
            ${this.renderSkillBar('📖 Reading', potential.rBand, targetBandNum, '#8B1518', potential.rScore)}
            ${this.renderSkillBar('✍️ Writing', potential.wBand, targetBandNum, '#7C3AED')}
            ${this.renderSkillBar('🎤 Speaking', potential.sBand, targetBandNum, '#D97706')}
            <div style="display:flex; gap:10px; flex-wrap:wrap; margin-top:10px; padding-top:8px; border-top:1px dashed var(--diag-border); font-size:12px; font-weight:800;">
              <span>📐 Ngữ pháp: <b style="color:#059669;">${potential.gScore || '0/0'}</b></span>
              <span>🔤 Từ vựng: <b style="color:#0284C7;">${potential.vScore || `${vp.score || 0}/${vp.total || 0}`}</b></span>
            </div>
          </div>

          <div style="display:flex; flex-direction:column; gap:12px;">
            <div style="background:${rc.bg}; border:2px solid ${rc.border}; border-radius:14px; padding:12px 14px; color:${rc.color};">
              <div style="font-size:12px; font-weight:900; margin-bottom:4px;">${rc.badge} — ĐÁNH GIÁ QUỸ THỜI GIAN</div>
              <div style="font-size:12.5px; line-height:1.55; font-weight:700;">${rc.text}</div>
            </div>

            ${reflexHtml ? `
              <div style="background:var(--diag-subsurface); border:1.5px solid var(--diag-border); border-radius:14px; padding:12px 14px;">
                <b style="font-size:12.5px; color:var(--diag-text);">⚡ Tốc độ phản xạ & độ chắc chắn từng câu:</b>
                ${reflexHtml}
              </div>
            ` : ''}
          </div>
        </div>

        <!-- KHỐI LỘ TRÌNH (Ủ TRƯỚC -> MỞ KHÓA SAU KHI XONG THỰC HÀNH 20P) -->
        <div id="diagRoadmapPreviewMount" style="margin-bottom:16px;">
          ${roadmapBoxHtml}
        </div>

        <!-- CỤM HÀNH ĐỘNG SAU NỘP BÀI -->
        <div style="display:flex; flex-wrap:wrap; gap:10px; align-items:center; justify-content:space-between; padding-top:14px; border-top:2px dashed var(--diag-border);">
          <div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center;">
            <label style="display:inline-flex; align-items:center; gap:7px; background:#FEF2F2; color:#991B1B; border:2px solid #FCA5A5; border-radius:12px; padding:8px 14px; font-size:12.5px; font-weight:900; cursor:pointer; user-select:none;">
              <input type="checkbox" id="chkOnlyWrongToggle" onchange="document.body.classList.toggle('diag-only-wrong', this.checked)" style="width:16px; height:16px; accent-color:#DC2626;">
              🔍 Chỉ xem câu SAI
            </label>

            <button type="button" id="btnExportDiagErrors" onclick="window.diagResultBanner.exportWrongToNotebook()" class="btn-3d btn-3d-white" style="padding:8px 14px; font-size:12.5px;">
              📥 Đẩy câu sai vào Sổ tay Lỗi sai
            </button>
          </div>

          <button type="button" id="btnLaunchBoostPack" onclick="window.diagBoostTutorial && window.diagBoostTutorial.openFromCurrentTest()" class="btn-3d btn-3d-red" style="padding:10px 18px; font-size:13px; background:linear-gradient(135deg, #D97706, #EA580C); border-bottom-color:#9A3412;">
            📘 THỰC HÀNH PHƯƠNG PHÁP ĐỌC 20P & MỞ LỘ TRÌNH &rarr;
          </button>
        </div>
      </div>
    `;

    diagVideoGuides.mountStepGuide('resultVideoGuideMount', 'result_overview');
    banner.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  exportWrongToNotebook() {
    const wrongItems = window.diagEngine?.lastWrongSummaryItems || [];
    if (wrongItems.length === 0) {
      showToast("🎉 Em không có câu sai nào để lưu — quá xuất sắc!");
      return;
    }
    let savedCount = 0;
    wrongItems.forEach((item) => {
      try {
        stateManager.saveErrorNote({
          skill: item.skill || 'Reading',
          sourceTitle: item.sourceTitle || 'Kiểm tra đầu vào',
          questionText: item.questionText || '',
          userAnswer: item.userAnswer || '',
          correctAnswer: item.correctAnswer || '',
          explanation: item.explanation || '',
          trapType: item.trapType || 'Lỗi cần ôn tập'
        });
        savedCount++;
      } catch (e) {}
    });
    const btn = document.getElementById('btnExportDiagErrors');
    if (btn) {
      btn.disabled = true;
      btn.innerText = `✓ Đã đẩy ${savedCount} câu sai vào Sổ tay!`;
    }
    showToast(`✅ Đã lưu ${savedCount} câu sai vào Sổ tay Lỗi sai!`);
  }
}

export const diagResultBanner = new DiagResultBanner();
window.diagResultBanner = diagResultBanner;
