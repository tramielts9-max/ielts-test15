/**
 * diagnostic/js-diag/engine-diag/diag-result-banner.js
 * BÁO CÁO CHẨN ĐOÁN ĐIỀU HÀNH 1 TRANG (EXECUTIVE DIAGNOSTIC REPORT)
 * - So sánh Bản 1 (Chuẩn giờ 00:00) vs Bản 2 (Toàn diện) chấm thật độc lập
 * - Biểu đồ Current vs. Target Band cho cả 4 kỹ năng (L, R, W, S) + Ngữ pháp & Từ vựng Core 3000
 * - Reality Check tính khả thi theo Deadline & Giờ học mỗi ngày
 * - Phân tích Phản xạ 4 trạng thái (Vững / Phân vân / Khoanh vội / Hổng thật)
 * - Khối minh bạch "Vì sao hệ thống xếp lộ trình này cho em?"
 * - Bộ nút hành động nhanh: [Chỉ xem câu SAI], Đẩy vào Sổ tay Lỗi sai, Game Boost Band VOL->CAM, Báo cáo Phụ huynh, Lộ trình
 */

import { stateManager } from '../../../js/state.js';
import { showToast } from '../../../js/shared/ui-toast.js';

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
    // Trung bình chuẩn cần ~180-200 giờ học thực chất cho mỗi 1.0 Band IELTS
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
      text: `Khoảng cách +${gap.toFixed(1)} Band cần khoảng ${neededHours}h thực học, trong khi quỹ hiện tại chỉ ~${availHours}h (${dailyH}h/ngày × ${monthsAvail} tháng). Khuyến nghị nâng lên ≥2h/ngày hoặc học tăng cường 1-1 các kỹ năng kéo điểm.`
    };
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
    const bp = data.blueprintProfile || {};
    const vp = bp.vocabProfile || {};
    const rc = this.computeRealityCheck(official.band || potential.band, intake);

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
      ${reflex.listeningSeeks > 0 ? `<div style="font-size:11.5px; color:var(--diag-muted); margin-top:6px; font-weight:700;">🎧 Listening: Tua lại ${reflex.listeningSeeks} lần trong lúc làm bài.</div>` : ''}
    ` : '';

    // Khối "Vì sao hệ thống xếp lộ trình này cho em?"
    const wrongG = (bp.wrongGrammarTags || []).slice(0, 5);
    const weakR = (bp.failedReadingSkills || []).slice(0, 5);
    const core3000Msg = bp.includeCore3000
      ? '🔴 <b>BẬT Bộ 3000 Từ Cơ Bản</b> (Vốn từ nền dưới ngưỡng an toàn 75%)'
      : '🟢 <b>MIỄN Bộ 3000 Từ Cơ Bản</b> (Đã vững nền từ vựng cơ bản ➔ vào thẳng IELTS 300/540)';

    banner.innerHTML = `
      <div class="diag-exec-report">
        <!-- TOP HEADER -->
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; border-bottom:2px dashed var(--diag-border); padding-bottom:14px; margin-bottom:16px;">
          <div>
            <span style="font-size:11.5px; font-weight:900; background:#D1FAE5; color:#065F46; padding:3px 10px; border-radius:999px; text-transform:uppercase;">
              📊 BÁO CÁO CHẨN ĐOÁN 4 KỸ NĂNG TOÀN DIỆN
            </span>
            <div style="font-size:13.5px; font-weight:800; color:var(--diag-muted); margin-top:6px;">
              ⏱️ Thời gian làm bài: <b>${timeSpentStr}</b> ${data.isOvertime
                ? `<span style="color:#DC2626; font-weight:900;">(Vượt mốc chuẩn ${snapshotLabel} — đã chấm riêng 2 bản!)</span>`
                : '<span style="color:#059669; font-weight:900;">(Hoàn thành trong giờ chuẩn)</span>'}
            </div>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <a href="index-diag.html" class="btn-3d btn-3d-white" style="padding:8px 14px; font-size:12.5px;">← Danh mục</a>
            <a href="../parent-report.html" class="btn-3d btn-3d-white" style="padding:8px 14px; font-size:12.5px;">📄 Báo cáo Phụ huynh</a>
            <a href="../curriculum-system/roadmap.html" class="btn-3d btn-3d-blue" style="padding:8px 16px; font-size:12.5px;">🚀 Vào Lộ trình học &rarr;</a>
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
            ${this.renderSkillBar('✍️ Writing (AI)', potential.wBand, targetBandNum, '#7C3AED')}
            ${this.renderSkillBar('🎤 Speaking (AI)', potential.sBand, targetBandNum, '#D97706')}
            <div style="display:flex; gap:10px; flex-wrap:wrap; margin-top:10px; padding-top:8px; border-top:1px dashed var(--diag-border); font-size:12px; font-weight:800;">
              <span>📐 Ngữ pháp: <b style="color:#059669;">${potential.gScore || '0/0'}</b></span>
              <span>🔤 Từ vựng: <b style="color:#0284C7;">${potential.vScore || `${vp.score || 0}/${vp.total || 0}`}</b></span>
            </div>
          </div>

          <div style="display:flex; flex-direction:column; gap:12px;">
            <!-- REALITY CHECK -->
            <div style="background:${rc.bg}; border:2px solid ${rc.border}; border-radius:14px; padding:12px 14px; color:${rc.color};">
              <div style="font-size:12px; font-weight:900; margin-bottom:4px;">${rc.badge} — REALITY CHECK DEADLINE</div>
              <div style="font-size:12.5px; line-height:1.55; font-weight:700;">${rc.text}</div>
            </div>

            <!-- VÌ SAO XẾP LỘ TRÌNH NÀY -->
            <div style="background:var(--diag-subsurface); border:1.5px solid var(--diag-border); border-radius:14px; padding:12px 14px; font-size:12.5px; line-height:1.6;">
              <b style="color:var(--diag-red); display:block; margin-bottom:4px;">🧭 Vì sao hệ thống xếp lộ trình này cho em?</b>
              <div>• ${core3000Msg}</div>
              ${wrongG.length > 0 ? `<div>• <b>Vá gấp Ngữ pháp sai:</b> ${wrongG.join(', ')}</div>` : '<div>• 🟢 Ngữ pháp nền tảng khá vững — giảm tải bài sơ cấp.</div>'}
              ${weakR.length > 0 ? `<div>• <b>Đặc trị dạng Reading yếu:</b> ${weakR.join(', ')}</div>` : ''}
              <div>• <b>Định vị:</b> ${potential.reason || ''}</div>
            </div>
          </div>
        </div>

        ${reflexHtml ? `
          <div style="margin-bottom:16px;">
            <b style="font-size:13px; color:var(--diag-text);">⚡ Phân tích tốc độ phản xạ & độ chắc chắn từng câu:</b>
            ${reflexHtml}
          </div>
        ` : ''}

        <!-- CỤM HÀNH ĐỘNG SAU NỘP BÀI (GAME TUTORIAL + CHỈ XEM CÂU SAI + SỔ TAY LỖI SAI) -->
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
            🎮 HỌC THỬ 20P BOOST BAND (PHÁ ĐỀ VOL ➔ THỬ THÁCH CAM) &rarr;
          </button>
        </div>
      </div>
    `;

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
          sourceTitle: item.sourceTitle || 'Diagnostic Placement Test',
          questionText: item.questionText || '',
          userAnswer: item.userAnswer || '',
          correctAnswer: item.correctAnswer || '',
          explanation: item.explanation || '',
          trapType: item.trapType || 'Diagnostic Error'
        });
        savedCount++;
      } catch (e) {}
    });
    const btn = document.getElementById('btnExportDiagErrors');
    if (btn) {
      btn.disabled = true;
      btn.innerText = `✓ Đã đẩy ${savedCount} câu sai vào Sổ tay!`;
    }
    showToast(`✅ Đã lưu ${savedCount} câu sai vào Sổ tay Lỗi sai (error-notebook.html)!`);
  }
}

export const diagResultBanner = new DiagResultBanner();
window.diagResultBanner = diagResultBanner;
