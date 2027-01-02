/**
 * diagnostic/js-diag/diag-trial-tour.js
 * CHẾ ĐỘ TRIAL — THAM QUAN FULL ĐỀ THI THẬT IELTS 4 KỸ NĂNG (CAMBRIDGE 21 TEST 4)
 * - 100% đồng nhất độ khó Cam 21 và KHÔNG lộ đề thi chính (Test 2/3 & Full Mock dùng Cam 21 Test 1, 2, 3)!
 * - Tab 1: Full Reading 3 Passages (40 câu thật Cam 21 Test 4) + Luật 60 phút
 * - Tab 2: Full Listening 4 Parts (40 câu thật Cam 21 Test 4) + Modal Nghe thử 4 nấc 1-1:
 *          Nấc 1 (A2-B1) · Nấc 2 (Cam 21 P1) · Nấc 3 (Cam 21 P3) · Nấc 4 (Cam 21 P4)
 *          Audio cắt lơ lửng giữa câu trước -> giữa câu sau, KHÓA nghe 1 lần (không tua) trước khi nộp,
 *          100% câu hỏi tiếng Anh thật (điền từ tự gõ / MCQ học thuật).
 * - Tab 3: Full Writing Task 1 + Task 2 chuẩn thật + Luật 60 phút (150w/20p + 250w/40p)
 * - Tab 4: Full Speaking 3 Parts thật + Luật thi thật -> CHỈ KHI TỚI TAB 4 MỚI HIỆN KHUNG CHỌN MỨC THI!
 */

import { diagAccessQuota } from './diag-access-quota.js';
import { diagVideoGuides } from './diag-video-guides.js';
import { showToast } from '../../js/shared/ui-toast.js';

const READING_FILES = [
  '../reading/data-r/cam21-test4/cam21-test4-p1.json',
  '../reading/data-r/cam21-test4/cam21-test4-p2.json',
  '../reading/data-r/cam21-test4/cam21-test4-p3.json'
];

const LISTENING_FILES = [
  '../listening/data-l/cam21-lis-test4/cam21-lis-test4-p1.json',
  '../listening/data-l/cam21-lis-test4/cam21-lis-test4-p2.json',
  '../listening/data-l/cam21-lis-test4/cam21-lis-test4-p3.json',
  '../listening/data-l/cam21-lis-test4/cam21-lis-test4-p4.json'
];

