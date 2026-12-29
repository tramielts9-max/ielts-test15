/**
 * diagnostic/js-diag/diag-boost-tutorial.js
 * PHÒNG THỰC HÀNH NÂNG ĐIỂM ĐỌC HIỂU 20 PHÚT (VOL ➔ TỪ VỰNG ➔ CAM SONG SINH)
 * 4 chặng tự động liên hoàn:
 * - Chặng 1: Tự động lọc đúng 1 DẠNG BÀI học sinh sai nhiều nhất ở bài VOL + Video phương pháp mở đầu dạng đó
 * - Chặng 2: Sửa từng câu thuộc dạng đó (Chia đôi màn hình 4 bước mộc mạc + Video tách riêng từng câu)
 * - Chặng 3: Nạp 10–12 từ vựng chìa khóa của bài CAM Song Sinh + Kiểm tra nhanh 4 câu (bắt buộc qua mới làm bài CAM)
 * - Chặng 4: Làm bài CAM Song Sinh CÓ CÂU NHẮC PHƯƠNG PHÁP ĐI KÈM -> Màn hình Trước/Sau + Mở khóa Khung Lộ trình & Học phí!
 */

import { showToast } from '../../js/shared/ui-toast.js';
import { FirebaseSync } from '../../js/firebase-sync.js';
import { stateManager } from '../../js/state.js';
import { diagReadingEngine } from './diag-reading.js';
import { diagBandCalibrator } from './engine-diag/diag-band-calibrator.js';
import { diagVideoGuides } from './diag-video-guides.js';

const GROUP_LABELS = {
  true_false_not_given: 'TRUE / FALSE / NOT GIVEN',
  yes_no_not_given: 'YES / NO / NOT GIVEN',
  summary: 'Điền từ / Hoàn thành tóm tắt (Gap-Fill)',
  matching_info: 'Tìm đoạn chứa thông tin (Matching Information)',
  matching_researcher: 'Gắn ý kiến nhà nghiên cứu (Matching Researchers)',
  matching_features: 'Nối đặc điểm / Vế câu (Matching)',
  mcq: 'Trắc nghiệm 4 lựa chọn (Multiple Choice)'
};

const CAM_VOCAB_BY_PACK = {
  p1_potter: [
    { word: 'nocturnal', meaning: 'hoạt động về đêm (trái nghĩa với ban ngày)' },
    { word: 'flightless', meaning: 'không biết bay' },
    { word: 'solitary', meaning: 'sống đơn độc một mình' },
    { word: 'plumage', meaning: 'bộ lông chim' },
    { word: 'predator', meaning: 'động vật săn mồi' },
    { word: 'abundant / plentiful', meaning: 'dồi dào, rất nhiều' },
    { word: 'breeding', meaning: 'sinh sản, nhân giống' },
    { word: 'conservation', meaning: 'công tác bảo tồn thiên nhiên' },
    { word: 'sanctuary', meaning: 'khu bảo tồn an toàn (đảo không thú săn mồi)' },
    { word: 'extinct', meaning: 'tuyệt chủng' }
  ],
  p2_music: [
    { word: 'seabed / ocean floor', meaning: 'đáy đại dương' },
    { word: 'mineral nodules', meaning: 'các cục khoáng sản kim loại dưới đáy biển' },
    { word: 'extract', meaning: 'khai thác, chiết xuất' },
    { word: 'fragile ecosystems', meaning: 'hệ sinh thái mong manh dễ tổn thương' },
    { word: 'marine biodiversity', meaning: 'đa dạng sinh học biển' },
    { word: 'regulate', meaning: 'ban hành quy định kiểm soát' },
    { word: 'commercial scale', meaning: 'quy mô thương mại lớn' },
    { word: 'irreversible', meaning: 'không thể đảo ngược / không thể phục hồi' },
    { word: 'sediment', meaning: 'lớp trầm tích bùn cát đáy biển' },
    { word: 'habitat', meaning: 'môi trường sống tự nhiên' }
  ],
  p3_family: [
    { word: 'automation', meaning: 'tự động hóa bằng máy móc' },
    { word: 'algorithm', meaning: 'thuật toán xử lý dữ liệu' },
    { word: 'cognitive', meaning: 'thuộc về nhận thức, tư duy' },
    { word: 'displace', meaning: 'thay thế, đẩy mất vị trí việc làm' },
    { word: 'productivity', meaning: 'năng suất lao động' },
    { word: 'regulation', meaning: 'quy định pháp lý kiểm soát' },
    { word: 'ethical', meaning: 'thuộc về đạo đức' },
    { word: 'unprecedented', meaning: 'chưa từng có tiền lệ' },
    { word: 'workforce', meaning: 'lực lượng lao động' },
    { word: 'accountability', meaning: 'trách nhiệm giải trình' }
  ]
};

