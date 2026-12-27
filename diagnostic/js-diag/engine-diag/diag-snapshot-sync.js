/**
 * diagnostic/js-diag/engine-diag/diag-snapshot-sync.js
 * ĐỒNG HỒ ĐẾM NGƯỢC CHẠY XUỐNG ÂM (-01:25) + ĐÓNG BĂNG BẢN 1 (CHUẨN GIỜ 00:00) + CLOUD HEARTBEAT
 * - Đếm ngược từ thời lượng quy định về 00:00; chạm 00:00 tự đóng băng Snapshot Bản 1 để chấm THẬT
 * - Nếu học sinh làm tiếp sau 00:00 -> đồng hồ chạy xuống âm (-00:01, -01:25) màu đỏ nhấp nháy
 * - Học sinh bấm Nộp bất cứ lúc nào -> ra Bản 2 (Toàn diện) song song Bản 1 (Chuẩn giờ)
 * - Heartbeat tự lưu Cloud mỗi 2 phút + Hàng đợi Retry 15s chống rớt mạng
 */

import { CONFIG } from '../../../js/config.js';

export const CLOUD_SCRIPT_URL = CONFIG.DRIVE_STORAGE_URL;

export const DIAGNOSTIC_META = {
  test_01: {
    title: "TEST 1: KHẢO SÁT NỀN TẢNG (45 PHÚT)",
    targetBand: "0 - 4.5 (Max 5.0)",
    baseMinutes: 45,
    snapshotMinutes: 45,
    snapshotSeconds: 45 * 60
  },
  test_02: {
    title: "TEST 2: KHẢO THÍ CHUẨN HÓA (90 PHÚT)",
    targetBand: "4.5 - 6.0 (Max 6.5)",
    baseMinutes: 90,
    snapshotMinutes: 90,
    snapshotSeconds: 90 * 60
  },
  test_03: {
    title: "TEST 3: THỬ THÁCH ĐỈNH CAO (100 PHÚT)",
    targetBand: "6.0 - 7.5+",
    baseMinutes: 100,
    snapshotMinutes: 100,
    snapshotSeconds: 100 * 60
  }
};

export class DiagSnapshotSync {
  constructor(masterEngine) {
    this.master = masterEngine;
    this.timerSeconds = 0; // tổng số giây đã trôi qua
    this.timerInterval = null;
    this.isSnapshotTaken = false;
    this.snapshotOfficialData = null;
    this.cloudRetryQueue = [];
    this.retryInterval = null;
  }

  formatCountdown(remainingSec) {
    const isNeg = remainingSec < 0;
    const abs = Math.abs(Math.floor(remainingSec));
    const mm = String(Math.floor(abs / 60)).padStart(2, '0');
    const ss = String(abs % 60).padStart(2, '0');
    return `${isNeg ? '-' : ''}${mm}:${ss}`;
  }

  updateTimerUI() {
    const meta = DIAGNOSTIC_META[this.master.testId] || DIAGNOSTIC_META.test_01;
    const limitSec = meta.snapshotSeconds || (45 * 60);
    const remaining = limitSec - this.timerSeconds;
    const disp = document.getElementById('sectionTimerDisplay');
    const badge = document.getElementById('sectionTimerBadge');

    if (disp) {
      disp.innerText = this.formatCountdown(remaining);
    }
    if (badge) {
      badge.classList.remove('is-warning', 'is-overtime');
      if (remaining < 0) {
        badge.classList.add('is-overtime');
        badge.title = 'Đã quá giờ chuẩn — Bản 1 đã được tự động chốt lúc 00:00. Em cứ làm tiếp để hoàn thiện Bản 2 Toàn diện!';
      } else if (remaining <= 5 * 60) {
        badge.classList.add('is-warning');
        badge.title = 'Sắp hết giờ chuẩn!';
      } else {
        badge.title = `Thời gian làm bài chuẩn: ${meta.snapshotMinutes} phút`;
      }
    }
  }

  startTimer() {
    const meta = DIAGNOSTIC_META[this.master.testId] || DIAGNOSTIC_META.test_01;
    const targetThresholdSec = meta.snapshotSeconds || (45 * 60);

    this.updateTimerUI();
    clearInterval(this.timerInterval);
    this.timerInterval = setInterval(() => {
      if (this.master.isReviewMode) return;
      this.timerSeconds++;
      this.updateTimerUI();

      // 1. CHẠM 00:00 -> TỰ ĐỘNG ĐÓNG BĂNG BẢN 1 (CHUẨN GIỜ) ĐỂ CHẤM THẬT
      if (!this.isSnapshotTaken && this.timerSeconds >= targetThresholdSec) {
        this.takeSilentSnapshotAndSyncCloud();
      }

      // 2. CLOUD HEARTBEAT MỖI 120 GIÂY
      if (this.timerSeconds > 0 && this.timerSeconds % 120 === 0) {
        this.syncHeartbeatToCloud();
      }

      // 3. LƯU NHÁP LOCAL MỖI 10 GIÂY
      if (this.timerSeconds % 10 === 0) {
        this.master.saveLocalDraft();
      }
    }, 1000);
  }

  stopTimer() {
    clearInterval(this.timerInterval);
  }

