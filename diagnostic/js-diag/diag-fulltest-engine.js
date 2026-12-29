/**
 * diagnostic/js-diag/diag-fulltest-engine.js
 * CỔNG TRUNG GIAN ĐIỀU PHỐI FULL MOCK TEST CAMBRIDGE 21 (GATEWAY / FACADE MASTER)
 * BẢN FULL ĐẦY ĐỦ 100% - KHÔNG CẮT BỚT BẤT KỲ TÍNH NĂNG NÀO
 * - ÁP DỤNG KIẾN TRÚC MODULAR GATEWAY TƯƠNG TỰ IELTS-CORE.JS
 * - LẮP RÁP 5 PHÂN HỆ: GRAMMAR (100 CÂU), LISTENING (4 PARTS), READING (3 PASSAGES), PROD (W/S), SCORING & CLOUD
 * - ĐỘT PHÁ MỚI: TỰ ĐỘNG ĐÓNG GÓI HỒ SƠ ONBOARDING INTAKE & TARGET BAND KHI NỘP BÀI FULL TEST
 * - DUY TRÌ 100% TÍNH TƯƠNG THÍCH TOÀN CỤC: WINDOW.FTENGINE, WINDOW.SWITCHFULLTESTSECTION, WINDOW.SUBMITFULLMOCKTESTEXAM
 * - ĐIỀU PHỐI VÒNG ĐỜI: TIMER, NỘP BÀI CHẤM ĐIỂM ĐA TẦNG, LƯU CLOUD DRIVE & REVIEW MODE
 */

import { ftGrammarSection } from './fulltest-core/ft-grammar-section.js';
import { ftListeningSection } from './fulltest-core/ft-listening-section.js';
import { ftReadingSection } from './fulltest-core/ft-reading-section.js';
import { ftProdSection } from './fulltest-core/ft-prod-section.js';
import { ftScoringCloud } from './fulltest-core/ft-scoring-cloud.js';
import { diagSpeakingEngine } from './diag-speaking.js';
import { diagAIService } from './diag-ai.js';
import { diagAccessQuota } from './diag-access-quota.js';
import { stateManager } from '../../js/state.js';
import { showToast } from '../../js/shared/ui-toast.js';

class DiagnosticFullTestEngineMaster {
  constructor() {
    this.currentSection = "grammar";
    this.setNum = 1;
    this.timerSeconds = 0;
    this.timerInterval = null;
    this.isReviewMode = false;
    this.currentAttemptSnapshot = null;

    // Gắn tham chiếu trực tiếp đến 5 phân hệ chuyên trách
    this.grammarSection = ftGrammarSection;
    this.listeningSection = ftListeningSection;
    this.readingSection = ftReadingSection;
    this.prodSection = ftProdSection;
    this.scoringCloud = ftScoringCloud;
  }

  // =========================================================================
  // 1. KHỞI TẠO VÀ ĐỒNG BỘ 5 PHÂN HỆ KHI MỞ TRANG THI
  // =========================================================================
  async init() {
    const urlParams = new URLSearchParams(window.location.search);
    const rawSet = parseInt(urlParams.get('set') || urlParams.get('ver'), 10);
    this.setNum = (!isNaN(rawSet) && rawSet >= 1 && rawSet <= 3) ? rawSet : 1;

    // Cập nhật tiêu đề bài thi
    const titleEl = document.getElementById('fullTestHeaderTitle');
    if (titleEl) {
      titleEl.innerText = `IELTS FULL MOCK TEST • CAMBRIDGE 21 (SET ${this.setNum})`;
    }

    // 1. Nạp 100 câu Ngữ pháp
    await this.grammarSection.load('ftGrammarMount');

    // 2. Nạp 4 phần Listening Cambridge 21
    await this.listeningSection.load(this.setNum, 'ftListeningMount', 'ftAudioPlayer');

    // 3. Nạp 3 bài đọc Reading Cambridge 21
    await this.readingSection.load(this.setNum, 'ftReadingMount');

    // 4. Render phần Writing Task 1 & Task 2
    this.prodSection.renderWriting('ftWritingMount');

    // 5. Render phần Speaking Full 3 Parts (Phòng thi mô phỏng Speaking Studio)
    await this.prodSection.renderSpeaking('ftSpeakingMount');

    // 6. Bật đồng hồ đếm giây phòng thi
    this.startTimer();

    // 7. Khôi phục Review Mode nếu có attemptId trên URL (Hỗ trợ Admin / Phụ huynh xem từ xa)
    const attemptId = urlParams.get('attemptId');
    const emailParam = urlParams.get('email') || '';
    if (attemptId) {
      await this.restoreReviewMode(attemptId, emailParam);
    }
  }

