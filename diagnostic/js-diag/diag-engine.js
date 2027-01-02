/**
 * diagnostic/js-diag/diag-engine.js
 * CỔNG ĐIỀU PHỐI KHẢO THÍ CHẨN ĐOÁN MASTER V2
 * - Nạp đủ 6 mảnh: Ngữ pháp (gắn G_* tag), Từ vựng (Core 3000/IELTS 300/540), Listening, Reading (hỗ trợ Bộ VOL tinh tuyển Set 1), Writing, Speaking (Audio thật)
 * - Thanh tiến độ 2 tầng: Tiến độ tổng bài thi + nấc từng câu hỏi bấm nhảy nhanh
 * - Đồng hồ đếm ngược chạy xuống âm (-01:25) + chấm THẬT độc lập Bản 1 (00:00) & Bản 2 (Toàn diện)
 * - Chờ AI chấm xong song song Writing & Speaking rồi mới chốt Band 4 kỹ năng (L+R+W+S)/4
 * - Lưu đầy đủ lên Firestore qua stateManager.saveAttempt() & khôi phục Review Mode từ FirebaseSync.getAttemptById() kèm phiếu AI đã lưu
 */

import { showToast } from '../../js/shared/ui-toast.js';
import { stateManager } from '../../js/state.js';
import { FirebaseSync } from '../../js/firebase-sync.js';
import { diagGrammarEngine } from './diag-grammar.js';
import { diagVocabEngine } from './diag-vocab.js';
import { diagListeningEngine } from './diag-listening.js';
import { diagReadingEngine } from './diag-reading.js';
import { diagWritingEngine } from './diag-writing.js';
import { diagSpeakingEngine } from './diag-speaking.js';
import { diagBoostTutorial } from './diag-boost-tutorial.js';
import { diagAccessQuota } from './diag-access-quota.js';
import { diagVideoGuides } from './diag-video-guides.js';

import { DiagSnapshotSync, DIAGNOSTIC_META, CLOUD_SCRIPT_URL } from './engine-diag/diag-snapshot-sync.js';
import { DiagDraftStorage } from './engine-diag/diag-draft-storage.js';
import { diagBandCalibrator } from './engine-diag/diag-band-calibrator.js';
import { diagResultBanner } from './engine-diag/diag-result-banner.js';
import { diagTelemetry } from './engine-diag/diag-telemetry.js';

class DiagnosticEngineMaster {
  constructor() {
    this.currentSkill = "grammar";
    this.testId = "test_01";
    this.setNum = 1;

    this.speechRecognition = null;
    this.isRecording = false;
    this.isReviewMode = false;
    this.currentAttemptSnapshot = null;
    this.lastWrongSummaryItems = [];
    this.lastEvalMap = {};

    this.snapshotSync = new DiagSnapshotSync(this);
    this.draftStorage = new DiagDraftStorage(this);
    this.calibrator = diagBandCalibrator;
    this.banner = diagResultBanner;
  }

  get timerSeconds() { return this.snapshotSync ? this.snapshotSync.timerSeconds : 0; }
  set timerSeconds(val) { if (this.snapshotSync) this.snapshotSync.timerSeconds = val; }
  get isSnapshotTaken() { return this.snapshotSync ? this.snapshotSync.isSnapshotTaken : false; }
  set isSnapshotTaken(val) { if (this.snapshotSync) this.snapshotSync.isSnapshotTaken = val; }
  get snapshotOfficialData() { return this.snapshotSync ? this.snapshotSync.snapshotOfficialData : null; }
  set snapshotOfficialData(val) { if (this.snapshotSync) this.snapshotSync.snapshotOfficialData = val; }

  // =========================================================================
  // 1. KHỞI TẠO PHÒNG THI & NẠP DỮ LIỆU
  // =========================================================================
  async init() {
    const urlParams = new URLSearchParams(window.location.search);
    this.testId = urlParams.get('testId') || 'test_01';

    const rawSet = parseInt(urlParams.get('set') || urlParams.get('ver'), 10);
    this.setNum = (!isNaN(rawSet) && rawSet >= 1 && rawSet <= 3) ? rawSet : 1;

    const meta = DIAGNOSTIC_META[this.testId] || DIAGNOSTIC_META.test_01;
    const titleEl = document.getElementById('currentTestTitle');
    if (titleEl) {
      titleEl.innerText = `${meta.title} • Set ${this.setNum}`;
    }

    await this.initGrammarFromJson();
    await this.initVocabForTest();
    await this.initListeningFromJson();
    await this.initReadingFromJson();
    await this.initWritingFromJson();
    await this.initSpeakingFromJson();

    // Gắn sẵn khung Video hướng dẫn từng bước (cấu hình tập trung tại data-diag/video-guides.json)
    diagVideoGuides.load().then(() => {
      diagVideoGuides.mountStepGuide('intakeVideoGuideMount', 'intake_survey');
      diagVideoGuides.mountStepGuide('secVideoGuide_grammar', 'sec_grammar');
      diagVideoGuides.mountStepGuide('secVideoGuide_listening', 'sec_listening');
      diagVideoGuides.mountStepGuide('secVideoGuide_reading', 'sec_reading');
      diagVideoGuides.mountStepGuide('secVideoGuide_writing', 'sec_writing');
      diagVideoGuides.mountStepGuide('secVideoGuide_speaking', 'sec_speaking');
    }).catch(() => {});

    this.initSpeechRecognition();
    this.draftStorage.restoreLocalDraft();
    this.snapshotSync.updateTimerUI();
    this.updateProgressUI();

    // Chỉ chạy timer & telemetry nếu không đang mở Intake Modal và không phải Review Mode
    const attemptId = urlParams.get('attemptId');
    const emailParam = urlParams.get('email') || '';
    if (attemptId) {
      await this.restoreReviewMode(attemptId, emailParam);
    } else {
      const intakeModal = document.getElementById('diagOnboardingIntakeModal');
      if (!intakeModal || intakeModal.style.display === 'none') {
        this.snapshotSync.startTimer();
      }
      diagTelemetry.start();
      this.draftStorage.initAutoSaveListeners();
      this.snapshotSync.initCloudRetryProcessor();
    }
  }

