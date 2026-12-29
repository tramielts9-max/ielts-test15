/**
 * diagnostic/js-diag/diag-trial-tour.js
 * CHẾ ĐỘ TRIAL — THAM QUAN FULL ĐỀ THI THẬT IELTS 4 KỸ NĂNG (CAMBRIDGE 19 TEST 1)
 * - 100% khác đề thi chính (Test 2/3 & Full Mock dùng Cambridge 21) -> không lộ đề!
 * - Tab 1: Full Reading 3 Passages (40 câu thật, chỉ đọc lướt) + Luật thi 60 phút
 * - Tab 2: Full Listening 4 Parts (40 câu thật, gồm cả Map Part 2) + Luật nghe 1 lần + Nút [▶ Làm thử nhanh câu nghe 40s] với 3 mức A1 / Cam P1 / Cam P3
 * - Tab 3: Full Writing Task 1 (ảnh biểu đồ thật phóng to được) + Task 2 thật + Luật 60p (150w/20p + 250w/40p)
 * - Tab 4: Full Speaking 3 Parts thật + Luật chi tiết (cấm trả lời cụt Yes/No, Part 2 nói liên tục 1.5–2p...) + Nghe thử giọng Giám khảo
 */

import { diagAccessQuota } from './diag-access-quota.js';
import { diagVideoGuides } from './diag-video-guides.js';
import { showToast } from '../../js/shared/ui-toast.js';

const READING_FILES = [
  '../reading/data-r/cam19-test1/cam19-test1-p1.json',
  '../reading/data-r/cam19-test1/cam19-test1-p2.json',
  '../reading/data-r/cam19-test1/cam19-test1-p3.json'
];

const LISTENING_FILES = [
  '../listening/data-l/cam19-lis-test1/cam19-lis-test1-p1.json',
  '../listening/data-l/cam19-lis-test1/cam19-lis-test1-p2.json',
  '../listening/data-l/cam19-lis-test1/cam19-lis-test1-p3.json',
  '../listening/data-l/cam19-lis-test1/cam19-lis-test1-p4.json'
];

const QUICK_LISTEN_SAMPLES = [
  {
    key: 'a1',
    badge: 'Mức 1 · Cơ bản (A1 · 42 giây)',
    color: '#16A34A',
    audioUrl: 'audio-diag/trial-l1.mp3',
    desc: 'Giọng chậm, rõ chữ — tương đương mức đầu của Test 1 (Nền tảng).',
    question: 'Trong đoạn nghe giới thiệu căn hộ, căn hộ của người nói nằm ở tầng mấy?',
    options: ['A. Tầng 4 (the fourth floor)', 'B. Tầng trệt (the ground floor)', 'C. Tầng 3 (the third floor)'],
    answer: 'A',
    explain: 'Người nói mở đầu ngay bằng câu căn hộ của họ nằm ở tầng 4 ("on the fourth floor").'
  },
  {
    key: 'cam_p1',
    badge: 'Mức 2 · Thi thật IELTS Part 1 (40 giây)',
    color: '#0284C7',
    audioUrl: 'audio-diag/trial-l2.mp3',
    desc: 'Trích trực tiếp Cam 19 Test 1 Part 1 (Hinchingbrooke Country Park) — tốc độ hội thoại đời sống chuẩn phòng thi.',
    question: 'Công viên Hinchingbrooke có tổng diện tích là bao nhiêu hecta (hectares)?',
    options: ['A. 40 hecta', 'B. 69 hecta', 'C. 170 hecta'],
    answer: 'B',
    explain: 'Sally nói "Altogether the park covers 170 acres, that\'s 69 hectares." (Bẫy kinh điển: 170 là đơn vị mẫu Anh acres, còn đề hỏi hecta là 69!).'
  },
  {
    key: 'cam_p3',
    badge: 'Mức 3 · Thi thật IELTS Part 3 (47 giây)',
    color: '#D97706',
    audioUrl: 'audio-diag/trial-l3.mp3',
    desc: 'Trích trực tiếp Cam 19 Test 1 Part 3 (Marie & Colin) — thảo luận học thuật tốc độ nhanh giữa 2 sinh viên.',
    question: 'Marie đang dùng nguyên liệu gì để làm thực phẩm thay thế trứng thuần chay?',
    options: ['A. Bánh mì cũ (stale bread)', 'B. Đậu gà (chickpeas)', 'C. Đậu nành (soybeans)'],
    answer: 'B',
    explain: 'Marie nói "Yes. I\'m using chickpeas." (Còn "stale bread" là đồ án của Colin, dùng làm bẫy gây nhiễu!).'
  }
];

const WRITING_SAMPLE = {
  task1: {
    image: '../writing-task-1/images_task1/task1_img_2.jpeg',
    prompt: 'The graph below shows the average house prices in 3 countries between the years 1997-2014. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.'
  },
  task2: {
    prompt: 'Some people believe that governments should spend more money on public transport rather than building new roads for private cars. To what extent do you agree or disagree? Give reasons for your answer and include any relevant examples from your own knowledge or experience.'
  }
};