  // =========================================================================
  // 2. ĐIỀU KHIỂN ĐỒNG HỒ & CHUYỂN TAB CÁC PHẦN THI
  // =========================================================================
  startTimer() {
    this.timerSeconds = 0;
    const disp = document.getElementById('fullTestTimerDisplay');
    clearInterval(this.timerInterval);

    this.timerInterval = setInterval(() => {
      if (this.isReviewMode) return;
      this.timerSeconds++;
      if (disp) {
        const mm = String(Math.floor(this.timerSeconds / 60)).padStart(2, '0');
        const ss = String(this.timerSeconds % 60).padStart(2, '0');
        disp.innerText = `${mm}:${ss}`;
      }
    }, 1000);
  }

  switchSection(key) {
    ['grammar', 'listening', 'reading', 'writing', 'speaking'].forEach(s => {
      const tab = document.getElementById(`tab_ft_${s}`);
      const sec = document.getElementById(`section_ft_${s}`);
      if (tab) tab.classList.toggle('active', s === key);
      if (sec) sec.style.display = (s === key) ? 'block' : 'none';
    });
    this.currentSection = key;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // Bộ điều hướng ghi nhận đáp án chung cho các module
  recordAnswer(skill, qId, val) {
    if (skill === 'grammar') this.grammarSection.recordAnswer(qId, val);
    else if (skill === 'listening') this.listeningSection.recordAnswer(qId, val);
    else if (skill === 'reading') this.readingSection.recordAnswer(qId, val);
  }

  // =========================================================================
  // 3. TỔNG HỢP KẾT QUẢ, NỘP BÀI THI & ĐỒNG BỘ GOOGLE DRIVE CLOUD
  // =========================================================================
  async submitFullMockTest() {
    await diagAccessQuota.loadQuota().catch(() => {});
    const qStat = diagAccessQuota.getStatusForTest('fulltest');
    if (!qStat.allowed) {
      diagAccessQuota.showQuotaExhaustedNotice('Full Mock Test');
      return;
    }

    if (!confirm("Em có chắc chắn muốn nộp toàn bộ bài Full Mock Test để xuất Overall Band Score chuẩn và xem lời giải chi tiết từng phần?")) return;

    const btn = document.getElementById('btnSubmitFullMockTest');
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = `⏳ Hệ thống đang chấm song song Writing & Speaking (khoảng 10–15s)...`;
    }

    clearInterval(this.timerInterval);
    this.isReviewMode = true;

    // 1. Chấm điểm Ngữ pháp
    const gResult = this.grammarSection.evaluateQuick();
    this.grammarSection.grade(false);

    // 2. Chấm điểm Listening 40 câu
    const lResult = this.listeningSection.evaluate();
    this.listeningSection.renderReviewMode();

    // 3. Chấm điểm Reading 40 câu
    const rResult = this.readingSection.evaluate();
    this.readingSection.renderReviewMode();

    // 4. Lấy dữ liệu Writing & Speaking + Chờ AI chấm thật song song trước khi chốt Overall Band!
    const wResult = this.prodSection.evaluateWriting();
    const sResult = this.prodSection.evaluateSpeaking();
    const t1Img = await this.prodSection.loadTask1ImageBase64();

    const [wAiObj, sAiObj] = await Promise.all([
      (wResult.wt1Words > 0 || wResult.wt2Words > 0)
        ? diagAIService.evaluateWritingDiagnostic(
            'fulltest',
            'Task 1: Price of bread 2001-2005 | Task 2: Classroom teaching gone by 2050',
            wResult.t1Text,
            wResult.t2Text,
            t1Img
          ).catch(() => null)
        : Promise.resolve(null),
      (sResult.totalWords > 0 || sResult.hasAudio)
        ? diagSpeakingEngine.evaluateAndRenderInlineAI().catch(() => null)
        : Promise.resolve(null)
    ]);

    const finalWriteBand = wAiObj?.overallBand || wResult.writeBand;
    const finalT1Band = wAiObj?.task1Band || wResult.t1Band;
    const finalT2Band = wAiObj?.task2Band || wResult.t2Band;
    const finalSpkBand = sAiObj?.overallBand || sResult.spkBand;

    if (wAiObj) {
      this.scoringCloud.renderStructuredWritingCard(wAiObj, wResult.wt1Words, wResult.wt2Words);
    }

    // 6. Tính Overall Band chính thức theo chuẩn IDP & British Council (dùng điểm AI thật!)
    const overallBand = this.scoringCloud.calculateIELTSOverall(
      lResult.band,
      rResult.band,
      finalWriteBand,
      finalSpkBand
    );

    // 7. Render Banner kết quả nổi trên đầu trang
    this.scoringCloud.renderInPlaceResultBanner({
      overallBand,
      timeSpent: `${Math.round(this.timerSeconds / 60)} phút`,
      lisBand: lResult.band,
      lCorrect: lResult.lCorrect,
      readBand: rResult.band,
      rCorrect: rResult.rCorrect,
      writeBand: finalWriteBand,
      t1Band: finalT1Band,
      t2Band: finalT2Band,
      wt1Words: wResult.wt1Words,
      wt2Words: wResult.wt2Words,
      spkBand: finalSpkBand,
      gScore: gResult.score,
      gTotal: gResult.total
    });

    // 🔴 8. BẮT TRỌN GÓI HỒ SƠ KHẢO SÁT KỲ VỌNG ONBOARDING INTAKE TỪ BỘ NHỚ LOCAL
    let intakeProfile = null;
    try {
      const rawIntake = localStorage.getItem('ielts_student_intake_profile');
      if (rawIntake) {
        intakeProfile = JSON.parse(rawIntake);
      }
    } catch (e) {
      console.warn("[DiagFullTestEngine] Lỗi đọc hồ sơ intake profile:", e);
    }

    if (!intakeProfile) {
      intakeProfile = {
        targetBand: localStorage.getItem('ielts_student_target_band') || "6.5",
        studentRole: "Học sinh Cấp 3",
        schoolType: "Trường Công lập thường",
        schoolEnglishGpa: "6.5 - 7.9",
        priorTesting: "Chưa từng thi",
        purpose: "Xét tuyển Đại học Top đầu",
        deadline: "4 - 6 tháng (Chuẩn)",
        fearedSkill: "Writing (Bí ý tưởng, sợ viết)",
        dailyStudyHours: "1.5 tiếng/ngày",
        completedAt: new Date().toISOString()
      };
    }

    // 9. Đóng gói Snapshot lưu LocalStorage và bắn lên Google Drive
    const studentEmail = localStorage.getItem('ielts_student_email') || 'guest@gmail.com';
    const studentName = localStorage.getItem('ielts_student_name') || 'Học viên';
    const studentId = localStorage.getItem('tram_student_id') || 'TR-FULLTEST';

    const attemptSnapshot = {
      id: "ft_attempt_" + Date.now(),
      timestamp: new Date().toLocaleString('vi-VN'),
      testTitle: `Cambridge 21 Full Mock Test (Set ${this.setNum})`,
      studentName: studentName,
      studentEmail: studentEmail,
      studentId: studentId,
      score: `Band ${overallBand}`,
      timeSpent: `${Math.round(this.timerSeconds / 60)} phút`,
      moduleType: "fulltest",
      pageUrl: `diagnostic/runner-fulltest.html?set=${this.setNum}`,
      approvalStatus: "pending_admin_approval",

      // 🎯 KHÓA CHẶT TARGET BAND VÀ TIỀN SỬ HỌC THUẬT VÀO GÓI TIN FULL TEST
      targetBand: intakeProfile.targetBand || "6.5",
      intakeProfile: intakeProfile,

      details: {
        overallBand,
        timeSpent: `${Math.round(this.timerSeconds / 60)} phút`,
        lisBand: lResult.band,
        lCorrect: lResult.lCorrect,
        readBand: rResult.band,
        rCorrect: rResult.rCorrect,
        writeBand: finalWriteBand,
        t1Band: finalT1Band,
        t2Band: finalT2Band,
        spkBand: finalSpkBand,
        gScore: gResult.score,
        gTotal: gResult.total,
        
        // BẢO LƯU TRỌN VẸN HỒ SƠ INTAKE TRONG DETAILS
        intakeProfile: intakeProfile,
        targetBand: intakeProfile.targetBand || "6.5",

        grammarAnswers: this.grammarSection.userAnswers || {},
        listeningAnswers: this.listeningSection.userAnswers || {},
        readingAnswers: this.readingSection.userAnswers || {},
        writingAnswers: {
          task1: wResult.t1Text,
          task2: wResult.t2Text
        },
        speakingAnswers: sResult.transcripts || {},
        wAiFeedback: wAiObj ? JSON.stringify(wAiObj) : "",
        sAiFeedback: sAiObj ? JSON.stringify(sAiObj) : ""
      }
    };

    this.currentAttemptSnapshot = attemptSnapshot;

    // Lưu lên Firestore + LocalStorage + Google Drive Cloud + trừ 1 lượt hạn mức
    try {
      stateManager.saveAttempt(attemptSnapshot);
      diagAccessQuota.consumeAttempt('fulltest').catch(() => {});
    } catch (e) {}
    this.scoringCloud.saveAttemptLocally(attemptSnapshot);
    this.scoringCloud.syncAttemptToCloud(attemptSnapshot);

    if (btn) {
      btn.innerHTML = `✓ ĐÃ NỘP BÀI — ĐANG Ở CHẾ ĐỘ XEM LẠI`;
      btn.style.background = "#059669";
    }
  }

