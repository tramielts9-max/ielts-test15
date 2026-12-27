/**
 * diagnostic/js-diag/diag-speaking.js
 * BỘ ĐIỀU KHIỂN SPEAKING KHẢO THÍ MÔ PHỎNG PHÒNG THI THẬT (TƯƠNG ĐỒNG SPEAKING.JS MỚI)
 * - Giám khảo đọc câu hỏi bằng giọng tiếng Anh (Web Speech Synthesis TTS)
 * - Thu âm thật bằng MediaRecorder (audio/webm) song song Web Speech STT
 * - Gửi Multimodal Audio thật lên Gemini để chấm phát âm /IPA/ từng từ + transcript_diff
 * - Part 2 Cue Card có đồng hồ 60 giây chuẩn bị + khung Note nháp
 * - Cho phép nghe lại giọng mình ngay trên từng câu hỏi + khôi phục phiếu AI khi Review
 */

import { diagAIService } from './diag-ai.js';
import { showToast } from '../../js/shared/ui-toast.js';

export class DiagSpeakingEngine {
  constructor(options = {}) {
    this.containerId = options.containerId || 'speakingQuestionsMount';
    this.testId = "test_01";
    this.isFullTest = false;
    this.speechRecognition = null;
    this.mediaRecorder = null;
    this.mediaStream = null;
    this.audioChunks = [];
    this.isRecording = false;
    this.activeRecordingTarget = null;
    this.isReviewMode = false;

    this.data = null;
    this.userAnswers = {};      // { [qId]: 'transcript text' }
    this.recordedAudios = {};   // { [qId]: { base64, mimeType, url } }
    this.prepTimers = {};       // { [cueId]: intervalId }
  }

  async loadTestFromJson(jsonUrl) {
    try {
      const res = await fetch(`${jsonUrl}?t=${Date.now()}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}: Không thể tải ${jsonUrl}`);
      this.data = await res.json();
      this.testId = this.data.testId || this.testId;
      this.userAnswers = {};
      this.recordedAudios = {};
      return true;
    } catch (err) {
      console.warn("[DiagSpeakingEngine] Lỗi nạp JSON Speaking, dùng bộ câu hỏi an toàn:", err);
      this.data = this.getFallbackData();
      return false;
    }
  }

  getFallbackData() {
    if (this.isFullTest) {
      return {
        testId: "fulltest_01",
        title: "IELTS Speaking Full Mock Test",
        parts: [
          {
            partNum: 1,
            title: "Part 1: Phỏng vấn giao tiếp",
            questions: [
              { id: "ft_spk_fb_1", num: 1, text: "Do you work or are you a student? What do you like most about it?" },
              { id: "ft_spk_fb_2", num: 2, text: "What is your typical daily morning routine?" }
            ]
          },
          {
            partNum: 2,
            title: "Part 2: Thuyết trình Cue Card",
            cueCard: {
              id: "ft_spk_fb_cue",
              prompt: "Describe an important decision you made in your life.",
              subPrompts: ["What it was", "Why you made it", "How difficult it was", "And how you felt about it"]
            }
          },
          {
            partNum: 3,
            title: "Part 3: Phản biện chuyên sâu",
            questions: [
              { id: "ft_spk_fb_3", num: 1, text: "How has artificial intelligence changed the way people make decisions today?" }
            ]
          }
        ]
      };
    }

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
  }

  // Giám khảo AI đọc câu hỏi bằng giọng tiếng Anh tự nhiên
  speakExaminerQuestion(text) {
    if (!('speechSynthesis' in window)) {
      showToast("Trình duyệt không hỗ trợ giọng đọc tự động.");
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(String(text || ''));
      const voices = window.speechSynthesis.getVoices() || [];
      const enVoice = voices.find(v => /en-GB|en-US/i.test(v.lang) && /Natural|Google|Samantha|Daniel/i.test(v.name))
        || voices.find(v => /^en/i.test(v.lang));
      if (enVoice) utter.voice = enVoice;
      utter.lang = enVoice?.lang || 'en-GB';
      utter.rate = 0.96;
      window.speechSynthesis.speak(utter);
    } catch (e) {}
  }