  takeSilentSnapshotAndSyncCloud() {
    this.isSnapshotTaken = true;
    const meta = DIAGNOSTIC_META[this.master.testId] || DIAGNOSTIC_META.test_01;

    this.snapshotOfficialData = {
      timestamp: new Date().toLocaleTimeString('vi-VN'),
      elapsedSeconds: this.timerSeconds,
      snapshotMinutes: meta.snapshotMinutes,
      grammarAnswers: JSON.parse(JSON.stringify(this.master.getSkillAnswers('grammar'))),
      vocabAnswers: JSON.parse(JSON.stringify(this.master.getSkillAnswers('vocab'))),
      listeningAnswers: JSON.parse(JSON.stringify(this.master.getSkillAnswers('listening'))),
      readingAnswers: JSON.parse(JSON.stringify(this.master.getSkillAnswers('reading'))),
      writingSnapshot: this.master.getWritingSnapshotData(),
      speakingSnapshot: this.master.getSpeakingSnapshotData()
    };

    try {
      localStorage.setItem(`diag_snapshot_${this.master.testId}`, JSON.stringify(this.snapshotOfficialData));
    } catch (e) {}

    const studentEmail = localStorage.getItem('ielts_student_email') || 'guest@gmail.com';
    const studentName = localStorage.getItem('ielts_student_name') || 'Học viên';
    const studentId = localStorage.getItem('tram_student_id') || 'TR-GUEST';

    const timedSnapshotAttempt = {
      id: "diag_snap_" + Date.now(),
      timestamp: new Date().toLocaleString('vi-VN'),
      testTitle: `${meta.title} (Mốc Chuẩn Giờ ${meta.snapshotMinutes}p)`,
      studentName,
      studentEmail,
      studentId,
      score: `Chốt giờ ${meta.snapshotMinutes}p (Đang tiếp tục làm Bản 2)`,
      timeSpent: `${meta.snapshotMinutes} phút`,
      moduleType: "diagnostic",
      pageUrl: `diagnostic/runner-diag.html?testId=${this.master.testId}&set=${this.master.setNum}`,
      statusTag: "official_timed_snapshot",
      approvalStatus: "pending_admin_approval",
      details: {
        isOvertime: false,
        timeSpent: `${meta.snapshotMinutes} phút`,
        snapshotData: this.snapshotOfficialData
      }
    };

    this.syncAttemptToCloud(timedSnapshotAttempt, "official_timed_snapshot");
    this.showToastNotification(
      `⏱️ Đã chạm 00:00 — Hệ thống đã tự động đóng băng Bản 1 (${meta.snapshotMinutes}p). Em cứ làm tiếp thoải mái để bấm nộp ra Bản 2 Toàn Diện nhé!`
    );
  }

  syncHeartbeatToCloud() {
    if (this.master.isReviewMode) return;
    const studentEmail = localStorage.getItem('ielts_student_email');
    if (!studentEmail || studentEmail === 'guest@gmail.com') return;

    const draftData = this.master.collectCurrentExamData();
    const heartbeatPayload = {
      id: `draft_${studentEmail}_${this.master.testId}`,
      timestamp: new Date().toLocaleString('vi-VN'),
      testTitle: `${DIAGNOSTIC_META[this.master.testId]?.title || this.master.testId} (Tự lưu 2 phút/lần)`,
      studentName: localStorage.getItem('ielts_student_name') || 'Học viên',
      studentEmail,
      score: "Đang làm bài...",
      timeSpent: `${Math.round(this.timerSeconds / 60)} phút`,
      moduleType: "diagnostic",
      statusTag: "draft_heartbeat",
      details: draftData
    };

    this.syncAttemptToCloud(heartbeatPayload, "draft_heartbeat");
  }

  syncAttemptToCloud(snapshot, tag = "final_submitted") {
    if (!CLOUD_SCRIPT_URL || !snapshot || !snapshot.studentEmail) return;

    fetch(CLOUD_SCRIPT_URL, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "save_attempt", attempt: snapshot, tag })
    }).catch(() => {
      this.cloudRetryQueue.push({ snapshot, tag });
    });
  }

  initCloudRetryProcessor() {
    clearInterval(this.retryInterval);
    this.retryInterval = setInterval(() => {
      if (this.cloudRetryQueue.length === 0) return;
      const item = this.cloudRetryQueue.shift();
      this.syncAttemptToCloud(item.snapshot, item.tag);
    }, 15000);
  }

  showToastNotification(msg) {
    let toast = document.getElementById('diagSnapshotToast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'diagSnapshotToast';
      toast.style.cssText = `
        position: fixed; bottom: 20px; right: 20px; z-index: 99999; max-width: 420px;
        background: #065F46; color: #FFFFFF; font-weight: 800; font-size: 13px; line-height: 1.5;
        padding: 12px 18px; border-radius: 14px; box-shadow: 0 8px 24px rgba(0,0,0,0.28);
        border: 2px solid #34D399; transition: opacity 0.3s ease;
      `;
      document.body.appendChild(toast);
    }
    toast.innerText = msg;
    toast.style.display = 'block';
    toast.style.opacity = '1';
    setTimeout(() => {
      toast.style.opacity = '0';
      setTimeout(() => { toast.style.display = 'none'; }, 300);
    }, 5500);
  }

  warpTimer(targetSeconds) {
    this.timerSeconds = parseInt(targetSeconds, 10) || 0;
    this.updateTimerUI();
  }

  warpTimerToSnapshot() {
    const meta = DIAGNOSTIC_META[this.master.testId] || DIAGNOSTIC_META.test_01;
    const targetThresholdSec = meta.snapshotSeconds || 2700;
    this.timerSeconds = Math.max(0, targetThresholdSec - 5);
    this.updateTimerUI();
  }
}