export class DiagBoostTutorial {
  constructor() {
    this.packs = null;
    this.activePack = null;
    this.focusGroupType = '';
    this.availableGroups = [];
    this.itemsQueue = [];
    this.currentIdx = 0;
    this.currentStep = 1; // 1..4
    this.completedCount = 0;
    this.volScore = 0;
    this.volTotal = 13;
    this.camData = null;
    this.camUserAnswers = {};
    this.vocabQuizAnswers = {};
    this.vocabQuizQuestions = [];
  }

  async loadPacks() {
    if (this.packs) return this.packs;
    const res = await fetch(`data-diag/boost-packs.json?t=${Date.now()}`);
    if (!res.ok) throw new Error('Không thể tải dữ liệu bài thực hành');
    this.packs = await res.json();
    return this.packs;
  }

  pickWorstGroupType(pack, wrongNumSet) {
    const grouped = {};
    (pack.tutorialItems || []).forEach(it => {
      const gt = it.groupType || 'general';
      if (!grouped[gt]) grouped[gt] = { total: 0, wrong: 0, items: [] };
      grouped[gt].total++;
      if (wrongNumSet.has(Number(it.num))) grouped[gt].wrong++;
      grouped[gt].items.push(it);
    });

    const keys = Object.keys(grouped);
    this.availableGroups = keys.map(k => ({
      key: k,
      label: GROUP_LABELS[k] || k,
      wrong: grouped[k].wrong,
      total: grouped[k].total
    }));

    // Chọn dạng có nhiều câu sai nhất (nếu cùng số câu sai thì chọn dạng có tỷ lệ sai cao hơn)
    keys.sort((a, b) => {
      if (grouped[b].wrong !== grouped[a].wrong) return grouped[b].wrong - grouped[a].wrong;
      return (grouped[b].wrong / Math.max(1, grouped[b].total)) - (grouped[a].wrong / Math.max(1, grouped[a].total));
    });
    return keys[0] || '';
  }

  async openFromCurrentTest(overrideKey = null) {
    try {
      await Promise.all([this.loadPacks(), diagVideoGuides.load()]);
    } catch (e) {
      showToast('⚠️ Chưa tải được Phòng Thực Hành: ' + e.message);
      return;
    }

    const testId = window.diagEngine?.testId || 'test_01';
    const key = overrideKey
      || diagReadingEngine.curatedBoostKey
      || (testId === 'test_01' ? 'p1_potter' : (testId === 'test_02' ? 'p2_music' : 'p3_family'));

    this.activePack = this.packs[key] || this.packs.p1_potter;
    this.completedCount = 0;
    this.currentIdx = 0;
    this.currentStep = 1;

    const evalR = diagReadingEngine.evaluate ? diagReadingEngine.evaluate() : null;
    const wrongNumSet = new Set();
    if (evalR && evalR.total > 0) {
      this.volScore = evalR.score;
      this.volTotal = evalR.total;
      (evalR.wrongList || []).forEach(w => wrongNumSet.add(Number(w.questionNum)));
    } else {
      this.volScore = 5;
      this.volTotal = this.activePack.tutorialItems.length || 13;
    }

    this.focusGroupType = this.pickWorstGroupType(this.activePack, wrongNumSet);
    this.buildQueueForGroup(this.focusGroupType);

    this.openModalShell();
    this.renderStage1MethodIntro();
  }

  buildQueueForGroup(groupKey) {
    this.focusGroupType = groupKey;
    const matched = (this.activePack?.tutorialItems || []).filter(it => (it.groupType || 'general') === groupKey);
    this.itemsQueue = matched.length > 0 ? matched : (this.activePack?.tutorialItems || []).slice(0, 6);
    this.currentIdx = 0;
    this.currentStep = 1;
  }

  switchFocusGroup(groupKey) {
    this.buildQueueForGroup(groupKey);
    this.renderStage1MethodIntro();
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
            <div style="font-size:11px; font-weight:900; letter-spacing:0.5px; opacity:0.92;">📘 THỰC HÀNH PHƯƠNG PHÁP ĐỌC HIỂU 20 PHÚT — ĐO TỐC ĐỘ TIẾP THU</div>
            <h3 style="margin:2px 0 0 0; font-size:17px; font-weight:900;" id="boostModalTitle">${this.activePack.volTitle}</h3>
          </div>
          <div style="display:flex; align-items:center; gap:10px;">
            <span id="boostProgressPill" style="background:#FEF08A; color:#854D0E; padding:4px 12px; border-radius:999px; font-size:12px; font-weight:900;">Bước 1/4</span>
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
    showToast('💾 Đã lưu tiến độ! Em có thể quay lại hoàn thành bất cứ lúc nào để mở khóa Lộ trình.');
    this.closeModal();
  }