const SPEAKING_SAMPLE = {
  part1: [
    'Do you work or are you a student? What do you enjoy most about your studies or job?',
    'What kind of weather do you like best? Does the weather affect your mood?',
    'How do you usually spend your weekends with friends or family?',
    'Do you prefer reading paper books or reading on a screen? Why?'
  ],
  part2: {
    topic: 'Describe a useful skill you learned recently that helped you in daily life or study.',
    bullets: [
      'What the skill is',
      'How and where you learned it',
      'How long it took you to learn it',
      'And explain why this skill is useful to you'
    ]
  },
  part3: [
    'Why do some people find it harder to learn new practical skills as they get older?',
    'Do you think schools today focus too much on academic exams rather than real-life skills?',
    'How has technology changed the way young people acquire new abilities compared to the past?'
  ]
};

export class DiagTrialTour {
  constructor() {
    this.activeTab = 'reading';
    this.visitedTabs = new Set(['reading']);
    this.readingIdx = 0;
    this.listeningIdx = 0;
    this.readingCache = [null, null, null];
    this.listeningCache = [null, null, null, null];
    this.quickListenResults = {}; // { a1: true/false, cam_p1: ..., cam_p3: ... }
    this.activeQuickKey = 'cam_p1';
  }

  async init() {
    diagAccessQuota.loadQuota().catch(() => {});
    diagVideoGuides.mountStepGuide('trialTourVideoMount', 'trial_4skills');
    await this.renderActiveTab();
  }

