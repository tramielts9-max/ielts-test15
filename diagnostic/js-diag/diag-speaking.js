/**
 * diagnostic/js-diag/diag-speaking.js
 * PHÒNG THI SPEAKING CHẨN ĐOÁN — MÔ PHỎNG Y HỆT SPEAKING STUDIO / LUYỆN NÓI (TAKE-TEST MODE)
 * - Màn hình 1 (Pre-Test Setup): Xem cấu trúc câu hỏi + Chọn & Nghe thử Giọng Giám khảo + Bấm Bắt đầu phòng thi thật
 * - Màn hình 2 (Active Exam Room):
 *     + Thanh tiến độ PART + Câu 1/4 + chấm tròn tiến độ (● ○ ○ ○)
 *     + Giám khảo tự động đọc câu hỏi (Examiner Wave ▮▮▮), ẩn chữ như thi thật + nút [🔊 Nghe lại] & [Aa Hiện câu hỏi]
 *     + Part 2 Cue Card chia 2 cột (Đề Cue Card + Ghi chú nháp) + Đếm ngược 60s chuẩn bị + [Đã chuẩn bị xong]
 *     + Thanh ghi âm trực tiếp: chấm đỏ nhấp nháy + vòng đếm giây + [Ghi nhận câu trả lời Space] tự thu Audio thật (MediaRecorder) & nhảy sang câu kế tiếp
 * - Màn hình 3 (Completed Summary): Nghe lại giọng mình từng câu, thu lại nếu muốn, hoặc chuyển chế độ gõ dự phòng nếu máy không có micro
 * - Phiếu chấm AI kiểu Speaking Studio: Vòng Band Overall xanh ngọc, 4 pill tiêu chí, Transcript Diff (<del>➔<ins>), bản đồ phát âm /IPA/ bấm từng từ nghe đọc mẫu!
 */

import { diagAIService } from './diag-ai.js';
import { showToast } from '../../js/shared/ui-toast.js';

export class DiagSpeakingEngine {
  constructor(options = {}) {
    this.containerId = options.containerId || 'speakingQuestionsMount';
    this.testId = "test_01";
    this.isFullTest = false;
    this.isReviewMode = false;

    this.data = null;
    this.flatItems = [];       // [{ id, partNum, partTitle, isCueCard, text, subPrompts }]
    this.userAnswers = {};     // { [qId]: 'transcript text' }
    this.recordedAudios = {};  // { [qId]: { base64, mimeType, url, durationSec } }
    this.cueNotes = {};        // { [qId]: 'prep notes' }

    // Trạng thái phòng thi Take-Test
    this.viewMode = 'setup';   // 'setup' | 'active' | 'summary' | 'fallback_list'
    this.activeIdx = 0;
    this.activePhase = 'examiner'; // 'examiner' | 'prep' | 'recording'
    this.questionRevealed = false;
    this.selectedVoiceName = '';

    // MediaRecorder + SpeechRecognition + Timers
    this.speechRecognition = null;
    this.mediaRecorder = null;
    this.mediaStream = null;
    this.audioChunks = [];
    this.isRecording = false;
    this.recSeconds = 0;
    this.recInterval = null;
    this.prepSeconds = 60;
    this.prepInterval = null;
    this._spaceBound = false;
  }