  // Đồng hồ chuẩn bị 60 giây cho Part 2 Cue Card
  startCuePrepTimer(cueId) {
    if (this.prepTimers[cueId]) {
      clearInterval(this.prepTimers[cueId]);
      delete this.prepTimers[cueId];
    }
    let remain = 60;
    const badge = document.getElementById(`prep_timer_${cueId}`);
    if (badge) {
      badge.style.display = 'inline-flex';
      badge.innerText = `⏳ Chuẩn bị: 01:00`;
    }
    this.prepTimers[cueId] = setInterval(() => {
      remain--;
      if (badge) {
        const s = String(Math.max(0, remain)).padStart(2, '0');
        badge.innerText = remain > 0 ? `⏳ Chuẩn bị: 00:${s}` : `🔔 Hết 60s chuẩn bị — Bắt đầu nói!`;
        if (remain <= 10) badge.style.color = '#DC2626';
      }
      if (remain <= 0) {
        clearInterval(this.prepTimers[cueId]);
        delete this.prepTimers[cueId];
      }
    }, 1000);
  }

  render(containerId) {
    let mount = document.getElementById('speakingQuestionsMount')
      || document.getElementById('ftSpeakingMount')
      || (containerId && containerId !== 'section_speaking' ? document.getElementById(containerId) : null)
      || document.getElementById('section_speaking');

    if (!mount) return;
    if (!this.data) this.data = this.getFallbackData();

    let html = `
      <div style="border-bottom: 2px solid #F4EFEB; padding-bottom: 12px; margin-bottom: 18px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
        <div>
          <h3 style="margin: 0; color: #D97706; font-size: 18px; font-weight: 900;">
            <i class="fa-solid fa-microphone"></i> ${this.data.title || 'PHẦN THI NÓI (SPEAKING PHÒNG THI THẬT)'}
          </h3>
          <p style="margin: 4px 0 0 0; font-size: 13px; font-weight: 700; color: #64748B;">
            Nghe Giám khảo đọc câu hỏi ➔ Bấm Micro ghi âm thật để AI nghe trực tiếp giọng nói, chấm phát âm /IPA/ từng từ và độ trôi chảy.
          </p>
        </div>
        <span style="font-size:11.5px; font-weight:900; background:#FEF3C7; color:#92400E; padding:4px 10px; border-radius:999px; border:1px solid #FCD34D;">
          🎙️ Chấm Audio thật + IPA
        </span>
      </div>
    `;

    (this.data.parts || []).forEach(part => {
      html += `
        <div style="margin-bottom: 22px; background: #FFFFFF; border: 2px solid #E8E2D8; border-radius: 18px; padding: 18px 20px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom: 12px; border-bottom: 1.5px dashed #E8E2D8; padding-bottom: 8px; flex-wrap:wrap; gap:6px;">
            <b style="font-size: 15.5px; color: #92400E; text-transform: uppercase;">${part.title}</b>
            ${part.instructions ? `<span style="font-size: 12px; color: #64748B; font-weight: 700;">${part.instructions}</span>` : ''}
          </div>
      `;

      if (Array.isArray(part.questions) && part.questions.length > 0) {
        part.questions.forEach((q, idx) => {
          const qId = q.id || `spk_q_${part.partNum}_${idx + 1}`;
          const safeQ = String(q.text || '').replace(/'/g, "\\'").replace(/"/g, '&quot;');
          html += `
            <div class="q-item-box" id="box_${qId}" style="background:#FAF7F2; border:1.5px solid #E8E2D8; border-radius:14px; padding:16px; margin-bottom:14px;">
              <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; margin-bottom:10px;">
                <div style="font-size:14.5px; font-weight:900; color:#1E293B; line-height:1.5;">
                  <span style="color:#D97706;">Câu ${q.num || idx + 1}:</span> "${q.text}"
                </div>
                <button type="button" onclick="window.diagSpeakingEngine.speakExaminerQuestion('${safeQ}')" class="btn-3d btn-3d-white" style="padding:6px 12px; font-size:11.5px; flex-shrink:0;" title="Nghe Giám khảo đọc câu hỏi">
                  🔊 Nghe câu hỏi
                </button>
              </div>

              <div style="display:flex; align-items:center; gap:10px; margin-bottom:8px; flex-wrap:wrap;">
                <button type="button"
                        id="btn_rec_${qId}"
                        onclick="window.diagSpeakingEngine.toggleSpeech('${qId}', 'btn_rec_${qId}', 'status_${qId}')"
                        class="btn-3d btn-3d-red"
                        style="padding:8px 16px; font-size:12.5px;">
                  <i class="fa-solid fa-microphone"></i> Ghi âm trả lời
                </button>
                <span id="status_${qId}" style="font-size:12px; font-weight:800; color:#64748B;">Chưa ghi âm (0 từ)</span>
              </div>

              <div id="audio_playback_${qId}" style="display:none; margin-bottom:8px;"></div>

              <textarea id="inp_${qId}"
                        class="diag-textarea"
                        style="height:68px; margin-top:4px;"
                        placeholder="Bản ký âm tự động hiện tại đây (hoặc gõ dự phòng nếu máy không có micro)..."
                        oninput="window.diagSpeakingEngine.recordText('${qId}', this.value, 'status_${qId}')"></textarea>
            </div>
          `;
        });
      }

      if (part.cueCard) {
        const cue = part.cueCard;
        const cueId = cue.id || `spk_cue_${part.partNum}`;
        const safeCue = String(cue.prompt || '').replace(/'/g, "\\'").replace(/"/g, '&quot;');
        html += `
          <div class="q-item-box" id="box_${cueId}" style="background:#FFFDF7; border:2.5px solid #FCD34D; border-radius:16px; padding:18px; margin-bottom:14px;">
            <div style="background:#FEF3C7; border:1px solid #FDE68A; border-radius:10px; padding:12px 14px; margin-bottom:12px;">
              <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                <b style="font-size:15px; color:#B45309; display:block; margin-bottom:6px;">
                  📌 CUE CARD PART 2: "${cue.prompt}"
                </b>
                <button type="button" onclick="window.diagSpeakingEngine.speakExaminerQuestion('${safeCue}')" class="btn-3d btn-3d-white" style="padding:5px 10px; font-size:11.5px; flex-shrink:0;">
                  🔊 Nghe đề
                </button>
              </div>
              <div style="font-size:13px; color:#92400E; font-weight:700;">Em nên nói về:</div>
              <ul style="margin:4px 0 0 18px; padding:0; font-size:13px; color:#78350F; line-height:1.6;">
                ${(cue.subPrompts || []).map(sp => `<li>${sp}</li>`).join('')}
              </ul>
            </div>

            <!-- CHUẨN BỊ 60 GIÂY + NOTE NHÁP NHƯ PHÒNG THI THẬT -->
            <div style="background:#FFFFFF; border:1.5px dashed #F59E0B; border-radius:10px; padding:10px 12px; margin-bottom:12px;">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:6px;">
                <span style="font-size:12px; font-weight:900; color:#92400E;">📝 Giấy nháp 60 giây chuẩn bị (không chấm điểm):</span>
                <div style="display:flex; align-items:center; gap:8px;">
                  <span id="prep_timer_${cueId}" style="display:none; font-size:12.5px; font-weight:900; color:#B45309;"></span>
                  <button type="button" onclick="window.diagSpeakingEngine.startCuePrepTimer('${cueId}')" class="btn-3d btn-3d-white" style="padding:4px 10px; font-size:11.5px;">
                    ⏱️ Bấm giờ 60s chuẩn bị
                  </button>
                </div>
              </div>
              <input type="text" id="note_${cueId}" class="diag-input" style="margin-top:0; padding:7px 10px; font-size:12.5px;" placeholder="Ghi nhanh vài từ khóa: Who / When / Why / Feeling...">
            </div>

            <div style="display:flex; align-items:center; gap:12px; margin-bottom:8px; flex-wrap:wrap;">
              <button type="button"
                      id="btn_rec_${cueId}"
                      onclick="window.diagSpeakingEngine.toggleSpeech('${cueId}', 'btn_rec_${cueId}', 'status_${cueId}')"
                      class="btn-3d btn-3d-red"
                      style="padding:10px 20px; font-size:13.5px;">
                <i class="fa-solid fa-microphone"></i> Bấm ghi âm Part 2 (1–2 phút)
              </button>
              <span id="status_${cueId}" style="font-size:12.5px; font-weight:800; color:#64748B;">Chưa ghi âm (0 từ)</span>
            </div>

            <div id="audio_playback_${cueId}" style="display:none; margin-bottom:8px;"></div>

            <textarea id="inp_${cueId}"
                      class="diag-textarea"
                      style="height:95px; margin-top:4px;"
                      placeholder="Bản ký âm bài thuyết trình Part 2 sẽ xuất hiện tại đây..."
                      oninput="window.diagSpeakingEngine.recordText('${cueId}', this.value, 'status_${cueId}')"></textarea>
          </div>
        `;
      }

      html += `</div>`;
    });

    html += `<div id="inlineSpeakingAiMount"></div>`;
    mount.innerHTML = html;
    this.restoreUserTranscripts();
    this.ensureSubmitButtonExists();
  }