  // =========================================================================
  // CHẶNG 1: CHỌN ĐÚNG 1 DẠNG BÀI SAI NHIỀU NHẤT + VIDEO PHƯƠNG PHÁP MỞ ĐẦU
  // =========================================================================
  renderStage1MethodIntro() {
    const mount = document.getElementById('boostStageContainer');
    const pill = document.getElementById('boostProgressPill');
    if (pill) pill.innerText = 'Chặng 1/4 · Phương pháp';
    if (!mount || !this.activePack) return;

    const p = this.activePack;
    const focusLabel = GROUP_LABELS[this.focusGroupType] || this.focusGroupType;
    const methodVideo = diagVideoGuides.getMethodIntro(p.key, this.focusGroupType);
    const videoBlock = diagVideoGuides.buildVideoBoxHtml(
      { ...methodVideo, url: methodVideo.url || p.videoUrl || '' },
      { compact: false, height: 260, slotCode: `${p.key}__${this.focusGroupType}` }
    );

    const groupTabsHtml = this.availableGroups.map(g => {
      const active = g.key === this.focusGroupType;
      return `
        <button type="button" onclick="window.diagBoostTutorial.switchFocusGroup('${g.key}')" style="padding:8px 13px; border-radius:11px; border:2px solid ${active ? '#8B1518' : 'var(--diag-border)'}; background:${active ? '#FEF2F2' : 'var(--diag-surface)'}; color:${active ? '#8B1518' : 'var(--diag-text)'}; font-family:inherit; font-size:12.5px; font-weight:800; cursor:pointer;">
          ${g.label} <span style="opacity:0.8;">(${g.total} câu${g.wrong > 0 ? ` · sai ${g.wrong}` : ''})</span>
        </button>
      `;
    }).join('');

    mount.innerHTML = `
      <div style="padding:20px 24px; overflow-y:auto; flex:1;">
        <div style="background:#EFF6FF; border:2px solid #93C5FD; border-radius:16px; padding:14px 18px; margin-bottom:16px;">
          <b style="color:#1E40AF; font-size:14.5px;">🧭 Cách hoạt động của 20 phút Thực hành này (4 chặng gọn gàng):</b>
          <div style="font-size:13px; color:#1E3A8A; margin-top:5px; line-height:1.65;">
            <b>1. Tập trung đúng 1 dạng bài em yếu nhất:</b> Hệ thống đã lọc riêng dạng <b>${focusLabel}</b> (${this.itemsQueue.length} câu) để em sửa xuyên suốt và nắm chắc quy trình, không lan man.<br>
            <b>2. Sửa từng câu bài vừa làm:</b> Xem clip giải ngắn riêng từng câu + đối chiếu 4 bước trực tiếp trên bài đọc.<br>
            <b>3. Nạp 10 từ vựng chìa khóa</b> của bài Cambridge song sinh (kèm check nhanh 60 giây).<br>
            <b>4. Tự làm bài Cambridge mới có câu nhắc phương pháp</b> ➔ xem điểm bật lên & <b>mở khóa toàn bộ Lộ trình cá nhân + Dự toán học phí</b>!
          </div>
        </div>

        <div style="margin-bottom:16px;">
          <div style="font-size:12.5px; font-weight:900; color:var(--diag-muted); margin-bottom:8px;">📌 Dạng bài trọng tâm đang chọn (có thể đổi nếu muốn):</div>
          <div style="display:flex; flex-wrap:wrap; gap:8px;">${groupTabsHtml}</div>
        </div>

        <div style="margin-bottom:18px;">
          <b style="font-size:14.5px; color:var(--diag-text); display:block; margin-bottom:8px;">🎬 Video thầy Phúc hướng dẫn phương pháp dạng ${focusLabel}:</b>
          ${videoBlock}
        </div>

        <div style="display:flex; justify-content:flex-end; gap:10px; padding-top:14px; border-top:2px dashed var(--diag-border); flex-wrap:wrap;">
          <button type="button" onclick="window.diagBoostTutorial.renderStage3CamVocab()" class="btn-3d btn-3d-white" style="padding:10px 16px; font-size:13px;">
            Sang thẳng Bước nạp Từ vựng bài mới &rarr;
          </button>
          <button type="button" onclick="window.diagBoostTutorial.renderStage2QuestionCoach()" class="btn-3d btn-3d-red" style="padding:12px 24px; font-size:14px;">
            📘 Bắt đầu sửa xuyên suốt ${this.itemsQueue.length} câu dạng này &rarr;
          </button>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // CHẶNG 2: SỬA TỪNG CÂU CHIA ĐÔI (4 BƯỚC MỘC MẠC + VIDEO TÁCH TỪNG CÂU)
  // =========================================================================
  renderStage2QuestionCoach() {
    const mount = document.getElementById('boostStageContainer');
    const pill = document.getElementById('boostProgressPill');
    if (pill) pill.innerText = `Chặng 2/4 · Câu ${this.currentIdx + 1}/${this.itemsQueue.length}`;
    if (!mount || !this.activePack) return;

    const item = this.itemsQueue[this.currentIdx];
    if (!item) {
      this.renderStage3CamVocab();
      return;
    }

    const step = this.currentStep;
    const paras = this.activePack.volParagraphs || [];
    const qVideoUrl = diagVideoGuides.getQuestionVideoUrl(this.activePack.key, item.questionId);
    const qVideoHtml = diagVideoGuides.buildVideoBoxHtml(
      {
        title: `Video thầy giải nhanh Câu ${item.num}`,
        duration: '20–45 giây',
        url: qVideoUrl
      },
      { compact: true, height: 190, slotCode: `${this.activePack.key}_${item.questionId}` }
    );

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

    let stepActionHtml = '';
    if (step === 1) {
      stepActionHtml = `
        <div style="background:#EFF6FF; border:2px solid #93C5FD; border-radius:14px; padding:14px; margin-bottom:14px;">
          <div style="font-size:12px; font-weight:900; color:#1E40AF; margin-bottom:6px;">📍 BƯỚC 1/4: TÌM TỪ KHÓA & CHỖ HAY BỊ LỪA</div>
          <div style="font-size:13.5px; line-height:1.65;">
            • <b>Từ khóa để dò nhanh trong bài:</b> <span class="boost-anchor-pill">${item.step1Anchor || 'Danh từ / tên riêng chính trong câu'}</span><br>
            • <b>Chỗ cần cảnh giác kẻo sập bẫy:</b> <span class="boost-trap-pill">${item.step1Trap}</span>
          </div>
        </div>
        <button type="button" onclick="window.diagBoostTutorial.nextTutorialStep()" class="btn-3d btn-3d-blue" style="width:100%;">
          🔍 Bước 2: Soi đúng câu chứng minh trong bài đọc &rarr;
        </button>
      `;
    } else if (step === 2) {
      stepActionHtml = `
        <div style="background:#FFFBEB; border:2px solid #FCD34D; border-radius:14px; padding:14px; margin-bottom:14px;">
          <div style="font-size:12px; font-weight:900; color:#92400E; margin-bottom:6px;">🔍 BƯỚC 2/4: SOI CÂU CHỨNG MINH TRONG BÀI ĐỌC</div>
          <div style="font-size:13.5px; line-height:1.65; color:#78350F;">
            Nhìn sang bài đọc bên trái — các đoạn không liên quan đã tạm mờ đi để em tập trung đúng vào câu chứng minh:
            ${item.step2EvidenceQuote ? `<div style="margin-top:6px; background:#FEF08A; color:#713F12; padding:8px 10px; border-radius:8px; font-weight:800;">"${item.step2EvidenceQuote}"</div>` : ''}
          </div>
        </div>
        <button type="button" onclick="window.diagBoostTutorial.nextTutorialStep()" class="btn-3d btn-3d-blue" style="width:100%;">
          ⚖️ Bước 3: Đối chiếu câu hỏi với bài đọc &rarr;
        </button>
      `;
    } else if (step === 3) {
      stepActionHtml = `
        <div style="background:#F0FDF4; border:2px solid #86EFAC; border-radius:14px; padding:14px; margin-bottom:14px;">
          <div style="font-size:12px; font-weight:900; color:#166534; margin-bottom:6px;">⚖️ BƯỚC 3/4: ĐỐI CHIẾU CÂU HỎI VỚI BÀI ĐỌC</div>
          <div style="font-size:14px; line-height:1.65; color:#14532D; font-weight:700;">
            ${item.step3Logic || 'Đối chiếu trực tiếp cụm từ đồng nghĩa trong đoạn bôi vàng với ý câu hỏi.'}
          </div>
        </div>
        <button type="button" onclick="window.diagBoostTutorial.nextTutorialStep()" class="btn-3d btn-3d-red" style="width:100%;">
          🎯 Bước 4: Tự tay bấm chốt đáp án đúng &rarr;
        </button>
      `;
    } else {
      const hasChoices = Array.isArray(item.choices) && item.choices.length > 0;
      stepActionHtml = `
        <div style="background:#FAF5FF; border:2px solid #D8B4FE; border-radius:14px; padding:14px; margin-bottom:12px;">
          <div style="font-size:12px; font-weight:900; color:#6D28D9; margin-bottom:8px;">🎯 BƯỚC 4/4: TỰ TAY CHỐT ĐÁP ÁN ĐỂ NHỚ QUY TRÌNH</div>
          ${hasChoices ? `
            <div style="display:flex; flex-wrap:wrap; gap:8px;">
              ${item.choices.map(ch => {
                const val = ch.length > 12 ? ch.charAt(0) : ch;
                return `<button type="button" onclick="window.diagBoostTutorial.checkStep4Choice('${val.replace(/'/g, "\\'")}')" class="btn-3d btn-3d-white" style="padding:9px 14px; font-size:13px;">${ch}</button>`;
              }).join('')}
            </div>
          ` : `
            <div style="display:flex; gap:8px;">
              <input type="text" id="boostStep4Input" class="diag-input" style="margin-top:0; flex:1;" placeholder="Gõ đáp án chuẩn (1–2 từ)...">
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
            📖 BÀI ĐỌC VỪA LÀM: ${this.activePack.volTitle}
          </div>
          ${passageHtml}
        </div>

        <div class="boost-coach-pane">
          ${qVideoHtml}
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
            <span style="font-size:12px; font-weight:900; background:#FEE2E2; color:#991B1B; padding:3px 10px; border-radius:999px;">
              Câu ${this.currentIdx + 1}/${this.itemsQueue.length} (Câu số ${item.num})
            </span>
            <span style="font-size:12px; font-weight:800; color:var(--diag-muted);">Bước ${step}/4</span>
          </div>

          <div style="background:var(--diag-subsurface); border:2px solid var(--diag-border); border-radius:14px; padding:14px; margin-bottom:14px; font-size:14.5px; font-weight:800; line-height:1.55;">
            ${item.questionText || `Câu số ${item.num} (điền từ vào chỗ trống)`}
          </div>

          ${stepActionHtml}

          <div style="margin-top:16px; padding-top:12px; border-top:1.5px dashed var(--diag-border); display:flex; justify-content:space-between; align-items:center;">
            <button type="button" onclick="window.diagBoostTutorial.renderStage1MethodIntro()" class="btn-3d btn-3d-white" style="padding:7px 12px; font-size:12px;">← Xem lại phương pháp</button>
            <button type="button" onclick="window.diagBoostTutorial.renderStage3CamVocab()" class="btn-3d btn-3d-white" style="padding:7px 12px; font-size:12px;">Sang nạp Từ vựng bài mới &rarr;</button>
          </div>
        </div>
      </div>
    `;

    if (step >= 2) {
      setTimeout(() => {
        const targetEl = document.getElementById(`boostPara_${item.step2ParaIndex}`);
        if (targetEl) targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 80);
    }
  }

  nextTutorialStep() {
    this.currentStep = Math.min(4, this.currentStep + 1);
    this.renderStage2QuestionCoach();
  }

  checkStep4Choice(val) {
    const item = this.itemsQueue[this.currentIdx];
    if (!item) return;
    const cleanUser = String(val || '').trim().toLowerCase();
    const cleanExp = String(item.step4Answer || '').trim().toLowerCase();
    const fb = document.getElementById('boostStep4Feedback');

    if (cleanUser === cleanExp || (cleanUser && cleanExp.startsWith(cleanUser) && cleanUser.length >= 2)) {
      this.completedCount++;
      if (fb) {
        fb.style.color = '#166534';
        fb.innerHTML = `✅ CHÍNH XÁC! Em đã đi trọn đúng 4 bước của câu này.
          <div style="margin-top:10px;">
            <button type="button" onclick="window.diagBoostTutorial.goNextTutorialQuestion()" class="btn-3d btn-3d-blue" style="width:100%;">
              ${this.currentIdx + 1 < this.itemsQueue.length ? 'Sang câu tiếp theo &rarr;' : '📚 Xong phần sửa bài! Sang nạp Từ vựng bài CAM mới &rarr;'}
            </button>
          </div>`;
      }
    } else {
      if (fb) {
        fb.style.color = '#DC2626';
        fb.innerHTML = `❌ Chưa khớp — nhìn lại đoạn bôi vàng bên trái nhé! (Đáp án chuẩn là <b>${item.step4Answer}</b>)`;
      }
    }
  }

  goNextTutorialQuestion() {
    this.currentIdx++;
    this.currentStep = 1;
    if (this.currentIdx >= this.itemsQueue.length) {
      this.renderStage3CamVocab();
    } else {
      this.renderStage2QuestionCoach();
    }
  }

  // =========================================================================
  // CHẶNG 3: NẠP TỪ VỰNG CHÌA KHÓA BÀI CAM SONG SINH + CHECK NHANH 4 CÂU
  // =========================================================================
  renderStage3CamVocab() {
    const mount = document.getElementById('boostStageContainer');
    const pill = document.getElementById('boostProgressPill');
    if (pill) pill.innerText = 'Chặng 3/4 · Từ vựng bài mới';
    if (!mount || !this.activePack) return;

    const vocabList = CAM_VOCAB_BY_PACK[this.activePack.key] || this.activePack.keyVocab || [];
    this.vocabQuizAnswers = {};

    // Tạo 4 câu check nối nghĩa nhanh từ đúng bộ từ vựng bài CAM
    const pickIdx = [0, 2, 4, 6].filter(i => i < vocabList.length);
    this.vocabQuizQuestions = pickIdx.map((idx, qIdx) => {
      const target = vocabList[idx];
      const distractors = vocabList
        .filter((_, j) => j !== idx)
        .slice(qIdx, qIdx + 2)
        .map(v => v.meaning);
      const opts = [target.meaning, ...distractors].sort((a, b) => a.localeCompare(b));
      return { id: `vq_${qIdx}`, word: target.word, answer: target.meaning, options: opts };
    });

    mount.innerHTML = `
      <div style="padding:20px 24px; overflow-y:auto; flex:1;">
        <div style="background:#FFFBEB; border:2px solid #FCD34D; border-radius:16px; padding:14px 18px; margin-bottom:16px;">
          <b style="color:#92400E; font-size:14.5px;">🔑 Bước bắt buộc trước khi làm bài Cambridge mới (${this.activePack.camTitle}):</b>
          <div style="font-size:13px; color:#78350F; margin-top:4px; line-height:1.6;">
            Nhiều bạn hiểu phương pháp nhưng vẫn sai vì vướng từ chuyên ngành. Hãy đọc lướt <b>${vocabList.length} từ chìa khóa</b> bên dưới (3 phút) rồi vượt qua <b>4 câu kiểm tra nhanh (đúng ≥ 3/4)</b> để mở khóa bài thực hành mới nhé!
          </div>
        </div>

        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(220px, 1fr)); gap:10px; margin-bottom:20px;">
          ${vocabList.map((v, i) => `
            <div style="background:var(--diag-subsurface); border:1.5px solid var(--diag-border); border-radius:12px; padding:11px 13px;">
              <div style="font-size:11px; font-weight:900; color:var(--diag-muted);">#${i + 1}</div>
              <b style="color:#0284C7; font-size:14.5px; display:block; margin:2px 0;">${v.word}</b>
              <span style="font-size:12.5px; color:var(--diag-text); font-weight:700;">${v.meaning}</span>
            </div>
          `).join('')}
        </div>

        <div style="background:var(--diag-subsurface); border:2px solid #93C5FD; border-radius:16px; padding:16px 18px; margin-bottom:16px;">
          <b style="font-size:14px; color:#1E40AF; display:block; margin-bottom:10px;">⚡ Kiểm tra nhanh 4 từ vừa học (đạt ≥ 3/4 để mở bài Cambridge mới):</b>
          ${this.vocabQuizQuestions.map((q, idx) => `
            <div style="background:var(--diag-surface); border:1.5px solid var(--diag-border); border-radius:11px; padding:10px 12px; margin-bottom:8px;">
              <div style="font-size:13px; font-weight:900; margin-bottom:6px;">${idx + 1}. Nghĩa của từ "<span style="color:#0284C7;">${q.word}</span>" là gì?</div>
              <div style="display:flex; flex-direction:column; gap:5px;">
                ${q.options.map(opt => `
                  <label style="display:flex; align-items:center; gap:7px; font-size:12.5px; font-weight:700; cursor:pointer;">
                    <input type="radio" name="${q.id}" value="${opt.replace(/"/g, '&quot;')}" onchange="window.diagBoostTutorial.recordVocabQuiz('${q.id}', this.value)">
                    <span>${opt}</span>
                  </label>
                `).join('')}
              </div>
            </div>
          `).join('')}
          <div id="camVocabQuizFeedback" style="margin-top:8px; font-size:13px; font-weight:800;"></div>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <button type="button" onclick="window.diagBoostTutorial.renderStage2QuestionCoach()" class="btn-3d btn-3d-white" style="padding:9px 14px; font-size:12.5px;">← Quay lại sửa câu bài cũ</button>
          <button type="button" onclick="window.diagBoostTutorial.submitVocabQuiz()" class="btn-3d btn-3d-red" style="padding:12px 24px; font-size:14px;">
            ✅ Kiểm tra từ vựng & Mở bài Cambridge mới &rarr;
          </button>
        </div>
      </div>
    `;
  }

  recordVocabQuiz(qid, val) {
    this.vocabQuizAnswers[qid] = val;
  }

  submitVocabQuiz() {
    let ok = 0;
    this.vocabQuizQuestions.forEach(q => {
      if (this.vocabQuizAnswers[q.id] === q.answer) ok++;
    });
    const fb = document.getElementById('camVocabQuizFeedback');
    if (ok >= 3) {
      if (fb) {
        fb.style.color = '#166534';
        fb.innerText = `✅ Tuyệt vời (${ok}/${this.vocabQuizQuestions.length} câu đúng)! Đang mở bài thực hành Cambridge mới...`;
      }
      setTimeout(() => this.startTwinCamChallenge(), 550);
    } else {
      if (fb) {
        fb.style.color = '#DC2626';
        fb.innerText = `⚠️ Em mới đúng ${ok}/${this.vocabQuizQuestions.length} câu — liếc lại bảng từ vựng ngay phía trên rồi bấm kiểm tra lại để chắc chắn không vấp từ khi làm bài mới nhé!`;
      }
    }
  }

  // =========================================================================
  // CHẶNG 4: LÀM BÀI CAM SONG SINH CÓ CÂU NHẮC PHƯƠNG PHÁP ĐI KÈM
  // =========================================================================
  getMethodHintForCamGroup(gType) {
    if (gType.includes('tfng') || gType.includes('ynng')) {
      return 'Nhắc phương pháp: ① Gạch từ khóa dễ dò (tên riêng/số) ② Cảnh giác từ tuyệt đối (ONLY, ALL, FIRST, ALWAYS) ③ So từng vế với câu gốc — trái hẳn mới chọn FALSE/NO, không nhắc chọn NOT GIVEN.';
    }
    if (gType.includes('match')) {
      return 'Nhắc phương pháp: ① Tóm ý chính của câu đề thành 3–4 chữ tiếng Việt ② Quét đoạn chứa cụm đồng nghĩa ③ Kiểm tra xem đúng đối tượng/nhà khoa học được hỏi chưa.';
    }
    return 'Nhắc phương pháp: ① Xác định từ loại cần điền (danh/động/tính từ) & giới hạn số từ ② Dò đúng câu chứa từ đồng nghĩa với vế trước chỗ trống ③ Bê nguyên từ gốc trong bài đọc, không tự đổi nghĩa.';
  }

  async startTwinCamChallenge() {
    const mount = document.getElementById('boostStageContainer');
    const pill = document.getElementById('boostProgressPill');
    if (pill) pill.innerText = 'Chặng 4/4 · Thực hành bài mới';
    if (!mount || !this.activePack) return;

    mount.innerHTML = `<div style="padding:40px; text-align:center; font-weight:800;">⏳ Đang nạp bài đọc Cambridge mới (${this.activePack.camTitle})...</div>`;
    try {
      const res = await fetch(`${this.activePack.camFile}?t=${Date.now()}`);
      this.camData = await res.json();
      this.camUserAnswers = {};
    } catch (e) {
      mount.innerHTML = `<div style="padding:30px; color:#DC2626; font-weight:800;">⚠️ Không tải được bài Cambridge: ${e.message}</div>`;
      return;
    }

    const titleEl = document.getElementById('boostModalTitle');
    if (titleEl) titleEl.innerText = `⚡ THỰC HÀNH BÀI MỚI: ${this.camData.title}`;

    const answersMap = this.camData.answers || {};
    const qMap = this.camData.questions || {};
    const qIds = Object.keys(answersMap);

    let qHtml = '';
    (this.camData.groups || []).forEach(g => {
      const gType = (g.type || '').toLowerCase();
      const methodHint = this.getMethodHintForCamGroup(gType);
      qHtml += `
        <div style="margin:14px 0 8px 0;">
          <div style="font-size:13.5px; font-weight:900; color:var(--diag-red);">${g.title || ''}</div>
          <div style="background:#EFF6FF; border-left:4px solid #0284C7; border-radius:8px; padding:7px 10px; margin-top:5px; font-size:12px; font-weight:700; color:#1E40AF; line-height:1.5;">
            🧭 ${methodHint}
          </div>
        </div>
      `;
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
          inputHtml = `<input type="text" class="diag-input" style="margin-top:4px; padding:7px 10px; font-size:13px;" placeholder="Điền đáp án đúng từ bài đọc..." oninput="window.diagBoostTutorial.recordCamAnswer('${qid}', this.value)">`;
        }

        qHtml += `
          <div style="background:var(--diag-subsurface); border:1.5px solid var(--diag-border); border-radius:12px; padding:10px 12px; margin-bottom:8px;">
            <div style="font-size:13px; font-weight:800; margin-bottom:6px;">Câu ${num}. ${q.text || ''}</div>
            <div>${inputHtml}</div>
            <label style="display:inline-flex; align-items:center; gap:5px; margin-top:7px; font-size:11.5px; font-weight:700; color:var(--diag-muted); cursor:pointer;">
              <input type="checkbox" style="accent-color:#16A34A;"> Em đã tìm & đối chiếu câu chứng minh trong bài đọc
            </label>
          </div>
        `;
      });
    });

    mount.innerHTML = `
      <div class="boost-split-body">
        <div class="boost-passage-pane">
          <div style="font-size:12px; font-weight:900; color:#0284C7; margin-bottom:10px;">📖 BÀI ĐỌC CAMBRIDGE MỚI (ÁP DỤNG ĐÚNG PHƯƠNG PHÁP & TỪ VỰNG VỪA HỌC)</div>
          <div style="line-height:1.8; font-size:14.5px;">${this.camData.passageHtml || ''}</div>
        </div>
        <div class="boost-coach-pane">
          <div style="background:#DCFCE7; border:1.5px solid #86EFAC; border-radius:12px; padding:10px 12px; margin-bottom:12px; font-size:12.5px; font-weight:800; color:#166534;">
            🧭 Làm chậm chắc theo đúng khung nhắc màu xanh cho ${qIds.length} câu dưới đây — nộp xong sẽ hiện ngay bảng so sánh Trước/Sau và <b>mở khóa Lộ trình cá nhân + Dự toán học phí</b>!
          </div>
          ${qHtml}
          <button type="button" onclick="window.diagBoostTutorial.submitTwinCamChallenge()" class="btn-3d btn-3d-red" style="width:100%; margin-top:12px; padding:13px;">
            🏁 CHẤM BÀI & MỞ KHÓA LỘ TRÌNH CÁ NHÂN HÓA!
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

    // Mở khóa Lộ trình dự kiến + Dự toán học phí trên Báo cáo Kết quả & đồng bộ lên Firestore
    const boostResult = {
      packKey: this.activePack?.key,
      volScore: this.volScore,
      volTotal: this.volTotal,
      camScore,
      camTotal,
      beforeBand: beforeBand.toFixed(1),
      afterBand: afterBand.toFixed(1),
      deltaBand: delta,
      completedAt: new Date().toISOString()
    };

    try {
      const testId = window.diagEngine?.testId || 'test_01';
      localStorage.setItem(`tram_boost_completed_${testId}`, JSON.stringify(boostResult));
      const user = stateManager.getUser();
      const email = user.email || localStorage.getItem('ielts_student_email') || '';
      if (email && email !== 'guest' && FirebaseSync.saveLeadZalo) {
        FirebaseSync.saveAttempt(email, {
          id: `boost_win_${Date.now()}`,
          timestamp: new Date().toLocaleString('vi-VN'),
          testTitle: `Thực hành nâng điểm VOL ➔ CAM (${this.activePack?.camTitle || ''})`,
          studentName: user.name || localStorage.getItem('ielts_student_name') || 'Học viên',
          studentEmail: email,
          score: `${this.volScore}/${this.volTotal} ➔ ${camScore}/${camTotal} (Band ${beforeBand.toFixed(1)} ➔ ${afterBand.toFixed(1)})`,
          moduleType: 'diagnostic_boost',
          details: boostResult
        }).catch(() => {});
      }
    } catch (e) {}

    // Cập nhật ngay khung Lộ trình ngoài Báo cáo Kết quả
    if (window.diagResultBanner && typeof window.diagResultBanner.unlockRoadmapPreview === 'function') {
      window.diagResultBanner.unlockRoadmapPreview(boostResult);
    }

    const roadmapHtml = (window.diagResultBanner && typeof window.diagResultBanner.buildUnlockedRoadmapHtml === 'function')
      ? window.diagResultBanner.buildUnlockedRoadmapHtml(boostResult)
      : '';

    const pill = document.getElementById('boostProgressPill');
    if (pill) pill.innerText = '✓ Hoàn thành 4/4';

    const mount = document.getElementById('boostStageContainer');
    mount.innerHTML = `
      <div style="padding:26px 24px; overflow-y:auto; flex:1;">
        <div style="text-align:center;">
          <div style="font-size:44px; margin-bottom:6px;">🏆</div>
          <h2 style="margin:0 0 8px 0; font-size:22px; font-weight:900; color:#16A34A;">
            KẾT QUẢ THỰC HÀNH PHƯƠNG PHÁP ĐỌC HIỂU TRẠM IELTS
          </h2>
        </div>

        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(230px, 1fr)); gap:14px; max-width:700px; margin:16px auto 18px auto;">
          <div style="background:#FEF2F2; border:2px solid #FCA5A5; border-radius:16px; padding:18px; text-align:center;">
            <div style="font-size:11.5px; font-weight:900; color:#991B1B;">TRƯỚC KHI HỌC PHƯƠNG PHÁP (BÀI VOL)</div>
            <div style="font-size:32px; font-weight:900; color:#DC2626; margin:4px 0;">${this.volScore}/${this.volTotal} câu</div>
            <div style="font-size:13.5px; font-weight:800; color:#7F1D1D;">~ Band ${beforeBand.toFixed(1)}</div>
          </div>

          <div style="background:#F0FDF4; border:3px solid #22C55E; border-radius:16px; padding:18px; text-align:center; box-shadow:0 8px 20px rgba(34,197,94,0.18);">
            <div style="font-size:11.5px; font-weight:900; color:#166534;">SAU 20 PHÚT (BÀI CAMBRIDGE MỚI 100%)</div>
            <div style="font-size:32px; font-weight:900; color:#16A34A; margin:4px 0;">${camScore}/${camTotal} câu</div>
            <div style="font-size:13.5px; font-weight:900; color:#15803D;">
              ~ Band ${afterBand.toFixed(1)} ${parseFloat(delta) > 0 ? `<span style="background:#DCFCE7; padding:2px 8px; border-radius:999px;">(+${delta} Band!)</span>` : ''}
            </div>
          </div>
        </div>

        <div style="max-width:740px; margin:0 auto 20px auto; background:#EFF6FF; border:2px solid #93C5FD; border-radius:14px; padding:14px 16px; font-size:13.5px; line-height:1.65; color:#1E3A8A; font-weight:700;">
          💡 <b>Đây là năng lực thật của em khi nắm sơ bộ phương pháp làm bài và có sẵn vốn từ vựng chìa khóa cần thiết.</b> Khi vào lộ trình học bài bản đầy đủ bộ từ vựng và luyện kỹ tất cả các dạng bài, điểm số của em sẽ còn bật lên vững chắc và cao hơn nữa!
        </div>

        ${roadmapHtml ? `<div style="max-width:760px; margin:0 auto 20px auto;">${roadmapHtml}</div>` : ''}

        <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap; padding-bottom:10px;">
          <button type="button" onclick="window.diagBoostTutorial.closeModal()" class="btn-3d btn-3d-white">Quay lại Báo cáo Chẩn đoán</button>
          <a href="https://zalo.me/0967561243" target="_blank" class="btn-3d btn-3d-red" style="padding:12px 24px; font-size:14px;">
            💬 Nhắn Zalo thầy Phúc (0967.561.243) rà lại lộ trình & chốt lịch 20p &rarr;
          </a>
        </div>
      </div>
    `;
  }
}

export const diagBoostTutorial = new DiagBoostTutorial();
window.diagBoostTutorial = diagBoostTutorial;