  // =========================================================================
  // 4. PHỤC HỒI TOÀN BỘ BÀI THI KHI Ở CHẾ ĐỘ REVIEW MODE
  // =========================================================================
  async restoreReviewMode(attemptId, emailParam = "") {
    this.isReviewMode = true;
    clearInterval(this.timerInterval);

    try {
      const att = await this.scoringCloud.fetchAttemptForReview(attemptId, emailParam);
      if (!att || !att.details) return;
      const d = att.details;

      // Phục hồi Ngữ pháp
      if (d.grammarAnswers) {
        this.grammarSection.restore(d.grammarAnswers);
      }

      // Phục hồi Listening
      if (d.listeningAnswers) {
        this.listeningSection.restore(d.listeningAnswers);
      }

      // Phục hồi Reading
      if (d.readingAnswers) {
        this.readingSection.restore(d.readingAnswers);
      }

      // Phục hồi Writing & Speaking
      this.prodSection.restore(d.writingAnswers, d.speakingAnswers);

      // Phục hồi nhận xét của AI nếu có
      if (d.wAiFeedback) {
        try {
          const parsedW = JSON.parse(d.wAiFeedback);
          this.scoringCloud.renderStructuredWritingCard(parsedW);
        } catch (e) {
          this.scoringCloud.renderInlineWritingAICard(d.writingAnswers?.task1 || '', d.writingAnswers?.task2 || '', d.wAiFeedback);
        }
      }
      if (d.sAiFeedback) {
        try {
          const parsedS = JSON.parse(d.sAiFeedback);
          diagSpeakingEngine.renderSavedAIFeedback(parsedS);
        } catch (e) {
          this.scoringCloud.renderInlineSpeakingAICard(d.speakingAnswers || {}, d.sAiFeedback);
        }
      }

      // Vẽ lại Banner kết quả nổi
      this.scoringCloud.renderInPlaceResultBanner({
        overallBand: d.overallBand || att.score.replace('Band ', '').trim(),
        timeSpent: att.timeSpent || '180 phút',
        lisBand: d.lisBand || '0.0',
        lCorrect: d.lCorrect || 0,
        readBand: d.readBand || '0.0',
        rCorrect: d.rCorrect || 0,
        writeBand: d.writeBand || '0.0',
        t1Band: d.t1Band || '0.0',
        t2Band: d.t2Band || '0.0',
        spkBand: d.spkBand || '0.0',
        gScore: d.gScore || 0,
        gTotal: d.gTotal || 100
      });

      document.getElementById('btnSubmitFullMockTest')?.remove();
    } catch (e) {
      console.warn("[DiagnosticFullTestEngineMaster] Lỗi khôi phục Review Mode:", e);
    }
  }

