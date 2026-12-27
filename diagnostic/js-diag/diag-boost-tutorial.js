/**
 * diagnostic/js-diag/diag-boost-tutorial.js
 * GÓI HỌC THỬ 20–30 PHÚT BOOST BAND — WIN NGAY (INSTANT BOOST PACK)
 * 3 chặng liền mạch:
 * - Chặng 1: Nạp nhanh 8 từ khóa/paraphrase chìa khóa + khung gắn Video hướng dẫn của thầy
 * - Chặng 2: Game Tutorial Phá Đề từng câu (Chia đôi màn hình, 4 bước Spotlight tự cuộn soi bằng chứng -> Bấm chốt nhận Combo 🔥) + nút Lưu để nghỉ làm sau
 * - Chặng 3: Thử thách CAM Song Sinh (cùng Mạch Logic) -> Màn hình Before vs. After Win (nhảy điểm thật!)
 */

import { showToast } from '../../js/shared/ui-toast.js';
import { diagReadingEngine } from './diag-reading.js';
import { diagBandCalibrator } from './engine-diag/diag-band-calibrator.js';

export class DiagBoostTutorial {
  constructor() {
    this.packs = null;
    this.activePack = null;
    this.itemsQueue = [];
    this.currentIdx = 0;
    this.currentStep = 1; // 1..4
    this.combo = 0;
    this.volScore = 0;
    this.volTotal = 13;
    this.camData = null;
    this.camUserAnswers = {};
  }

  async loadPacks() {
    if (this.packs) return this.packs;
    const res = await fetch(`data-diag/boost-packs.json?t=${Date.now()}`);
    if (!res.ok) throw new Error('Không thể tải dữ liệu Boost Pack');
    this.packs = await res.json();
    return this.packs;
  }

  async openFromCurrentTest(overrideKey = null) {
    try {
      await this.loadPacks();
    } catch (e) {
      showToast('⚠️ Chưa tải được gói Học thử Boost Band: ' + e.message);
      return;
    }

    const testId = window.diagEngine?.testId || 'test_01';
    const key = overrideKey
      || diagReadingEngine.curatedBoostKey
      || (testId === 'test_01' ? 'p1_potter' : (testId === 'test_02' ? 'p2_music' : 'p3_family'));

    this.activePack = this.packs[key] || this.packs.p1_potter;
    this.combo = 0;
    this.currentIdx = 0;
    this.currentStep = 1;

    // Ưu tiên đưa những câu học sinh vừa làm sai lên trước (nếu mở sau khi làm bài VOL)
    const evalR = diagReadingEngine.evaluate ? diagReadingEngine.evaluate() : null;
    if (evalR && evalR.total > 0) {
      this.volScore = evalR.score;
      this.volTotal = evalR.total;
      const wrongNums = new Set((evalR.wrongList || []).map(w => Number(w.questionNum)));
      const wrongMatches = this.activePack.tutorialItems.filter(it => wrongNums.has(Number(it.num)));
      this.itemsQueue = wrongMatches.length > 0
        ? wrongMatches.slice(0, 6)
        : this.activePack.tutorialItems.slice(0, 5);
    } else {
      this.volScore = 5;
      this.volTotal = this.activePack.tutorialItems.length || 13;
      this.itemsQueue = this.activePack.tutorialItems.slice(0, 5);
    }

    this.openModalShell();
    this.renderStage1VocabAndVideo();
  }

  openModalShell() {
    let modal = document.getElementById('diagBoostPackModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'diagBoostPackModal';
      modal.className = 'boost-modal-overlay';
      document.body.appendChild(modal);
    }
    modal.style.display = 'flex';
    modal.innerHTML = `
      <div class="boost-modal-shell">
        <div style="padding:14px 20px; background:linear-gradient(135deg, #8B1518, #B91C1C); color:#FFF; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <div>
            <div style="font-size:11px; font-weight:900; letter-spacing:0.6px; opacity:0.9;">🎮 GÓI HỌC THỬ 20 PHÚT BOOST BAND — PHƯƠNG PHÁP ROBOT READING</div>
            <h3 style="margin:2px 0 0 0; font-size:17px; font-weight:900;" id="boostModalTitle">${this.activePack.volTitle}</h3>
          </div>
          <div style="display:flex; align-items:center; gap:10px;">
            <span id="boostComboBadge" style="background:#FEF08A; color:#854D0E; padding:4px 12px; border-radius:999px; font-size:12.5px; font-weight:900;">🔥 Combo: 0</span>
            <button type="button" onclick="window.diagBoostTutorial.saveForLater()" class="btn-3d btn-3d-white" style="padding:6px 12px; font-size:12px;">💾 Nghỉ giải lao, làm sau</button>
            <button type="button" onclick="window.diagBoostTutorial.closeModal()" style="background:rgba(255,255,255,0.2); color:#FFF; border:none; width:32px; height:32px; border-radius:50%; font-weight:900; cursor:pointer;">✕</button>
          </div>
        </div>
        <div id="boostStageContainer" style="flex:1; min-height:0; display:flex; flex-direction:column; overflow:hidden;"></div>
      </div>
    `;
  }