  async initGrammarFromJson() {
    const testNum = this.testId.replace('test_0', '').replace('test_', '');
    const jsonPath = `data-diag/grammar/test${testNum}-grammar.json`;
    const success = await diagGrammarEngine.loadTestFromJson(jsonPath);
    if (success) diagGrammarEngine.render();
  }

  async initVocabForTest() {
    const ok = await diagVocabEngine.loadForTest(this.testId, this.setNum);
    if (ok) diagVocabEngine.render();
  }

  async initListeningFromJson() {
    const testNum = this.testId.replace('test_0', '').replace('test_', '');
    const jsonPath = `data-diag/listening/test${testNum}-listening-s${this.setNum}.json`;
    const success = await diagListeningEngine.loadTestFromJson(jsonPath);
    if (success) diagListeningEngine.render();
  }

  async initReadingFromJson() {
    const testNum = this.testId.replace('test_0', '').replace('test_', '');
    // Với Set 1 của Test 1, Test 2 & Test 3: nạp đúng bộ VOL tinh tuyển khớp Mạch Logic CAM song sinh
    const curatedVolMap = {
      test_01: '../reading/data-r/vol10-test9/vol10-test9-p1.json',
      test_02: '../reading/data-r/vol10-test10/vol10-test10-p2.json',
      test_03: '../reading/data-r/vol9-test9/vol9-test9-p3.json'
    };
    const boostKeyMap = {
      test_01: 'p1_potter',
      test_02: 'p2_music',
      test_03: 'p3_family'
    };
    const defaultPath = `data-diag/reading/test${testNum}-reading-s${this.setNum}.json`;

    let loaded = false;
    if (this.setNum === 1 && curatedVolMap[this.testId]) {
      loaded = await diagReadingEngine.loadTestFromJson(curatedVolMap[this.testId]);
      if (loaded) {
        diagReadingEngine.curatedBoostKey = boostKeyMap[this.testId] || null;
      }
    }
    if (!loaded) {
      loaded = await diagReadingEngine.loadTestFromJson(defaultPath);
      diagReadingEngine.curatedBoostKey = null;
    }
    if (loaded) diagReadingEngine.render();
  }

  async initWritingFromJson() {
    const testNum = this.testId.replace('test_0', '').replace('test_', '');
    const jsonPath = `data-diag/writing/test${testNum}-writing-s${this.setNum}.json`;
    const success = await diagWritingEngine.loadTestFromJson(jsonPath);
    if (success) diagWritingEngine.render();
  }

  async initSpeakingFromJson() {
    const testNum = this.testId.replace('test_0', '').replace('test_', '');
    const jsonPath = `data-diag/speaking/test${testNum}-speaking.json`;
    diagSpeakingEngine.init(false, this.testId);
    await diagSpeakingEngine.loadTestFromJson(jsonPath);
    diagSpeakingEngine.render('speakingQuestionsMount');
  }