const QUICK_LISTEN_SAMPLES = [
  {
    key: 'a2',
    shortLabel: 'Nấc 1 (A2 · Trắc nghiệm)',
    badge: 'Nấc 1 · Chuẩn Test 1 (A2 · Trắc nghiệm · 48s)',
    color: '#16A34A',
    audioUrl: 'audio-diag/trial-l1.mp3?v=20261229c',
    durationLabel: '0:48',
    desc: 'Đoạn nghe tốc độ chậm – vừa trình độ A2 (bắt đầu từ giữa mạch nói, không có câu mở đầu). Đọc 2 câu trắc nghiệm bên dưới rồi bấm nghe 1 lần duy nhất!',
    instruction: 'Listen once and choose the correct letter, A, B, or C.',
    type: 'mcq',
    questions: [
      {
        id: 'l1_q1',
        num: 1,
        text: 'According to the recording, what did Japan become famous for selling to the nation that had defeated it?',
        options: [
          { key: 'A', text: 'A. food and clothes' },
          { key: 'B', text: 'B. cars and televisions' },
          { key: 'C', text: 'C. ships and computers' }
        ],
        answer: 'B',
        explain: 'Người đọc nói rất rõ ngay đầu đoạn: "selling <b>cars and televisions</b> to the very nation that had defeated it."'
      },
      {
        id: 'l1_q2',
        num: 2,
        text: 'How long did it take for this feudal country with no factories to become an industrial empire?',
        options: [
          { key: 'A', text: 'A. a single generation' },
          { key: 'B', text: 'B. two hundred years' },
          { key: 'C', text: 'C. five decades' }
        ],
        answer: 'A',
        explain: 'Câu hỏi trong bài nghe nêu rõ: "How did a feudal country with no factories become an industrial empire in <b>a single generation</b>?"'
      }
    ],
    transcriptNote: '"This same country would become the second largest economy on the planet, selling <b>cars and televisions</b> to the very nation that had defeated it... How did a feudal country with no factories become an industrial empire in <b>a single generation</b>? ... To understand any of that, we have to go back."'
  },
  {
    key: 'cam21_p1',
    shortLabel: 'Nấc 2 (Cam 21 P1)',
    badge: 'Nấc 2 · Chuẩn Test 2 (Cam 21 Part 1 · 50s)',
    color: '#0284C7',
    audioUrl: 'audio-diag/trial-l2.mp3?v=20261229b',
    durationLabel: '0:50',
    desc: 'Trích trực tiếp Cambridge 21 Test 4 Part 1 (cắt giữa chừng đoạn khảo sát mua sắm — có bẫy "clothing shops" & đáp án tách giữa 2 người nói).',
    instruction: 'Complete the form below. Write ONE WORD ONLY for each answer.',
    type: 'gap',
    questions: [
      {
        id: 'l2_q1',
        num: 1,
        before: 'Opinions about town centre: Thinks there are too many places selling',
        after: '.',
        answers: ['coffee'],
        displayAnswer: 'coffee',
        explain: 'Bẫy tách người nói: Người phỏng vấn hỏi "there are a lot of new <b>coffee</b> shops now..." và nam xác nhận "No, there are too many of them."'
      },
      {
        id: 'l2_q2',
        num: 2,
        before: 'Would like more places in town to buy',
        after: '.',
        answers: ['books', 'book'],
        displayAnswer: 'books',
        explain: 'Bẫy gây nhiễu: Nam nhắc "we have enough <i>clothing</i> shops" (đã đủ rồi -> loại!), ngay sau đó nói "only one place that sells <b>books</b> at the moment."'
      }
    ],
    transcriptNote: '"...service you get wherever you go... For example, there are a lot of new <b>coffee</b> shops now... No, there are too many of them... Well, I think we have enough clothing shops. But there\'s only one place that sells <b>books</b> at the moment..."'
  },
  {
    key: 'cam21_p3',
    shortLabel: 'Nấc 3 (Cam 21 P3)',
    badge: 'Nấc 3 · Chuẩn Test 3 (Cam 21 Part 3 · 68s)',
    color: '#D97706',
    audioUrl: 'audio-diag/trial-l3.mp3?v=20261229b',
    durationLabel: '1:08',
    desc: 'Trích trực tiếp Cambridge 21 Test 4 Part 3 (2 sinh viên Kiến trúc thảo luận nhanh — 100% bẫy paraphrase & tự bác bỏ ý nhau liên tục).',
    instruction: 'Choose the correct letter, A, B, or C.',
    type: 'mcq',
    questions: [
      {
        id: 'l3_q1',
        num: 1,
        text: 'Which aspect of their presentation are Mia and Leo both concerned about?',
        options: [
          { key: 'A', text: 'A. meeting the deadline' },
          { key: 'B', text: 'B. finding suitable examples' },
          { key: 'C', text: 'C. including original ideas' }
        ],
        answer: 'B',
        explain: 'Bẫy paraphrase: "referring to specific cases... need a lot of work" = <b>B. finding suitable examples</b>. Loại A vì hạn 6 tuần ("not too much of a rush"); loại C vì Leo bác bỏ ý tưởng sáng tạo mới ("I don\'t think so").'
      },
      {
        id: 'l3_q2',
        num: 2,
        text: 'The students decide to focus their assignment on housing for',
        options: [
          { key: 'A', text: 'A. family groups.' },
          { key: 'B', text: 'B. old people.' },
          { key: 'C', text: 'C. single people.' }
        ],
        answer: 'A',
        explain: 'Bẫy đổi ý liên tục: nhắc cả "one person" (C — người khác làm rồi) và "elderly" (B — nghe hay nhưng bị gạt), cuối cùng chốt "intergenerational living" (nhiều thế hệ sống chung) = <b>A. family groups</b>.'
      }
    ],
    transcriptNote: '"...Are we meant to come up with creative new suggestions?... we\'ve got to support our points by <b>referring to specific cases</b>... How about housing for different generations living together?... your suggestion about <b>intergenerational living</b> might be more interesting – let\'s go with that..."'
  },
  {
    key: 'cam21_p4',
    shortLabel: 'Nấc 4 (Cam 21 P4)',
    badge: 'Nấc 4 · Chuẩn Full Mock (Cam 21 Part 4 · 78s)',
    color: '#6D28D9',
    audioUrl: 'audio-diag/trial-l4.mp3?v=20261229b',
    durationLabel: '1:18',
    desc: 'Trích trực tiếp Cambridge 21 Test 4 Part 4 (Bài giảng Y khoa độc thoại liên tục 3 câu liền nhau — đúng độ "ngợp" của đề Full Mock 3 tiếng!).',
    instruction: 'Complete the lecture notes below. Write ONE WORD ONLY for each answer.',
    type: 'gap',
    questions: [
      {
        id: 'l4_q1',
        num: 1,
        before: 'Patients reported an absence or low levels of',
        after: '.',
        answers: ['anxiety'],
        displayAnswer: 'anxiety',
        explain: '"no feelings of <b>anxiety</b> at any point, or those feelings were only slight" (absence = no feelings; low levels = slight).'
      },
      {
        id: 'l4_q2',
        num: 2,
        before: 'Medical records confirmed that patients played music needed less',
        after: 'than those who weren\'t.',
        answers: ['medication'],
        displayAnswer: 'medication',
        explain: '"didn\'t need as much <b>medication</b> to ease their pain" (needed less = didn\'t need as much).'
      },
      {
        id: 'l4_q3',
        num: 3,
        before: 'The best results were achieved when patients were played music while they were',
        after: '.',
        answers: ['awake'],
        displayAnswer: 'awake',
        explain: 'Bẫy Part 4: Loa nhắc "under general anaesthetic" trước để dụ, rồi mới lật "although the positive effects were greater when patients were <b>awake</b>."'
      }
    ],
    transcriptNote: '"...or a combination. Some patients listened... either they had no feelings of <b>anxiety</b> at any point... didn\'t need as much <b>medication</b> to ease their pain... although the positive effects were greater when patients were <b>awake</b>..."'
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

    // Trạng thái bài nghe thử 4 nấc
    this.activeQuickKey = 'a2';
    this.quickAnswers = {};     // { l1_q1: 'ice cream', l3_q1: 'B', ... }
    this.quickSubmitted = {};   // { b1: { correct: 2, total: 2 }, ... }
    this.quickPlayState = {};   // { b1: 'idle' | 'playing' | 'finished' }
    this._activeAudioEl = null;
  }

  async init() {
    diagAccessQuota.loadQuota().catch(() => {});
    diagVideoGuides.mountStepGuide('trialTourVideoMount', 'trial_4skills');
    this.updateHeaderAndDecisionVisibility();
    await this.renderActiveTab();
  }

  updateHeaderAndDecisionVisibility() {
    ['reading', 'listening', 'writing', 'speaking'].forEach(k => {
      const btn = document.getElementById(`trialTab_${k}`);
      if (!btn) return;
      btn.classList.toggle('active', k === this.activeTab);
      btn.classList.toggle('is-visited', this.visitedTabs.has(k) && k !== this.activeTab);
    });

    const pill = document.getElementById('trialProgressPill');
    if (pill) {
      const cnt = this.visitedTabs.size;
      pill.textContent = cnt >= 4 ? '✅ Đã xem đủ 4/4 kỹ năng' : `👀 Đã xem: ${cnt}/4 kỹ năng`;
      pill.classList.toggle('is-ready', cnt >= 4);
    }

    // CHỈ HIỆN KHUNG CHỌN MỨC THI KHI ĐANG Ở TAB 4 (SPEAKING)
    const decisionBox = document.getElementById('trialDecisionSection');
    if (decisionBox) {
      const showDecision = this.activeTab === 'speaking';
      decisionBox.style.display = showDecision ? 'block' : 'none';
      if (showDecision) {
        this.updateSkippedReminder();
        this.updateDecisionSummary();
      }
    }
  }

  updateSkippedReminder() {
    const box = document.getElementById('trialSkippedReminder');
    if (!box) return;
    const labelMap = {
      reading: '1. Reading',
      listening: '2. Listening',
      writing: '3. Writing'
    };
    const missed = ['reading', 'listening', 'writing'].filter(k => !this.visitedTabs.has(k));
    if (missed.length === 0) {
      box.style.display = 'none';
      return;
    }
    const links = missed.map(k =>
      `<button type="button" onclick="window.diagTrialTour.switchTab('${k}')" style="background:#FFF; border:1.5px solid #D97706; color:#92400E; border-radius:8px; padding:3px 9px; font-weight:900; font-size:12px; cursor:pointer; margin-left:6px;">Xem nhanh ${labelMap[k]}</button>`
    ).join('');
    box.style.display = 'block';
    box.innerHTML = `💡 Nhắc nhỏ: Em chưa xem qua ${missed.map(k => `<b>${labelMap[k]}</b>`).join(', ')} — nên lướt qua 30 giây để ước lượng chính xác hơn nhé! ${links}`;
  }

  async switchTab(tabKey) {
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    this.stopQuickAudio();
    this.activeTab = tabKey;
    this.visitedTabs.add(tabKey);
    this.updateHeaderAndDecisionVisibility();
    await this.renderActiveTab();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  scrollToDecision() {
    if (this.activeTab !== 'speaking') {
      this.switchTab('speaking').then(() => {
        setTimeout(() => {
          document.getElementById('trialDecisionSection')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 120);
      });
      return;
    }
    document.getElementById('trialDecisionSection')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async loadReadingPassage(idx) {
    if (this.readingCache[idx]) return this.readingCache[idx];
    const res = await fetch(`${READING_FILES[idx]}?t=${Date.now()}`);
    if (!res.ok) throw new Error('Không tải được bài đọc mẫu Cam 21 Test 4');
    const data = await res.json();
    this.readingCache[idx] = data;
    return data;
  }

  async loadListeningPart(idx) {
    if (this.listeningCache[idx]) return this.listeningCache[idx];
    const res = await fetch(`${LISTENING_FILES[idx]}?t=${Date.now()}`);
    if (!res.ok) throw new Error('Không tải được bài nghe mẫu Cam 21 Test 4');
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
          return `<span class="preview-blank">[Câu ${n}]</span>`;
        });
        bodyHtml += `
          <div style="background:#FFFFFF; border:2px solid #0284C7; border-radius:14px; padding:16px 18px; line-height:1.9; font-size:14px;">
            ${(g.noteTitle || g.summaryTitle || g.notesTitle) ? `<div style="font-size:15.5px; font-weight:900; color:#8B1518; margin-bottom:8px;">${g.noteTitle || g.summaryTitle || g.notesTitle}</div>` : ''}
            ${cleanTpl}
          </div>
        `;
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
          const optsList = Array.isArray(q.options) ? q.options.filter(Boolean) : [];
          const optsHtml = optsList.length > 0
            ? `<div style="margin-top:5px; color:#475569; font-size:12.5px; display:flex; flex-direction:column; gap:3px;">${optsList.map(o => `<span>• ${o}</span>`).join('')}</div>`
            : '';
          const typeTag = (g.type || '').includes('tfng') ? '<span style="font-size:11px; color:#0284C7; font-weight:800;"> [TRUE / FALSE / NOT GIVEN]</span>'
            : ((g.type || '').includes('ynng') ? '<span style="font-size:11px; color:#7C3AED; font-weight:800;"> [YES / NO / NOT GIVEN]</span>' : '');
          return `
            <div class="preview-q-card">
              <b>Câu ${num}.</b> ${q.text || q.q || (isListening ? '(Điền đáp án / Chọn phương án đúng)' : '(Nối thông tin / Chọn phương án đúng)')}${typeTag}
              ${optsHtml}
            </div>
          `;
        }).join('');
      }

      return `
        <div style="margin-bottom:22px;">
          <div style="background:#FDF2F2; border-left:4px solid #8B1518; border-radius:10px; padding:9px 14px; font-size:15px; font-weight:900; color:#8B1518; margin-bottom:6px;">
            ${g.title || ''}
          </div>
          ${g.instructions ? `<div style="font-size:13.5px; color:#475569; margin:6px 0 12px 0; line-height:1.6; font-style:italic;">${g.instructions}</div>` : ''}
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
  // TAB 1: FULL READING (3 PASSAGES · 40 CÂU THẬT CAM 21 TEST 4)
  // =========================================================================
  async renderReadingTab(mount) {
    mount.innerHTML = `<div class="trial-card" style="text-align:center; padding:34px; font-weight:800;">⏳ Đang nạp Passage ${this.readingIdx + 1}/3 (Cambridge 21 Test 4)...</div>`;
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
          <h3>📖 LUẬT THI THẬT — IELTS ACADEMIC READING (60 PHÚT · 40 CÂU HỎI · CAMBRIDGE 21)</h3>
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
            <div style="font-size:11.5px; font-weight:900; color:#8B1518; margin-bottom:8px;">📄 BÀI ĐỌC THẬT CAM 21 (${pData.title || `Passage ${this.readingIdx + 1}`})</div>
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

        <div style="display:flex; justify-content:flex-end; margin-top:16px;">
          <button type="button" onclick="window.diagTrialTour.switchTab('listening')" class="btn-3d btn-3d-blue" style="padding:11px 22px;">
            Xong Reading ➔ Xem tiếp 2. Listening &rarr;
          </button>
        </div>
      </div>
    `;
  }

  selectReadingPassage(idx) {
    this.readingIdx = idx;
    this.renderActiveTab();
  }

  // =========================================================================
  // TAB 2: FULL LISTENING (4 PARTS · 40 CÂU THẬT CAM 21 + NGHE THỬ 4 NẤC)
  // =========================================================================
  async renderListeningTab(mount) {
    mount.innerHTML = `<div class="trial-card" style="text-align:center; padding:34px; font-weight:800;">⏳ Đang nạp Listening Part ${this.listeningIdx + 1}/4 (Cambridge 21 Test 4)...</div>`;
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
      'Part 2 (Câu 11–20 · Thông báo & Nối ý)',
      'Part 3 (Câu 21–30 · Thảo luận học thuật)',
      'Part 4 (Câu 31–40 · Bài giảng đại học)'
    ];
    const doneKeys = Object.keys(this.quickSubmitted);

    mount.innerHTML = `
      <div class="trial-card">
        <div class="rule-banner" style="background:#F0F9FF; border-color:#7DD3FC; border-left-color:#0284C7;">
          <h3>🎧 LUẬT THI THẬT — IELTS LISTENING (~30 PHÚT · 40 CÂU · NGHE DUY NHẤT 1 LẦN · CAMBRIDGE 21)</h3>
          <div class="rule-grid">
            <div class="rule-chip">🔊 <b>Chỉ nghe ĐÚNG 1 LẦN:</b> Audio chạy liên tục qua cả 4 Parts (~30 phút), <b>không dừng, không tua lại</b>. Lỡ mất câu nào phải bỏ qua bám câu kế ngay.</div>
            <div class="rule-chip">📈 <b>4 nấc độ khó tăng vọt:</b> Part 1 (điền từ đời sống) ➔ Part 2 (độc thoại/bẫy thông tin) ➔ Part 3 (tranh luận học thuật đổi ý liên tục) ➔ Part 4 (bài giảng đại học).</div>
            <div class="rule-chip">✍️ <b>Chính tả & Số từ:</b> Tự gõ tiếng Anh — sai 1 chữ cái hoặc thừa số từ quy định (VD: <i>ONE WORD ONLY</i>) là mất sạch điểm câu đó.</div>
          </div>
        </div>

        <!-- THANH KÊU GỌI LÀM THỬ 4 NẤC NGHE THỰC CHIẾN (1 LẦN NGHE · KHÔNG TUA) -->
        <div style="background:linear-gradient(135deg, #FFF7ED, #FFEDD5); border:2.5px solid #FB923C; border-radius:16px; padding:14px 18px; margin-bottom:16px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
          <div>
            <b style="font-size:15px; color:#9A3412;">⚡ Nghe thử thực chiến 4 nấc (đúng chuẩn 1 lần nghe · không tua · cắt giữa chừng câu!)</b>
            <div style="font-size:12.5px; color:#7C2D12; font-weight:700; margin-top:3px;">
              Thử tai trực tiếp từ <b>Nấc 1 (A2 Trắc nghiệm)</b> ➔ <b>Nấc 2 (Cam 21 Part 1)</b> ➔ <b>Nấc 3 (Cam 21 Part 3)</b> ➔ <b>Nấc 4 (Cam 21 Part 4 Lecture)</b> với câu hỏi tiếng Anh thật!
              ${doneKeys.length > 0 ? ` <span style="background:#DCFCE7; color:#166534; padding:2px 8px; border-radius:999px;">✓ Đã thử ${doneKeys.length}/4 nấc</span>` : ''}
            </div>
          </div>
          <button type="button" onclick="window.diagTrialTour.openQuickListenModal('a2')" class="btn-3d btn-3d-red" style="background:#EA580C; border-bottom-color:#9A3412; padding:11px 20px;">
            ▶ NGHE THỬ 4 NẤC THỰC CHIẾN &rarr;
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
            <b style="font-size:14px; color:#0369A1;">📋 ĐỀ NGHE THẬT CAM 21: ${lData.title || `Part ${this.listeningIdx + 1}`}</b>
            <span style="font-size:11.5px; font-weight:800; color:#64748B;">(Đây là toàn bộ câu hỏi em phải vừa đọc vừa nghe trong phòng thi)</span>
          </div>
          ${qHtml}
        </div>

        <div style="display:flex; justify-content:flex-end; margin-top:16px;">
          <button type="button" onclick="window.diagTrialTour.switchTab('writing')" class="btn-3d btn-3d-blue" style="padding:11px 22px;">
            Xong Listening ➔ Xem tiếp 3. Writing &rarr;
          </button>
        </div>
      </div>
    `;
  }

  selectListeningPart(idx) {
    this.listeningIdx = idx;
    this.renderActiveTab();
  }

  // =========================================================================
  // MODAL NGHE THỬ 4 NẤC (1 LẦN NGHE KHÔNG TUA · CÂU HỎI TIẾNG ANH THẬT)
  // =========================================================================
  stopQuickAudio() {
    if (this._activeAudioEl) {
      try { this._activeAudioEl.pause(); } catch (e) {}
      this._activeAudioEl = null;
    }
    const replayEl = document.getElementById('quickReplayAudioEl');
    if (replayEl) {
      try { replayEl.pause(); } catch (e) {}
    }
  }

  openQuickListenModal(sampleKey = 'a2') {
    this.activeQuickKey = sampleKey;
    const modal = document.getElementById('trialQuickListenModal');
    if (!modal) return;
    modal.style.display = 'flex';
    this.renderQuickListenModalBody();
  }

  closeQuickListenModal() {
    this.stopQuickAudio();
    const modal = document.getElementById('trialQuickListenModal');
    if (modal) modal.style.display = 'none';
    this.updateDecisionSummary();
    if (this.activeTab === 'listening') this.renderActiveTab();
  }

  switchQuickListenSample(key) {
    this.stopQuickAudio();
    this.activeQuickKey = key;
    this.renderQuickListenModalBody();
  }

  formatSec(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  startOneShotPlay(key) {
    const item = QUICK_LISTEN_SAMPLES.find(s => s.key === key);
    if (!item) return;
    if (this.quickPlayState[key] === 'playing' || this.quickPlayState[key] === 'finished') return;

    this.stopQuickAudio();
    const aud = new Audio(item.audioUrl);
    aud.preload = 'auto';
    this._activeAudioEl = aud;
    this.quickPlayState[key] = 'playing';

    const btn = document.getElementById('btnOneShotPlay');
    const fill = document.getElementById('oneShotProgressFill');
    const timeLbl = document.getElementById('oneShotTimeLabel');
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '🔊 ĐANG PHÁT... (NGHE 1 LẦN · KHÔNG DỪNG / KHÔNG TUA)';
      btn.style.background = '#EA580C';
    }

    aud.ontimeupdate = () => {
      if (this.activeQuickKey !== key) return;
      const dur = aud.duration || 1;
      const pct = Math.min(100, (aud.currentTime / dur) * 100);
      if (fill) fill.style.width = `${pct}%`;
      if (timeLbl) timeLbl.textContent = `${this.formatSec(aud.currentTime)} / ${this.formatSec(dur)}`;
    };

    aud.onended = () => {
      this.quickPlayState[key] = 'finished';
      if (this.activeQuickKey !== key) return;
      if (fill) fill.style.width = '100%';
      if (btn) {
        btn.disabled = true;
        btn.innerHTML = '✓ ĐÃ PHÁT XONG 1 LẦN — BẤM "NỘP & CHẤM" ĐỂ XEM ĐÁP ÁN & NGHE LẠI';
        btn.style.background = '#475569';
      }
    };

    aud.onerror = () => {
      this.quickPlayState[key] = 'idle';
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '▶ THỬ PHÁT LẠI AUDIO';
      }
      showToast('⚠️ Không tải được audio mẫu, em bấm thử lại nhé!');
    };

    aud.play().catch(() => {
      this.quickPlayState[key] = 'idle';
      if (btn) btn.disabled = false;
    });
  }

  onGapInput(qId, val) {
    this.quickAnswers[qId] = val;
  }

  onMcqSelect(qId, optKey) {
    const item = QUICK_LISTEN_SAMPLES.find(s => s.key === this.activeQuickKey);
    if (!item || this.quickSubmitted[item.key]) return;
    this.quickAnswers[qId] = optKey;
    // Update selected visuals without resetting playing audio!
    document.querySelectorAll(`[data-mcq-qid="${qId}"]`).forEach(el => {
      el.classList.toggle('is-selected', el.getAttribute('data-mcq-opt') === optKey);
    });
  }

  submitQuickLevel(key) {
    const item = QUICK_LISTEN_SAMPLES.find(s => s.key === key);
    if (!item) return;
    this.stopQuickAudio();

    let correct = 0;
    const details = {};
    item.questions.forEach(q => {
      const raw = String(this.quickAnswers[q.id] || '').trim();
      let isOk = false;
      if (item.type === 'gap') {
        const norm = raw.toLowerCase().replace(/[.,!?;:"'()]/g, '').replace(/\s+/g, ' ');
        isOk = (q.answers || []).some(a => a.toLowerCase() === norm);
      } else {
        isOk = raw.toUpperCase() === String(q.answer).toUpperCase();
      }
      if (isOk) correct++;
      details[q.id] = { raw, isOk };
    });

    this.quickSubmitted[key] = { correct, total: item.questions.length, details };
    this.quickPlayState[key] = 'finished';
    this.renderQuickListenModalBody();
  }

  renderQuickListenModalBody() {
    const modal = document.getElementById('trialQuickListenModal');
    if (!modal) return;
    const item = QUICK_LISTEN_SAMPLES.find(s => s.key === this.activeQuickKey) || QUICK_LISTEN_SAMPLES[0];
    const submitted = this.quickSubmitted[item.key] || null;
    const playState = this.quickPlayState[item.key] || 'idle';

    const tabsHtml = QUICK_LISTEN_SAMPLES.map(s => {
      const active = s.key === item.key;
      const res = this.quickSubmitted[s.key];
      const badgeMark = res ? ` (${res.correct}/${res.total})` : '';
      return `
        <button type="button" onclick="window.diagTrialTour.switchQuickListenSample('${s.key}')" style="flex:1; min-width:145px; padding:9px 10px; border-radius:12px; border:2px solid ${active ? s.color : 'var(--diag-border)'}; background:${active ? '#EFF6FF' : 'var(--diag-surface)'}; color:${active ? s.color : 'var(--diag-text)'}; font-family:inherit; font-size:12px; font-weight:900; cursor:pointer; text-align:center;">
          ${s.shortLabel}${badgeMark}
        </button>
      `;
    }).join('');

    // Audio box: Trước khi nộp -> nút One-shot 1 lần không tua; Sau khi nộp -> mở full audio controls để nghe lại đối chiếu!
    let audioBoxHtml = '';
    if (!submitted) {
      const btnLabel = playState === 'finished'
        ? '✓ ĐÃ PHÁT XONG 1 LẦN — BẤM "NỘP & CHẤM" BÊN DƯỚI ĐỂ XEM ĐÁP ÁN'
        : '▶ BẮT ĐẦU NGHE 1 LẦN DUY NHẤT (KHÔNG TUA · ' + item.durationLabel + ')';
      const btnDisabled = playState === 'finished' ? 'disabled' : '';
      const btnBg = playState === 'finished' ? '#475569' : item.color;
      audioBoxHtml = `
        <div style="background:var(--diag-subsurface); border:2px solid ${item.color}; border-radius:14px; padding:14px 16px; margin-bottom:14px;">
          <div style="font-size:12.5px; font-weight:800; color:${item.color}; margin-bottom:8px;">${item.badge}</div>
          <div style="font-size:12.5px; color:var(--diag-text); font-weight:600; margin-bottom:10px; line-height:1.5;">${item.desc}</div>
          <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap;">
            <button type="button" id="btnOneShotPlay" ${btnDisabled} onclick="window.diagTrialTour.startOneShotPlay('${item.key}')" class="btn-3d" style="background:${btnBg}; color:#FFF; border-bottom:4px solid rgba(0,0,0,0.25); flex:1; min-width:240px;">
              ${btnLabel}
            </button>
            <span id="oneShotTimeLabel" style="font-size:13px; font-weight:900; color:#334155; font-variant-numeric:tabular-nums;">0:00 / ${item.durationLabel}</span>
          </div>
          <div class="oneshot-track"><div id="oneShotProgressFill" class="oneshot-fill" style="width:${playState === 'finished' ? '100%' : '0%'};"></div></div>
          <div style="font-size:11.5px; color:#64748B; font-weight:700; margin-top:7px;">
            ⚠️ <b>Lưu ý giống phòng thi:</b> Audio cắt ngay giữa câu đang nói dở (không có câu mở đầu) và chỉ chạy đúng 1 lượt — hãy đọc lướt các câu hỏi bên dưới trước khi bấm ▶!
          </div>
        </div>
      `;
    } else {
      audioBoxHtml = `
        <div style="background:#F0FDF4; border:2px solid #86EFAC; border-radius:14px; padding:13px 16px; margin-bottom:14px;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
            <b style="font-size:14px; color:#166534;">📊 Kết quả ${item.shortLabel}: ${submitted.correct}/${submitted.total} câu đúng</b>
            <span style="font-size:11.5px; font-weight:800; color:#15803D;">🔓 Đã mở thanh tua để em nghe lại đối chiếu!</span>
          </div>
          <audio id="quickReplayAudioEl" controls preload="auto" src="${item.audioUrl}" style="width:100%; height:38px;"></audio>
          <div style="margin-top:8px; font-size:12px; color:#334155; background:#FFFFFF; border:1px solid #BBF7D0; border-radius:9px; padding:8px 11px; line-height:1.55;">
            <b>📝 Trích đoạn Transcript chính:</b> ${item.transcriptNote}
          </div>
        </div>
      `;
    }

    // Questions block (100% English)
    let questionsHtml = '';
    if (item.type === 'gap') {
      questionsHtml = item.questions.map(q => {
        const val = this.quickAnswers[q.id] || '';
        const det = submitted ? submitted.details[q.id] : null;
        const cls = det ? (det.isOk ? 'is-correct' : 'is-wrong') : '';
        const fbHtml = det ? `
          <div style="margin-top:7px; font-size:12.5px; font-weight:700; color:${det.isOk ? '#166534' : '#991B1B'}; background:${det.isOk ? '#DCFCE7' : '#FEE2E2'}; padding:7px 11px; border-radius:9px; line-height:1.5;">
            ${det.isOk ? '✅ Chính xác!' : `❌ Chưa đúng — Đáp án chuẩn: <b>${q.displayAnswer}</b>`}<br>
            💡 ${q.explain}
          </div>
        ` : '';
        return `
          <div class="preview-q-card" style="padding:13px 15px;">
            <div style="font-size:14px; font-weight:700; line-height:2.1; color:var(--diag-text);">
              <b>Q${q.num}.</b> ${q.before}
              <input type="text" class="trial-gap-input ${cls}" value="${val.replace(/"/g, '&quot;')}" ${submitted ? 'disabled' : ''} placeholder="Gõ từ tiếng Anh..." autocomplete="off" spellcheck="false" oninput="window.diagTrialTour.onGapInput('${q.id}', this.value)">
              ${q.after}
            </div>
            ${fbHtml}
          </div>
        `;
      }).join('');
    } else {
      questionsHtml = item.questions.map(q => {
        const chosen = this.quickAnswers[q.id] || '';
        const det = submitted ? submitted.details[q.id] : null;
        const optsHtml = q.options.map(o => {
          let cls = '';
          if (det) {
            if (o.key === q.answer) cls = 'is-correct';
            else if (o.key === chosen && !det.isOk) cls = 'is-wrong';
          } else if (chosen === o.key) {
            cls = 'is-selected';
          }
          return `
            <div class="trial-mcq-opt ${cls}" data-mcq-qid="${q.id}" data-mcq-opt="${o.key}" onclick="window.diagTrialTour.onMcqSelect('${q.id}', '${o.key}')">
              <span>${o.text}</span>
            </div>
          `;
        }).join('');
        const fbHtml = det ? `
          <div style="margin-top:8px; font-size:12.5px; font-weight:700; color:${det.isOk ? '#166534' : '#991B1B'}; background:${det.isOk ? '#DCFCE7' : '#FEE2E2'}; padding:7px 11px; border-radius:9px; line-height:1.5;">
            ${det.isOk ? '✅ Chính xác!' : `❌ Chưa đúng — Đáp án là <b>${q.answer}</b>`}<br>
            💡 ${q.explain}
          </div>
        ` : '';
        return `
          <div class="preview-q-card" style="padding:13px 15px;">
            <div style="font-size:14px; font-weight:900; margin-bottom:9px; color:var(--diag-text);">Q${q.num}. ${q.text}</div>
            <div style="display:flex; flex-direction:column; gap:7px;">${optsHtml}</div>
            ${fbHtml}
          </div>
        `;
      }).join('');
    }

    // Next level button helper
    const idx = QUICK_LISTEN_SAMPLES.findIndex(s => s.key === item.key);
    const nextSample = QUICK_LISTEN_SAMPLES[idx + 1] || null;

    modal.innerHTML = `
      <div class="boost-modal-shell" style="max-width:790px; max-height:92vh;">
        <div style="padding:14px 20px; background:linear-gradient(135deg, #0284C7, #0369A1); color:#FFF; display:flex; justify-content:space-between; align-items:center;">
          <div>
            <div style="font-size:11px; font-weight:900; opacity:0.9;">🎧 THỬ TAI THỰC CHIẾN 4 NẤC (A2 TRẮC NGHIỆM ➔ CAMBRIDGE 21 TEST 4)</div>
            <h3 style="margin:2px 0 0 0; font-size:17px; font-weight:900; color:#FFFFFF !important;">Tự đo sức nghe qua 4 nấc — 100% câu hỏi tiếng Anh thật</h3>
          </div>
          <button type="button" onclick="window.diagTrialTour.closeQuickListenModal()" style="background:rgba(255,255,255,0.2); color:#FFF; border:none; width:32px; height:32px; border-radius:50%; font-weight:900; cursor:pointer;">✕</button>
        </div>

        <div style="padding:16px 20px; overflow-y:auto;">
          <div style="display:flex; gap:7px; flex-wrap:wrap; margin-bottom:14px;">${tabsHtml}</div>

          ${audioBoxHtml}

          <div style="background:var(--diag-surface); border:1.5px solid var(--diag-border); border-radius:14px; padding:14px 16px; margin-bottom:14px;">
            <div style="font-size:12px; font-weight:900; color:#8B1518; text-transform:uppercase; margin-bottom:10px;">
              📋 ${item.instruction}
            </div>
            ${questionsHtml}
          </div>

          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
            <button type="button" onclick="window.diagTrialTour.closeQuickListenModal()" class="btn-3d btn-3d-white" style="padding:9px 16px; font-size:12.5px;">
              Đóng, quay lại xem đề
            </button>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              ${!submitted ? `
                <button type="button" onclick="window.diagTrialTour.submitQuickLevel('${item.key}')" class="btn-3d btn-3d-green" style="padding:10px 20px; font-size:13px;">
                  ✓ Nộp & Chấm ${item.shortLabel}
                </button>
              ` : (nextSample ? `
                <button type="button" onclick="window.diagTrialTour.switchQuickListenSample('${nextSample.key}')" class="btn-3d btn-3d-blue" style="padding:10px 20px; font-size:13px;">
                  Thử tiếp ${nextSample.shortLabel} &rarr;
                </button>
              ` : `
                <button type="button" onclick="window.diagTrialTour.closeQuickListenModal()" class="btn-3d btn-3d-purple" style="padding:10px 20px; font-size:13px;">
                  ✓ Hoàn thành cả 4 nấc — Xem tiếp đề &rarr;
                </button>
              `)}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  updateDecisionSummary() {
    const line = document.getElementById('trialListeningSummaryLine');
    if (!line) return;
    const done = QUICK_LISTEN_SAMPLES.filter(s => this.quickSubmitted[s.key]);
    if (done.length === 0) return;
    const summary = done.map(s => {
      const r = this.quickSubmitted[s.key];
      const icon = r.correct === r.total ? '✅' : (r.correct > 0 ? '🟡' : '❌');
      return `${s.shortLabel}: ${icon} <b>${r.correct}/${r.total}</b>`;
    }).join(' • ');
    line.innerHTML = `🎧 Kết quả nghe thử thực chiến vừa rồi của em: ${summary} — dựa vào đây và cảm nhận đề Reading/Writing/Speaking vừa xem để chốt đúng 1 bài bên dưới nhé!`;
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
              <button type="button" onclick="window.diagTrialTour.switchTab('speaking')" class="btn-3d btn-3d-blue" style="padding:11px 22px;">
                Xong Writing ➔ Xem kỹ năng cuối: 4. Speaking &rarr;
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
            🎯 Xem xong Speaking rồi! Kéo xuống chọn mức thi ngay bên dưới ↓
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