  async switchTab(tabKey) {
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    this.activeTab = tabKey;
    this.visitedTabs.add(tabKey);
    ['reading', 'listening', 'writing', 'speaking'].forEach(k => {
      const btn = document.getElementById(`trialTab_${k}`);
      if (!btn) return;
      btn.classList.toggle('active', k === tabKey);
      btn.classList.toggle('is-visited', this.visitedTabs.has(k) && k !== tabKey);
    });
    await this.renderActiveTab();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  scrollToDecision() {
    document.getElementById('trialDecisionSection')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async loadReadingPassage(idx) {
    if (this.readingCache[idx]) return this.readingCache[idx];
    const res = await fetch(`${READING_FILES[idx]}?t=${Date.now()}`);
    if (!res.ok) throw new Error('Không tải được bài đọc mẫu');
    const data = await res.json();
    this.readingCache[idx] = data;
    return data;
  }

  async loadListeningPart(idx) {
    if (this.listeningCache[idx]) return this.listeningCache[idx];
    const res = await fetch(`${LISTENING_FILES[idx]}?t=${Date.now()}`);
    if (!res.ok) throw new Error('Không tải được bài nghe mẫu');
    const data = await res.json();
    this.listeningCache[idx] = data;
    return data;
  }

  renderQuestionGroupsReadonly(data, isListening = false) {
    const qMap = data.questions || {};
    return (data.groups || []).map(g => {
      let bodyHtml = '';
      if (g.imageUrl) {
        const fixedImg = g.imageUrl.startsWith('http') || g.imageUrl.startsWith('../')
          ? g.imageUrl
          : `../listening/${g.imageUrl}`;
        bodyHtml += `
          <div style="text-align:center; margin:10px 0;">
            <img src="${fixedImg}" alt="Bản đồ bài nghe" onclick="window.diagTrialTour.openImage('${fixedImg}')" style="max-width:100%; max-height:280px; border-radius:10px; border:1.5px solid #CBD5E1; cursor:zoom-in; background:#FFF; padding:4px;">
            <div style="font-size:11.5px; color:#64748B; font-weight:700; margin-top:4px;">(Bấm vào bản đồ để phóng to)</div>
          </div>
        `;
      }
      if (g.options && Array.isArray(g.options) && g.options.length > 0) {
        bodyHtml += `
          <div style="background:#FFFBEB; border:1.5px solid #FDE68A; border-radius:10px; padding:10px 12px; margin:8px 0; font-size:12.5px;">
            <b>${g.optionsTitle || 'Danh sách lựa chọn'}:</b>
            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(180px, 1fr)); gap:4px; margin-top:4px;">
              ${g.options.map(o => typeof o === 'string' ? `<div>${o}</div>` : `<div><b>${o.key}.</b> ${o.text}</div>`).join('')}
            </div>
          </div>
        `;
      }
      if (g.template) {
        const cleanTpl = g.template.replace(/\{\{(q\d+)\}\}/g, (_, qid) => {
          const n = qMap[qid]?.num || qid.replace('q', '');
          return `<span class="preview-blank">Ô ${n}</span>`;
        });
        bodyHtml += `<div class="preview-q-card">${cleanTpl}</div>`;
      } else if (g.tableHtml) {
        const cleanTbl = g.tableHtml.replace(/\{\{(q\d+)\}\}/g, (_, qid) => {
          const n = qMap[qid]?.num || qid.replace('q', '');
          return `<span class="preview-blank">Ô ${n}</span>`;
        });
        bodyHtml += `<div class="preview-q-card" style="overflow-x:auto;">${cleanTbl}</div>`;
      } else {
        bodyHtml += (g.questionIds || []).map(qid => {
          const q = qMap[qid] || {};
          const num = q.num || qid.replace('q', '');
          const optsHtml = Array.isArray(q.options) && q.options.length > 0
            ? `<div style="margin-top:5px; color:#475569; font-size:12.5px; display:flex; flex-direction:column; gap:3px;">${q.options.map(o => `<span>• ${o}</span>`).join('')}</div>`
            : '';
          const typeTag = (g.type || '').includes('tfng') ? '<span style="font-size:11px; color:#0284C7; font-weight:800;"> [TRUE / FALSE / NOT GIVEN]</span>'
            : ((g.type || '').includes('ynng') ? '<span style="font-size:11px; color:#7C3AED; font-weight:800;"> [YES / NO / NOT GIVEN]</span>' : '');
          return `
            <div class="preview-q-card">
              <b>Câu ${num}.</b> ${q.text || q.q || (isListening ? '(Điền đáp án / Chọn chữ cái tương ứng trên bản đồ)' : '(Nối thông tin / Chọn phương án đúng)')}${typeTag}
              ${optsHtml}
            </div>
          `;
        }).join('');
      }

      return `
        <div style="margin-bottom:18px;">
          <div style="font-size:14.5px; font-weight:900; color:var(--tram-red); margin-bottom:4px;">${g.title || ''}</div>
          ${g.instructions ? `<div style="font-size:12.5px; color:#475569; margin-bottom:8px; line-height:1.5;">${g.instructions}</div>` : ''}
          ${bodyHtml}
        </div>
      `;
    }).join('');
  }

  async renderActiveTab() {
    const mount = document.getElementById('trialTabContentMount');
    if (!mount) return;

    if (this.activeTab === 'reading') {
      await this.renderReadingTab(mount);
    } else if (this.activeTab === 'listening') {
      await this.renderListeningTab(mount);
    } else if (this.activeTab === 'writing') {
      this.renderWritingTab(mount);
    } else if (this.activeTab === 'speaking') {
      this.renderSpeakingTab(mount);
    }
  }

  // =========================================================================
  // TAB 1: FULL READING (3 PASSAGES · 40 CÂU THẬT CAM 19 TEST 1)
  // =========================================================================
  async renderReadingTab(mount) {
    mount.innerHTML = `<div class="trial-card" style="text-align:center; padding:34px; font-weight:800;">⏳ Đang nạp Passage ${this.readingIdx + 1}/3...</div>`;
    let pData;
    try {
      pData = await this.loadReadingPassage(this.readingIdx);
    } catch (e) {
      mount.innerHTML = `<div class="trial-card" style="color:#DC2626; font-weight:800;">⚠️ ${e.message}</div>`;
      return;
    }

    const qHtml = this.renderQuestionGroupsReadonly(pData, false);
    const pLabels = [
      'Passage 1 (Câu 1–13 · Dễ nhất)',
      'Passage 2 (Câu 14–26 · Trung bình – Khá)',
      'Passage 3 (Câu 27–40 · Học thuật khó nhất)'
    ];

    mount.innerHTML = `
      <div class="trial-card">
        <div class="rule-banner">
          <h3>📖 LUẬT THI THẬT — IELTS ACADEMIC READING (60 PHÚT · 40 CÂU HỎI)</h3>
          <div class="rule-grid">
            <div class="rule-chip">⏱️ <b>Áp lực thời gian:</b> Đọc hết <b>cả 3 bài dài (~2.500 từ)</b> và trả lời 40 câu trong đúng <b>60 phút</b> (chưa tới 1,5 phút/câu).</div>
            <div class="rule-chip">🚫 <b>Không từ điển · Không thêm giờ:</b> Hết 60 phút hệ thống tự thu bài. Độ khó tăng mạnh từ Passage 1 ➔ Passage 3.</div>
            <div class="rule-chip">👀 <b>Cách xem thử ở đây:</b> Em <b>KHÔNG cần làm bài</b> — chỉ cần bấm chuyển qua 3 Passage, đọc lướt 1–2 phút để tự đo xem mình hiểu khoảng bao nhiêu %.</div>
          </div>
        </div>

        <div class="sub-pill-bar">
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            ${pLabels.map((lbl, idx) => `
              <button type="button" class="sub-pill ${idx === this.readingIdx ? 'active' : ''}" onclick="window.diagTrialTour.selectReadingPassage(${idx})">${lbl}</button>
            `).join('')}
          </div>
          <button type="button" onclick="window.diagTrialTour.switchTab('listening')" class="btn-3d btn-3d-blue" style="padding:8px 15px; font-size:12.5px;">
            Xem tiếp 2. Listening &rarr;
          </button>
        </div>

        <div class="split-exam-view">
          <div class="exam-pane">
            <div style="font-size:11.5px; font-weight:900; color:#8B1518; margin-bottom:8px;">📄 BÀI ĐỌC THẬT (${pData.title || `Passage ${this.readingIdx + 1}`})</div>
            ${pData.passageHtml || ''}
          </div>
          <div class="exam-pane">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; padding-bottom:8px; border-bottom:1.5px dashed #CBD5E1;">
              <b style="font-size:13px; color:#0F172A;">📋 BỘ CÂU HỎI THẬT (CHẾ ĐỘ XEM LƯỚT)</b>
              <span style="font-size:11px; font-weight:900; background:#FEF3C7; color:#92400E; padding:2px 8px; border-radius:999px;">Không cần điền</span>
            </div>
            ${qHtml}
          </div>
        </div>
      </div>
    `;
  }

  selectReadingPassage(idx) {
    this.readingIdx = idx;
    this.renderActiveTab();
  }

  // =========================================================================
  // TAB 2: FULL LISTENING (4 PARTS · 40 CÂU THẬT + LÀM THỬ NHANH 40 GIÂY)
  // =========================================================================
  async renderListeningTab(mount) {
    mount.innerHTML = `<div class="trial-card" style="text-align:center; padding:34px; font-weight:800;">⏳ Đang nạp Listening Part ${this.listeningIdx + 1}/4...</div>`;
    let lData;
    try {
      lData = await this.loadListeningPart(this.listeningIdx);
    } catch (e) {
      mount.innerHTML = `<div class="trial-card" style="color:#DC2626; font-weight:800;">⚠️ ${e.message}</div>`;
      return;
    }

    const qHtml = this.renderQuestionGroupsReadonly(lData, true);
    const lLabels = [
      'Part 1 (Câu 1–10 · Hội thoại đời sống)',
      'Part 2 (Câu 11–20 · Bản đồ & Giới thiệu)',
      'Part 3 (Câu 21–30 · Thảo luận học thuật)',
      'Part 4 (Câu 31–40 · Bài giảng đại học)'
    ];
    const doneKeys = Object.keys(this.quickListenResults);

    mount.innerHTML = `
      <div class="trial-card">
        <div class="rule-banner" style="background:#F0F9FF; border-color:#7DD3FC; border-left-color:#0284C7;">
          <h3>🎧 LUẬT THI THẬT — IELTS LISTENING (~30 PHÚT · 40 CÂU · NGHE DUY NHẤT 1 LẦN)</h3>
          <div class="rule-grid">
            <div class="rule-chip">🔊 <b>Chỉ nghe ĐÚNG 1 LẦN:</b> Audio chạy liên tục qua cả 4 Parts (~30 phút), <b>không dừng, không tua lại</b>. Lỡ mất câu nào phải bỏ qua bám câu kế ngay.</div>
            <div class="rule-chip">📈 <b>4 nấc độ khó:</b> Part 1 (đặt lịch/số/tên riêng) ➔ Part 2 (chỉ đường bản đồ) ➔ Part 3 (2–3 người tranh luận đổi ý liên tục) ➔ Part 4 (bài giảng học thuật độc thoại).</div>
            <div class="rule-chip">✍️ <b>Chính tả & Số từ:</b> Ghi sai chính tả hoặc thừa chữ (VD đề ghi ONE WORD ONLY mà viết 2 chữ) là mất sạch điểm câu đó.</div>
          </div>
        </div>

        <!-- THANH KÊU GỌI LÀM THỬ NHANH 1 CÂU NGHE THỰC TẾ -->
        <div style="background:linear-gradient(135deg, #FFF7ED, #FFEDD5); border:2.5px solid #FB923C; border-radius:16px; padding:14px 18px; margin-bottom:16px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
          <div>
            <b style="font-size:15px; color:#9A3412;">⚡ Làm thử nhanh 1 câu Nghe thực tế (đoạn cắt riêng 40 giây — phát tức thì!)</b>
            <div style="font-size:12.5px; color:#7C2D12; font-weight:700; margin-top:2px;">
              Bấm nút bên phải để nghe thử trực tiếp tốc độ <b>Mức A1</b>, <b>Part 1 Cambridge thật</b> hoặc <b>Part 3 Cambridge thật</b> và chấm ngay tại chỗ!
              ${doneKeys.length > 0 ? ` <span style="background:#DCFCE7; color:#166534; padding:2px 8px; border-radius:999px;">✓ Đã thử ${doneKeys.length}/3 mức</span>` : ''}
            </div>
          </div>
          <button type="button" onclick="window.diagTrialTour.openQuickListenModal('cam_p1')" class="btn-3d btn-3d-red" style="background:#EA580C; border-bottom-color:#9A3412; padding:11px 20px;">
            ▶ LÀM THỬ 1 CÂU NGHE NGAY (40s) &rarr;
          </button>
        </div>

        <div class="sub-pill-bar">
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            ${lLabels.map((lbl, idx) => `
              <button type="button" class="sub-pill ${idx === this.listeningIdx ? 'active' : ''}" onclick="window.diagTrialTour.selectListeningPart(${idx})">${lbl}</button>
            `).join('')}
          </div>
          <button type="button" onclick="window.diagTrialTour.switchTab('writing')" class="btn-3d btn-3d-blue" style="padding:8px 15px; font-size:12.5px;">
            Xem tiếp 3. Writing &rarr;
          </button>
        </div>

        <div class="exam-pane" style="max-height:62vh;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:12px; padding-bottom:8px; border-bottom:1.5px dashed #CBD5E1;">
            <b style="font-size:14px; color:#0369A1;">📋 ĐỀ NGHE THẬT: ${lData.title || `Part ${this.listeningIdx + 1}`}</b>
            <span style="font-size:11.5px; font-weight:800; color:#64748B;">(Đây là toàn bộ câu hỏi em phải vừa đọc vừa nghe trong phòng thi)</span>
          </div>
          ${qHtml}
        </div>
      </div>
    `;
  }

  selectListeningPart(idx) {
    this.listeningIdx = idx;
    this.renderActiveTab();
  }

  openQuickListenModal(sampleKey = 'cam_p1') {
    this.activeQuickKey = sampleKey;
    const modal = document.getElementById('trialQuickListenModal');
    if (!modal) return;
    modal.style.display = 'flex';
    this.renderQuickListenModalBody();
  }

  closeQuickListenModal() {
    const aud = document.getElementById('quickTrialAudioEl');
    if (aud) aud.pause();
    const modal = document.getElementById('trialQuickListenModal');
    if (modal) modal.style.display = 'none';
    this.updateDecisionSummary();
    if (this.activeTab === 'listening') this.renderActiveTab();
  }

  renderQuickListenModalBody() {
    const modal = document.getElementById('trialQuickListenModal');
    if (!modal) return;
    const item = QUICK_LISTEN_SAMPLES.find(s => s.key === this.activeQuickKey) || QUICK_LISTEN_SAMPLES[1];

    const tabsHtml = QUICK_LISTEN_SAMPLES.map(s => {
      const active = s.key === item.key;
      const doneState = this.quickListenResults[s.key];
      const mark = doneState === true ? ' ✓' : (doneState === false ? ' ✗' : '');
      return `
        <button type="button" onclick="window.diagTrialTour.switchQuickListenSample('${s.key}')" style="flex:1; min-width:170px; padding:9px 12px; border-radius:12px; border:2px solid ${active ? s.color : 'var(--diag-border)'}; background:${active ? '#EFF6FF' : 'var(--diag-surface)'}; color:${active ? s.color : 'var(--diag-text)'}; font-family:inherit; font-size:12px; font-weight:900; cursor:pointer;">
          ${s.badge}${mark}
        </button>
      `;
    }).join('');

    modal.innerHTML = `
      <div class="boost-modal-shell" style="max-width:740px; max-height:90vh;">
        <div style="padding:15px 20px; background:linear-gradient(135deg, #0284C7, #0369A1); color:#FFF; display:flex; justify-content:space-between; align-items:center;">
          <div>
            <div style="font-size:11px; font-weight:900; opacity:0.9;">🎧 LÀM THỬ NHANH CÂU NGHE THỰC TẾ (40 GIÂY)</div>
            <h3 style="margin:2px 0 0 0; font-size:17px; font-weight:900;">Tự đo phản xạ tai qua 3 tốc độ: A1 · Part 1 · Part 3</h3>
          </div>
          <button type="button" onclick="window.diagTrialTour.closeQuickListenModal()" style="background:rgba(255,255,255,0.2); color:#FFF; border:none; width:32px; height:32px; border-radius:50%; font-weight:900; cursor:pointer;">✕</button>
        </div>

        <div style="padding:18px 22px; overflow-y:auto;">
          <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:14px;">${tabsHtml}</div>

          <div style="background:var(--diag-subsurface); border:2px solid ${item.color}; border-radius:14px; padding:14px 16px; margin-bottom:14px;">
            <div style="font-size:12.5px; font-weight:800; color:${item.color}; margin-bottom:8px;">${item.desc}</div>
            <audio id="quickTrialAudioEl" controls preload="auto" src="${item.audioUrl}" style="width:100%; height:40px;"></audio>
            <div style="font-size:11.5px; color:var(--diag-muted); font-weight:700; margin-top:6px;">💡 Mẹo: Hãy đọc câu hỏi bên dưới trước rồi bấm nút ▶ Play ở trên để nghe 1 lần duy nhất như thi thật!</div>
          </div>

          <div style="background:var(--diag-surface); border:1.5px solid var(--diag-border); border-radius:14px; padding:14px 16px; margin-bottom:14px;">
            <div style="font-size:14.5px; font-weight:900; margin-bottom:10px; color:var(--diag-text);">❓ ${item.question}</div>
            <div style="display:flex; flex-direction:column; gap:8px;">
              ${item.options.map(opt => {
                const letter = opt.charAt(0);
                return `
                  <button type="button" onclick="window.diagTrialTour.checkQuickListen('${item.key}', '${letter}')" class="btn-3d btn-3d-white" style="justify-content:flex-start; text-transform:none; font-size:13.5px; padding:10px 14px;">
                    ${opt}
                  </button>
                `;
              }).join('')}
            </div>
            <div id="quickListenFeedbackBox" style="margin-top:12px;"></div>
          </div>

          <div style="display:flex; justify-content:flex-end;">
            <button type="button" onclick="window.diagTrialTour.closeQuickListenModal()" class="btn-3d btn-3d-blue" style="padding:9px 18px; font-size:13px;">
              Xong, quay lại xem đề &rarr;
            </button>
          </div>
        </div>
      </div>
    `;
  }

  switchQuickListenSample(key) {
    const aud = document.getElementById('quickTrialAudioEl');
    if (aud) aud.pause();
    this.activeQuickKey = key;
    this.renderQuickListenModalBody();
  }

  checkQuickListen(key, chosen) {
    const item = QUICK_LISTEN_SAMPLES.find(s => s.key === key);
    const fb = document.getElementById('quickListenFeedbackBox');
    if (!item || !fb) return;
    const isRight = chosen.toUpperCase() === item.answer.toUpperCase();
    this.quickListenResults[key] = isRight;

    fb.innerHTML = `
      <div style="background:${isRight ? '#DCFCE7' : '#FEE2E2'}; border:1.5px solid ${isRight ? '#86EFAC' : '#FCA5A5'}; color:${isRight ? '#166534' : '#991B1B'}; border-radius:12px; padding:11px 14px; font-size:13px; font-weight:700; line-height:1.55;">
        <b>${isRight ? '✅ CHÍNH XÁC!' : `❌ CHƯA ĐÚNG (Đáp án là ${item.answer})`}</b><br>
        💡 ${item.explain}
      </div>
    `;
  }

  updateDecisionSummary() {
    const line = document.getElementById('trialListeningSummaryLine');
    if (!line) return;
    const entries = Object.entries(this.quickListenResults);
    if (entries.length === 0) return;
    const labels = { a1: 'Mức A1', cam_p1: 'Part 1 Cam', cam_p3: 'Part 3 Cam' };
    const summary = entries.map(([k, ok]) => `${labels[k] || k}: ${ok ? '✅ Đúng' : '❌ Chưa bắt kịp'}`).join(' • ');
    line.innerHTML = `🎧 Kết quả nghe thử vừa rồi của em: <b>${summary}</b> — dựa vào đây và cảm nhận đề Reading/Writing/Speaking vừa xem để chọn đúng 1 bài bên dưới nhé!`;
  }

  // =========================================================================
  // TAB 3: FULL WRITING (TASK 1 + TASK 2 CHUẨN THI THẬT + LUẬT 60 PHÚT)
  // =========================================================================
  renderWritingTab(mount) {
    mount.innerHTML = `
      <div class="trial-card">
        <div class="rule-banner" style="background:#F5F3FF; border-color:#C4B5FD; border-left-color:#7C3AED; color:#4C1D95;">
          <h3 style="color:#6D28D9;">✍️ LUẬT THI THẬT — IELTS ACADEMIC WRITING (60 PHÚT · 2 BÀI VIẾT LIỀN NHAU)</h3>
          <div class="rule-grid">
            <div class="rule-chip" style="border-color:#DDD6FE;">⏱️ <b>Chia thời gian chuẩn:</b> Tổng <b>60 phút</b> cho cả 2 bài (nên dành <b>~20 phút cho Task 1</b> và <b>~40 phút cho Task 2</b>). Không có từ điển hay kiểm tra chính tả!</div>
            <div class="rule-chip" style="border-color:#DDD6FE;">📊 <b>Task 1 (Tối thiểu 150 từ · 1/3 điểm):</b> Báo cáo & so sánh các xu hướng chính trên biểu đồ/bản đồ <b>hoàn toàn khách quan</b> — tuyệt đối không suy diễn nguyên nhân hay nêu ý kiến cá nhân.</div>
            <div class="rule-chip" style="border-color:#DDD6FE;">📝 <b>Task 2 (Tối thiểu 250 từ · 2/3 điểm):</b> Bài luận học thuật đầy đủ <b>4 đoạn</b> (Mở bài · Thân bài 1 · Thân bài 2 · Kết bài), lập luận rõ ràng kèm ví dụ thực tế.</div>
          </div>
        </div>

        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(380px, 1fr)); gap:16px;">
          <!-- TASK 1 -->
          <div style="background:var(--diag-subsurface); border:2px solid #93C5FD; border-radius:16px; padding:18px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
              <span style="font-size:12px; font-weight:900; background:#DBEAFE; color:#1E40AF; padding:3px 10px; border-radius:999px;">WRITING TASK 1 · ~20 PHÚT · ≥ 150 TỪ</span>
              <span style="font-size:11.5px; font-weight:800; color:#64748B;">1/3 điểm Writing</span>
            </div>
            <div style="background:#FFFFFF; border:1.5px solid #BFDBFE; border-radius:12px; padding:12px 14px; font-size:14px; font-weight:800; line-height:1.55; margin-bottom:12px; color:#0F172A;">
              "${WRITING_SAMPLE.task1.prompt}"
            </div>
            <div style="text-align:center; background:#FFFFFF; border:1.5px solid #E2E8F0; border-radius:12px; padding:10px;">
              <img src="${WRITING_SAMPLE.task1.image}" alt="Biểu đồ Task 1 mẫu" onclick="window.diagTrialTour.openImage('${WRITING_SAMPLE.task1.image}')" style="max-width:100%; max-height:360px; object-fit:contain; cursor:zoom-in; border-radius:8px;">
              <div style="font-size:11.5px; color:#64748B; font-weight:700; margin-top:6px;">🔍 Bấm vào biểu đồ để phóng to toàn màn hình</div>
            </div>
          </div>

          <!-- TASK 2 -->
          <div style="background:var(--diag-subsurface); border:2px solid #C4B5FD; border-radius:16px; padding:18px; display:flex; flex-direction:column; justify-content:space-between;">
            <div>
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                <span style="font-size:12px; font-weight:900; background:#EDE9FE; color:#6D28D9; padding:3px 10px; border-radius:999px;">WRITING TASK 2 · ~40 PHÚT · ≥ 250 TỪ</span>
                <span style="font-size:11.5px; font-weight:800; color:#64748B;">2/3 điểm Writing</span>
              </div>
              <div style="background:#FFFFFF; border:1.5px solid #DDD6FE; border-radius:12px; padding:16px; font-size:15px; font-weight:800; line-height:1.65; margin-bottom:14px; color:#0F172A;">
                "${WRITING_SAMPLE.task2.prompt}"
              </div>
              <div style="background:#FFFBEB; border:1.5px solid #FCD34D; border-radius:12px; padding:12px 14px; font-size:13px; line-height:1.6; color:#78350F; font-weight:700;">
                <b>🎯 Tự soi sức mình:</b><br>
                • Nếu nhìn 2 đề trên mà em <b>chưa biết mở câu hay viết 1 đoạn tiếng Anh hoàn chỉnh</b> ➔ <b>Test 1</b> (có khung dẫn dắt, không bắt viết full 400 từ).<br>
                • Nếu viết được câu cơ bản nhưng còn bí từ học thuật ➔ <b>Test 2</b>.<br>
                • Nếu tự viết trọn 2 bài 150 từ + 250 từ trong 60 phút được ➔ <b>Test 3 hoặc Full Mock</b>!
              </div>
            </div>

            <div style="display:flex; justify-content:flex-end; margin-top:16px;">
              <button type="button" onclick="window.diagTrialTour.switchTab('speaking')" class="btn-3d btn-3d-blue" style="padding:10px 18px;">
                Xem tiếp 4. Speaking &rarr;
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // TAB 4: FULL SPEAKING (3 PARTS THẬT + LUẬT CẤM TRẢ LỜI YES/NO)
  // =========================================================================
  renderSpeakingTab(mount) {
    mount.innerHTML = `
      <div class="trial-card">
        <div class="rule-banner" style="background:#FFFBEB; border-color:#FCD34D; border-left-color:#D97706; color:#78350F;">
          <h3 style="color:#B45309;">🎙️ LUẬT THI THẬT — IELTS SPEAKING (11–14 PHÚT · PHỎNG VẤN 1-1 VỚI GIÁM KHẢO)</h3>
          <div class="rule-grid">
            <div class="rule-chip" style="border-color:#FDE68A;">🚫 <b>Tuyệt đối KHÔNG trả lời cụt Yes / No:</b> Đáp 1 câu ngắn rồi im lặng là bị tụt điểm nặng! Mọi câu hỏi đều cần mở rộng lý do, cảm nhận hoặc ví dụ cụ thể.</div>
            <div class="rule-chip" style="border-color:#FDE68A;">🗣️ <b>Part 1 (4–5p):</b> Câu hỏi đời sống quen thuộc ➔ mỗi câu trả lời tự nhiên <b>2–3 câu</b>.<br>📋 <b>Part 2 (3–4p):</b> Nhận Cue Card, <b>1 phút ghi chú</b> rồi <b>tự nói liên tục 1,5–2 phút</b>!</div>
            <div class="rule-chip" style="border-color:#FDE68A;">🧠 <b>Part 3 (4–5p):</b> Phản biện xã hội học thuật ➔ phải phân tích 2 chiều, nêu nguyên nhân–hệ quả (<b>4–6 câu/câu hỏi</b>). Chấm 4 tiêu chí: Trôi chảy · Từ vựng · Ngữ pháp · Phát âm.</div>
          </div>
        </div>

        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(310px, 1fr)); gap:14px; margin-bottom:16px;">
          <!-- PART 1 -->
          <div style="background:var(--diag-subsurface); border:1.5px solid var(--diag-border); border-radius:16px; padding:16px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
              <b style="color:#0284C7; font-size:14px;">PART 1 · GIAO TIẾP (4–5 PHÚT)</b>
              <button type="button" onclick="window.diagTrialTour.speakText('${SPEAKING_SAMPLE.part1[0].replace(/'/g, "\\'")}')" class="btn-3d btn-3d-white" style="padding:5px 10px; font-size:11.5px;">🔊 Nghe thử</button>
            </div>
            ${SPEAKING_SAMPLE.part1.map((q, i) => `
              <div class="preview-q-card"><b>Q${i + 1}:</b> "${q}"</div>
            `).join('')}
            <div style="font-size:12px; color:#166534; background:#F0FDF4; border:1px solid #86EFAC; border-radius:10px; padding:8px 10px; font-weight:700;">
              ✅ <b>Đạt chuẩn:</b> Trả lời thẳng + thêm 1 lý do + 1 ví dụ ngắn (khoảng 15–25 giây/câu).
            </div>
          </div>

          <!-- PART 2 -->
          <div style="background:var(--diag-subsurface); border:2px solid #F59E0B; border-radius:16px; padding:16px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
              <b style="color:#B45309; font-size:14px;">PART 2 · CUE CARD (1p CHUẨN BỊ + 2p NÓI)</b>
              <button type="button" onclick="window.diagTrialTour.speakText('${SPEAKING_SAMPLE.part2.topic.replace(/'/g, "\\'")}')" class="btn-3d btn-3d-white" style="padding:5px 10px; font-size:11.5px;">🔊 Nghe thử</button>
            </div>
            <div style="background:#FFFDF7; border:2px dashed #F59E0B; border-radius:12px; padding:14px; margin-bottom:10px;">
              <b style="font-size:14.5px; color:#0F172A; display:block; margin-bottom:8px;">${SPEAKING_SAMPLE.part2.topic}</b>
              <div style="font-size:13px; color:#334155; font-weight:700; line-height:1.65;">
                You should say:<br>
                ${SPEAKING_SAMPLE.part2.bullets.map(b => `• ${b}`).join('<br>')}
              </div>
            </div>
            <div style="font-size:12px; color:#92400E; background:#FEF3C7; border-radius:10px; padding:8px 10px; font-weight:700;">
              ⚠️ <b>Lưu ý lớn:</b> Giám khảo sẽ KHÔNG ngắt lời — em phải tự kể chuyện trôi chảy đủ 1,5–2 phút!
            </div>
          </div>

