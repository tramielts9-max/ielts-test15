/**
 * diagnostic/js-diag/engine-diag/diag-telemetry.js
 * THEO DÕI THỜI GIAN SUY NGHĨ TỪNG CÂU (TIME-ON-TASK) + SỐ LẦN ĐỔI ĐÁP ÁN + PHÂN LOẠI 4 TRẠNG THÁI PHẢN XẠ
 * - Chỉ áp dụng đồng hồ suy nghĩ từng câu cho Grammar, Vocab, Reading (KHÔNG áp dụng cho Listening!)
 * - Tự động tạm dừng khi rời tab (visibilitychange) hoặc không tương tác quá 60 giây (auto-pause idle)
 * - Với Listening: chỉ ghi nhận số lần tua lại / phát lại audio (seekCount / replayCount)
 * - Phân loại 4 trạng thái phản xạ: Vững | Phân vân | Khoanh vội | Hổng thật
 */

export class DiagTelemetryTracker {
  constructor() {
    this.questionStats = {}; // { [qId]: { skill, timeSec, changes, lastVal } }
    this.activeQId = null;
    this.activeSkill = null;
    this.lastTickAt = Date.now();
    this.lastActivityAt = Date.now();
    this.isPaused = false;
    this.tickInterval = null;

    this.listeningMetrics = {
      seekCount: 0,
      replayCount: 0
    };
  }

  start() {
    this.stop();
    this.lastTickAt = Date.now();
    this.lastActivityAt = Date.now();

    document.addEventListener('visibilitychange', () => {
      this.isPaused = document.hidden;
      this.lastTickAt = Date.now();
    });

    const bumpActivity = (e) => {
      this.lastActivityAt = Date.now();
      const box = e.target?.closest?.('.q-item-box[data-qid]');
      if (box) {
        const qId = box.getAttribute('data-qid');
        const skill = box.getAttribute('data-skill') || 'grammar';
        if (qId && skill !== 'listening') {
          this.setActiveQuestion(skill, qId);
        }
      }
    };

    window.addEventListener('click', bumpActivity, { passive: true });
    window.addEventListener('focusin', bumpActivity, { passive: true });
    window.addEventListener('keydown', () => { this.lastActivityAt = Date.now(); }, { passive: true });

    // Theo dõi số lần tua / phát lại Listening (không chạy thinking timer)
    const audioEl = document.getElementById('diagAudioPlayer');
    if (audioEl && !audioEl._diagTelemetryBound) {
      audioEl._diagTelemetryBound = true;
      audioEl.addEventListener('seeking', () => { this.listeningMetrics.seekCount++; });
      audioEl.addEventListener('ended', () => { this.listeningMetrics.replayCount++; });
    }

    this.tickInterval = setInterval(() => {
      const now = Date.now();
      const idleSec = (now - this.lastActivityAt) / 1000;
      if (this.isPaused || document.hidden || idleSec > 60 || !this.activeQId) {
        this.lastTickAt = now;
        return;
      }
      const delta = Math.min(2, (now - this.lastTickAt) / 1000);
      this.lastTickAt = now;
      if (!this.questionStats[this.activeQId]) {
        this.questionStats[this.activeQId] = { skill: this.activeSkill, timeSec: 0, changes: 0, lastVal: '' };
      }
      this.questionStats[this.activeQId].timeSec += delta;
    }, 1000);
  }

  stop() {
    if (this.tickInterval) {
      clearInterval(this.tickInterval);
      this.tickInterval = null;
    }
  }

  setActiveQuestion(skill, qId) {
    if (!qId || skill === 'listening') return;
    this.activeSkill = skill;
    this.activeQId = qId;
    if (!this.questionStats[qId]) {
      this.questionStats[qId] = { skill, timeSec: 0, changes: 0, lastVal: '' };
    }
  }

  recordAnswerEvent(skill, qId, newVal) {
    this.lastActivityAt = Date.now();
    if (!qId || skill === 'listening') return;
    this.setActiveQuestion(skill, qId);
    const st = this.questionStats[qId];
    const clean = String(newVal || '').trim();
    if (st.lastVal && clean && st.lastVal !== clean) {
      st.changes++;
    }
    st.lastVal = clean;
  }

  // Phân loại 4 trạng thái phản xạ sau khi đã có đáp án đúng/sai
  classifyAll(objectiveDetails = []) {
    const summary = {
      solid: 0,      // Vững: Đúng + nhanh/vừa + không đổi đáp án nhiều
      hesitant: 0,   // Phân vân: Đúng nhưng nghĩ lâu (>45s) hoặc đổi đáp án >= 2 lần
      rushed: 0,     // Khoanh vội: Sai + thời gian nghĩ rất ít (<6s)
      realGap: 0,    // Hổng thật: Sai + đã suy nghĩ (>=6s) hoặc bỏ trống
      perQuestion: {},
      listeningSeeks: this.listeningMetrics.seekCount,
      listeningReplays: this.listeningMetrics.replayCount
    };

    objectiveDetails.forEach((d) => {
      const qId = d.questionId;
      const st = this.questionStats[qId] || { timeSec: 0, changes: 0 };
      const sec = Math.round(st.timeSec || 0);
      const changes = st.changes || 0;
      const isBlank = !d.userAnswer || String(d.userAnswer).includes('Bỏ trống') || String(d.userAnswer) === 'Trống';

      let state = 'realGap';
      let label = '🔴 Hổng kiến thức';
      if (d.isCorrect) {
        if (changes >= 2 || sec > 55) {
          state = 'hesitant';
          label = `🟡 Đúng nhưng phân vân (${sec}s, đổi ${changes} lần)`;
          summary.hesitant++;
        } else {
          state = 'solid';
          label = `🟢 Vững chắc (${sec}s)`;
          summary.solid++;
        }
      } else {
        if (!isBlank && sec > 0 && sec < 6) {
          state = 'rushed';
          label = `🟠 Khoanh vội (${sec}s)`;
          summary.rushed++;
        } else {
          state = 'realGap';
          label = isBlank ? '🔴 Chưa làm / Bỏ trống' : `🔴 Hổng thật (${sec}s)`;
          summary.realGap++;
        }
      }

      summary.perQuestion[qId] = { state, label, timeSec: sec, changes };
    });

    return summary;
  }
}

export const diagTelemetry = new DiagTelemetryTracker();
window.diagTelemetry = diagTelemetry;