  closeModal() {
    const modal = document.getElementById('diagBoostPackModal');
    if (modal) modal.style.display = 'none';
  }

  saveForLater() {
    try {
      localStorage.setItem('ielts_saved_boost_pack', JSON.stringify({
        packKey: this.activePack?.key,
        volScore: this.volScore,
        volTotal: this.volTotal,
        savedAt: new Date().toISOString()
      }));
    } catch (e) {}
    showToast('💾 Đã lưu tiến độ Gói Học Thử! Lần sau em có thể mở lại bất cứ lúc nào.');
    this.closeModal();
  }

  // =========================================================================
  // CHẶNG 1: NẠP NHANH 8 TỪ KHÓA CHÌA KHÓA + KHUNG VIDEO HƯỚNG DẪN
  // =========================================================================
  renderStage1VocabAndVideo() {
    const mount = document.getElementById('boostStageContainer');
    if (!mount || !this.activePack) return;

    const p = this.activePack;
    const videoBlock = p.videoUrl
      ? `<iframe src="${p.videoUrl}" style="width:100%; height:260px; border:none; border-radius:14px;" allowfullscreen></iframe>`
      : `
        <div style="background:#1E293B; color:#E2E8F0; border-radius:14px; padding:24px; text-align:center; border:2px dashed #475569;">
          <div style="font-size:32px; margin-bottom:6px;">🎬</div>
          <b style="font-size:14.5px; color:#F8FAFC; display:block;">Khung Nghe Giảng Giải Đề (Dành cho Video hướng dẫn của Thầy)</b>
          <div style="font-size:12.5px; color:#94A3B8; margin-top:4px;">
            Chỉ cần dán link YouTube embed vào trường <code>videoUrl</code> trong <code>boost-packs.json</code> là bài giảng sẽ hiện trực tiếp tại đây!
          </div>
        </div>
      `;

    mount.innerHTML = `
      <div style="padding:20px 24px; overflow-y:auto; flex:1;">
        <div style="background:#EFF6FF; border:2px solid #93C5FD; border-radius:16px; padding:14px 18px; margin-bottom:16px;">
          <b style="color:#1E40AF; font-size:14px;">🧭 Lộ trình 3 bước Boost Band trong 20 phút:</b>
          <div style="font-size:13px; color:#1E3A8A; margin-top:4px; line-height:1.6;">
            <b>Bước 1 (5p):</b> Nạp 8 từ khóa & bẫy Paraphrase chí mạng ➔ <b>Bước 2 (8p):</b> Chơi <b>Game Tutorial Phá Đề</b> trực tiếp trên các câu em vừa vấp ở bài VOL ➔ <b>Bước 3 (10p):</b> Thử sức bài <b>CAM Song Sinh</b> (${p.camTitle}) cùng 100% Mạch Logic để thấy điểm bật vọt ngay!
          </div>
        </div>

        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(320px, 1fr)); gap:18px; margin-bottom:20px;">
          <div>
            <b style="font-size:14.5px; color:var(--diag-text); display:block; margin-bottom:10px;">🔑 8 Từ Khóa & Bẫy Paraphrase Chìa Khóa:</b>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
              ${(p.keyVocab || []).map(v => `
                <div style="background:var(--diag-subsurface); border:1.5px solid var(--diag-border); border-radius:12px; padding:10px 12px;">
                  <b style="color:#0284C7; font-size:13.5px; display:block;">${v.word}</b>
                  <span style="font-size:12px; color:var(--diag-muted); font-weight:700;">${v.meaning}</span>
                </div>
              `).join('')}
            </div>
          </div>

          <div>
            <b style="font-size:14.5px; color:var(--diag-text); display:block; margin-bottom:10px;">🎧 Nghe Giảng Chiến Thuật Phá Đề:</b>
            ${videoBlock}
            <div style="margin-top:10px; font-size:12.5px; color:var(--diag-muted); font-weight:700; line-height:1.5;">
              💡 ${p.matchSummary}
            </div>
          </div>
        </div>

        <div style="display:flex; justify-content:flex-end; gap:10px; padding-top:14px; border-top:2px dashed var(--diag-border);">
          <button type="button" onclick="window.diagBoostTutorial.startTwinCamChallenge()" class="btn-3d btn-3d-white" style="padding:10px 16px; font-size:13px;">
            Bỏ qua Tutorial ➔ Làm thẳng CAM Song Sinh
          </button>
          <button type="button" onclick="window.diagBoostTutorial.renderStage2GameTutorial()" class="btn-3d btn-3d-red" style="padding:12px 24px; font-size:14px;">
            🎮 Bắt đầu Game Tutorial Phá Đề (${this.itemsQueue.length} câu) &rarr;
          </button>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // CHẶNG 2: GAME TUTORIAL PHÁ ĐỀ CHIA ĐÔI MÀN HÌNH (4 BƯỚC SPOTLIGHT)
  // =========================================================================
  renderStage2GameTutorial() {
    const mount = document.getElementById('boostStageContainer');
    if (!mount || !this.activePack) return;

    const item = this.itemsQueue[this.currentIdx];
    if (!item) {
      this.startTwinCamChallenge();
      return;
    }

    const step = this.currentStep;
    const paras = this.activePack.volParagraphs || [];

    // Render cột trái bài đọc với hiệu ứng Spotlight (bước >= 2 làm mờ các đoạn khác và sáng câu bằng chứng!)
    const passageHtml = paras.map((pText, idx) => {
      let cls = 'boost-para';
      let content = pText;
      if (step >= 2) {
        if (idx === item.step2ParaIndex) {
          cls += ' is-spotlight';
          if (item.step2EvidenceQuote && pText.toLowerCase().includes(item.step2EvidenceQuote.toLowerCase())) {
            const escaped = item.step2EvidenceQuote.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            content = pText.replace(new RegExp(`(${escaped})`, 'i'), '<mark class="boost-evidence-glow">$1</mark>');
          }
        } else {
          cls += ' is-dimmed';
        }
      }
      return `<div class="${cls}" id="boostPara_${idx}">${content}</div>`;
    }).join('');

    // Render 4 bước tương tác ở cột phải
    let stepActionHtml = '';
    if (step === 1) {
      stepActionHtml = `
        <div style="background:#EFF6FF; border:2px solid #93C5FD; border-radius:14px; padding:14px; margin-bottom:14px;">
          <div style="font-size:12px; font-weight:900; color:#1E40AF; margin-bottom:6px;">📍 BƯỚC 1/4: BẮT MỎ NEO & NHẬN DIỆN TỪ BẪY</div>
          <div style="font-size:13.5px; line-height:1.65;">
            • <b>Mỏ neo để dò nhanh (Anchor):</b> <span class="boost-anchor-pill">${item.step1Anchor}</span><br>
            • <b>Từ bẫy cần cảnh giác (Trap):</b> <span class="boost-trap-pill">${item.step1Trap}</span>
          </div>
        </div>
        <button type="button" onclick="window.diagBoostTutorial.nextTutorialStep()" class="btn-3d btn-3d-blue" style="width:100%;">
          🔦 Bật Đèn Pin Spotlight dò đúng câu trong bài &rarr;
        </button>
      `;
    } else if (step === 2) {
      stepActionHtml = `
        <div style="background:#FFFBEB; border:2px solid #FCD34D; border-radius:14px; padding:14px; margin-bottom:14px;">
          <div style="font-size:12px; font-weight:900; color:#92400E; margin-bottom:6px;">🔦 BƯỚC 2/4: SOI ĐÚNG CÂU BẰNG CHỨNG</div>
          <div style="font-size:13.5px; line-height:1.65; color:#78350F;">
            Nhìn sang bên trái — các đoạn nhiễu đã được làm mờ! Hệ thống vừa soi sáng đúng đoạn chứa mỏ neo:
            ${item.step2EvidenceQuote ? `<div style="margin-top:6px; background:#FEF08A; color:#713F12; padding:8px 10px; border-radius:8px; font-weight:800;">"${item.step2EvidenceQuote}"</div>` : ''}
          </div>
        </div>
        <button type="button" onclick="window.diagBoostTutorial.nextTutorialStep()" class="btn-3d btn-3d-blue" style="width:100%;">
          ⚖️ Đặt lên Cán Cân Logic (So nghĩa câu hỏi vs Bài đọc) &rarr;
        </button>
      `;
    } else if (step === 3) {
      stepActionHtml = `
        <div style="background:#F0FDF4; border:2px solid #86EFAC; border-radius:14px; padding:14px; margin-bottom:14px;">
          <div style="font-size:12px; font-weight:900; color:#166534; margin-bottom:6px;">⚖️ BƯỚC 3/4: CÁN CÂN LOGIC (GIẢI THÍCH ĐỜI THƯỜNG)</div>
          <div style="font-size:14px; line-height:1.65; color:#14532D; font-weight:700;">
            ${item.step3Logic || 'Đối chiếu trực tiếp cụm từ đồng nghĩa trong đoạn vừa soi sáng với vế câu hỏi.'}
          </div>
        </div>
        <button type="button" onclick="window.diagBoostTutorial.nextTutorialStep()" class="btn-3d btn-3d-red" style="width:100%;">
          🎯 Bước 4: Tự tay bấm chốt đáp án nhận Combo 🔥 &rarr;
        </button>
      `;
    } else {
      // Step 4: Student clicks/types to lock the answer & earn Combo
      const hasChoices = Array.isArray(item.choices) && item.choices.length > 0;
      stepActionHtml = `
        <div style="background:#FAF5FF; border:2px solid #D8B4FE; border-radius:14px; padding:14px; margin-bottom:12px;">
          <div style="font-size:12px; font-weight:900; color:#6D28D9; margin-bottom:8px;">🎯 BƯỚC 4/4: TỰ TAY CHỐT ĐÁP ÁN ĐỂ GHI NHỚ PHẢN XẠ</div>
          ${hasChoices ? `
            <div style="display:flex; flex-wrap:wrap; gap:8px;">
              ${item.choices.map(ch => {
                const val = ch.length > 12 ? ch.charAt(0) : ch;
                return `<button type="button" onclick="window.diagBoostTutorial.checkStep4Choice('${val.replace(/'/g, "\\'")}')" class="btn-3d btn-3d-white" style="padding:9px 14px; font-size:13px;">${ch}</button>`;
              }).join('')}
            </div>
          ` : `
            <div style="display:flex; gap:8px;">
              <input type="text" id="boostStep4Input" class="diag-input" style="margin-top:0; flex:1;" placeholder="Gõ đáp án chuẩn (1-2 từ)...">
              <button type="button" onclick="window.diagBoostTutorial.checkStep4Choice(document.getElementById('boostStep4Input').value)" class="btn-3d btn-3d-blue" style="padding:8px 16px; font-size:13px;">Chốt ✓</button>
            </div>
          `}
          <div id="boostStep4Feedback" style="margin-top:10px; font-size:13px; font-weight:800;"></div>
        </div>
      `;
    }

    mount.innerHTML = `
      <div class="boost-split-body">
        <div class="boost-passage-pane" id="boostPassagePane">
          <div style="font-size:12px; font-weight:900; color:var(--diag-red); margin-bottom:10px; text-transform:uppercase;">
            📖 BÀI ĐỌC VOL: ${this.activePack.volTitle}
          </div>
          ${passageHtml}
        </div>

        <div class="boost-coach-pane">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
            <span style="font-size:12px; font-weight:900; background:#FEE2E2; color:#991B1B; padding:3px 10px; border-radius:999px;">
              Câu phá đề ${this.currentIdx + 1} / ${this.itemsQueue.length} (Câu số ${item.num})
            </span>
            <span style="font-size:12px; font-weight:800; color:var(--diag-muted);">Bước ${step}/4</span>
          </div>

          <div style="background:var(--diag-subsurface); border:2px solid var(--diag-border); border-radius:14px; padding:14px; margin-bottom:14px; font-size:14.5px; font-weight:800; line-height:1.55;">
            ${item.questionText}
          </div>

          ${stepActionHtml}

          <div style="margin-top:16px; padding-top:12px; border-top:1.5px dashed var(--diag-border); display:flex; justify-content:space-between; align-items:center;">
            <button type="button" onclick="window.diagBoostTutorial.renderStage1VocabAndVideo()" class="btn-3d btn-3d-white" style="padding:7px 12px; font-size:12px;">← Xem lại Từ vựng</button>
            <button type="button" onclick="window.diagBoostTutorial.startTwinCamChallenge()" class="btn-3d btn-3d-white" style="padding:7px 12px; font-size:12px;">Sang Thử thách CAM &rarr;</button>
          </div>
        </div>
      </div>
    `;

    // Tự động cuộn mượt tới đoạn được Spotlight ở Bước >= 2
    if (step >= 2) {
      setTimeout(() => {
        const targetEl = document.getElementById(`boostPara_${item.step2ParaIndex}`);
        if (targetEl) targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 80);
    }
  }

  nextTutorialStep() {
    this.currentStep = Math.min(4, this.currentStep + 1);
    this.renderStage2GameTutorial();
  }

  checkStep4Choice(val) {
    const item = this.itemsQueue[this.currentIdx];
    if (!item) return;
    const cleanUser = String(val || '').trim().toLowerCase();
    const cleanExp = String(item.step4Answer || '').trim().toLowerCase();
    const fb = document.getElementById('boostStep4Feedback');

    if (cleanUser === cleanExp || (cleanUser && cleanExp.startsWith(cleanUser) && cleanUser.length >= 2)) {
      this.combo++;
      const badge = document.getElementById('boostComboBadge');
      if (badge) badge.innerText = `🔥 Combo: ${this.combo}`;
      if (fb) {
        fb.style.color = '#166534';
        fb.innerHTML = `✅ CHÍNH XÁC (+1 Combo 🔥)! Em đã nắm trọn Mạch Logic câu này.
          <div style="margin-top:10px;">
            <button type="button" onclick="window.diagBoostTutorial.goNextTutorialQuestion()" class="btn-3d btn-3d-blue" style="width:100%;">
              ${this.currentIdx + 1 < this.itemsQueue.length ? 'Phá tiếp câu kế tiếp &rarr;' : '🏆 Hoàn tất Tutorial! Sang Thử Thách CAM Song Sinh &rarr;'}
            </button>
          </div>`;
      }
    } else {
      if (fb) {
        fb.style.color = '#DC2626';
        fb.innerHTML = `❌ Chưa khớp — nhìn lại đoạn sáng màu vàng bên trái nhé! (Gợi ý: đáp án chuẩn là <b>${item.step4Answer}</b>)`;
      }
    }
  }

  goNextTutorialQuestion() {
    this.currentIdx++;
    this.currentStep = 1;
    if (this.currentIdx >= this.itemsQueue.length) {
      this.startTwinCamChallenge();
    } else {
      this.renderStage2GameTutorial();
    }
  }

  // =========================================================================
  // CHẶNG 3: THỬ THÁCH CAM SONG SINH -> MÀN HÌNH BEFORE / AFTER WIN!
  // =========================================================================
  async startTwinCamChallenge() {
    const mount = document.getElementById('boostStageContainer');
    if (!mount || !this.activePack) return;

    mount.innerHTML = `<div style="padding:40px; text-align:center; font-weight:800;">⏳ Đang nạp bài đọc CAM Song Sinh (${this.activePack.camTitle})...</div>`;
    try {
      const res = await fetch(`${this.activePack.camFile}?t=${Date.now()}`);
      this.camData = await res.json();
      this.camUserAnswers = {};
    } catch (e) {
      mount.innerHTML = `<div style="padding:30px; color:#DC2626; font-weight:800;">⚠️ Không tải được bài CAM Song Sinh: ${e.message}</div>`;
      return;
    }

    const titleEl = document.getElementById('boostModalTitle');
    if (titleEl) titleEl.innerText = `⚡ THỬ THÁCH CAM SONG SINH: ${this.camData.title}`;

    const answersMap = this.camData.answers || {};
    const qMap = this.camData.questions || {};
    const qIds = Object.keys(answersMap);

    let qHtml = '';
    (this.camData.groups || []).forEach(g => {
      const gType = (g.type || '').toLowerCase();
      qHtml += `<div style="font-size:13.5px; font-weight:900; color:var(--diag-red); margin:12px 0 6px 0;">${g.title || ''}</div>`;
      (g.questionIds || []).forEach(qid => {
        const q = qMap[qid] || {};
        const num = q.num || qid.replace('q', '');
        let inputHtml = '';
        if (gType.includes('tfng')) {
          inputHtml = ['TRUE', 'FALSE', 'NOT GIVEN'].map(opt => `
            <label style="display:inline-flex; align-items:center; gap:5px; margin-right:10px; font-size:12.5px; font-weight:800; cursor:pointer;">
              <input type="radio" name="cam_${qid}" value="${opt}" onchange="window.diagBoostTutorial.recordCamAnswer('${qid}', '${opt}')"> ${opt}
            </label>
          `).join('');
        } else if (gType.includes('ynng')) {
          inputHtml = ['YES', 'NO', 'NOT GIVEN'].map(opt => `
            <label style="display:inline-flex; align-items:center; gap:5px; margin-right:10px; font-size:12.5px; font-weight:800; cursor:pointer;">
              <input type="radio" name="cam_${qid}" value="${opt}" onchange="window.diagBoostTutorial.recordCamAnswer('${qid}', '${opt}')"> ${opt}
            </label>
          `).join('');
        } else if (Array.isArray(q.options) && q.options.length > 0) {
          inputHtml = q.options.map(opt => {
            const letter = opt.charAt(0);
            return `<label style="display:block; font-size:12.5px; font-weight:700; margin-bottom:4px; cursor:pointer;">
              <input type="radio" name="cam_${qid}" value="${letter}" onchange="window.diagBoostTutorial.recordCamAnswer('${qid}', '${letter}')"> ${opt}
            </label>`;
          }).join('');
        } else {
          inputHtml = `<input type="text" class="diag-input" style="margin-top:4px; padding:7px 10px; font-size:13px;" placeholder="Điền đáp án..." oninput="window.diagBoostTutorial.recordCamAnswer('${qid}', this.value)">`;
        }

        qHtml += `
          <div style="background:var(--diag-subsurface); border:1.5px solid var(--diag-border); border-radius:12px; padding:10px 12px; margin-bottom:8px;">
            <div style="font-size:13px; font-weight:800; margin-bottom:6px;">Câu ${num}. ${q.text || ''}</div>
            <div>${inputHtml}</div>
          </div>
        `;
      });
    });

    mount.innerHTML = `
      <div class="boost-split-body">
        <div class="boost-passage-pane">
          <div style="font-size:12px; font-weight:900; color:#0284C7; margin-bottom:10px;">📖 BÀI ĐỌC CAMBRIDGE SONG SINH (ÁP DỤNG ĐÚNG 4 BƯỚC VỪA HỌC)</div>
          <div style="line-height:1.8; font-size:14.5px;">${this.camData.passageHtml || ''}</div>
        </div>
        <div class="boost-coach-pane">
          <div style="background:#DCFCE7; border:1.5px solid #86EFAC; border-radius:12px; padding:10px 12px; margin-bottom:12px; font-size:12.5px; font-weight:800; color:#166534;">
            ⚡ Áp dụng ngay 4 bước (Mỏ neo ➔ Soi câu ➔ Cán cân Logic ➔ Chốt) cho ${qIds.length} câu bên dưới để xem điểm bật lên cỡ nào nhé!
          </div>
          ${qHtml}
          <button type="button" onclick="window.diagBoostTutorial.submitTwinCamChallenge()" class="btn-3d btn-3d-red" style="width:100%; margin-top:12px; padding:13px;">
            🏁 CHẤM ĐIỂM & XEM BẢNG NHẢY BAND BEFORE / AFTER!
          </button>
        </div>
      </div>
    `;
  }

  recordCamAnswer(qid, val) {
    this.camUserAnswers[qid] = String(val || '').trim();
  }

  submitTwinCamChallenge() {
    if (!this.camData) return;
    const ansMap = this.camData.answers || {};
    const qIds = Object.keys(ansMap);
    let camScore = 0;

    qIds.forEach(qid => {
      const u = (this.camUserAnswers[qid] || '').toLowerCase().trim();
      const exp = ansMap[qid];
      const ok = Array.isArray(exp)
        ? exp.some(e => String(e).toLowerCase().trim() === u)
        : (u && u === String(exp).toLowerCase().trim());
      if (ok) camScore++;
    });

    const camTotal = qIds.length || 13;
    const beforeBand = diagBandCalibrator.convertObjectiveToBand(this.volScore, this.volTotal, 'fulltest');
    const afterBand = diagBandCalibrator.convertObjectiveToBand(camScore, camTotal, 'fulltest');
    const delta = (afterBand - beforeBand).toFixed(1);

    const mount = document.getElementById('boostStageContainer');
    mount.innerHTML = `
      <div style="padding:32px 24px; overflow-y:auto; text-align:center; flex:1;">
        <div style="font-size:48px; margin-bottom:8px;">🏆</div>
        <h2 style="margin:0 0 8px 0; font-size:24px; font-weight:900; color:#16A34A;">
          KẾT QUẢ THỬ THÁCH BOOST BAND — PHƯƠNG PHÁP TRẠM IELTS!
        </h2>
        <p style="margin:0 0 22px 0; font-size:14.5px; color:var(--diag-muted); font-weight:700;">
          Chỉ sau 20 phút nắm chuẩn Mạch Logic 4 bước Robot Reading và áp dụng sang 1 đề Cambridge hoàn toàn mới:
        </p>

        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(240px, 1fr)); gap:16px; max-width:740px; margin:0 auto 24px auto;">
          <div style="background:#FEF2F2; border:2.5px solid #FCA5A5; border-radius:18px; padding:20px;">
            <div style="font-size:12px; font-weight:900; color:#991B1B;">TRƯỚC HỌC THỬ (BÀI VOL GỐC)</div>
            <div style="font-size:34px; font-weight:900; color:#DC2626; margin:6px 0;">${this.volScore}/${this.volTotal} câu</div>
            <div style="font-size:14px; font-weight:800; color:#7F1D1D;">Quy đổi ~ Band ${beforeBand.toFixed(1)}</div>
          </div>

          <div style="background:#F0FDF4; border:3px solid #22C55E; border-radius:18px; padding:20px; box-shadow:0 8px 24px rgba(34,197,94,0.2);">
            <div style="font-size:12px; font-weight:900; color:#166534;">SAU 20 PHÚT (BÀI CAM SONG SINH MỚI)</div>
            <div style="font-size:34px; font-weight:900; color:#16A34A; margin:6px 0;">${camScore}/${camTotal} câu</div>
            <div style="font-size:14px; font-weight:900; color:#15803D;">
              Quy đổi ~ Band ${afterBand.toFixed(1)} ${parseFloat(delta) > 0 ? `<span style="background:#DCFCE7; padding:2px 8px; border-radius:999px;">(+${delta} Band!)</span>` : ''}
            </div>
          </div>
        </div>

        <div style="max-width:680px; margin:0 auto 24px auto; background:var(--diag-subsurface); border:2px solid var(--diag-border); border-radius:16px; padding:16px; font-size:13.5px; line-height:1.65;">
          <b>🎯 Điểm hay nhất:</b> Đây là <b>1 đề Cambridge mới 100%</b> (em chưa từng nhìn đáp án trước đó!), chứng minh năng lực đọc hiểu theo Mạch Logic hoàn toàn có thể nhân bản sang mọi đề thi thật khi em theo đúng lộ trình cá nhân hóa!
        </div>

        <div style="display:flex; justify-content:center; gap:12px; flex-wrap:wrap;">
          <button type="button" onclick="window.diagBoostTutorial.closeModal()" class="btn-3d btn-3d-white">Quay lại Báo cáo Chẩn đoán</button>
          <a href="../curriculum-system/roadmap.html" class="btn-3d btn-3d-red" style="padding:13px 26px; font-size:14.5px;">🚀 Vào ngay Lộ trình Cá nhân hóa của em &rarr;</a>
        </div>
      </div>
    `;
  }
}

export const diagBoostTutorial = new DiagBoostTutorial();
window.diagBoostTutorial = diagBoostTutorial;