          <!-- PART 3 -->
          <div style="background:var(--diag-subsurface); border:1.5px solid var(--diag-border); border-radius:16px; padding:16px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
              <b style="color:#8B1518; font-size:14px;">PART 3 · PHẢN BIỆN SÂU (4–5 PHÚT)</b>
              <button type="button" onclick="window.diagTrialTour.speakText('${SPEAKING_SAMPLE.part3[0].replace(/'/g, "\\'")}')" class="btn-3d btn-3d-white" style="padding:5px 10px; font-size:11.5px;">🔊 Nghe thử</button>
            </div>
            ${SPEAKING_SAMPLE.part3.map((q, i) => `
              <div class="preview-q-card"><b>Q${i + 1}:</b> "${q}"</div>
            `).join('')}
            <div style="font-size:12px; color:#991B1B; background:#FEF2F2; border:1px solid #FCA5A5; border-radius:10px; padding:8px 10px; font-weight:700;">
              🧠 <b>Yêu cầu cao:</b> Không nói về bản thân nữa mà phải phân tích góc nhìn xã hội, so sánh quá khứ–hiện tại, nêu mặt lợi & hại.
            </div>
          </div>
        </div>

        <div style="display:flex; justify-content:center;">
          <button type="button" onclick="window.diagTrialTour.scrollToDecision()" class="btn-3d btn-3d-red" style="padding:13px 28px; font-size:14.5px;">
            🎯 Em đã xem hết 4 kỹ năng! Chọn mức thi phù hợp ngay bên dưới ↓
          </button>
        </div>
      </div>
    `;
  }

  speakText(text) {
    if (!window.speechSynthesis) {
      showToast('Trình duyệt không hỗ trợ đọc giọng mẫu.');
      return;
    }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-GB';
    u.rate = 0.96;
    window.speechSynthesis.speak(u);
  }

  openImage(src) {
    const box = document.getElementById('trialImageLightbox');
    const img = document.getElementById('trialLightboxImg');
    if (box && img) {
      img.src = src;
      box.style.display = 'flex';
    }
  }

  chooseLevel(testKey) {
    // Mở khóa thẳng đúng nấc học sinh chọn sau khi đã tận mắt xem full đề
    if (testKey === 'test_02') {
      localStorage.setItem('diag_unlocked_test2', 'true');
    } else if (testKey === 'test_03' || testKey === 'fulltest') {
      localStorage.setItem('diag_unlocked_test2', 'true');
      localStorage.setItem('diag_unlocked_test3', 'true');
    }
    try { localStorage.setItem('tram_recommended_diag_test', testKey); } catch (e) {}

    diagAccessQuota.ensureZaloLeadCaptured(() => {
      const q = diagAccessQuota.getStatusForTest(testKey);
      if (!q.allowed) {
        diagAccessQuota.showQuotaExhaustedNotice();
        return;
      }
      if (testKey === 'fulltest') {
        window.location.href = 'runner-fulltest.html?set=1';
      } else {
        window.location.href = `runner-diag.html?testId=${testKey}&set=1`;
      }
    });
  }
}

export const diagTrialTour = new DiagTrialTour();
window.diagTrialTour = diagTrialTour;

document.addEventListener('DOMContentLoaded', () => diagTrialTour.init());