  // =========================================================================
  // 5. CÁC HÀM CẦU NỐI (PROXIES) CHO HTML ONCLICK / ONINPUT TRỰC TIẾP
  // =========================================================================
  gradeGrammarSection(useAI) { return this.grammarSection.grade(useAI); }
  resetGrammarSection() { return this.grammarSection.reset(); }
  switchLisPart(idx) { return this.listeningSection.switchPart(idx); }
  switchReadPassage(idx) { return this.readingSection.switchPassage(idx); }
  updateWordCount(a, c, m) { return this.prodSection.updateWordCount(a, c, m); }
  toggleSpeech(t, b, s) { return this.prodSection.toggleSpeech(t, b, s); }
  recordSpeakingText(q, v, s) { return this.prodSection.recordSpeakingText(q, v, s); }

  // Các hàm cầu nối kéo thả Matching Listening
  handleDragStart(e, k, t) { return this.listeningSection.handleDragStart(e, k, t); }
  handleDragOver(e) { return this.listeningSection.handleDragOver(e); }
  handleDragLeave(e) { return this.listeningSection.handleDragLeave(e); }
  handleDrop(e, q) { return this.listeningSection.handleDrop(e, q); }
  selectOptionCard(k, t, el) { return this.listeningSection.selectOptionCard(k, t, el); }
  handleDropzoneClick(q) { return this.listeningSection.handleDropzoneClick(q); }
  clearDropAnswer(q, e) { return this.listeningSection.clearDropAnswer(q, e); }