  ensureSubmitButtonExists() {
    const sec = document.getElementById('section_speaking');
    const existingBtn = document.getElementById('btnSubmitFullDiagnostic');
    if (!existingBtn && sec) {
      const footer = document.createElement('div');
      footer.id = 'speakingDynamicFooter';
      footer.style.cssText = 'margin-top: 28px; border-top: 2px dashed #E8E2D8; padding-top: 20px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px;';
      footer.innerHTML = `
        <button type="button" onclick="window.switchSkillSection('writing')" class="btn-3d btn-3d-white">
          &larr; Quay lại Writing
        </button>
        <button type="button" id="btnSubmitFullDiagnostic" onclick="window.submitDiagnosticExam()" class="btn-3d btn-3d-red" style="padding: 14px 28px; font-size: 15px; box-shadow: 0 4px 14px rgba(139, 21, 24, 0.35);">
          🏁 HOÀN THÀNH & NỘP BÀI CHẨN ĐOÁN
        </button>
      `;
      sec.appendChild(footer);
    }
  }

  countWords(str) {
    if (!str || typeof str !== 'string') return 0;
    const cleaned = str.replace(/[\r\n\t]+/g, ' ').replace(/[^\p{L}\p{N}\s]/gu, '').trim();
    if (!cleaned) return 0;
    return cleaned.split(/\s+/).filter(Boolean).length;
  }