  switchSection(skillKey) {
    ['grammar', 'listening', 'reading', 'writing', 'speaking'].forEach(s => {
      const tab = document.getElementById(`tabNav_${s}`);
      const sec = document.getElementById(`section_${s}`);
      if (tab) tab.classList.toggle('active', s === skillKey);
      if (sec) sec.style.display = (s === skillKey) ? 'block' : 'none';
    });
    this.currentSkill = skillKey;
    this.updateProgressUI();
    this.saveLocalDraft();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // =========================================================================
  // 2. THANH TIẾN ĐỘ 2 TẦNG (OVERALL + PER-QUESTION STEPPER)
  // =========================================================================
  getSkillItemsForStepper(skillKey) {
    if (skillKey === 'grammar') {
      const gItems = (diagGrammarEngine.questions || []).map((q, idx) => ({
        id: q.id,
        label: `G${idx + 1}`,
        domId: `box_${q.id}`,
        answered: !!(diagGrammarEngine.userAnswers?.[q.id] || '').trim(),
        status: this.lastEvalMap[q.id]
      }));
      const vItems = (diagVocabEngine.questions || []).map((q, idx) => ({
        id: q.id,
        label: `V${idx + 1}`,
        domId: `box_${q.id}`,
        answered: !!(diagVocabEngine.userAnswers?.[q.id] || '').trim(),
        status: this.lastEvalMap[q.id]
      }));
      return [...gItems, ...vItems];
    }

    if (skillKey === 'listening') {
      const out = [];
      (diagListeningEngine.parts || []).forEach((part, pIdx) => {
        Object.keys(part.answers || {}).forEach((qId) => {
          const num = part.questions?.[qId]?.num || qId.replace('q', '');
          out.push({
            id: qId,
            label: String(num),
            partIdx: pIdx,
            domId: `box_${qId}`,
            altDomId: `inp_${qId}`,
            answered: !!(diagListeningEngine.userAnswers?.[qId] || '').trim(),
            status: this.lastEvalMap[qId]
          });
        });
      });
      return out;
    }

    if (skillKey === 'reading') {
      if (diagReadingEngine.mode === 'GROUPED_CAM') {
        return Object.keys(diagReadingEngine.expectedAnswers || {}).map((qId, idx) => ({
          id: qId,
          label: String(diagReadingEngine.questionsMap?.[qId]?.num || idx + 1),
          domId: `inp_grp_${qId}`,
          altDomId: `box_${qId}`,
          answered: !!(diagReadingEngine.userAnswers?.[qId] || '').trim(),
          status: this.lastEvalMap[qId]
        }));
      }
      return (diagReadingEngine.questionsList || []).map((q, idx) => {
        const qId = q.id || `q_${q.num || idx + 1}`;
        const u = diagReadingEngine.userAnswers?.[qId];
        const answered = typeof u === 'object' ? !!(u.answer || u.t1Val) : !!(u || '').trim();
        return {
          id: qId,
          label: String(q.num || idx + 1),
          domId: `box_${qId}`,
          answered,
          status: this.lastEvalMap[qId]
        };
      });
    }

    if (skillKey === 'writing') {
      const sub = diagWritingEngine.getWritingSubmissionData ? diagWritingEngine.getWritingSubmissionData() : {};
      return [
        { id: 'wt1', label: 'Task 1', domId: 'diag_wt1_input', altDomId: 'wt1_body1', answered: (sub.task1Words || 0) > 0 },
        { id: 'wt2', label: 'Task 2', domId: 'diag_wt2_part_1', altDomId: 'wt2_body1', answered: (sub.task2Words || 0) > 0 }
      ];
    }

    if (skillKey === 'speaking') {
      const sub = diagSpeakingEngine.getSpeakingSubmissionData ? diagSpeakingEngine.getSpeakingSubmissionData() : { questionsList: [], transcriptsList: [] };
      return (sub.questionsList || []).map((_, idx) => ({
        id: `spk_${idx + 1}`,
        label: `Q${idx + 1}`,
        domId: 'speakingQuestionsMount',
        answered: !!(sub.transcriptsList?.[idx] || '').trim() || !!(sub.audioList || []).some(a => a.questionIndex === idx)
      }));
    }

    return [];
  }

  updateProgressUI() {
    const allSkills = ['grammar', 'listening', 'reading', 'writing', 'speaking'];
    let totalCount = 0;
    let answeredCount = 0;

    allSkills.forEach(s => {
      const items = this.getSkillItemsForStepper(s);
      totalCount += items.length;
      answeredCount += items.filter(i => i.answered).length;
    });

    const pct = totalCount > 0 ? Math.round((answeredCount / totalCount) * 100) : 0;
    const fillEl = document.getElementById('diagOverallProgressFill');
    const lblEl = document.getElementById('diagOverallProgressLabel');
    if (fillEl) fillEl.style.width = `${pct}%`;
    if (lblEl) lblEl.innerText = `${pct}% (${answeredCount}/${totalCount})`;

    const strip = document.getElementById('diagQuestionStepperStrip');
    const skillLbl = document.getElementById('diagActiveSkillStepperLabel');
    if (!strip) return;

    const skillNames = {
      grammar: 'Ngữ pháp & Từ vựng:',
      listening: 'Listening:',
      reading: 'Reading:',
      writing: 'Writing:',
      speaking: 'Speaking:'
    };
    if (skillLbl) skillLbl.innerText = skillNames[this.currentSkill] || 'Các câu:';

    const curItems = this.getSkillItemsForStepper(this.currentSkill);
    strip.innerHTML = curItems.map((it) => {
      let cls = 'diag-step-dot';
      if (it.status === 'correct') cls += ' is-correct';
      else if (it.status === 'wrong') cls += ' is-wrong';
      else if (it.answered) cls += ' is-answered';
      const pArg = typeof it.partIdx === 'number' ? it.partIdx : -1;
      return `<button type="button" class="${cls}" onclick="window.diagEngine.jumpToQuestion('${it.domId}', '${it.altDomId || ''}', ${pArg})">${it.label}</button>`;
    }).join('');
  }

  jumpToQuestion(domId, altDomId = '', partIdx = -1) {
    if (this.currentSkill === 'listening' && partIdx >= 0 && diagListeningEngine.activePartIndex !== partIdx) {
      diagListeningEngine.switchPart(partIdx, false);
    }
    setTimeout(() => {
      const el = document.getElementById(domId) || (altDomId ? document.getElementById(altDomId) : null);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.style.outline = '3px solid #0284C7';
        setTimeout(() => { el.style.outline = ''; }, 1100);
      }
    }, 60);
  }

  // =========================================================================
  // 3. CẦU NỐI LƯU TRỮ & ĐỒNG BỘ
  // =========================================================================
  saveLocalDraft() {
    if (this.draftStorage) this.draftStorage.saveLocalDraft();
  }

  getSkillAnswers(skill) {
    if (skill === 'grammar') return diagGrammarEngine.userAnswers || {};
    if (skill === 'vocab') return diagVocabEngine.userAnswers || {};
    if (skill === 'listening') return diagListeningEngine.userAnswers || {};
    if (skill === 'reading') return diagReadingEngine.userAnswers || {};
    return {};
  }

  getWritingSnapshotData() {
    return (diagWritingEngine && typeof diagWritingEngine.getWritingSnapshot === 'function')
      ? diagWritingEngine.getWritingSnapshot()
      : {};
  }

  getSpeakingSnapshotData() {
    return (diagSpeakingEngine && typeof diagSpeakingEngine.getSpeakingSnapshot === 'function')
      ? diagSpeakingEngine.getSpeakingSnapshot()
      : {};
  }

  collectCurrentExamData() {
    return this.draftStorage ? this.draftStorage.collectCurrentExamData() : {};
  }

  countWords(str) {
    return this.calibrator.countWords(str);
  }