  // CÔNG CỤ KIỂM THỬ NHANH CƠ CHẾ CHẤM CHO ADMIN TRÊN FULL MOCK TEST (F12 CONSOLE)
  // Dùng chung đúng lệnh: runDiagnosticSelfTest('weak' | 'medium' | 'strong')
  runSelfTest(profile = 'medium') {
    const ratio = profile === 'weak' ? 0.3 : (profile === 'strong' ? 0.9 : 0.65);

    // 1. Auto-fill 100 câu Grammar
    const allG = [];
    (this.grammarSection.grammarData?.parts || []).forEach(p => {
      (p.questions || []).forEach(q => allG.push(q));
    });
    allG.forEach((q, idx) => {
      const ok = (idx / Math.max(1, allG.length)) < ratio;
      const exp = q.type === 'choice' ? (q.answer || 'A') : ((q.answers && q.answers[0]) || q.answer || 'test');
      this.grammarSection.recordAnswer(q.id, ok ? exp : 'WRONG');
    });
    this.grammarSection.restoreInputsUI();

    // 2. Auto-fill 40 câu Listening
    const allL = [];
    (this.listeningSection.lisParts || []).forEach(p => {
      Object.entries(p.answers || {}).forEach(([qid, exp]) => allL.push({ qid, exp }));
    });
    allL.forEach((it, idx) => {
      const ok = (idx / Math.max(1, allL.length)) < ratio;
      const val = Array.isArray(it.exp) ? it.exp[0] : it.exp;
      this.listeningSection.recordAnswer(it.qid, ok ? String(val) : 'WRONG');
    });

    // 3. Auto-fill 40 câu Reading
    const allR = [];
    (this.readingSection.readPassages || []).forEach(p => {
      Object.entries(p.answers || {}).forEach(([qid, exp]) => allR.push({ qid, exp }));
    });
    allR.forEach((it, idx) => {
      const ok = (idx / Math.max(1, allR.length)) < ratio;
      const val = Array.isArray(it.exp) ? it.exp[0] : it.exp;
      this.readingSection.recordAnswer(it.qid, ok ? String(val) : 'WRONG');
    });

    // 4. Auto-fill Writing Task 1 (150+ từ cho medium/strong) & Task 2 (250+ từ cho medium/strong)
    const sampleT1 = profile === 'weak'
      ? 'The chart show price of bread from 2001 to 2005. Brown bread go up and rye bread is cheap.'
      : (profile === 'medium'
        ? 'The line graph illustrates the price of four diferent kinds of bread in dollars between 2001 and 2005. Overall, despite of some small fluctuations, brown and white bread had a slightly rise over the period, while rye bread remained the lowest figure. In 2001, wholegrain bread started at 0.8 dollars, which was the highest among four types, whereas rye, white and brown bread all stood at 0.6 dollars. By 2002, wholegrain bread peaked sharply at 1.8 dollars before dropping dramatically to around 0.7 dollars in 2004 and ending at 0.8 dollars in 2005. In contrast, brown bread increased much dramatically to nearly 1.6 dollars in 2002 and stayed at the top position until 2005. Meanwhile, white bread rose steadily from 0.6 to 1.3 dollars, and rye bread stayed relatively stable around 0.6 to 0.7 dollars throughout the five-year period.'
        : 'The line graph compares the prices of four varieties of bread—rye, white, brown, and wholegrain—measured in dollars over a five-year period from 2001 to 2005. Overall, while brown and white bread experienced pronounced upward trajectories to become the most expensive options by 2005, wholegrain fluctuated sharply and rye remained consistently the cheapest. In 2001, wholegrain was the costliest at $0.80, whereas the other three varieties were equally priced at $0.60. One year later, wholegrain surged to a period peak of $1.80, while brown bread climbed steeply to approximately $1.55. Subsequently, however, wholegrain fell markedly to just over $0.70 in 2004 before recovering slightly to its initial $0.80 in 2005. By contrast, brown bread maintained its lead, fluctuating between $1.40 and $1.60 for the remainder of the period. White bread rose steadily throughout, reaching $1.30 by 2005, whereas rye bread showed minimal variation, hovering between $0.50 and $0.70.');

    const sampleT2 = profile === 'weak'
      ? 'I think in 2050 teacher is still important because computer cannot understand student feeling. Student need teacher to learn good.'
      : (profile === 'medium'
        ? 'Some people believe that traditional classrooms with teachers and students will disappear completely by 2050. In my opinion, although technology will change education significantly, I partly disagree with this view because human teachers still play an irreplaceable role. Firstly, online learning platforms and AI tutors bring many benefits for young learners. Students can access lessons anywhere and save time despite of living far from big cities. Furthermore, digital tools allow learners to review lectures at their own pace and find diferent resources easily. This makes education more flexible and affordable for many families. However, completely removing physical classrooms would cause serious problems. Young students often lack self-discipline, so without direct supervision from a teacher, they easily lose focus and get distracted by social media. In addition, school is not only a place to learn academic knowledge, it also helps children build communication skills, teamwork and emotional intelligence through real-life interaction with peers and mentors. For example, a teacher can notice when a student feel stressed and give timely encouragement, which a machine cannot do genuinely. In conclusion, while online technology will certainly become a bigger part of schooling by 2050, traditional classrooms will not vanish entirely because human guidance and social connection remain essential for holistic development.'
        : 'It is sometimes argued that conventional face-to-face classroom instruction will become obsolete by 2050 owing to rapid advances in educational technology. While digital platforms will undoubtedly transform how knowledge is delivered, I strongly disagree that traditional classrooms and human teachers will disappear entirely. Admittedly, online learning offers compelling advantages in terms of accessibility and personalisation. Adaptive software can tailor exercises to each learner’s pace, enabling students in remote areas to access high-quality instruction without incurring commuting or relocation costs. For motivated adult learners acquiring technical skills, self-paced virtual courses may indeed supersede physical lectures. Nevertheless, formal schooling serves far broader developmental functions than mere information transfer. Children and adolescents rely heavily on structured environments, peer collaboration, and real-time mentorship to cultivate social competence, resilience, and critical dialogue. Moreover, experienced teachers read subtle non-verbal cues—such as confusion, anxiety, or disengagement—and adjust their pedagogical approach instantaneously, a nuanced interpersonal capability that artificial intelligence cannot authentically replicate. Consequently, a hybrid model in which technology handles routine drills while human educators guide discussion and mentorship is far more plausible than the total extinction of classrooms. In conclusion, although digital tools will increasingly augment modern education, the irreplaceable social and emotional value of human teaching ensures that physical classrooms will endure well beyond 2050.');

    const wt1El = document.getElementById('ft_writing_task1');
    const wt2El = document.getElementById('ft_writing_task2');
    if (wt1El) { wt1El.value = sampleT1; this.prodSection.updateWordCount('ft_writing_task1', 'wc_task1', 150); }
    if (wt2El) { wt2El.value = sampleT2; this.prodSection.updateWordCount('ft_writing_task2', 'wc_task2', 250); }

    // 5. Auto-fill Speaking 3 Parts
    const sampleSpk = profile === 'weak'
      ? 'I live in small city. I like food.'
      : 'I currently live in Ho Chi Minh City, which is a vibrant metropolis in southern Vietnam. What I appreciate most is its dynamic energy and endless opportunities for young people, although traffic congestion during rush hour can be quite exhausting.';
    (diagSpeakingEngine.flatItems || []).forEach(it => {
      diagSpeakingEngine.userAnswers[it.id] = sampleSpk;
    });
    diagSpeakingEngine.viewMode = 'summary';
    diagSpeakingEngine.render('ftSpeakingMount');

    showToast(`🧪 Đã điền tự động Full Mock Test [${profile.toUpperCase()}] (100 Grammar + 40 Lis + 40 Read + 2 Writing + 13 Speaking)! Bấm Nộp bài ở tab 5. Full Speaking để xem kết quả chấm AI.`);
  }
}

// Khởi tạo Singleton Engine
export const ftEngine = new DiagnosticFullTestEngineMaster();
window.ftEngine = ftEngine;
window.switchFullTestSection = (s) => ftEngine.switchSection(s);
window.submitFullMockTestExam = () => ftEngine.submitFullMockTest();
window.runDiagnosticSelfTest = (profile) => ftEngine.runSelfTest(profile);

// Tự động khởi chạy khi DOM tải xong
document.addEventListener('DOMContentLoaded', () => ftEngine.init());