  initSpeechRecognition() {
    window.SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!window.SpeechRecognition) return;
    this.speechRecognition = new window.SpeechRecognition();
    this.speechRecognition.continuous = true;
    this.speechRecognition.interimResults = true;
    this.speechRecognition.lang = 'en-US';
  }

  async startMediaRecorder(qId) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return false;
    try {
      this.mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : (MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '');
      this.audioChunks = [];
      this.mediaRecorder = preferredMime
        ? new MediaRecorder(this.mediaStream, { mimeType: preferredMime })
        : new MediaRecorder(this.mediaStream);

      const finalMime = this.mediaRecorder.mimeType || 'audio/webm';
      this.mediaRecorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) this.audioChunks.push(ev.data);
      };
      this.mediaRecorder.onstop = () => {
        const blob = new Blob(this.audioChunks, { type: finalMime });
        if (blob.size > 0) {
          const url = URL.createObjectURL(blob);
          const reader = new FileReader();
          reader.onloadend = () => {
            const base64 = String(reader.result || '').split(',')[1] || '';
            this.recordedAudios[qId] = { base64, mimeType: finalMime.split(';')[0] || 'audio/webm', url };
            this.renderAudioPlayback(qId, url);
          };
          reader.readAsDataURL(blob);
        }
        if (this.mediaStream) {
          this.mediaStream.getTracks().forEach(t => t.stop());
          this.mediaStream = null;
        }
      };
      this.mediaRecorder.start();
      return true;
    } catch (e) {
      console.warn("[DiagSpeakingEngine] Không mở được MediaRecorder:", e.message);
      return false;
    }
  }

  renderAudioPlayback(qId, url) {
    const box = document.getElementById(`audio_playback_${qId}`);
    if (!box || !url) return;
    box.style.display = 'flex';
    box.style.alignItems = 'center';
    box.style.gap = '8px';
    box.innerHTML = `
      <span style="font-size:11.5px; font-weight:900; color:#059669; background:#DCFCE7; padding:3px 8px; border-radius:6px;">🎙️ Đã thu Audio thật</span>
      <audio controls src="${url}" style="height:32px; flex:1; max-width:340px;"></audio>
    `;
  }

  async toggleSpeech(qId, btnId, statusId) {
    if (this.isReviewMode) return;
    const btn = document.getElementById(btnId);
    const area = document.getElementById(`inp_${qId}`);
    const statusEl = document.getElementById(statusId);

    // Nếu đang ghi câu khác -> dừng trước
    if (this.isRecording && this.activeRecordingTarget && this.activeRecordingTarget !== qId) {
      this.stopActiveRecording();
    }

    if (!this.isRecording) {
      const micOk = await this.startMediaRecorder(qId);
      if (!micOk && !this.speechRecognition) {
        showToast("⚠️ Không tìm thấy Micro. Em hãy gõ trực tiếp câu trả lời vào ô bên dưới nhé!");
        return;
      }

      this.isRecording = true;
      this.activeRecordingTarget = qId;
      if (btn) btn.innerHTML = `<i class="fa-solid fa-stop"></i> Đang ghi âm... Bấm dừng`;
      if (statusEl) {
        statusEl.style.color = "#DC2626";
        statusEl.innerText = micOk ? "● Đang thu Audio thật + ký âm..." : "● Đang nhận diện giọng nói...";
      }

      if (this.speechRecognition) {
        try {
          this.speechRecognition.onresult = (e) => {
            let str = '';
            for (let i = 0; i < e.results.length; ++i) str += e.results[i][0].transcript + ' ';
            const fullText = str.trim();
            if (area) {
              area.value = fullText;
              this.userAnswers[qId] = fullText;
              const words = this.countWords(fullText);
              if (statusEl) {
                statusEl.style.color = "#059669";
                statusEl.innerText = `✓ Đã ghi nhận: ${words} từ`;
              }
            }
          };
          this.speechRecognition.onerror = () => {};
          this.speechRecognition.start();
        } catch (e) {}
      }
    } else {
      this.stopActiveRecording();
      if (btn) btn.innerHTML = `<i class="fa-solid fa-microphone"></i> Ghi âm lại`;
      if (statusEl && area) {
        const words = this.countWords(area.value);
        const hasAud = !!this.recordedAudios[qId] || this.audioChunks.length > 0;
        statusEl.style.color = (words > 0 || hasAud) ? "#059669" : "#64748B";
        statusEl.innerText = hasAud
          ? `✓ Đã lưu Audio thật (${words} từ)`
          : (words > 0 ? `✓ Hoàn thành: ${words} từ` : "Chưa ghi âm");
      }
    }
  }

  stopActiveRecording() {
    this.isRecording = false;
    this.activeRecordingTarget = null;
    try {
      if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
        this.mediaRecorder.stop();
      }
    } catch (e) {}
    try {
      if (this.speechRecognition) this.speechRecognition.stop();
    } catch (e) {}
  }

  recordText(qId, val, statusId) {
    this.userAnswers[qId] = String(val).trim();
    const statusEl = document.getElementById(statusId);
    if (statusEl) {
      const words = this.countWords(val);
      statusEl.style.color = words > 0 ? "#059669" : "#64748B";
      statusEl.innerText = words > 0 ? `✓ Đã nhập: ${words} từ` : "Chưa ghi âm (0 từ)";
    }
    if (window.diagEngine?.updateProgressUI) {
      window.diagEngine.updateProgressUI();
    }
  }

  restoreUserTranscripts() {
    Object.entries(this.userAnswers).forEach(([qId, val]) => {
      const el = document.getElementById(`inp_${qId}`);
      if (el) el.value = val;
      const statusEl = document.getElementById(`status_${qId}`);
      if (statusEl) {
        const words = this.countWords(val);
        statusEl.innerText = words > 0 ? `✓ Đã lưu: ${words} từ` : "Chưa ghi âm";
      }
    });
  }

  getSpeakingSubmissionData() {
    const questionsList = [];
    const transcriptsList = [];
    const audioList = [];

    (this.data?.parts || []).forEach(part => {
      if (Array.isArray(part.questions)) {
        part.questions.forEach((q, idx) => {
          const qId = q.id || `spk_q_${part.partNum}_${idx + 1}`;
          const text = q.text || `Câu hỏi ${idx + 1}`;
          const trans = this.userAnswers[qId] || document.getElementById(`inp_${qId}`)?.value || '';
          questionsList.push(text);
          transcriptsList.push(trans.trim());
          if (this.recordedAudios[qId]?.base64) {
            audioList.push({
              questionIndex: questionsList.length - 1,
              mimeType: this.recordedAudios[qId].mimeType,
              base64: this.recordedAudios[qId].base64
            });
          }
        });
      }
      if (part.cueCard) {
        const cue = part.cueCard;
        const cueId = cue.id || `spk_cue_${part.partNum}`;
        const cueText = `Part 2 Cue Card: ${cue.prompt}`;
        const trans = this.userAnswers[cueId] || document.getElementById(`inp_${cueId}`)?.value || '';
        questionsList.push(cueText);
        transcriptsList.push(trans.trim());
        if (this.recordedAudios[cueId]?.base64) {
          audioList.push({
            questionIndex: questionsList.length - 1,
            mimeType: this.recordedAudios[cueId].mimeType,
            base64: this.recordedAudios[cueId].base64
          });
        }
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
    // Không lưu base64 nặng vào localStorage draft
    return {
      questionsList: sub.questionsList,
      transcriptsList: sub.transcriptsList,
      hasAudio: sub.hasAudio,
      answersSnapshot: sub.answersSnapshot
    };
  }

  buildSpeakingAiReportHtml(result) {
    const prBadge = result.hasAudio
      ? `<span style="font-size:11px; font-weight:900; background:#DCFCE7; color:#166534; padding:2px 8px; border-radius:999px;">🎙️ Chấm từ Audio thật</span>`
      : `<span style="font-size:11px; font-weight:900; background:#FEF3C7; color:#92400E; padding:2px 8px; border-radius:999px;">⌨️ Chế độ gõ chữ (Chưa có audio)</span>`;

    const words = Array.isArray(result.pronunciationWords) ? result.pronunciationWords : [];
    const ipaHtml = words.length > 0 ? `
      <div style="background:#FFFDF7; border:1.5px solid #FDE68A; border-radius:12px; padding:12px 14px; margin-bottom:14px;">
        <b style="font-size:13px; color:#92400E; display:block; margin-bottom:8px;">🗣️ Soi Phát Âm /IPA/ Từng Từ:</b>
        <div style="display:flex; flex-wrap:wrap; gap:6px;">
          ${words.map(w => {
            const st = (w.status || 'ok').toLowerCase();
            const bg = st === 'major' ? '#FEE2E2' : (st === 'minor' ? '#FEF3C7' : '#DCFCE7');
            const fg = st === 'major' ? '#991B1B' : (st === 'minor' ? '#92400E' : '#166534');
            const border = st === 'major' ? '#FCA5A5' : (st === 'minor' ? '#FCD34D' : '#86EFAC');
            return `<span title="${w.note || ''}" style="background:${bg}; color:${fg}; border:1px solid ${border}; padding:4px 9px; border-radius:8px; font-size:12.5px; font-weight:800;">
              ${w.word} ${w.ipa ? `<span style="font-weight:600; opacity:0.85;">${w.ipa}</span>` : ''}
              ${w.note ? `<small style="display:block; font-size:11px; font-weight:600;">${w.note}</small>` : ''}
            </span>`;
          }).join('')}
        </div>
      </div>
    ` : '';

    const diffArr = Array.isArray(result.transcriptDiff) ? result.transcriptDiff : [];
    const diffHtml = diffArr.length > 0 ? `
      <div style="background:#F8FAFC; border:1.5px solid #CBD5E1; border-radius:12px; padding:12px 14px; margin-bottom:14px; font-size:13.5px; line-height:1.8;">
        <b style="color:#1E293B; display:block; margin-bottom:4px;">✏️ Sửa diễn đạt tự nhiên (Transcript Diff):</b>
        <div>
          ${diffArr.map(seg => {
            if (seg.type === 'fix') {
              return `<del style="background:#FEE2E2; color:#991B1B; padding:1px 4px; border-radius:4px;">${seg.wrong || ''}</del> ➔ <ins style="background:#DCFCE7; color:#166534; text-decoration:none; font-weight:800; padding:1px 5px; border-radius:4px;" title="${seg.reason || ''}">${seg.right || ''}</ins> `;
            }
            return `<span>${seg.text || ''}</span> `;
          }).join('')}
        </div>
      </div>
    ` : '';

    return `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:12px;">
        <span style="font-size:14px; font-weight:900; color:#92400E;">🏆 TỔNG SPEAKING: BAND ${result.overallBand || '0.0'}</span>
        ${prBadge}
      </div>

      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(120px, 1fr)); gap:10px; margin-bottom:14px;">
        <div style="background:#FFFBEB; border:1.5px solid #FDE68A; padding:10px; border-radius:10px; text-align:center;">
          <div style="font-size:11px; font-weight:800; color:#92400E;">FLUENCY (FC)</div>
          <b style="font-size:18px; color:#D97706;">Band ${result.fc || result.overallBand || '0.0'}</b>
        </div>
        <div style="background:#FFFBEB; border:1.5px solid #FDE68A; padding:10px; border-radius:10px; text-align:center;">
          <div style="font-size:11px; font-weight:800; color:#92400E;">VOCABULARY (LR)</div>
          <b style="font-size:18px; color:#D97706;">Band ${result.lr || result.overallBand || '0.0'}</b>
        </div>
        <div style="background:#FFFBEB; border:1.5px solid #FDE68A; padding:10px; border-radius:10px; text-align:center;">
          <div style="font-size:11px; font-weight:800; color:#92400E;">GRAMMAR (GRA)</div>
          <b style="font-size:18px; color:#D97706;">Band ${result.gra || result.overallBand || '0.0'}</b>
        </div>
        <div style="background:#FFFBEB; border:1.5px solid #FDE68A; padding:10px; border-radius:10px; text-align:center;">
          <div style="font-size:11px; font-weight:800; color:#92400E;">PRONUNCIATION (PR)</div>
          <b style="font-size:18px; color:#D97706;">Band ${result.pr || result.overallBand || '0.0'}</b>
        </div>
      </div>

      <div style="background:#FEF3C7; border:1.5px solid #FCD34D; border-radius:12px; padding:12px 14px; margin-bottom:14px; font-size:13.5px; line-height:1.6; color:#78350F;">
        ${result.rubricSummary || ''}
      </div>

      ${ipaHtml}
      ${diffHtml}

      ${result.critique ? `
        <div style="margin-bottom:12px; font-size:13.5px; line-height:1.6; color:#1E293B;">
          <b>🔍 Điểm cần ưu tiên khắc phục:</b> ${result.critique}
        </div>
      ` : ''}

      ${result.improvedAnswer ? `
        <div style="background:#F0FDF4; border:1.5px solid #86EFAC; border-radius:12px; padding:12px 14px; font-size:13px; line-height:1.6; color:#166534;">
          <b>🚀 Câu trả lời mẫu tự nhiên (Band 7.5+):</b><br>
          "${result.improvedAnswer}"
        </div>
      ` : ''}
    `;
  }

  async evaluateAndRenderInlineAI() {
    this.stopActiveRecording();
    const sub = this.getSpeakingSubmissionData();
    const mount = document.getElementById('inlineSpeakingAiMount');
    if (!mount) return { overallBand: "0.0" };

    const totalWords = this.countWords(sub.transcriptsList.join(' '));
    if (totalWords === 0 && !sub.hasAudio) {
      mount.innerHTML = `
        <div style="background:#FEF2F2; border:2.5px solid #EF4444; border-radius:18px; padding:20px; margin-top:24px;">
          <h4 style="color:#991B1B; margin:0 0 6px 0; font-size:16px; font-weight:900;">
            🎤 PHIẾU CHẤM ĐIỂM SPEAKING: BAND 0.0
          </h4>
          <p style="margin:0; font-size:13.5px; color:#7F1D1D; font-weight:700;">
            Thí sinh không tham gia trả lời bài thi nói (Không có bản ghi âm hoặc câu trả lời).
          </p>
        </div>
      `;
      return { overallBand: "0.0", fc: "0.0", lr: "0.0", gra: "0.0", pr: "0.0", weakCriteria: ["FC_SHORT_RESPONSE"] };
    }

    mount.innerHTML = `
      <div style="background:#FFFFFF; border:3px solid #D97706; border-radius:18px; padding:22px; margin-top:24px; box-shadow:0 8px 24px rgba(217, 119, 6, 0.12);">
        <h4 style="color:#B45309; margin:0 0 10px 0; font-size:18px; font-weight:900;">
          🎤 PHIẾU CHẤM ĐIỂM SPEAKING TRỰC TIẾP TỪ AI GEMINI
        </h4>
        <div id="speakingAiEvaluationStream">
          ⏳ <b>AI Gemini đang ${sub.hasAudio ? `nghe trực tiếp ${sub.audioList.length} file ghi âm thật để phân tích phát âm /IPA/` : `phân tích câu trả lời (${totalWords} từ)`}...</b>
        </div>
      </div>
    `;

    const streamBox = document.getElementById('speakingAiEvaluationStream');
    try {
      const result = await diagAIService.evaluateSpeakingDiagnostic(
        this.testId,
        sub.questionsList,
        sub.transcriptsList,
        sub.audioList
      );
      streamBox.innerHTML = this.buildSpeakingAiReportHtml(result);
      return result;
    } catch (e) {
      streamBox.innerHTML = `<span style="color:#DC2626;">❌ Không thể kết nối AI: ${e.message}</span>`;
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
    mount.innerHTML = `
      <div style="background:#FFFFFF; border:3px solid #D97706; border-radius:18px; padding:22px; margin-top:24px; box-shadow:0 8px 24px rgba(217, 119, 6, 0.12);">
        <h4 style="color:#B45309; margin:0 0 12px 0; font-size:17px; font-weight:900;">
          🎤 PHIẾU CHẤM ĐIỂM SPEAKING ĐÃ LƯU
        </h4>
        ${this.buildSpeakingAiReportHtml(parsed)}
      </div>
    `;
  }

  renderReviewMode(savedData) {
    this.isReviewMode = true;
    this.stopActiveRecording();
    if (savedData?.answersSnapshot) {
      this.userAnswers = savedData.answersSnapshot;
      this.restoreUserTranscripts();
    }
    document.querySelectorAll('#section_speaking textarea, #ftSpeakingMount textarea, #speakingQuestionsMount textarea').forEach(tx => {
      tx.disabled = true;
      tx.style.backgroundColor = '#F8FAFC';
    });
    document.querySelectorAll('#section_speaking button, #ftSpeakingMount button').forEach(btn => {
      if (!btn.id.includes('Tab') && !btn.id.includes('Submit') && !btn.innerText.includes('Nghe')) {
        btn.disabled = true;
      }
    });
  }
}

export const diagSpeakingEngine = new DiagSpeakingEngine();
window.diagSpeakingEngine = diagSpeakingEngine;
