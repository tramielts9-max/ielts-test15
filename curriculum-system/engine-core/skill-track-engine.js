/**
 * curriculum-system/engine-core/skill-track-engine.js
 * BỘ MÁY TÍNH TIẾN ĐỘ TỰ ĐỘNG THEO TỪNG ĐƯỜNG RAY KỸ NĂNG (SKILL TRACKS) & MAP KIỂU GRAB
 * - Tách riêng từng kỹ năng với nấc nhỏ (sub-milestones) & đích cuối (max) = Target cá nhân hóa của học sinh
 * - Tự động cập nhật số lượng bài tập thực tế (gồm 60 unit 3000 từ, 10 unit 300 từ, 18 unit 540 từ, 18 chuyên đề ngữ pháp, Pre-*, IELTS 4 kỹ năng)
 * - Tự động tính % tổng, % từng kỹ năng, x/y bài, mức tăng (+delta) sau buổi học, tốc độ nhanh/chậm so với tổng buổi cam kết
 * - Tự động tách riêng Nhánh tăng cường (🟡 boost) và Vòng lại củng cố (🔄 loop) để KHÔNG làm tụt % lộ trình chính
 */

import { LiveSessionStore } from './live-session-store.js';

export class SkillTrackEngine {
  /**
   * Chuẩn hóa Target cá nhân hóa cho từng kỹ năng dựa trên Diagnostic / startBand / targetBand
   */
  static resolveSkillTargets(roadmap = {}) {
    const startBand = parseFloat(roadmap?.startBand) || 4.0;
    const overallTarget = Math.min(8.5, Math.max(5.0, parseFloat(roadmap?.targetBand) || 7.0));
    const saved = (roadmap?.skill_targets && typeof roadmap.skill_targets === 'object') ? roadmap.skill_targets : {};

    // Gợi ý mục tiêu tối ưu theo targetBand (kéo R/L gánh W/S) nếu chưa chỉnh tay
    const roundHalf = (v) => Math.min(8.5, Math.max(4.5, Math.round(v * 2) / 2));
    const defaultR = roundHalf(overallTarget + 0.5);
    const defaultL = roundHalf(overallTarget + (overallTarget >= 7.0 ? 0.5 : 0));
    const defaultW = roundHalf(overallTarget - 0.5);
    const defaultS = roundHalf(overallTarget - 0.5);

    const readingTarget = roundHalf(parseFloat(saved.reading) || defaultR);
    const listeningTarget = roundHalf(parseFloat(saved.listening) || defaultL);
    const writingTarget = roundHalf(parseFloat(saved.writing) || defaultW);
    const speakingTarget = roundHalf(parseFloat(saved.speaking) || defaultS);

    return {
      overall: overallTarget,
      startBand,
      reading: readingTarget,
      listening: listeningTarget,
      writing: writingTarget,
      speaking: speakingTarget,
      includeCore3000: saved.includeCore3000 !== undefined ? !!saved.includeCore3000 : (startBand < 5.5),
      includeVocab300: saved.includeVocab300 !== undefined ? !!saved.includeVocab300 : true,
      includeVocab540: saved.includeVocab540 !== undefined ? !!saved.includeVocab540 : (Math.max(readingTarget, overallTarget) >= 6.5),
      includeGrammar: saved.includeGrammar !== undefined ? !!saved.includeGrammar : (startBand < 6.0),
      includePreReading: saved.includePreReading !== undefined ? !!saved.includePreReading : (startBand < 5.5),
      includePreListening: saved.includePreListening !== undefined ? !!saved.includePreListening : (startBand < 5.5),
      includePreWriting: saved.includePreWriting !== undefined ? !!saved.includePreWriting : (startBand < 6.0),
      includePreSpeaking: saved.includePreSpeaking !== undefined ? !!saved.includePreSpeaking : (startBand < 6.0)
    };
  }