  // =========================================================================
  // 1. NẠP DỮ LIỆU JSON & LÀM PHẲNG DANH SÁCH CÂU HỎI PHÒNG THI
  // =========================================================================
  async loadTestFromJson(jsonUrl) {
    try {
      const res = await fetch(`${jsonUrl}?t=${Date.now()}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      this.data = await res.json();
      this.testId = this.data.testId || this.testId;
    } catch (err) {
      console.warn("[DiagSpeakingEngine] Lỗi nạp JSON Speaking, dùng bộ dự phòng:", err);
      this.data = this.getFallbackData();
    }

    this.userAnswers = {};
    this.recordedAudios = {};
    this.cueNotes = {};
    this.viewMode = 'setup';
    this.activeIdx = 0;
    this.buildFlatItems();
    return true;
  }

  buildFlatItems() {
    this.flatItems = [];
    (this.data?.parts || []).forEach(part => {
      if (Array.isArray(part.questions)) {
        part.questions.forEach((q, idx) => {
          this.flatItems.push({
            id: q.id || `spk_q_${part.partNum}_${idx + 1}`,
            partNum: part.partNum || 1,
            partTitle: part.title || `Part ${part.partNum || 1}`,
            isCueCard: false,
            text: q.text || `Question ${idx + 1}`,
            subPrompts: []
          });
        });
      }
      if (part.cueCard) {
        const cue = part.cueCard;
        this.flatItems.push({
          id: cue.id || `spk_cue_${part.partNum || 2}`,
          partNum: part.partNum || 2,
          partTitle: part.title || 'Part 2: Cue Card',
          isCueCard: true,
          text: cue.prompt || '',
          subPrompts: cue.subPrompts || []
        });
      }
    });
  }

  getFallbackData() {
    return {
      testId: this.testId,
      title: "Speaking Diagnostic",
      parts: [
        {
          partNum: 1,
          title: "Part 1: Phản xạ giao tiếp",
          questions: [
            { id: "diag_spk_fb_1", num: 1, text: "Do you work or are you a student? What do you like most about your studies or career?" },
            { id: "diag_spk_fb_2", num: 2, text: "How often do you use English in your daily life or studies?" },
            { id: "diag_spk_fb_3", num: 3, text: "What is your favorite way to relax after a stressful day?" },
            { id: "diag_spk_fb_4", num: 4, text: "Do you prefer studying alone or with a group of friends? Why?" }
          ]
        }
      ]
    };
  }

  init(isFullTest = false, testId = 'test_01') {
    this.isFullTest = isFullTest;
    this.testId = testId;
    this.initSpeechRecognition();
    this.bindSpacebarShortcut();
  }

  bindSpacebarShortcut() {
    if (this._spaceBound) return;
    this._spaceBound = true;
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'Space' || this.isReviewMode) return;
      const tag = (document.activeElement?.tagName || '').toLowerCase();
      if (tag === 'textarea' || tag === 'input' || tag === 'select') return;
      const sec = document.getElementById('section_speaking') || document.getElementById('section_ft_speaking');
      if (sec && sec.style.display === 'none') return;
      if (this.viewMode === 'active' && this.activePhase === 'recording') {
        e.preventDefault();
        this.submitActiveAnswer();
      }
    });
  }

  getEnglishVoices() {
    if (!('speechSynthesis' in window)) return [];
    const all = window.speechSynthesis.getVoices() || [];
    const en = all.filter(v => /^en/i.test(v.lang));
    return en.length > 0 ? en : all;
  }

  speakText(text, onEnd = null) {
    if (!('speechSynthesis' in window)) {
      if (typeof onEnd === 'function') setTimeout(onEnd, 400);
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(String(text || ''));
      const voices = this.getEnglishVoices();
      const chosen = voices.find(v => v.name === this.selectedVoiceName)
        || voices.find(v => /en-GB|en-US/i.test(v.lang) && /Natural|Google|Samantha|Daniel/i.test(v.name))
        || voices[0];
      if (chosen) utter.voice = chosen;
      utter.lang = chosen?.lang || 'en-GB';
      utter.rate = 0.96;
      if (typeof onEnd === 'function') {
        let called = false;
        const done = () => { if (!called) { called = true; onEnd(); } };
        utter.onend = done;
        utter.onerror = done;
        // Safety fallback nếu trình duyệt chặn autoplay TTS
        setTimeout(done, Math.max(3500, Math.min(12000, String(text || '').length * 75)));
      }
      window.speechSynthesis.speak(utter);
    } catch (e) {
      if (typeof onEnd === 'function') setTimeout(onEnd, 400);
    }
  }

  previewExaminerVoice() {
    const sel = document.getElementById('diagVoiceSelect');
    if (sel) this.selectedVoiceName = sel.value;
    this.speakText("Hello! Welcome to your IELTS Speaking test. Please speak clearly and naturally.");
  }

  speakSingleWord(word) {
    this.speakText(String(word || '').replace(/[^a-zA-Z' -]/g, ''));
  }

  // =========================================================================
  // 2. RENDER GIAO DIỆN PHÒNG THI (MÔ PHỎNG Y HỆT LUYỆN NÓI)
  // =========================================================================
  getMount() {
    return document.getElementById('speakingQuestionsMount')
      || document.getElementById('ftSpeakingMount')
      || document.getElementById(this.containerId)
      || document.getElementById('section_speaking');
  }

  render() {
    const mount = this.getMount();
    if (!mount) return;
    if (!this.data) {
      this.data = this.getFallbackData();
      this.buildFlatItems();
    }

    let inner = '';
    if (this.viewMode === 'active') {
      inner = this.buildActiveRoomHtml();
    } else if (this.viewMode === 'summary' || this.isReviewMode) {
      inner = this.buildSummaryRoomHtml();
    } else if (this.viewMode === 'fallback_list') {
      inner = this.buildFallbackManualListHtml();
    } else {
      inner = this.buildSetupRoomHtml();
    }

    // Giữ nguyên phiếu AI nếu đã chấm
    const existingAiHtml = document.getElementById('inlineSpeakingAiMount')?.innerHTML || '';
    mount.innerHTML = `${inner}<div id="inlineSpeakingAiMount">${existingAiHtml}</div>`;

    if (this.viewMode === 'setup') {
      this.populateVoiceDropdown();
    }
    this.ensureSubmitButtonExists();
  }

  populateVoiceDropdown() {
    const sel = document.getElementById('diagVoiceSelect');
    if (!sel) return;
    const fill = () => {
      const voices = this.getEnglishVoices();
      if (voices.length === 0) {
        sel.innerHTML = `<option value="">Giọng tiếng Anh mặc định (en-GB)</option>`;
        return;
      }
      sel.innerHTML = voices.slice(0, 12).map(v =>
        `<option value="${v.name}" ${v.name === this.selectedVoiceName ? 'selected' : ''}>${v.name} (${v.lang})</option>`
      ).join('');
      if (!this.selectedVoiceName && voices[0]) this.selectedVoiceName = voices[0].name;
    };
    fill();
    if ('speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = fill;
    }
  }

  // --- MÀN HÌNH 1: PRE-TEST SETUP (Y HỆT LUYỆN NÓI #takeTestSetup) ---
  buildSetupRoomHtml() {
    const answeredCount = this.flatItems.filter(it => !!(this.userAnswers[it.id] || this.recordedAudios[it.id])).length;
    return `
      <div class="dspk-card">
        <div style="text-align:center; margin-bottom:20px;">
          <span style="font-size:11.5px; font-weight:900; background:#FDF2F2; color:#8B1518; border:1.5px solid #F8B4B7; padding:4px 12px; border-radius:999px;">
            🎙️ PHÒNG THI SPEAKING MÔ PHỎNG CHUẨN IELTS (GIỐNG LUYỆN NÓI)
          </span>
          <h3 style="margin:8px 0 4px 0; font-size:21px; font-weight:900; color:var(--diag-text);">
            ${this.data.title || 'Phòng Phỏng Vấn Speaking'}
          </h3>
          <div style="font-size:13px; color:var(--diag-muted); font-weight:700;">
            Giám khảo ảo sẽ hỏi từng câu một, thu âm thật bằng Micro để đánh giá chuẩn phát âm /IPA/ và độ trôi chảy.
          </div>
        </div>

        <div class="dspk-setup-grid">
          <div>
            <div style="font-size:12.5px; font-weight:900; color:#8B1518; margin-bottom:8px; text-transform:uppercase;">
              📋 Nội dung phỏng vấn (${this.flatItems.length} câu hỏi):
            </div>
            ${this.flatItems.map((it, idx) => {
              const done = !!(this.userAnswers[it.id] || this.recordedAudios[it.id]);
              return `
                <div class="dspk-q-preview-row">
                  <span class="dspk-q-num" style="${done ? 'background:#DCFCE7; color:#166534;' : ''}">${done ? '✓' : idx + 1}</span>
                  <div style="flex:1;">
                    <span style="font-size:11px; font-weight:900; color:#0284C7; margin-right:6px;">PART ${it.partNum}</span>
                    <span>${it.isCueCard ? `Cue Card: ${it.text}` : `Câu hỏi phỏng vấn số ${idx + 1} (Ẩn trước khi thi như phòng thi thật)`}</span>
                  </div>
                </div>
              `;
            }).join('')}
          </div>

          <div class="dspk-voice-box">
            <label style="font-size:13px; font-weight:900; color:var(--diag-text);">🔊 Chọn Giọng Giám Khảo:</label>
            <div style="display:flex; gap:8px; align-items:center;">
              <button type="button" class="dspk-play-circle" onclick="window.diagSpeakingEngine.previewExaminerVoice()" title="Nghe thử giọng giám khảo">▶</button>
              <select id="diagVoiceSelect" onchange="window.diagSpeakingEngine.selectedVoiceName=this.value" style="flex:1; padding:9px 12px; border-radius:12px; border:1.5px solid var(--diag-border); font-size:13px; font-weight:700; background:var(--diag-surface); color:var(--diag-text);"></select>
            </div>
            <div style="font-size:12px; color:var(--diag-muted); line-height:1.55; margin-top:4px;">
              • Đeo tai nghe hoặc nói gần Micro máy tính để hệ thống thu rõ âm cuối (/s/, /t/, /d/).<br>
              • Có thể bấm phím <b>Space</b> để kết thúc câu trả lời và chuyển ngay sang câu kế tiếp.
            </div>
          </div>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-top:20px;">
          <button type="button" onclick="window.diagSpeakingEngine.switchToFallbackList()" class="dspk-mini-pill">
            ⌨️ Máy không có Micro? Chuyển chế độ gõ tay
          </button>

          <div style="display:flex; gap:10px; flex-wrap:wrap;">
            ${answeredCount > 0 ? `
              <button type="button" onclick="window.diagSpeakingEngine.openSummaryView()" class="btn-3d btn-3d-white" style="padding:10px 16px; font-size:13px;">
                🎧 Xem lại ${answeredCount}/${this.flatItems.length} câu đã thu
              </button>
            ` : ''}
            <button type="button" onclick="window.diagSpeakingEngine.beginExamRoom(0)" class="btn-3d btn-3d-red" style="padding:12px 26px; font-size:14.5px;">
              🎙️ BẮT ĐẦU PHÒNG THI NÓI &rarr;
            </button>
          </div>
        </div>
      </div>
    `;
  }

  // --- MÀN HÌNH 2: ACTIVE EXAM ROOM (Y HỆT LUYỆN NÓI #takeTestActive) ---
  buildActiveRoomHtml() {
    const item = this.flatItems[this.activeIdx];
    if (!item) return this.buildSummaryRoomHtml();

    const dotsHtml = this.flatItems.map((it, idx) => {
      const isDone = !!(this.userAnswers[it.id] || this.recordedAudios[it.id]);
      const cls = idx === this.activeIdx ? 'active' : (isDone ? 'done' : '');
      return `<span class="dspk-dot ${cls}"></span>`;
    }).join('');

    let centerHtml = '';
    if (item.isCueCard) {
      centerHtml = `
        <div class="dspk-p2-grid">
          <div style="background:#FFFDF7; border:2px solid #FCD34D; border-radius:16px; padding:16px;">
            <div style="font-size:11.5px; font-weight:900; color:#B45309; margin-bottom:6px;">📌 PART 2 CUE CARD</div>
            <div style="font-size:15.5px; font-weight:900; color:#78350F; margin-bottom:8px;">${item.text}</div>
            <div style="font-size:12.5px; font-weight:800; color:#92400E;">You should say:</div>
            <ul style="margin:4px 0 0 18px; padding:0; font-size:13px; color:#78350F; line-height:1.65;">
              ${(item.subPrompts || []).map(sp => `<li>${sp}</li>`).join('')}
            </ul>
          </div>
          <textarea id="dspkCueNotesInput" class="diag-textarea" style="height:100%; min-height:185px; margin-top:0;" placeholder="Ghi chú từ khóa chuẩn bị 60s ở đây (không chấm điểm)..." oninput="window.diagSpeakingEngine.cueNotes['${item.id}']=this.value">${this.cueNotes[item.id] || ''}</textarea>
        </div>
      `;
    } else {
      centerHtml = `
        <div class="dspk-stage-body">
          <p style="font-size:13.5px; color:var(--diag-muted); font-weight:700; margin:0 0 12px 0;">
            *Lắng nghe Giám khảo hỏi, trả lời tự nhiên bằng tiếng Anh, sau đó nhấn <b>Ghi nhận câu trả lời</b> để qua câu tiếp theo.
          </p>
          <div style="display:flex; gap:10px; flex-wrap:wrap; justify-content:center;">
            <button type="button" class="dspk-mini-pill" onclick="window.diagSpeakingEngine.replayActiveQuestion()">🔊 Nghe lại câu hỏi</button>
            <button type="button" class="dspk-mini-pill" onclick="window.diagSpeakingEngine.toggleRevealQuestion()">
              ${this.questionRevealed ? '🙈 Ẩn chữ câu hỏi' : 'Aa Hiện chữ câu hỏi'}
            </button>
          </div>
          <div id="dspkRevealedBox" class="dspk-revealed-q" style="display:${this.questionRevealed ? 'block' : 'none'};">
            "${item.text}"
          </div>
          <div id="dspkLiveTranscriptPreview" style="margin-top:12px; font-size:12.5px; color:var(--diag-muted); font-style:italic; max-width:640px;">
            ${this.userAnswers[item.id] ? `📝 Đang nhận giọng: "${this.userAnswers[item.id]}"` : ''}
          </div>
        </div>
      `;
    }

    let bottomHtml = '';
    if (this.activePhase === 'examiner') {
      bottomHtml = `
        <div style="display:flex; align-items:center; gap:10px; font-weight:800; color:#8B1518;">
          <span style="letter-spacing:2px; font-weight:900;">▮▮▮</span> Giám khảo đang đọc câu hỏi...
        </div>
        <button type="button" onclick="window.diagSpeakingEngine.forceStartRecording()" class="dspk-mini-pill">
          ⏭ Bắt đầu nói ngay
        </button>
      `;
    } else if (this.activePhase === 'prep') {
      bottomHtml = `
        <div style="font-size:14px; font-weight:800; color:#B45309;">
          ⏳ Đang có <b id="dspkPrepSecLabel">${this.prepSeconds}</b> giây để chuẩn bị ghi chú Part 2...
        </div>
        <button type="button" onclick="window.diagSpeakingEngine.finishPrepAndRecord()" class="btn-3d btn-3d-blue" style="padding:10px 20px; font-size:13px;">
          🎙️ Đã chuẩn bị xong — Bắt đầu nói
        </button>
      `;
    } else {
      bottomHtml = `
        <div style="display:flex; flex-direction:column; gap:4px;">
          <div style="display:flex; align-items:center; gap:10px; font-weight:800; color:#DC2626;">
            <span class="dspk-red-dot"></span> <span id="dspkRecStatusText">Đang ghi âm giọng thật...</span>
          </div>
          <div id="dspkMicWarnInline" style="display:none; font-size:12px; font-weight:800; color:#B45309; background:#FEF3C7; border:1px solid #FCD34D; padding:4px 9px; border-radius:8px;">
            ⚠️ Chưa nhận được tín hiệu Micro — kiểm tra quyền Micro hoặc bấm "Chuyển sang gõ tay" ở góc trên.
          </div>
        </div>
        <div class="dspk-rec-ring" id="dspkRecTimerRing">${this.recSeconds}s</div>
        <button type="button" onclick="window.diagSpeakingEngine.submitActiveAnswer()" class="btn-3d btn-3d-red" style="padding:11px 22px; font-size:13.5px;">
          Ghi nhận câu trả lời <span style="background:rgba(255,255,255,0.22); border-radius:6px; padding:1px 7px; font-size:11px;">Space</span>
        </button>
      `;
    }

    return `
      <div class="dspk-card">
        <div class="dspk-active-top">
          <div style="display:flex; align-items:center; gap:12px; flex-wrap:wrap;">
            <span style="background:#FDF2F2; color:#8B1518; border:1.5px solid #F8B4B7; font-size:12px; font-weight:900; padding:3px 10px; border-radius:999px;">PART ${item.partNum}</span>
            <b style="font-size:14px;">Câu ${this.activeIdx + 1}/${this.flatItems.length}</b>
            <div class="dspk-dots">${dotsHtml}</div>
          </div>
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            <button type="button" onclick="window.diagSpeakingEngine.switchToFallbackList()" class="dspk-mini-pill" title="Chuyển sang gõ câu trả lời nếu máy không có Micro">
              ⌨️ Chuyển sang gõ tay
            </button>
            <button type="button" onclick="window.diagSpeakingEngine.exitActiveRoom()" class="dspk-mini-pill">
              ← Thoát phòng phỏng vấn
            </button>
          </div>
        </div>

        ${centerHtml}

        <div class="dspk-bottom-bar">
          ${bottomHtml}
        </div>
      </div>
    `;
  }

  // --- MÀN HÌNH 3: SUMMARY & REPLAY (SAU KHI HOÀN THÀNH PHÒNG THI HOẶC REVIEW MODE) ---
  buildSummaryRoomHtml() {
    const doneCount = this.flatItems.filter(it => !!(this.userAnswers[it.id] || this.recordedAudios[it.id])).length;
    const audioCount = Object.keys(this.recordedAudios).length;

    return `
      <div class="dspk-card">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; border-bottom:1.5px dashed var(--diag-border); padding-bottom:14px; margin-bottom:16px;">
          <div>
            <h3 style="margin:0; font-size:18px; font-weight:900; color:#059669;">
              ${this.isReviewMode ? '📜 BÀI NÓI SPEAKING ĐÃ NỘP' : `✅ Đã ghi nhận ${doneCount}/${this.flatItems.length} câu Speaking (${audioCount} file Audio thật)`}
            </h3>
            <div style="font-size:12.5px; color:var(--diag-muted); font-weight:700; margin-top:3px;">
              ${this.isReviewMode ? 'Em có thể xem lại từng câu hỏi, transcript và phiếu đánh giá chi tiết bên dưới.' : 'Em có thể nghe lại giọng mình, thu lại bất kỳ câu nào, rồi bấm Nộp bài Chẩn đoán bên dưới.'}
            </div>
          </div>
          ${!this.isReviewMode ? `
            <button type="button" onclick="window.diagSpeakingEngine.beginExamRoom(0)" class="btn-3d btn-3d-white" style="padding:8px 14px; font-size:12.5px;">
              🔄 Thi lại từ đầu
            </button>
          ` : ''}
        </div>

        ${this.flatItems.map((it, idx) => {
          const aud = this.recordedAudios[it.id];
          const txt = this.userAnswers[it.id] || '';
          return `
            <div style="background:var(--diag-subsurface); border:1.5px solid var(--diag-border); border-radius:14px; padding:14px 16px; margin-bottom:10px;">
              <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; flex-wrap:wrap; margin-bottom:8px;">
                <div style="font-size:13.5px; font-weight:800; color:var(--diag-text);">
                  <span style="color:#8B1518;">Part ${it.partNum} • Câu ${idx + 1}:</span> "${it.text}"
                </div>
                ${!this.isReviewMode ? `
                  <button type="button" onclick="window.diagSpeakingEngine.beginExamRoom(${idx})" class="dspk-mini-pill">
                    🎙️ Thu lại câu này
                  </button>
                ` : ''}
              </div>
              ${aud?.url ? `
                <div style="display:flex; align-items:center; gap:8px; margin-bottom:8px;">
                  <span style="font-size:11px; font-weight:900; background:#DCFCE7; color:#166534; padding:2px 8px; border-radius:999px;">🎙️ Audio thật (${aud.durationSec || 0}s)</span>
                  <audio controls src="${aud.url}" style="height:32px; flex:1; max-width:340px;"></audio>
                </div>
              ` : ''}
              <div style="font-size:13px; color:var(--diag-muted); font-weight:600; background:var(--diag-surface); border:1px solid var(--diag-border); border-radius:10px; padding:8px 12px;">
                ${txt ? `📝 "${txt}"` : (aud ? '<i>(Đã ghi nhận file Audio thật để đánh giá phát âm)</i>' : '<i>(Chưa trả lời câu này)</i>')}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  // --- CHẾ ĐỘ GÕ TAY DỰ PHÒNG (KHI MÁY KHÔNG CÓ MICRO) ---
  buildFallbackManualListHtml() {
    return `
      <div class="dspk-card">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
          <div>
            <b style="font-size:15.5px; color:#B45309;">⌨️ Chế độ gõ câu trả lời dự phòng (không có Micro)</b>
            <div style="font-size:12px; color:var(--diag-muted); font-weight:700;">Lưu ý: Không có Audio thật nên hệ thống chỉ chấm được Fluency/Vocab/Grammar, phần Pronunciation sẽ ước lượng tạm.</div>
          </div>
          <button type="button" onclick="window.diagSpeakingEngine.viewMode='setup'; window.diagSpeakingEngine.render();" class="dspk-mini-pill">
            🎙️ Quay lại Phòng thi Nói
          </button>
        </div>
        ${this.flatItems.map((it, idx) => `
          <div style="background:var(--diag-subsurface); border:1.5px solid var(--diag-border); border-radius:14px; padding:14px; margin-bottom:10px;">
            <div style="font-size:13.5px; font-weight:800; margin-bottom:6px;">
              <span style="color:#8B1518;">Part ${it.partNum} • Câu ${idx + 1}:</span> "${it.text}"
            </div>
            <textarea id="inp_${it.id}" class="diag-textarea" style="height:70px; margin-top:4px;" placeholder="Gõ câu trả lời tiếng Anh của em..." oninput="window.diagSpeakingEngine.recordText('${it.id}', this.value)">${this.userAnswers[it.id] || ''}</textarea>
          </div>
        `).join('')}
      </div>
    `;
  }

  // =========================================================================
  // 3. ĐIỀU KHIỂN LUỒNG PHÒNG THI TAKE-TEST (EXAMINER -> PREP -> RECORD -> NEXT)
  // =========================================================================
  switchToFallbackList() {
    this.stopAllRecordingAndTimers();
    this.viewMode = 'fallback_list';
    this.render();
  }

  openSummaryView() {
    this.stopAllRecordingAndTimers();
    this.viewMode = 'summary';
    this.render();
  }

  exitActiveRoom() {
    this.stopAllRecordingAndTimers();
    this.viewMode = 'setup';
    this.render();
  }

  beginExamRoom(startIdx = 0) {
    if (this.isReviewMode) return;
    this.stopAllRecordingAndTimers();
    this.viewMode = 'active';
    this.runStep(startIdx);
  }

  runStep(idx) {
    this.stopAllRecordingAndTimers();
    if (idx >= this.flatItems.length) {
      this.viewMode = 'summary';
      this.render();
      window.diagEngine?.updateProgressUI?.();
      showToast('✅ Em đã hoàn thành toàn bộ câu hỏi Speaking! Bấm Nộp bài bên dưới để AI chấm điểm.');
      return;
    }

    this.activeIdx = idx;
    this.questionRevealed = false;
    const item = this.flatItems[idx];

    if (item.isCueCard) {
      // Part 2: Chạy đồng hồ chuẩn bị 60s
      this.activePhase = 'prep';
      this.prepSeconds = 60;
      this.render();
      this.speakText(`Now, for Part 2, you have one minute to prepare. ${item.text}`);
      this.prepInterval = setInterval(() => {
        this.prepSeconds--;
        const el = document.getElementById('dspkPrepSecLabel');
        if (el) el.innerText = String(Math.max(0, this.prepSeconds));
        if (this.prepSeconds <= 0) {
          clearInterval(this.prepInterval);
          this.prepInterval = null;
          this.startRecordingPhase();
        }
      }, 1000);
    } else {
      // Part 1 / Part 3: Giám khảo đọc câu hỏi xong tự bật ghi âm
      this.activePhase = 'examiner';
      this.render();
      this.speakText(item.text, () => {
        if (this.viewMode === 'active' && this.activeIdx === idx && this.activePhase === 'examiner') {
          this.startRecordingPhase();
        }
      });
    }
  }

  replayActiveQuestion() {
    const item = this.flatItems[this.activeIdx];
    if (item) this.speakText(item.text);
  }

  toggleRevealQuestion() {
    this.questionRevealed = !this.questionRevealed;
    const box = document.getElementById('dspkRevealedBox');
    if (box) box.style.display = this.questionRevealed ? 'block' : 'none';
    this.render();
  }

  forceStartRecording() {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    this.startRecordingPhase();
  }

  finishPrepAndRecord() {
    clearInterval(this.prepInterval);
    this.prepInterval = null;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    this.startRecordingPhase();
  }

  async startRecordingPhase() {
    const item = this.flatItems[this.activeIdx];
    if (!item) return;

    this.activePhase = 'recording';
    this.recSeconds = 0;
    this.render();

    const micOk = await this.startMicCapture(item.id);
    if (!micOk && !this.speechRecognition) {
      const warn = document.getElementById('dspkMicWarnInline');
      if (warn) warn.style.display = 'block';
      showToast('⚠️ Không mở được Micro — chuyển sang chế độ gõ tay dự phòng nhé!');
      this.switchToFallbackList();
      return;
    }
    if (!micOk) {
      const warn = document.getElementById('dspkMicWarnInline');
      if (warn) warn.style.display = 'block';
    }

    clearInterval(this.recInterval);
    this.recInterval = setInterval(() => {
      this.recSeconds++;
      const ring = document.getElementById('dspkRecTimerRing');
      if (ring) ring.innerText = `${this.recSeconds}s`;
    }, 1000);
  }

  submitActiveAnswer() {
    if (this.viewMode !== 'active' || this.activePhase !== 'recording') return;
    const item = this.flatItems[this.activeIdx];
    const nextIdx = this.activeIdx + 1;
    const dur = this.recSeconds;

    clearInterval(this.recInterval);
    this.recInterval = null;

    if (this.speechRecognition) {
      try { this.speechRecognition.stop(); } catch (e) {}
    }

    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      const finalMime = (this.mediaRecorder.mimeType || 'audio/webm').split(';')[0];
      this.mediaRecorder.onstop = () => {
        const blob = new Blob(this.audioChunks, { type: finalMime });
        if (this.mediaStream) {
          this.mediaStream.getTracks().forEach(t => t.stop());
          this.mediaStream = null;
        }
        if (blob.size > 0) {
          const url = URL.createObjectURL(blob);
          const reader = new FileReader();
          reader.onloadend = () => {
            const base64 = String(reader.result || '').split(',')[1] || '';
            this.recordedAudios[item.id] = { base64, mimeType: finalMime, url, durationSec: dur };
            this.isRecording = false;
            window.diagEngine?.updateProgressUI?.();
            this.runStep(nextIdx);
          };
          reader.readAsDataURL(blob);
        } else {
          this.isRecording = false;
          this.runStep(nextIdx);
        }
      };
      this.mediaRecorder.stop();
    } else {
      this.isRecording = false;
      this.runStep(nextIdx);
    }
  }

  // =========================================================================
  // 4. MEDIARECORDER + WEB SPEECH API
  // =========================================================================
  initSpeechRecognition() {
    window.SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!window.SpeechRecognition) return;
    this.speechRecognition = new window.SpeechRecognition();
    this.speechRecognition.continuous = true;
    this.speechRecognition.interimResults = true;
    this.speechRecognition.lang = 'en-US';
  }

  async startMicCapture(qId) {
    let micOk = false;
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      try {
        this.mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const pref = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : (MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '');
        this.audioChunks = [];
        this.mediaRecorder = pref
          ? new MediaRecorder(this.mediaStream, { mimeType: pref })
          : new MediaRecorder(this.mediaStream);
        this.mediaRecorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) this.audioChunks.push(ev.data);
        };
        this.mediaRecorder.start();
        micOk = true;
      } catch (e) {
        console.warn('[DiagSpeakingEngine] Micro bị từ chối:', e.message);
      }
    }

    if (this.speechRecognition) {
      try {
        this.speechRecognition.onresult = (e) => {
          let txt = '';
          for (let i = 0; i < e.results.length; i++) txt += e.results[i][0].transcript + ' ';
          const clean = txt.trim();
          this.userAnswers[qId] = clean;
          const prev = document.getElementById('dspkLiveTranscriptPreview');
          if (prev) prev.innerText = clean ? `📝 Đang nhận giọng: "${clean}"` : '';
        };
        this.speechRecognition.onerror = () => {};
        this.speechRecognition.start();
      } catch (e) {}
    }

    this.isRecording = micOk || !!this.speechRecognition;
    return micOk;
  }

  stopAllRecordingAndTimers() {
    clearInterval(this.recInterval);
    clearInterval(this.prepInterval);
    this.recInterval = null;
    this.prepInterval = null;
    this.isRecording = false;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    try {
      if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') this.mediaRecorder.stop();
    } catch (e) {}
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach(t => t.stop());
      this.mediaStream = null;
    }
    try { if (this.speechRecognition) this.speechRecognition.stop(); } catch (e) {}
  }

  recordText(qId, val) {
    this.userAnswers[qId] = String(val || '').trim();
    window.diagEngine?.updateProgressUI?.();
  }

  restoreUserTranscripts() {
    // Khôi phục từ draft — nếu đã có câu trả lời thì giữ sẵn trong userAnswers
    if (this.viewMode === 'fallback_list') {
      Object.entries(this.userAnswers).forEach(([qId, val]) => {
        const el = document.getElementById(`inp_${qId}`);
        if (el) el.value = val;
      });
    }
  }

  countWords(str) {
    if (!str || typeof str !== 'string') return 0;
    const cleaned = str.replace(/[\r\n\t]+/g, ' ').replace(/[^\p{L}\p{N}\s]/gu, '').trim();
    return cleaned ? cleaned.split(/\s+/).filter(Boolean).length : 0;
  }

  ensureSubmitButtonExists() {
    if (this.isFullTest) return;
    const sec = document.getElementById('section_speaking');
    const existingBtn = document.getElementById('btnSubmitFullDiagnostic') || document.getElementById('btnSubmitFullMockTest');
    if (!existingBtn && sec) {
      const footer = document.createElement('div');
      footer.id = 'speakingDynamicFooter';
      footer.style.cssText = 'margin-top: 28px; border-top: 2px dashed #E8E2D8; padding-top: 20px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px;';
      footer.innerHTML = `
        <button type="button" onclick="window.switchSkillSection('writing')" class="btn-3d btn-3d-white">&larr; Quay lại Writing</button>
        <button type="button" id="btnSubmitFullDiagnostic" onclick="window.submitDiagnosticExam()" class="btn-3d btn-3d-red" style="padding: 14px 28px; font-size: 15px;">🏁 HOÀN THÀNH & NỘP BÀI CHẨN ĐOÁN</button>
      `;
      sec.appendChild(footer);
    }
  }

  // =========================================================================
  // 5. THU THẬP DỮ LIỆU & CHẤM AI STUDIO (MULTIMODAL AUDIO + IPA + DIFF)
  // =========================================================================
  getSpeakingSubmissionData() {
    const questionsList = [];
    const transcriptsList = [];
    const audioList = [];

    this.flatItems.forEach((it, idx) => {
      questionsList.push(it.isCueCard ? `Part 2 Cue Card: ${it.text}` : it.text);
      transcriptsList.push((this.userAnswers[it.id] || '').trim());
      if (this.recordedAudios[it.id]?.base64) {
        audioList.push({
          questionIndex: idx,
          mimeType: this.recordedAudios[it.id].mimeType,
          base64: this.recordedAudios[it.id].base64
        });
      }
    });

    return {
      questionsList,
      transcriptsList,
      audioList,
      hasAudio: audioList.length > 0,
      answersSnapshot: { ...this.userAnswers }
    };
  }

  getSpeakingSnapshot() {
    const sub = this.getSpeakingSubmissionData();
    return {
      questionsList: sub.questionsList,
      transcriptsList: sub.transcriptsList,
      hasAudio: sub.hasAudio,
      answersSnapshot: sub.answersSnapshot
    };
  }

  buildSpeakingStudioReportHtml(result) {
    const prBadge = result.hasAudio
      ? `<span style="font-size:11.5px; font-weight:900; background:#DCFCE7; color:#166534; padding:3px 10px; border-radius:999px;">🎙️ Chấm trực tiếp từ Audio thật</span>`
      : `<span style="font-size:11.5px; font-weight:900; background:#FEF3C7; color:#92400E; padding:3px 10px; border-radius:999px;">⌨️ Chế độ gõ tay (Pronunciation ước lượng tạm)</span>`;

    const words = Array.isArray(result.pronunciationWords) ? result.pronunciationWords : [];
    const ipaHtml = words.length > 0 ? `
      <div style="background:var(--diag-surface); border:1.5px solid #FDE68A; border-radius:14px; padding:14px 16px; margin-bottom:14px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:10px;">
          <b style="font-size:13.5px; color:#92400E;">🗣️ Bản đồ Phát âm /IPA/ Từng Từ</b>
          <span style="font-size:11.5px; color:var(--diag-muted); font-weight:700;">▷ Chạm bất kỳ từ nào để nghe đọc chuẩn</span>
        </div>
        <div style="display:flex; flex-wrap:wrap; gap:7px;">
          ${words.map(w => {
            const st = (w.status || 'ok').toLowerCase();
            const bg = st === 'major' ? '#FEE2E2' : (st === 'minor' ? '#FEF3C7' : '#ECFDF5');
            const fg = st === 'major' ? '#991B1B' : (st === 'minor' ? '#92400E' : '#065F46');
            const bd = st === 'major' ? '#FCA5A5' : (st === 'minor' ? '#FCD34D' : '#A7F3D0');
            const safeW = String(w.word || '').replace(/'/g, "\\'");
            return `<span class="dspk-word-chip" onclick="window.diagSpeakingEngine.speakSingleWord('${safeW}')" title="${w.note || 'Bấm để nghe phát âm chuẩn'}" style="background:${bg}; color:${fg}; border:1.5px solid ${bd};">
              <span>${w.word} ${w.ipa ? `<span style="font-weight:600; opacity:0.85;">${w.ipa}</span>` : ''}</span>
              ${w.note ? `<small style="font-size:10.5px; font-weight:700; opacity:0.9;">${w.note}</small>` : ''}
            </span>`;
          }).join('')}
        </div>
      </div>
    ` : '';

    const diffArr = Array.isArray(result.transcriptDiff) ? result.transcriptDiff : [];
    const diffHtml = diffArr.length > 0 ? `
      <div style="background:var(--diag-surface); border:1.5px solid var(--diag-border); border-radius:14px; padding:14px 16px; margin-bottom:14px; font-size:14px; line-height:1.85;">
        <b style="color:var(--diag-text); display:block; margin-bottom:6px;">✏️ Sửa lỗi diễn đạt tự nhiên (Transcript Diff):</b>
        <div>
          ${diffArr.map(seg => {
            if (seg.type === 'fix') {
              return `<del style="background:#FEE2E2; color:#991B1B; padding:1px 5px; border-radius:5px;">${seg.wrong || ''}</del> ➔ <ins style="background:#DCFCE7; color:#166534; text-decoration:none; font-weight:800; padding:1px 6px; border-radius:5px;" title="${seg.reason || ''}">${seg.right || ''}</ins> `;
            }
            return `<span>${seg.text || ''}</span> `;
          }).join('')}
        </div>
      </div>
    ` : '';

    return `
      <div class="dspk-studio-score">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom:16px;">
          <div>
            <div style="font-size:12px; font-weight:900; color:#8B1518; text-transform:uppercase;">🎙️ PHIẾU CHẤM SPEAKING STUDIO (4 TIÊU CHÍ IELTS)</div>
            <div style="margin-top:6px;">${prBadge}</div>
          </div>
          <div class="dspk-overall-circle" title="Overall Speaking Band">${result.overallBand || '0.0'}</div>
        </div>

        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(150px, 1fr)); gap:10px; margin-bottom:16px;">
          <div class="dspk-crit-pill"><span>Trôi chảy (FC)</span><b style="color:#0D9488; font-size:15px;">${result.fc || result.overallBand || '0.0'}</b></div>
          <div class="dspk-crit-pill"><span>Từ vựng (LR)</span><b style="color:#0D9488; font-size:15px;">${result.lr || result.overallBand || '0.0'}</b></div>
          <div class="dspk-crit-pill"><span>Ngữ pháp (GRA)</span><b style="color:#0D9488; font-size:15px;">${result.gra || result.overallBand || '0.0'}</b></div>
          <div class="dspk-crit-pill"><span>Phát âm (PR)</span><b style="color:#0D9488; font-size:15px;">${result.pr || result.overallBand || '0.0'}</b></div>
        </div>

        <div style="background:#FEF3C7; border:1.5px solid #FCD34D; border-radius:12px; padding:12px 14px; margin-bottom:14px; font-size:13.5px; line-height:1.6; color:#78350F; font-weight:600;">
          ${result.rubricSummary || ''}
        </div>

        ${diffHtml}
        ${ipaHtml}

        ${result.critique ? `<div style="margin-bottom:12px; font-size:13.5px; line-height:1.6;"><b>🔧 Tập trung sửa lỗi ưu tiên:</b> ${result.critique}</div>` : ''}
        ${result.improvedAnswer ? `
          <div style="background:#F0FDF4; border:1.5px solid #86EFAC; border-radius:12px; padding:12px 14px; font-size:13.5px; line-height:1.6; color:#166534;">
            <b>🚀 Câu trả lời mẫu tự nhiên (Band 7.5+):</b><br>"${result.improvedAnswer}"
          </div>
        ` : ''}
      </div>
    `;
  }

  async evaluateAndRenderInlineAI() {
    this.stopAllRecordingAndTimers();
    const sub = this.getSpeakingSubmissionData();
    const mount = document.getElementById('inlineSpeakingAiMount');
    if (!mount) return { overallBand: "0.0" };

    const totalWords = this.countWords(sub.transcriptsList.join(' '));
    if (totalWords === 0 && !sub.hasAudio) {
      mount.innerHTML = `
        <div style="background:#FEF2F2; border:2.5px solid #EF4444; border-radius:18px; padding:18px; margin-top:20px;">
          <h4 style="color:#991B1B; margin:0 0 4px 0; font-size:16px; font-weight:900;">🎤 SPEAKING: BAND 0.0</h4>
          <div style="font-size:13.5px; color:#7F1D1D; font-weight:700;">Thí sinh chưa thu âm hoặc nhập câu trả lời Speaking nào.</div>
        </div>
      `;
      return { overallBand: "0.0", fc: "0.0", lr: "0.0", gra: "0.0", pr: "0.0", weakCriteria: ["FC_SHORT_RESPONSE"] };
    }

    mount.innerHTML = `
      <div class="dspk-studio-score">
        <b>⏳ Hệ thống Trạm IELTS đang ${sub.hasAudio ? `phân tích trực tiếp ${sub.audioList.length} file ghi âm thật để đánh giá /IPA/ từng từ` : `phân tích câu trả lời (${totalWords} từ)`}...</b>
      </div>
    `;

    try {
      const result = await diagAIService.evaluateSpeakingDiagnostic(
        this.testId,
        sub.questionsList,
        sub.transcriptsList,
        sub.audioList
      );
      mount.innerHTML = this.buildSpeakingStudioReportHtml(result);
      return result;
    } catch (e) {
      mount.innerHTML = `<div style="color:#DC2626; font-weight:800; padding:16px;">❌ Lỗi kết nối máy chủ chấm Speaking: ${e.message}</div>`;
      return { overallBand: "0.0" };
    }
  }

  renderSavedAIFeedback(savedFeedback) {
    const mount = document.getElementById('inlineSpeakingAiMount');
    if (!mount || !savedFeedback) return;
    let parsed = savedFeedback;
    if (typeof savedFeedback === 'string') {
      try { parsed = JSON.parse(savedFeedback); } catch (e) { return; }
    }
    mount.innerHTML = this.buildSpeakingStudioReportHtml(parsed);
  }

  renderReviewMode(savedData) {
    this.isReviewMode = true;
    this.stopAllRecordingAndTimers();
    if (savedData?.answersSnapshot) {
      this.userAnswers = savedData.answersSnapshot;
    }
    this.viewMode = 'summary';
    this.render();
  }
}

export const diagSpeakingEngine = new DiagSpeakingEngine();
window.diagSpeakingEngine = diagSpeakingEngine;