  initSpeechRecognition() {
    window.SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!window.SpeechRecognition) return;
    this.speechRecognition = new window.SpeechRecognition();
    this.speechRecognition.continuous = true;
    this.speechRecognition.interimResults = true;
    this.speechRecognition.lang = 'en-US';
  }

  toggleSpeech(targetAreaId, btnId) {
    if (!this.speechRecognition) {
      showToast("⚠️ Trình duyệt chưa hỗ trợ Web Speech. Em hãy gõ trực tiếp câu trả lời vào ô nhé!");
      return;
    }
    const btn = document.getElementById(btnId);
    const area = document.getElementById(targetAreaId);
    if (!this.isRecording) {
      try {
        this.speechRecognition.start();
        this.isRecording = true;
        if (btn) btn.innerHTML = `<i class="fa-solid fa-stop"></i> Đang nghe... Bấm dừng`;
        this.speechRecognition.onresult = (e) => {
          let str = '';
          for (let i = 0; i < e.results.length; ++i) str += e.results[i][0].transcript + ' ';
          if (area) { area.value = str.trim(); this.saveLocalDraft(); }
        };
      } catch (e) {}
    } else {
      try {
        this.speechRecognition.stop();
        this.isRecording = false;
        if (btn) btn.innerHTML = `<i class="fa-solid fa-microphone"></i> Bấm để nói tiếng Anh`;
      } catch (e) {}
    }
  }

  // =========================================================================
  // 4. NỘP BÀI: CHẤM THẬT 2 BẢN + CHỜ AI WRITING & SPEAKING TRƯỚC KHI CHỐT BAND
  // =========================================================================
  async submitFullExam() {
    await diagAccessQuota.loadQuota().catch(() => {});
    const qStat = diagAccessQuota.getStatusForTest(this.testId);
    if (!qStat.allowed) {
      diagAccessQuota.showQuotaExhaustedNotice('bài kiểm tra này');
      return;
    }

    if (!confirm("Em có chắc chắn muốn nộp bài thi để hệ thống chấm đầy đủ 4 kỹ năng (Nghe, Đọc, Viết, Nói) và xuất Báo cáo Chẩn đoán không?")) {
      return;
    }

    const btnSubmit = document.getElementById('btnSubmitFullDiagnostic');
    if (btnSubmit) {
      btnSubmit.disabled = true;
      btnSubmit.innerHTML = `⏳ Hệ thống đang chấm song song Writing & Speaking (khoảng 10–15 giây)...`;
    }

    this.snapshotSync.stopTimer();
    diagTelemetry.stop();
    this.isReviewMode = true;

    // 1. Chấm khách quan Bản 2 (Toàn diện — thời điểm bấm nộp)
    const liveGrammar = diagGrammarEngine.evaluate();
    const liveVocab = diagVocabEngine.evaluate();
    const liveLis = diagListeningEngine.evaluate();
    const liveRead = diagReadingEngine.evaluate();
    const liveWritingSub = diagWritingEngine.getWritingSubmissionData ? diagWritingEngine.getWritingSubmissionData() : {};
    const liveSpeakingSub = diagSpeakingEngine.getSpeakingSubmissionData ? diagSpeakingEngine.getSpeakingSubmissionData() : {};

    // 2. Bật Review Mode cho các phần khách quan + lưu bản đồ đúng/sai cho thanh tiến độ
    this.lastEvalMap = {};
    [...(liveGrammar.details || []), ...(liveVocab.details || []), ...(liveLis.details || []), ...(liveRead.details || [])].forEach(d => {
      if (d.questionId) this.lastEvalMap[d.questionId] = d.isCorrect ? 'correct' : 'wrong';
    });

    diagGrammarEngine.renderReviewMode(liveGrammar);
    diagVocabEngine.renderReviewMode(liveVocab);
    diagListeningEngine.renderReviewMode(liveLis);
    diagReadingEngine.renderReviewMode(liveRead);
    if (diagWritingEngine.renderReviewMode) diagWritingEngine.renderReviewMode(liveWritingSub.answersSnapshot || {});
    if (diagSpeakingEngine.renderReviewMode) diagSpeakingEngine.renderReviewMode(liveSpeakingSub.answersSnapshot || {});

    // 3. CHỜ AI CHẤM SONG SONG WRITING & SPEAKING TRƯỚC KHI CHỐT BAND TỔNG (Xóa lỗi vênh điểm!)
    const [wAiRes, sAiRes] = await Promise.all([
      diagWritingEngine.evaluateAndRenderInlineAI().catch(() => ({ overallBand: "0.0" })),
      diagSpeakingEngine.evaluateAndRenderInlineAI().catch(() => ({ overallBand: "0.0" }))
    ]);

    const liveWBand = parseFloat(wAiRes?.overallBand) || 0.0;
    const liveSBand = parseFloat(sAiRes?.overallBand) || 0.0;
    const liveLBand = this.calibrator.convertObjectiveToBand(liveLis.score, liveLis.total, this.testId);
    const liveRBand = this.calibrator.convertObjectiveToBand(liveRead.score, liveRead.total, this.testId);

    const liveBandInfo = this.calibrator.calculate4SkillBand(
      this.testId, liveLBand, liveRBand, liveWBand, liveSBand, liveGrammar.scorePercent, liveVocab.scorePercent
    );
    const liveOverallScore = this.calibrator.calculateOverallScore(liveGrammar, liveLis, liveRead, liveWBand, liveSBand, liveVocab);

    // 4. CHẤM THẬT BẢN 1 (CHUẨN GIỜ 00:00) NẾU QUÁ GIỜ — KHÔNG CÒN LỖI TRỪ CỨNG -10!
    const meta = DIAGNOSTIC_META[this.testId] || DIAGNOSTIC_META.test_01;
    const isOvertime = this.timerSeconds > (meta.snapshotSeconds || 2700);

    let officialBandInfo = liveBandInfo;
    let officialScoreNum = liveOverallScore;

    if (isOvertime && this.snapshotOfficialData) {
      const snap = this.snapshotOfficialData;
      const snapG = diagGrammarEngine.evaluate(snap.grammarAnswers || {});
      const snapV = diagVocabEngine.evaluate(snap.vocabAnswers || {});
      const snapL = diagListeningEngine.evaluate(snap.listeningAnswers || {});
      const snapR = diagReadingEngine.evaluate(snap.readingAnswers || {});

      const snapLBand = this.calibrator.convertObjectiveToBand(snapL.score, snapL.total, this.testId);
      const snapRBand = this.calibrator.convertObjectiveToBand(snapR.score, snapR.total, this.testId);

      // Quy đổi Writing/Speaking lúc 00:00 theo tỷ lệ hoàn thành thực tế so với bản nộp
      const snapW1 = snap.writingSnapshot?.task1Words || 0;
      const snapW2 = snap.writingSnapshot?.task2Words || 0;
      const liveWTotal = Math.max(1, (liveWritingSub.task1Words || 0) + (liveWritingSub.task2Words || 0));
      const wRatioSnap = Math.min(1, (snapW1 + snapW2) / liveWTotal);
      const snapWBand = (snapW1 + snapW2 === 0) ? 0.0 : Math.round((liveWBand * wRatioSnap) * 2) / 2;

      const snapSpkWords = this.countWords((snap.speakingSnapshot?.transcriptsList || []).join(' '));
      const liveSpkTotal = Math.max(1, this.countWords((liveSpeakingSub.transcriptsList || []).join(' ')));
      const sRatioSnap = Math.min(1, snapSpkWords / liveSpkTotal);
      const snapSBand = (snapSpkWords === 0 && !snap.speakingSnapshot?.hasAudio) ? 0.0 : Math.round((liveSBand * sRatioSnap) * 2) / 2;

      officialBandInfo = this.calibrator.calculate4SkillBand(
        this.testId, snapLBand, snapRBand, snapWBand, snapSBand, snapG.scorePercent, snapV.scorePercent
      );
      officialScoreNum = this.calibrator.calculateOverallScore(snapG, snapL, snapR, snapWBand, snapSBand, snapV);
    }

    // 5. Phân loại 4 trạng thái Phản xạ (Grammar + Vocab + Reading)
    const reflexSummary = diagTelemetry.classifyAll([
      ...(liveGrammar.details || []),
      ...(liveVocab.details || []),
      ...(liveRead.details || [])
    ]);

    // 6. Trích xuất Blueprint Lỗ hổng chuẩn xác (có G_* tags, AI weakCriteria, Core 3000 flag)
    const liveSpkWords = this.countWords((liveSpeakingSub.transcriptsList || []).join(' '));
    const blueprintProfile = this.calibrator.extractBlueprintProfile(
      this.testId, liveGrammar, liveRead, liveLis, liveWritingSub, liveSpkWords, liveVocab, wAiRes, sAiRes
    );

    // 7. Gom danh sách câu sai để nút [Đẩy vào Sổ tay Lỗi sai] hoạt động 1-click
    this.lastWrongSummaryItems = [
      ...(liveGrammar.wrongList || []).map(w => ({
        skill: 'Grammar', sourceTitle: meta.title,
        questionText: `Câu ${w.num} (${w.topic || w.grammarTag})`,
        userAnswer: w.userAnswer, correctAnswer: w.expectedAnswer,
        explanation: w.explanation, trapType: w.grammarTag || 'Grammar'
      })),
      ...(liveVocab.wrongList || []).map(w => ({
        skill: 'Vocabulary', sourceTitle: meta.title,
        questionText: `${w.word} — ${w.meaning}`,
        userAnswer: w.userAnswer, correctAnswer: w.expectedAnswer,
        explanation: w.example, trapType: w.tier || 'Core 3000'
      })),
      ...(liveLis.wrongList || []).map(w => ({
        skill: 'Listening', sourceTitle: meta.title,
        questionText: w.q, userAnswer: w.chosen, correctAnswer: w.expected,
        explanation: w.explanation, trapType: `Listening Part ${w.partNum || 1}`
      })),
      ...(liveRead.wrongList || []).map(w => ({
        skill: 'Reading', sourceTitle: `${meta.title} — ${liveRead.title}`,
        questionText: `Câu ${w.questionNum} (${w.skillTag || 'Reading'})`,
        userAnswer: w.userAnswer, correctAnswer: w.expectedAnswer,
        explanation: w.explanation, trapType: w.skillTag || 'Reading'
      }))
    ];

    // 8. Lấy hồ sơ Intake
    let intakeProfile = null;
    try {
      const rawIntake = localStorage.getItem('ielts_student_intake_profile');
      if (rawIntake) intakeProfile = JSON.parse(rawIntake);
    } catch (e) {}
    if (!intakeProfile) {
      intakeProfile = {
        targetBand: localStorage.getItem('ielts_student_target_band') || "6.5",
        deadline: "4 - 6 tháng (Chuẩn)",
        dailyStudyHours: "1.5 tiếng/ngày",
        completedAt: new Date().toISOString()
      };
    }

    // 9. Hiển thị Báo cáo Điều hành 1 trang
    this.banner.renderInPlaceDualResultBanner({
      isOvertime,
      timeSpent: `${Math.round(this.timerSeconds / 60)} phút`,
      snapshotTimeLabel: `${meta.snapshotMinutes} phút`,
      intakeProfile,
      reflexSummary,
      blueprintProfile,
      listeningReplaySummary: liveLis.replaySummary || { unlocked: false, count: 0, logs: [] },
      officialResult: {
        band: officialBandInfo.estimatedBand,
        score: `${officialScoreNum}/100`,
        reason: officialBandInfo.bandReason,
        lBand: officialBandInfo.lBand,
        rBand: officialBandInfo.rBand,
        wBand: officialBandInfo.wBand,
        sBand: officialBandInfo.sBand
      },
      potentialResult: {
        band: liveBandInfo.estimatedBand,
        score: `${liveOverallScore}/100`,
        reason: liveBandInfo.bandReason,
        gScore: `${liveGrammar.score}/${liveGrammar.total}`,
        vScore: `${liveVocab.score}/${liveVocab.total}`,
        lScore: `${liveLis.score}/${liveLis.total}`,
        rScore: `${liveRead.score}/${liveRead.total}`,
        lBand: liveBandInfo.lBand,
        rBand: liveBandInfo.rBand,
        wBand: liveBandInfo.wBand,
        sBand: liveBandInfo.sBand
      }
    });

    this.updateProgressUI();

    // 10. Đóng gói & lưu đầy đủ lên Firestore (stateManager.saveAttempt) + Drive
    const user = stateManager.getUser();
    const studentEmail = user.email || localStorage.getItem('ielts_student_email') || 'guest@gmail.com';
    const studentName = user.name || localStorage.getItem('ielts_student_name') || 'Học viên';
    const studentId = localStorage.getItem('tram_student_id') || 'TR-GUEST';

    const attemptSnapshot = {
      id: "diag_attempt_" + Date.now(),
      timestamp: new Date().toLocaleString('vi-VN'),
      testTitle: `${meta.title} (Set ${this.setNum})`,
      studentName,
      studentEmail,
      studentId,
      score: `Band ${officialBandInfo.estimatedBand} (${liveOverallScore}/100)`,
      timeSpent: `${Math.round(this.timerSeconds / 60)} phút`,
      moduleType: "diagnostic",
      pageUrl: `diagnostic/runner-diag.html?testId=${this.testId}&set=${this.setNum}`,
      approvalStatus: "pending_admin_approval",
      statusTag: "final_submitted",
      targetBand: intakeProfile.targetBand || "6.5",
      intakeProfile,

      details: {
        isOvertime,
        officialBand: officialBandInfo.estimatedBand,
        potentialBand: liveBandInfo.estimatedBand,
        overallScore: `${liveOverallScore}/100`,
        officialScore: `${officialScoreNum}/100`,
        timeSpent: `${Math.round(this.timerSeconds / 60)} phút`,
        bandReason: liveBandInfo.bandReason,
        gScore: `${liveGrammar.score}/${liveGrammar.total}`,
        vScore: `${liveVocab.score}/${liveVocab.total}`,
        lScore: `${liveLis.score}/${liveLis.total}`,
        rScore: `${liveRead.score}/${liveRead.total}`,
        lBand: liveBandInfo.lBand,
        rBand: liveBandInfo.rBand,
        wBand: liveBandInfo.wBand,
        sBand: liveBandInfo.sBand,
        officialLBand: officialBandInfo.lBand,
        officialRBand: officialBandInfo.rBand,
        officialWBand: officialBandInfo.wBand,
        officialSBand: officialBandInfo.sBand,
        reflexSummary,
        blueprintProfile,
        listeningReplaySummary: liveLis.replaySummary || { unlocked: false, count: 0, logs: [] },
        intakeProfile,
        targetBand: intakeProfile.targetBand || "6.5",

        grammarSnapshot: liveGrammar.answersSnapshot || {},
        gWrongList: liveGrammar.wrongList || [],
        vocabSnapshot: liveVocab.answersSnapshot || {},
        vDetails: liveVocab.details || [],
        listeningSnapshot: liveLis.answersSnapshot || {},
        lDetails: liveLis.details || [],
        readingSnapshot: liveRead.answersSnapshot || {},
        rDetails: liveRead.details || [],
        writingAnswersSnapshot: liveWritingSub.answersSnapshot || {},
        wt1Text: liveWritingSub.task1Text || '',
        wt2Text: liveWritingSub.task2Text || '',
        speakingAnswersSnapshot: liveSpeakingSub.answersSnapshot || {},
        wAiFeedback: JSON.stringify(wAiRes || {}),
        sAiFeedback: JSON.stringify(sAiRes || {})
      }
    };

    this.currentAttemptSnapshot = attemptSnapshot;

    // Lưu lên Firestore + LocalStorage qua stateManager + trừ 1 lượt trong hạn mức 3 lượt/đề
    try {
      stateManager.saveAttempt(attemptSnapshot);
      diagAccessQuota.consumeAttempt(this.testId).catch(() => {});
      // Chỉ tự động gợi ý mở nấc cao hơn khi đạt chạm trần (>= 90%), không bắt làm nối tiếp khi còn thấp
      if (this.testId === 'test_01' && liveOverallScore >= 90) localStorage.setItem('diag_unlocked_test2', 'true');
      if (this.testId === 'test_02' && liveOverallScore >= 90) localStorage.setItem('diag_unlocked_test3', 'true');
    } catch (e) {}

    this.draftStorage.clearLocalDraft();
    this.snapshotSync.syncAttemptToCloud(attemptSnapshot, "final_submitted");

    if (btnSubmit) {
      btnSubmit.innerHTML = `✓ ĐÃ NỘP BÀI — ĐANG Ở CHẾ ĐỘ XEM LẠI`;
      btnSubmit.style.background = "#059669";
    }
  }

  // =========================================================================
  // 5. KHÔI PHỤC REVIEW MODE TỪ FIRESTORE -> LOCAL -> DRIVE (GIỮ NGUYÊN PHIẾU AI)
  // =========================================================================
  async restoreReviewMode(attemptId, emailParam = "") {
    this.isReviewMode = true;
    try {
      let att = null;
      const queryEmail = emailParam || stateManager.getUser()?.email || localStorage.getItem('ielts_student_email') || '';

      // 1. Ưu tiên Firestore
      if (queryEmail && typeof FirebaseSync?.getAttemptById === 'function') {
        att = await FirebaseSync.getAttemptById(queryEmail, attemptId).catch(() => null);
      }
      // 2. Fallback LocalStorage
      if (!att || !att.details) {
        const localHist = JSON.parse(localStorage.getItem('ielts_local_history') || '[]');
        att = localHist.find(a => a.id === attemptId) || att;
      }
      // 3. Fallback Drive
      if ((!att || !att.details) && queryEmail && CLOUD_SCRIPT_URL) {
        try {
          const res = await fetch(CLOUD_SCRIPT_URL, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify({ action: "get_single_attempt", email: queryEmail, attemptId })
          });
          const cloudData = await res.json();
          if (cloudData && cloudData.attempt) att = cloudData.attempt;
        } catch (e) {}
      }

      if (!att || !att.details) return;
      const d = att.details;

      if (d.grammarSnapshot) {
        const gEval = diagGrammarEngine.evaluate(d.grammarSnapshot);
        diagGrammarEngine.renderReviewMode(gEval);
      }
      if (d.vocabSnapshot) {
        const vEval = diagVocabEngine.evaluate(d.vocabSnapshot);
        diagVocabEngine.renderReviewMode(vEval);
      }
      if (d.listeningSnapshot || d.lDetails) {
        diagListeningEngine.renderReviewMode({
          answersSnapshot: d.listeningSnapshot || {},
          details: d.lDetails || []
        });
      }
      if (d.readingSnapshot || d.rDetails) {
        diagReadingEngine.renderReviewMode({
          answersSnapshot: d.readingSnapshot || {},
          details: d.rDetails || []
        });
      }
      if (d.writingAnswersSnapshot && diagWritingEngine.renderReviewMode) {
        diagWritingEngine.renderReviewMode(d.writingAnswersSnapshot);
      }
      if (d.wAiFeedback && diagWritingEngine.renderSavedAIFeedback) {
        diagWritingEngine.renderSavedAIFeedback(d.wAiFeedback);
      }
      if (d.speakingAnswersSnapshot && diagSpeakingEngine.renderReviewMode) {
        diagSpeakingEngine.renderReviewMode({ answersSnapshot: d.speakingAnswersSnapshot });
      }
      if (d.sAiFeedback && diagSpeakingEngine.renderSavedAIFeedback) {
        diagSpeakingEngine.renderSavedAIFeedback(d.sAiFeedback);
      }

      const meta = DIAGNOSTIC_META[this.testId] || DIAGNOSTIC_META.test_01;
      this.banner.renderInPlaceDualResultBanner({
        isOvertime: !!d.isOvertime,
        timeSpent: att.timeSpent || 'N/A',
        snapshotTimeLabel: `${meta.snapshotMinutes} phút`,
        intakeProfile: d.intakeProfile || att.intakeProfile || {},
        reflexSummary: d.reflexSummary || null,
        blueprintProfile: d.blueprintProfile || {},
        listeningReplaySummary: d.listeningReplaySummary || null,
        officialResult: {
          band: d.officialBand || '0.0',
          score: d.officialScore || d.overallScore || 'N/A',
          reason: d.bandReason || '',
          lBand: d.officialLBand || d.lBand || '0.0',
          rBand: d.officialRBand || d.rBand || '0.0',
          wBand: d.officialWBand || d.wBand || '0.0',
          sBand: d.officialSBand || d.sBand || '0.0'
        },
        potentialResult: {
          band: d.potentialBand || d.officialBand || '0.0',
          score: d.overallScore || 'N/A',
          reason: d.bandReason || '',
          gScore: d.gScore || 'N/A',
          vScore: d.vScore || 'N/A',
          lScore: d.lScore || 'N/A',
          rScore: d.rScore || 'N/A',
          lBand: d.lBand || '0.0',
          rBand: d.rBand || '0.0',
          wBand: d.wBand || '0.0',
          sBand: d.sBand || '0.0'
        }
      });

      document.getElementById('btnSubmitFullDiagnostic')?.remove();
    } catch (e) {
      console.warn("[DiagEngine] Lỗi khôi phục Review Mode:", e);
    }
  }

  warpTimer(targetSeconds) { this.snapshotSync.warpTimer(targetSeconds); }
  warpTimerToSnapshot() { this.snapshotSync.warpTimerToSnapshot(); }

  // CÔNG CỤ KIỂM THỬ NHANH CƠ CHẾ CHẤM CHO ADMIN (GỌI TRONG F12 CONSOLE)
  // profile: 'weak' | 'medium' | 'strong' | 'overtime'
  runSelfTest(profile = 'medium') {
    const ratio = profile === 'weak' ? 0.3 : (profile === 'strong' ? 0.9 : 0.65);
    const fillObj = (qs, ansMap, pickFn) => {
      qs.forEach((q, idx) => {
        const shouldRight = (idx / Math.max(1, qs.length)) < ratio;
        pickFn(q, shouldRight);
      });
    };

    // 1. Auto-fill Grammar
    fillObj(diagGrammarEngine.questions || [], {}, (q, right) => {
      const val = right ? (q.answer || (q.answers && q.answers[0]) || 'A') : 'Z';
      diagGrammarEngine.recordChoice(q.id, val);
    });
    diagGrammarEngine.restoreUserInputsUI();

    // 2. Auto-fill Vocab
    fillObj(diagVocabEngine.questions || [], {}, (q, right) => {
      const val = right ? q.answer : (q.type === 'choice' ? 'D' : 'wrongword');
      diagVocabEngine.recordAnswer(q.id, val);
    });
    diagVocabEngine.restoreUserInputsUI();

    // 3. Auto-fill Listening
    (diagListeningEngine.parts || []).forEach(part => {
      const keys = Object.keys(part.answers || {});
      keys.forEach((qId, idx) => {
        const exp = Array.isArray(part.answers[qId]) ? part.answers[qId][0] : part.answers[qId];
        const val = (idx / Math.max(1, keys.length)) < ratio ? exp : 'WRONG';
        diagListeningEngine.recordAnswer(qId, val);
      });
    });

    // 4. Auto-fill Reading
    if (diagReadingEngine.mode === 'TWO_TIER') {
      (diagReadingEngine.questionsList || []).forEach((q, idx) => {
        const ok = (idx / Math.max(1, diagReadingEngine.questionsList.length)) < ratio;
        diagReadingEngine.onSelectTier1(q.id, ok ? q.correctTier1 : 'C');
        diagReadingEngine.onSelectTier2(q.id, ok ? q.correctTier2 : 'X');
      });
    } else if (diagReadingEngine.mode === 'GROUPED_CAM') {
      const keys = Object.keys(diagReadingEngine.expectedAnswers || {});
      keys.forEach((qId, idx) => {
        const exp = Array.isArray(diagReadingEngine.expectedAnswers[qId]) ? diagReadingEngine.expectedAnswers[qId][0] : diagReadingEngine.expectedAnswers[qId];
        diagReadingEngine.onInputAnswer(qId, (idx / Math.max(1, keys.length)) < ratio ? exp : 'WRONG');
      });
    } else {
      (diagReadingEngine.questionsList || []).forEach((q, idx) => {
        const qId = q.id || `q_${q.num || idx + 1}`;
        const exp = q.correctAnswer || q.finalAnswer || 'A';
        const val = (idx / Math.max(1, diagReadingEngine.questionsList.length)) < ratio ? (Array.isArray(exp) ? exp[0] : exp) : 'WRONG';
        diagReadingEngine.onInputFlatText(qId, val);
      });
    }
    diagReadingEngine.restoreUserInputsUI();

    // 5. Auto-fill Writing (test trần khóa lỗi cứng!)
    const sampleT1 = profile === 'weak'
      ? 'The chart show price of bread go up in 2001 to 2005.'
      : (profile === 'medium'
        ? 'Overall, despite of some small fluctuations, the prices of brown and white bread had a slightly rise from 2001 to 2005, while rye bread remained the lowest figure.'
        : 'Overall, wholegrain and white bread both experienced notable upward trends over the five-year period, whereas rye bread remained consistently the least expensive variety throughout.');
    const sampleT2 = profile === 'weak'
      ? 'I think technology is very good for student because they can study fast and find many informations on internet.'
      : (profile === 'medium'
        ? 'In my opinion, studying online bring many benefits for young people. Firstly, students can save time and money despite of living far from school. However, some people argue that lack of interaction make them lose focus easily and get diferent results.'
        : 'While online learning undoubtedly expands educational access and reduces commuting expenses, its long-term effectiveness still depends heavily on learner self-discipline and structured peer interaction.');

    const wt1El = document.getElementById('diag_wt1_input') || document.getElementById('wt1_body1');
    if (wt1El) { wt1El.value = sampleT1; wt1El.dispatchEvent(new Event('input')); }
    const wt2El = document.querySelector('textarea[id^="diag_wt2_"], textarea[id^="wt2_body"]');
    if (wt2El) { wt2El.value = sampleT2; wt2El.dispatchEvent(new Event('input')); }

    // 6. Auto-fill Speaking text
    const sampleSpk = profile === 'weak'
      ? 'I am student. I like English.'
      : 'Currently, I am a high school student and I use English almost every day to read articles and watch documentaries because I want to study abroad in the future.';
    (diagSpeakingEngine.flatItems || []).forEach(it => {
      diagSpeakingEngine.userAnswers[it.id] = sampleSpk;
    });
    diagSpeakingEngine.viewMode = 'summary';
    diagSpeakingEngine.render();

    if (profile === 'overtime') {
      this.warpTimerToSnapshot();
      showToast('⚡ Đã nạp bài mẫu & tua đồng hồ còn 5 giây trước 00:00! Chờ 6 giây cho đồng hồ âm rồi bấm Nộp bài để kiểm chứng 2 bảng điểm.');
    } else {
      showToast(`🧪 Đã điền tự động bộ bài mẫu [${profile.toUpperCase()}]! Giờ bấm "HOÀN THÀNH & NỘP BÀI" ở tab Speaking để xem AI chấm.`);
    }
    this.updateProgressUI();
  }
}

export const diagEngine = new DiagnosticEngineMaster();
window.diagEngine = diagEngine;
window.diagBoostTutorial = diagBoostTutorial;
window.switchSkillSection = (s) => diagEngine.switchSection(s);
window.toggleDiagSpeech = (t, b) => diagEngine.toggleSpeech(t, b);
window.submitDiagnosticExam = () => diagEngine.submitFullExam();
window.warpTimerToSnapshot = () => diagEngine.warpTimerToSnapshot();
window.warpTimer = (sec) => diagEngine.warpTimer(sec);
window.runDiagnosticSelfTest = (profile) => diagEngine.runSelfTest(profile);

document.addEventListener('DOMContentLoaded', () => diagEngine.init());