  /**
   * Đọc điểm % từ chuỗi score (vd: "85%", "32/40", "Band 6.5")
   */
  static parseAccuracyPercent(scoreVal) {
    const s = String(scoreVal || '').trim();
    if (!s) return null;
    const pctMatch = s.match(/(\d+(?:\.\d+)?)\s*%/);
    if (pctMatch) return Math.min(100, Math.round(Number(pctMatch[1])));
    const fracMatch = s.match(/(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/);
    if (fracMatch) {
      const num = Number(fracMatch[1]);
      const den = Number(fracMatch[2]);
      if (den > 0) return Math.min(100, Math.round((num / den) * 100));
    }
    const bandMatch = s.match(/band\s*(\d+(?:\.\d+)?)/i);
    if (bandMatch) {
      const b = Number(bandMatch[1]);
      if (b >= 0 && b <= 9) return Math.round((b / 9) * 100);
    }
    return null;
  }

  /**
   * Phân loại 1 bài làm (attempt) vào đúng Track & Nấc nhỏ (milestoneKey)
   */
  static classifyAttempt(att = {}) {
    const url = String(att.pageUrl || att.testUrl || '').toLowerCase();
    const title = String(att.testTitle || att.testId || att.title || '').toLowerCase();
    const combined = `${url} ${title}`;

    // Khóa định danh duy nhất cho bài làm để không đếm trùng khi làm đi làm lại 1 bài
    const normUrl = LiveSessionStore.normalizeUrlForMatch(url);
    const uniqueKey = normUrl || `${(att.testId || att.testTitle || '').toLowerCase().trim()}`;

    // 1. VOCAB
    if (combined.includes('vocab') || combined.includes('từ vựng') || combined.includes('core3000') || combined.includes('ielts300') || combined.includes('ielts540')) {
      if (combined.includes('core_3000') || combined.includes('core3000') || combined.includes('3000 từ') || combined.includes('vocab3000')) {
        return { trackId: 'vocab', milestoneId: 'v_3000', uniqueKey };
      }
      if (combined.includes('ielts_540') || combined.includes('ielts540') || combined.includes('540')) {
        return { trackId: 'vocab', milestoneId: 'v_540', uniqueKey };
      }
      return { trackId: 'vocab', milestoneId: 'v_300', uniqueKey };
    }

    // 2. GRAMMAR
    if (combined.includes('grammar') || combined.includes('lesson-g') || combined.includes('ngữ pháp')) {
      if (combined.includes('relative') || combined.includes('conditional') || combined.includes('passive') || combined.includes('comparison')) {
        return { trackId: 'grammar', milestoneId: 'g_complex', uniqueKey };
      }
      if (combined.includes('word-form') || combined.includes('prepositions-adv') || combined.includes('quantifier') || combined.includes('article')) {
        return { trackId: 'grammar', milestoneId: 'g_academic', uniqueKey };
      }
      return { trackId: 'grammar', milestoneId: 'g_tenses', uniqueKey };
    }

    // 3. PRE-READING vs READING
    if (combined.includes('pre-reading') || combined.includes('index-pr') || combined.includes('pre_read')) {
      return { trackId: 'reading', milestoneId: 'r_pre', uniqueKey };
    }
    if (combined.includes('reading') || combined.includes('runner-reading') || combined.includes('đọc')) {
      if (combined.includes('collection') || combined.includes('graded') || combined.includes('skill_') || combined.includes('dạng bài')) {
        return { trackId: 'reading', milestoneId: 'r_skill', uniqueKey };
      }
      return { trackId: 'reading', milestoneId: 'r_ielts', uniqueKey };
    }

    // 4. PRE-LISTENING vs LISTENING
    if (combined.includes('pre-listening') || combined.includes('index-pl') || combined.includes('pre_lis')) {
      return { trackId: 'listening', milestoneId: 'l_pre', uniqueKey };
    }
    if (combined.includes('listening') || combined.includes('runner-listening') || combined.includes('nghe')) {
      return { trackId: 'listening', milestoneId: 'l_ielts', uniqueKey };
    }

    // 5. PRE-WRITING vs WRITING
    if (combined.includes('pre-writing') || combined.includes('index-pwt')) {
      return { trackId: 'writing', milestoneId: 'w_pre', uniqueKey };
    }
    if (combined.includes('writing-task-1') || combined.includes('index-t1') || combined.includes('task 1')) {
      return { trackId: 'writing', milestoneId: 'w_t1', uniqueKey };
    }
    if (combined.includes('writing-task-2') || combined.includes('index-t2') || combined.includes('writing') || combined.includes('task 2')) {
      return { trackId: 'writing', milestoneId: 'w_t2', uniqueKey };
    }

    // 6. PRE-SPEAKING vs SPEAKING
    if (combined.includes('pre-speaking') || combined.includes('index-ps')) {
      return { trackId: 'speaking', milestoneId: 's_pre', uniqueKey };
    }
    if (combined.includes('speaking') || combined.includes('index-s') || combined.includes('nói')) {
      if (combined.includes('part 3') || combined.includes('part3')) {
        return { trackId: 'speaking', milestoneId: 's_p3', uniqueKey };
      }
      return { trackId: 'speaking', milestoneId: 's_p12', uniqueKey };
    }

    return null;
  }

  /**
   * Chuẩn hóa skill key từ task BTVN sang trackId
   */
  static mapTaskSkillToTrack(skill = '', label = '') {
    const s = `${skill} ${label}`.toLowerCase();
    if (s.includes('vocab') || s.includes('từ vựng')) return 'vocab';
    if (s.includes('grammar') || s.includes('ngữ pháp')) return 'grammar';
    if (s.includes('read') || s.includes('đọc')) return 'reading';
    if (s.includes('listen') || s.includes('nghe')) return 'listening';
    if (s.includes('writ') || s.includes('task 1') || s.includes('task 2')) return 'writing';
    if (s.includes('speak') || s.includes('nói')) return 'speaking';
    return 'other';
  }

  /**
   * Xây dựng định mức nấc nhỏ (milestones) cá nhân hóa cho từng Track:
   * - Ưu tiên 1: Mẫu số do AI Diagnostic kê đơn (aiQuotas)
   * - Ưu tiên 2: Công thức theo Start/Target Band (dự phòng khi chưa chạy AI Diagnostic)
   * - AUTO-REBALANCE: Khi tắt phần Pre-*, tự động dồn khối lượng Pre sang các nấc luyện đề phía sau
   *   để giữ nguyên tổng mẫu số, KHÔNG gây nhảy cóc % và bảo toàn 100% tổng số buổi cam kết.
   */
  static buildTrackBlueprints(targets, aiQuotas = null) {
    const q = (aiQuotas && typeof aiQuotas === 'object') ? aiQuotas : {};
    const numOr = (val, fb) => {
      const n = parseInt(val, 10);
      return (!Number.isNaN(n) && n >= 0) ? n : fb;
    };

    // Định mức gốc cho từng nấc (ưu tiên đơn thuốc AI Diagnostic -> công thức Band)
    const baseVocab3000 = numOr(q.vocab_3000, 60) || 60;
    const baseVocab300 = numOr(q.vocab_300, 10) || 10;
    const baseVocab540 = numOr(q.vocab_540, 18) || 18;
    const baseGrammarTotal = numOr(q.grammar, 18) || 18;

    const basePreRead = numOr(q.pre_reading, targets.startBand < 4.5 ? 35 : 20);
    const baseReadSkill = numOr(q.reading_skill, targets.reading >= 7.0 ? 12 : 8);
    const baseReadIelts = numOr(q.reading_ielts, targets.reading >= 8.0 ? 36 : (targets.reading >= 7.5 ? 30 : (targets.reading >= 7.0 ? 24 : (targets.reading >= 6.5 ? 18 : 12))));

    const basePreLis = numOr(q.pre_listening, targets.startBand < 4.5 ? 35 : 20);
    const baseLisIelts = numOr(q.listening_ielts, targets.listening >= 8.0 ? 20 : (targets.listening >= 7.5 ? 18 : (targets.listening >= 7.0 ? 15 : (targets.listening >= 6.5 ? 12 : 8))));

    const basePreWrite = numOr(q.pre_writing, targets.startBand < 5.0 ? 18 : 12);
    const baseWriteT1 = numOr(q.writing_t1, targets.writing >= 7.0 ? 14 : (targets.writing >= 6.5 ? 10 : 8));
    const baseWriteT2 = numOr(q.writing_t2, targets.writing >= 7.0 ? 18 : (targets.writing >= 6.5 ? 14 : 10));

    const basePreSpeak = numOr(q.pre_speaking, 6);
    const baseSpeakP12 = numOr(q.speaking_p12, targets.speaking >= 7.0 ? 20 : 14);
    const baseSpeakP3 = numOr(q.speaking_p3, targets.speaking >= 7.0 ? 14 : 10);

    const tracks = [];

    // 1. TỪ VỰNG
    const vocabMilestones = [];
    if (targets.includeCore3000) vocabMilestones.push({ id: 'v_3000', label: '3000 từ', total: baseVocab3000 });
    if (targets.includeVocab300) vocabMilestones.push({ id: 'v_300', label: '300 cốt lõi', total: baseVocab300 });
    if (targets.includeVocab540) vocabMilestones.push({ id: 'v_540', label: '540 chuyên sâu', total: baseVocab540 });
    if (vocabMilestones.length > 0) {
      const totalU = vocabMilestones.reduce((s, m) => s + m.total, 0);
      tracks.push({
        id: 'vocab',
        icon: '📘',
        label: 'Từ vựng',
        unitName: 'unit',
        targetBand: null,
        targetLabel: `Đích: ${totalU} unit`,
        accentColor: '#1CB0F6',
        accentDark: '#1899D6',
        bgColor: '#DDF4FF',
        milestones: vocabMilestones
      });
    }

    // 2. NGỮ PHÁP
    if (targets.includeGrammar) {
      const g1 = Math.max(1, Math.round(baseGrammarTotal * 0.5));
      const g2 = Math.max(1, Math.round(baseGrammarTotal * 0.28));
      const g3 = Math.max(1, baseGrammarTotal - g1 - g2);
      tracks.push({
        id: 'grammar',
        icon: '📐',
        label: 'Ngữ pháp',
        unitName: 'chuyên đề',
        targetBand: null,
        targetLabel: `Đích: ${g1 + g2 + g3} chuyên đề`,
        accentColor: '#A855F7',
        accentDark: '#7E22CE',
        bgColor: '#F3E8FF',
        milestones: [
          { id: 'g_tenses', label: 'Thì cơ bản', total: g1 },
          { id: 'g_complex', label: 'Câu phức', total: g2 },
          { id: 'g_academic', label: 'Học thuật', total: g3 }
        ]
      });
    }

    // 3. READING (Auto-Rebalance khi tắt Pre-Reading -> dồn vào Dạng bài & Luyện đề)
    const rMilestones = [];
    if (targets.includePreReading && basePreRead > 0) {
      rMilestones.push({ id: 'r_pre', label: 'Pre-Reading', total: basePreRead });
      rMilestones.push({ id: 'r_skill', label: 'Dạng bài', total: baseReadSkill });
      rMilestones.push({ id: 'r_ielts', label: `Luyện đề ${targets.reading.toFixed(1)}`, total: baseReadIelts });
    } else {
      const addSkill = Math.round(basePreRead * 0.35);
      const addIelts = basePreRead - addSkill;
      rMilestones.push({ id: 'r_skill', label: 'Dạng bài', total: baseReadSkill + addSkill });
      rMilestones.push({ id: 'r_ielts', label: `Luyện đề ${targets.reading.toFixed(1)}`, total: baseReadIelts + addIelts });
    }
    tracks.push({
      id: 'reading',
      icon: '📖',
      label: 'Reading',
      unitName: 'bài',
      targetBand: targets.reading,
      targetLabel: `Đích: ${targets.reading.toFixed(1)}`,
      accentColor: '#58CC02',
      accentDark: '#46A302',
      bgColor: '#D7FFB8',
      milestones: rMilestones
    });

    // 4. LISTENING (Auto-Rebalance khi tắt Pre-Listening -> dồn sang Luyện đề)
    const lMilestones = [];
    if (targets.includePreListening && basePreLis > 0) {
      lMilestones.push({ id: 'l_pre', label: 'Pre-Listening', total: basePreLis });
      lMilestones.push({ id: 'l_ielts', label: `Luyện đề ${targets.listening.toFixed(1)}`, total: baseLisIelts });
    } else {
      lMilestones.push({ id: 'l_ielts', label: `Luyện đề ${targets.listening.toFixed(1)}`, total: baseLisIelts + basePreLis });
    }
    tracks.push({
      id: 'listening',
      icon: '🎧',
      label: 'Listening',
      unitName: 'bài',
      targetBand: targets.listening,
      targetLabel: `Đích: ${targets.listening.toFixed(1)}`,
      accentColor: '#0EA5E9',
      accentDark: '#0284C7',
      bgColor: '#E0F2FE',
      milestones: lMilestones
    });

    // 5. WRITING (Auto-Rebalance khi tắt Pre-Writing -> dồn sang Task 1 & Task 2)
    const wMilestones = [];
    if (targets.includePreWriting && basePreWrite > 0) {
      wMilestones.push({ id: 'w_pre', label: 'Pre-Writing', total: basePreWrite });
      wMilestones.push({ id: 'w_t1', label: 'Task 1', total: baseWriteT1 });
      wMilestones.push({ id: 'w_t2', label: `Task 2 (${targets.writing.toFixed(1)})`, total: baseWriteT2 });
    } else {
      const addT1 = Math.round(basePreWrite * 0.4);
      const addT2 = basePreWrite - addT1;
      wMilestones.push({ id: 'w_t1', label: 'Task 1', total: baseWriteT1 + addT1 });
      wMilestones.push({ id: 'w_t2', label: `Task 2 (${targets.writing.toFixed(1)})`, total: baseWriteT2 + addT2 });
    }
    tracks.push({
      id: 'writing',
      icon: '✍️',
      label: 'Writing',
      unitName: 'bài',
      targetBand: targets.writing,
      targetLabel: `Đích: ${targets.writing.toFixed(1)}`,
      accentColor: '#F59E0B',
      accentDark: '#D97706',
      bgColor: '#FEF3C7',
      milestones: wMilestones
    });

    // 6. SPEAKING (Auto-Rebalance khi tắt Pre-Speaking -> dồn sang Part 1-2 & Part 3)
    const sMilestones = [];
    if (targets.includePreSpeaking && basePreSpeak > 0) {
      sMilestones.push({ id: 's_pre', label: 'Pre-Speaking', total: basePreSpeak });
      sMilestones.push({ id: 's_p12', label: 'Part 1 & 2', total: baseSpeakP12 });
      sMilestones.push({ id: 's_p3', label: `Part 3 (${targets.speaking.toFixed(1)})`, total: baseSpeakP3 });
    } else {
      const addP12 = Math.round(basePreSpeak * 0.5);
      const addP3 = basePreSpeak - addP12;
      sMilestones.push({ id: 's_p12', label: 'Part 1 & 2', total: baseSpeakP12 + addP12 });
      sMilestones.push({ id: 's_p3', label: `Part 3 (${targets.speaking.toFixed(1)})`, total: baseSpeakP3 + addP3 });
    }
    tracks.push({
      id: 'speaking',
      icon: '🗣️',
      label: 'Speaking',
      unitName: 'chủ đề',
      targetBand: targets.speaking,
      targetLabel: `Đích: ${targets.speaking.toFixed(1)}`,
      accentColor: '#EC4899',
      accentDark: '#BE185D',
      bgColor: '#FCE7F3',
      milestones: sMilestones
    });

    return tracks;
  }

  /**
   * Kiểm tra 1 task BTVN đã hoàn thành chưa dựa vào danh sách attempts
   */
  static isCycleTaskCompleted(task, doneUrlsSet) {
    if (!task) return false;
    if (task.taskType === 'custom_task') return !!task.completed;
    if (task.taskType === 'range_group' && Array.isArray(task.items) && task.items.length > 0) {
      return task.items.every(sub => {
        const nu = LiveSessionStore.normalizeUrlForMatch(sub.url || '');
        return nu && [...doneUrlsSet].some(u => u === nu || u.endsWith(nu) || nu.endsWith(u));
      });
    }
    const targetUrl = task.taskType === 'assigned' ? task.url : task.pickedUrl;
    const nu = LiveSessionStore.normalizeUrlForMatch(targetUrl || '');
    return !!task.autoMatched || (nu && [...doneUrlsSet].some(u => u === nu || u.endsWith(nu) || nu.endsWith(u)));
  }

  /**
   * Tính tiến độ hoàn thành BTVN của 1 chu kỳ bất kỳ (thường dùng để chấm BTVN buổi trước)
   */
  static computeCycleHomeworkStats(cycle, attempts = []) {
    if (!cycle) return null;
    const cycleAttempts = (attempts || []).filter(a => LiveSessionStore.isAttemptInCycle(a, cycle));
    const doneUrls = new Set(
      cycleAttempts
        .map(a => LiveSessionStore.normalizeUrlForMatch(a.pageUrl || a.testUrl || ''))
        .filter(Boolean)
    );

    const allTasks = [];
    (cycle.homework_schedule || []).forEach(day => {
      if (day?.isHidden) return;
      (day.tasks || []).forEach(t => allTasks.push(t));
    });

    let doneCount = 0;
    const pendingList = [];
    const completedList = [];

    allTasks.forEach(t => {
      const done = this.isCycleTaskCompleted(t, doneUrls);
      const itemInfo = {
        label: t.pickedTitle || t.label || 'Bài tập',
        skill: t.skill || 'other',
        routeType: t.routeType || 'forward',
        routeReason: t.routeReason || ''
      };
      if (done) {
        doneCount++;
        completedList.push(itemInfo);
      } else {
        pendingList.push(itemInfo);
      }
    });

    const pctScores = cycleAttempts
      .map(a => this.parseAccuracyPercent(a.score || a.scoreStr))
      .filter(v => v !== null);
    const avgAccuracy = pctScores.length > 0
      ? Math.round(pctScores.reduce((a, b) => a + b, 0) / pctScores.length)
      : null;

    const totalCount = allTasks.length;
    const completionPercent = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 100;

    return {
      cycleId: cycle.cycleId,
      sessionTitle: cycle.sessionTitle || 'Buổi trước',
      totalCount,
      doneCount,
      completionPercent,
      avgAccuracy,
      completedList,
      pendingList
    };
  }

  /**
   * HÀM CHÍNH: Tính toàn bộ bản đồ tiến độ kiểu Grab (Master + Từng Skill Track + Delta + 🟡/🔄)
   */
  static computeSnapshot(rawRoadmap = {}, attempts = [], options = {}) {
    const normalized = LiveSessionStore.normalizeStudentRoadmap(rawRoadmap, options.email || rawRoadmap?.studentEmail || 'guest');
    const targets = this.resolveSkillTargets(normalized);
    const logs = Array.isArray(normalized.live_session_log) ? normalized.live_session_log : [];

    // Xác định chu kỳ đang xem (mặc định là chu kỳ mới nhất)
    let targetCycleIndex = logs.length - 1;
    if (options.cycleId && logs.length > 0) {
      const foundIdx = logs.findIndex(c => c.cycleId === options.cycleId);
      if (foundIdx !== -1) targetCycleIndex = foundIdx;
    }
    const currentCycle = targetCycleIndex >= 0 ? logs[targetCycleIndex] : null;
    const prevCycle = targetCycleIndex > 0 ? logs[targetCycleIndex - 1] : null;

    // Mốc thời gian để tính Delta (+% / +unit tăng thêm sau buổi học vừa qua)
    const currentCutoffEpoch = currentCycle
      ? (Number(currentCycle.endedAt ? Date.parse(currentCycle.endedAt) : 0) || LiveSessionStore.getCycleCutoffEpoch(currentCycle) || Date.now())
      : Date.now();
    const prevCutoffEpoch = prevCycle
      ? (Number(prevCycle.endedAt ? Date.parse(prevCycle.endedAt) : 0) || LiveSessionStore.getCycleCutoffEpoch(prevCycle) || 0)
      : (currentCycle?.startedAt ? Date.parse(currentCycle.startedAt) : 0);

    // Lọc danh sách bài làm tính tới hết chu kỳ đang xem vs trước chu kỳ đang xem
    const attemptsUpToNow = (attempts || []).filter(att => {
      const ep = LiveSessionStore.resolveAttemptEpoch(att);
      if (!ep) return true;
      // Nếu đang xem chu kỳ mới nhất, lấy tất cả bài tới hiện tại
      if (targetCycleIndex === logs.length - 1 || targetCycleIndex < 0) return true;
      return ep <= currentCutoffEpoch + 60000;
    });

    const attemptsBeforeCurrent = prevCutoffEpoch > 0
      ? attemptsUpToNow.filter(att => {
          const ep = LiveSessionStore.resolveAttemptEpoch(att);
          return ep > 0 && ep < prevCutoffEpoch;
        })
      : [];

    // Đếm unique bài làm theo từng Track -> Milestone
    const countByMilestone = (list) => {
      const map = new Map(); // milestoneId -> Set(uniqueKey)
      list.forEach(att => {
        const cls = this.classifyAttempt(att);
        if (!cls) return;
        const key = `${cls.trackId}::${cls.milestoneId}`;
        if (!map.has(key)) map.set(key, new Set());
        map.get(key).add(cls.uniqueKey || `${att.id || Math.random()}`);
      });
      return map;
    };

    const nowCounts = countByMilestone(attemptsUpToNow);
    const prevCounts = countByMilestone(attemptsBeforeCurrent);

    // Thu thập các nhánh 🟡 Tăng cường (boost) và 🔄 Vòng lại (loop) đang hoạt động từ chu kỳ hiện tại (và chu kỳ trước nếu chưa xong)
    const activeCycleForRoutes = currentCycle || prevCycle;
    const routeCheckAttempts = activeCycleForRoutes
      ? (attempts || []).filter(a => LiveSessionStore.isAttemptInCycle(a, activeCycleForRoutes))
      : [];
    const routeDoneUrls = new Set(
      routeCheckAttempts
        .map(a => LiveSessionStore.normalizeUrlForMatch(a.pageUrl || a.testUrl || ''))
        .filter(Boolean)
    );

    const routeAlertsByTrack = {}; // trackId -> { boost: {...}, loop: {...} }
    if (activeCycleForRoutes) {
      (activeCycleForRoutes.homework_schedule || []).forEach(day => {
        if (day?.isHidden) return;
        (day.tasks || []).forEach(t => {
          const rt = t.routeType || 'forward';
          if (rt !== 'boost' && rt !== 'loop') return;
          const trackId = this.mapTaskSkillToTrack(t.skill, t.pickedTitle || t.label);
          if (!routeAlertsByTrack[trackId]) {
            routeAlertsByTrack[trackId] = {
              boost: { total: 0, done: 0, items: [], reasons: [] },
              loop: { total: 0, done: 0, items: [], reasons: [] }
            };
          }
          const bucket = routeAlertsByTrack[trackId][rt];
          bucket.total++;
          const isDone = this.isCycleTaskCompleted(t, routeDoneUrls);
          if (isDone) bucket.done++;
          bucket.items.push({ label: t.pickedTitle || t.label, done: isDone });
          if (t.routeReason && !bucket.reasons.includes(t.routeReason)) {
            bucket.reasons.push(t.routeReason);
          }
        });
      });
    }

    // Đọc cấu hình tinh chỉnh tay của Admin (nếu có) — chỉ ghi đè các ô Admin nhập, còn lại vẫn tự động 100%
    const overrides = (normalized.skill_track_overrides && typeof normalized.skill_track_overrides === 'object')
      ? normalized.skill_track_overrides
      : {};
    const trackOverrides = (overrides.tracks && typeof overrides.tracks === 'object') ? overrides.tracks : {};

    // Dựng chi tiết từng Skill Track (ưu tiên mẫu số do AI Diagnostic kê đơn)
    const aiQuotas = normalized.ai_skill_quotas || normalized.aiDiagnosticData?.skill_quotas || null;
    const blueprints = this.buildTrackBlueprints(targets, aiQuotas);
    const tracks = blueprints.map(bp => {
      let trackDoneNow = 0;
      let trackDonePrev = 0;
      let trackTotal = 0;

      const milestones = bp.milestones.map(m => {
        const key = `${bp.id}::${m.id}`;
        const rawDoneNow = nowCounts.get(key)?.size || 0;
        const rawDonePrev = prevCounts.get(key)?.size || 0;
        const doneNow = Math.min(m.total, rawDoneNow);
        const donePrev = Math.min(m.total, rawDonePrev);
        const pct = m.total > 0 ? Math.round((doneNow / m.total) * 100) : 0;

        trackDoneNow += doneNow;
        trackDonePrev += donePrev;
        trackTotal += m.total;

        return {
          id: m.id,
          label: m.label,
          done: doneNow,
          total: m.total,
          percent: pct,
          status: pct >= 100 ? 'done' : (doneNow > 0 ? 'active' : 'pending')
        };
      });

      const autoDone = trackDoneNow;
      const autoTotal = trackTotal;
      const autoDeltaUnits = Math.max(0, trackDoneNow - trackDonePrev);

      const ov = trackOverrides[bp.id] || {};
      const hasTotalOv = ov.total !== undefined && ov.total !== null && ov.total !== '' && !Number.isNaN(Number(ov.total)) && Number(ov.total) > 0;
      const hasDoneOv = ov.done !== undefined && ov.done !== null && ov.done !== '' && !Number.isNaN(Number(ov.done)) && Number(ov.done) >= 0;
      const hasDeltaOv = ov.delta !== undefined && ov.delta !== null && ov.delta !== '' && !Number.isNaN(Number(ov.delta)) && Number(ov.delta) >= 0;

      const finalTotal = hasTotalOv ? Math.round(Number(ov.total)) : autoTotal;
      const finalDone = hasDoneOv ? Math.min(finalTotal, Math.round(Number(ov.done))) : Math.min(finalTotal, autoDone);
      const finalDeltaUnits = hasDeltaOv ? Math.round(Number(ov.delta)) : autoDeltaUnits;

      const percent = finalTotal > 0 ? Math.min(100, Math.round((finalDone / finalTotal) * 100)) : 0;
      const prevPercent = autoTotal > 0 ? Math.min(100, Math.round((trackDonePrev / autoTotal) * 100)) : 0;
      const deltaPercent = hasDeltaOv
        ? (finalTotal > 0 ? Math.min(100, Math.round((finalDeltaUnits / finalTotal) * 100)) : 0)
        : Math.max(0, percent - prevPercent);

      // Xác định nấc đang đứng hiện tại
      let activeMilestone = milestones.find(m => m.status === 'active') || milestones.find(m => m.status === 'pending') || milestones[milestones.length - 1];
      const alerts = routeAlertsByTrack[bp.id] || null;
      const activeBoost = alerts && alerts.boost.total > 0 ? alerts.boost : null;
      const activeLoop = alerts && alerts.loop.total > 0 ? alerts.loop : null;

      if (activeLoop && activeMilestone) {
        activeMilestone.status = 'loop';
      }

      return {
        id: bp.id,
        icon: bp.icon,
        label: bp.label,
        unitName: bp.unitName,
        targetBand: bp.targetBand,
        targetLabel: bp.targetLabel,
        accentColor: bp.accentColor,
        accentDark: bp.accentDark,
        bgColor: bp.bgColor,
        done: finalDone,
        total: finalTotal,
        autoDone,
        autoTotal,
        isManualCalibrated: !!(hasDoneOv || hasTotalOv || hasDeltaOv),
        percent,
        deltaUnits: finalDeltaUnits,
        deltaPercent,
        activeMilestoneLabel: activeMilestone?.label || '',
        milestones,
        activeBoost,
        activeLoop
      };
    });

    // Tính Thanh Tổng (Grab-style Master Progress + Tốc độ nhanh/chậm)
    const totalDoneAll = tracks.reduce((s, t) => s + t.done, 0);
    const totalTargetAll = tracks.reduce((s, t) => s + t.total, 0);
    const autoOverallPercent = tracks.length > 0
      ? Math.round(tracks.reduce((s, t) => s + t.percent, 0) / tracks.length)
      : 0;
    const hasOverallOv = overrides.overallPercent !== undefined && overrides.overallPercent !== null && overrides.overallPercent !== '' && !Number.isNaN(Number(overrides.overallPercent));
    const overallPercent = hasOverallOv ? Math.min(100, Math.max(0, Math.round(Number(overrides.overallPercent)))) : autoOverallPercent;
    const totalDeltaUnits = tracks.reduce((s, t) => s + t.deltaUnits, 0);

    const unifiedStats = LiveSessionStore.getUnifiedSessionStats(normalized, options.cloudTuition || null);
    const sessionsCompleted = unifiedStats.totalCompleted || logs.length || 0;
    const sessionsTotal = unifiedStats.roadmapTotal || normalized?.master_sale_plan?.totals?.totalLiveSessions || normalized?.totals?.totalLiveSessions || 0;
    const sessionPercent = sessionsTotal > 0 ? Math.min(100, Math.round((sessionsCompleted / sessionsTotal) * 100)) : 0;

    const paceDeltaPercent = overallPercent - sessionPercent;
    const paceSessionsDelta = sessionsTotal > 0 ? Math.round((Math.abs(paceDeltaPercent) / 100) * sessionsTotal) : 0;

    let paceStatus = 'on_track';
    let paceBadgeText = '🔵 Đúng nhịp lộ trình';
    let paceColor = '#1899D6';
    let paceBg = '#DDF4FF';

    if (sessionsTotal > 0 && sessionsCompleted > 0) {
      if (paceDeltaPercent >= 5) {
        paceStatus = 'ahead';
        paceBadgeText = '🟢 Tiến độ rất tốt (Đủ dư địa luyện đề sâu)';
        paceColor = '#2F6F00';
        paceBg = '#D7FFB8';
      } else if (paceDeltaPercent <= -5) {
        paceStatus = 'behind';
        paceBadgeText = '🟠 Cần tăng tốc BTVN để giữ nhịp';
        paceColor = '#9A6700';
        paceBg = '#FFF5D1';
      }
    }

    if (overrides.paceText && String(overrides.paceText).trim()) {
      paceBadgeText = String(overrides.paceText).trim();
    }

    const prevCycleHomework = prevCycle ? this.computeCycleHomeworkStats(prevCycle, attempts) : null;
    const currentCycleHomework = currentCycle ? this.computeCycleHomeworkStats(currentCycle, attempts) : null;

    return {
      targets,
      hasAnyOverride: !!(hasOverallOv || (overrides.paceText && String(overrides.paceText).trim()) || tracks.some(t => t.isManualCalibrated)),
      overall: {
        percent: overallPercent,
        autoOverallPercent,
        totalDoneAll,
        totalTargetAll,
        totalDeltaUnits,
        sessionsCompleted,
        sessionsTotal,
        sessionsRemaining: Math.max(0, sessionsTotal - sessionsCompleted),
        sessionPercent,
        paceStatus,
        paceDeltaPercent,
        paceSessionsDelta,
        paceBadgeText,
        paceColor,
        paceBg
      },
      tracks,
      currentCycle,
      prevCycle,
      prevCycleHomework,
      currentCycleHomework,
      allCycles: logs
    };
  }

  /**
   * Sinh đoạn text gọn gàng kiểu bản đồ Grab để dán trực tiếp vào Zalo gửi phụ huynh
   */
  static buildZaloMapSummaryLines(snapshot) {
    if (!snapshot) return [];
    const ov = snapshot.overall;
    const lines = [];
    const sesText = ov.sessionsTotal > 0
      ? `Đã học ${ov.sessionsCompleted}/${ov.sessionsTotal} buổi (${ov.sessionPercent}%)`
      : `Đã học ${ov.sessionsCompleted} buổi`;
    lines.push(`🗺️ BẢN ĐỒ LỘ TRÌNH: Tổng ${ov.percent}% • ${sesText}`);
    lines.push(`⚡ Nhịp độ: ${ov.paceBadgeText}`);

    (snapshot.tracks || []).forEach(tr => {
      const deltaStr = tr.deltaUnits > 0 ? ` (+${tr.deltaUnits} ${tr.unitName} buổi này)` : '';
      let extra = '';
      if (tr.activeLoop) {
        extra = ` | 🔄 Đang củng cố (${tr.activeLoop.done}/${tr.activeLoop.total})`;
      } else if (tr.activeBoost) {
        extra = ` | 🟡 Tăng cường (${tr.activeBoost.done}/${tr.activeBoost.total})`;
      }
      lines.push(`  • ${tr.icon} ${tr.label} (${tr.targetLabel}): ${tr.percent}% (${tr.done}/${tr.total})${deltaStr}${extra}`);
    });
    return lines;
  }
}
