/**
 * curriculum-system/engine-core/live-session-store.js
 * QUẢN LÝ KIẾN TRÚC 2 LỘ TRÌNH SONG SONG:
 * 1. master_sale_plan (Tĩnh - Lộ trình cam kết 66 buổi / 91 ngày để đối soát % & báo cáo phụ huynh)
 * 2. live_session_log (Động - Blank Canvas giao bài cuốn chiếu theo từng chu kỳ giữa 2 buổi học)
 */

export class LiveSessionStore {
  /**
   * Chuẩn hóa payload hồ sơ học sinh, bảo toàn 100% tương thích ngược với roadmap cũ.
   */
  static normalizeStudentRoadmap(rawRoadmap, studentEmail = 'guest') {
    const cleanEmail = (studentEmail || rawRoadmap?.studentEmail || 'guest').toLowerCase().trim();
    const base = rawRoadmap && typeof rawRoadmap === 'object' ? { ...rawRoadmap } : {
      createdAt: new Date().toISOString(),
      studentEmail: cleanEmail,
      startBand: 3.5,
      targetBand: 7.0,
      speedProfile: 'normal',
      dailyHours: 1.5,
      currentDay: 1,
      totals: { totalLiveSessions: 0, totalDays: 0, nodeCount: 0 },
      schedule: [],
      completedNodeIds: [],
      approvalStatus: 'approved',
      isLockedByAdmin: false
    };

    if (!base.master_sale_plan) {
      base.master_sale_plan = {
        createdAt: base.createdAt || new Date().toISOString(),
        startBand: base.startBand ?? 3.5,
        targetBand: base.targetBand ?? 7.0,
        totals: base.totals ? { ...base.totals } : { totalLiveSessions: 0, totalDays: 0, nodeCount: 0 },
        scheduleLength: Array.isArray(base.schedule) ? base.schedule.length : 0
      };
    }

    if (!Array.isArray(base.live_session_log)) {
      base.live_session_log = [];
    }

    if (!base.student_schedule || typeof base.student_schedule !== 'object') {
      base.student_schedule = {
        meetLink: '',
        weeklySlots: [],
        effectiveFrom: this.getTodayDateKey(),
        scheduleHistory: [],
        generatedEvents: [],
        updatedAt: null
      };
    } else {
      if (!Array.isArray(base.student_schedule.weeklySlots)) base.student_schedule.weeklySlots = [];
      if (typeof base.student_schedule.meetLink !== 'string') base.student_schedule.meetLink = '';
      if (!base.student_schedule.effectiveFrom) base.student_schedule.effectiveFrom = this.getTodayDateKey();
      if (!Array.isArray(base.student_schedule.scheduleHistory)) base.student_schedule.scheduleHistory = [];
      if (!Array.isArray(base.student_schedule.generatedEvents)) base.student_schedule.generatedEvents = [];
    }

    if (base.active_session === undefined) {
      base.active_session = null;
    }

    if (!base.session_tuition_adjustments || typeof base.session_tuition_adjustments !== 'object') {
      base.session_tuition_adjustments = { delta: 0, note: '' };
    }

    if (!Array.isArray(base.session_audit_log)) {
      base.session_audit_log = [];
    }

    if (!base.skill_targets || typeof base.skill_targets !== 'object') {
      base.skill_targets = null;
    }

    if (!base.skill_track_overrides || typeof base.skill_track_overrides !== 'object') {
      base.skill_track_overrides = null;
    }

    if (!base.onboarding_baseline || typeof base.onboarding_baseline !== 'object') {
      base.onboarding_baseline = {
        initialCompletedSessions: 0,
        initialCompletedDays: 0,
        tuitionPackageSessions: 0,
        tuitionRemainingAtBaseline: 0,
        baselineDate: '',
        note: ''
      };
    }

    if (!base.delay_tracker || typeof base.delay_tracker !== 'object') {
      base.delay_tracker = {
        consecutiveStrikes: 0,
        totalDelayDaysAdded: 0,
        pendingDelayDays: 0,
        history: []
      };
    } else {
      if (!Array.isArray(base.delay_tracker.history)) base.delay_tracker.history = [];
      base.delay_tracker.consecutiveStrikes = Number(base.delay_tracker.consecutiveStrikes || 0);
      base.delay_tracker.totalDelayDaysAdded = Number(base.delay_tracker.totalDelayDaysAdded || 0);
      base.delay_tracker.pendingDelayDays = Number(base.delay_tracker.pendingDelayDays || 0);
    }

    if (!base.tuition_ledger || typeof base.tuition_ledger !== 'object') {
      base.tuition_ledger = {
        pricePerSession: 300000,
        totalPaidSessions: 0,
        totalPaidVND: 0,
        deferredSessions: 0,
        deferredBalanceVND: 0,
        deferredNote: '',
        payments: []
      };
    } else {
      if (!Array.isArray(base.tuition_ledger.payments)) base.tuition_ledger.payments = [];
      base.tuition_ledger.pricePerSession = Number(base.tuition_ledger.pricePerSession || 300000);
      base.tuition_ledger.totalPaidSessions = Number(base.tuition_ledger.totalPaidSessions || 0);
      base.tuition_ledger.totalPaidVND = Number(base.tuition_ledger.totalPaidVND || 0);
      base.tuition_ledger.deferredSessions = Number(base.tuition_ledger.deferredSessions || 0);
      base.tuition_ledger.deferredBalanceVND = Number(base.tuition_ledger.deferredBalanceVND || 0);
      base.tuition_ledger.deferredNote = String(base.tuition_ledger.deferredNote || '');
    }

    return base;
  }

  /**
   * Lấy chu kỳ giao bài cuốn chiếu mới nhất (hoặc null nếu Blank Canvas chưa giao buổi nào)
   */
  static getLatestLiveCycle(roadmapPayload) {
    const log = roadmapPayload?.live_session_log;
    if (!Array.isArray(log) || log.length === 0) return null;
    return log[log.length - 1];
  }

  /**
   * Thêm một chu kỳ giao bài mới vào live_session_log (không bao giờ đụng vào master_sale_plan)
   */
  static appendLiveCycle(rawRoadmap, cycleInput = {}, studentEmail = 'guest') {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap, studentEmail);
    const nowIso = new Date().toISOString();
    const cycleNumber = normalized.live_session_log.length + 1;

    const cleanSchedule = (Array.isArray(cycleInput.homework_schedule) ? cycleInput.homework_schedule : []).map((day, dIdx) => ({
      dayLabel: String(day?.dayLabel || `Ngày ${dIdx + 1}`).trim(),
      dueDate: day?.dueDate || '',
      dayDateKey: day?.dayDateKey || this.resolveDayDateKey(day, nowIso, dIdx),
      isHidden: !!day?.isHidden,
      hiddenAt: day?.hiddenAt || null,
      tasks: (Array.isArray(day?.tasks) ? day.tasks : []).map((t, tIdx) => this.normalizeTaskItem(t, cycleNumber, dIdx, tIdx))
    }));

    const assignedAtIso = cycleInput.assignedAt || nowIso;
    const assignedAtEpoch = Number(cycleInput.assignedAtEpoch) || Date.parse(assignedAtIso) || Date.now();
    const overrideWin = this.computeOverrideWindow(normalized, {
      assignedAtIso,
      deadlineAtIso: cycleInput.deadlineAt || null,
      overrideStartDay: cycleInput.overrideStartDay,
      overrideSpanDays: cycleInput.overrideSpanDays
    });

    const newCycle = {
      cycleId: cycleInput.cycleId || `CYCLE_${Date.now()}_${cycleNumber}`,
      cycleNumber,
      createdAt: nowIso,
      assignedAt: assignedAtIso,
      assignedAtEpoch,
      source: cycleInput.source || 'manual',
      countsForTuition: cycleInput.countsForTuition !== undefined ? !!cycleInput.countsForTuition : (cycleInput.source === 'live_class'),
      autoEnded: !!cycleInput.autoEnded,
      startedAt: cycleInput.startedAt || null,
      endedAt: cycleInput.endedAt || null,
      deadlineAt: cycleInput.deadlineAt || null,
      overrideStartDay: overrideWin.startDay,
      overrideEndDay: overrideWin.endDay,
      overrideSpanDays: overrideWin.spanDays,
      dayRangeLabel: overrideWin.dayRangeLabel,
      dateRangeLabel: overrideWin.dateRangeLabel,
      inClassLearnedNotes: String(cycleInput.inClassLearnedNotes || '').trim(),
      inClassManualWork: String(cycleInput.inClassManualWork || '').trim(),
      inClassAutoCaptured: Array.isArray(cycleInput.inClassAutoCaptured) ? cycleInput.inClassAutoCaptured : [],
      sessionTitle: String(cycleInput.sessionTitle || `Buổi học #${cycleNumber}`).trim(),
      nextSessionLabel: String(cycleInput.nextSessionLabel || 'Buổi học kế tiếp').trim(),
      voiceTranscript: String(cycleInput.voiceTranscript || '').trim(),
      in_class_completed: Array.isArray(cycleInput.in_class_completed)
        ? cycleInput.in_class_completed.map(x => String(x || '').trim()).filter(Boolean)
        : [],
      homework_schedule: cleanSchedule
    };

    normalized.live_session_log.push(newCycle);
    if (overrideWin.endDay > 0) {
      normalized.currentDay = Math.max(Number(normalized.currentDay || 1), overrideWin.endDay + 1);
    }
    return { roadmap: normalized, cycle: newCycle };
  }

  /**
   * Chuẩn hóa từng task theo 4 loại: assigned | unassigned_slot | custom_task | range_group
   */
  static normalizeTaskItem(task = {}, cycleNumber = 1, dayIndex = 0, taskIndex = 0) {
    const validTypes = ['assigned', 'unassigned_slot', 'custom_task', 'range_group'];
    const taskType = validTypes.includes(task.taskType) ? task.taskType : 'custom_task';

    return {
      taskId: task.taskId || `T_C${cycleNumber}_D${dayIndex}_N${taskIndex}_${Math.random().toString(36).slice(2, 6)}`,
      taskType,
      skill: String(task.skill || 'vocab').toLowerCase().trim(),
      label: String(task.label || task.title || 'Nhiệm vụ học tập').trim(),
      // Cho loại A (assigned):
      nodeId: task.nodeId ? String(task.nodeId).trim() : '',
      url: task.url ? String(task.url).trim() : '',
      // Cho loại B (unassigned_slot):
      preferredPack: task.preferredPack ? String(task.preferredPack).trim() : '',
      slotCount: Number(task.slotCount) > 0 ? Number(task.slotCount) : 1,
      pickedNodeId: task.pickedNodeId ? String(task.pickedNodeId).trim() : '',
      pickedTitle: task.pickedTitle ? String(task.pickedTitle).trim() : '',
      pickedUrl: task.pickedUrl ? String(task.pickedUrl).trim() : '',
      lockedAt: task.lockedAt || null,
      // Cho loại C (custom_task):
      completed: !!task.completed,
      completedAt: task.completedAt || null,
      studentNote: task.studentNote ? String(task.studentNote) : '',
      // Phân luồng lộ trình: 'forward' (🟢 Đi tiếp) | 'boost' (🟡 Tăng cường) | 'loop' (🔄 Vòng lại)
      routeType: ['forward', 'boost', 'loop'].includes(task.routeType) ? task.routeType : 'forward',
      routeReason: task.routeReason ? String(task.routeReason).trim() : '',
      // Cho loại D (range_group - tự động bung khoảng bài tập):
      items: Array.isArray(task.items)
        ? task.items.map(it => ({
            nodeId: String(it.nodeId || it.id || '').trim(),
            title: String(it.title || '').trim(),
            url: String(it.url || '').trim(),
            type: String(it.type || 'PRACTICE').toUpperCase()
          })).filter(it => it.nodeId || it.url)
        : []
    };
  }

  /**
   * Map domain của node sang nhãn skill chuẩn
   */
  static inferSkillFromNode(node = {}, fallback = 'vocab') {
    const d = String(node.domain || '').toUpperCase();
    if (d.includes('VOCAB')) return 'vocab';
    if (d.includes('READ')) return 'reading';
    if (d.includes('LISTEN')) return 'listening';
    if (d.includes('GRAM')) return 'grammar';
    if (d.includes('WRIT')) return 'writing';
    if (d.includes('SPEAK')) return 'speaking';
    return fallback;
  }

  /**
   * Khóa mã bài cụ thể vào Thẻ chờ (unassigned_slot) khi học sinh chọn từ Smart Picker
   */
  static lockSlotSelection(rawRoadmap, cycleId, taskId, pickedNode = {}) {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap);
    const cycle = normalized.live_session_log.find(c => c.cycleId === cycleId);
    if (!cycle) return { updated: false, roadmap: normalized };

    for (const day of cycle.homework_schedule || []) {
      const target = (day.tasks || []).find(t => t.taskId === taskId);
      if (target && target.taskType === 'unassigned_slot') {
        target.pickedNodeId = pickedNode.id || '';
        target.pickedTitle = pickedNode.title || target.label;
        target.pickedUrl = pickedNode.url || '';
        target.skill = this.inferSkillFromNode(pickedNode, target.skill);
        target.lockedAt = new Date().toISOString();
        return { updated: true, roadmap: normalized, task: target };
      }
    }
    return { updated: false, roadmap: normalized };
  }

  /**
   * Cập nhật đè toàn bộ 1 chu kỳ đã giao (khi Admin bấm Sửa chu kỳ)
   */
  static updateLiveCycle(rawRoadmap, cycleId, cycleInput = {}, studentEmail = 'guest') {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap, studentEmail);
    const idx = normalized.live_session_log.findIndex(c => c.cycleId === cycleId);
    if (idx === -1) return { updated: false, roadmap: normalized };

    const existing = normalized.live_session_log[idx];
    const cycleNum = existing.cycleNumber || (idx + 1);
    const cleanSchedule = (Array.isArray(cycleInput.homework_schedule) ? cycleInput.homework_schedule : []).map((day, dIdx) => ({
      dayLabel: String(day?.dayLabel || `Ngày ${dIdx + 1}`).trim(),
      dueDate: day?.dueDate || '',
      dayDateKey: day?.dayDateKey || this.resolveDayDateKey(day, existing.createdAt, dIdx),
      isHidden: !!day?.isHidden,
      hiddenAt: day?.hiddenAt || null,
      tasks: (Array.isArray(day?.tasks) ? day.tasks : []).map((t, tIdx) => this.normalizeTaskItem(t, cycleNum, dIdx, tIdx))
    }));

    normalized.live_session_log[idx] = {
      ...existing,
      sessionTitle: String(cycleInput.sessionTitle || existing.sessionTitle).trim(),
      nextSessionLabel: String(cycleInput.nextSessionLabel || existing.nextSessionLabel).trim(),
      voiceTranscript: typeof cycleInput.voiceTranscript === 'string' ? cycleInput.voiceTranscript.trim() : existing.voiceTranscript,
      in_class_completed: Array.isArray(cycleInput.in_class_completed)
        ? cycleInput.in_class_completed.map(x => String(x || '').trim()).filter(Boolean)
        : existing.in_class_completed,
      homework_schedule: cleanSchedule,
      updatedAt: new Date().toISOString()
    };

    return { updated: true, roadmap: normalized, cycle: normalized.live_session_log[idx] };
  }

  /**
   * Xóa nguyên 1 chu kỳ khỏi live_session_log (có ghi Audit Log để Admin kiểm soát)
   */
  static deleteLiveCycle(rawRoadmap, cycleId, actorInfo = {}) {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap);
    const target = normalized.live_session_log.find(c => c.cycleId === cycleId);
    if (!target) return { updated: false, roadmap: normalized };
    normalized.live_session_log = normalized.live_session_log.filter(c => c.cycleId !== cycleId);
    this.appendAuditLog(normalized, {
      action: 'SESSION_DELETED',
      actorEmail: actorInfo.actorEmail || normalized.studentEmail || 'unknown',
      isAdmin: !!actorInfo.isAdmin,
      summary: `${actorInfo.isAdmin ? 'Admin' : 'Học sinh'} đã xóa buổi học "${target.sessionTitle || target.cycleId}"${target.countsForTuition ? ' (có tính buổi học phí)' : ''}`,
      meta: { cycleId, sessionTitle: target.sessionTitle, countsForTuition: !!target.countsForTuition }
    });
    return { updated: true, roadmap: normalized, deletedCycle: target };
  }

  // =========================================================================
  // QUẢN LÝ LỊCH HỌC TỰ ĐIỀN, BUỔI HỌC TRỰC TIẾP (START/END), HỌC PHÍ & AUDIT LOG
  // =========================================================================

  static appendAuditLog(normalizedRoadmap, entry = {}) {
    if (!Array.isArray(normalizedRoadmap.session_audit_log)) {
      normalizedRoadmap.session_audit_log = [];
    }
    normalizedRoadmap.session_audit_log.unshift({
      id: `AUD_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      action: entry.action || 'INFO',
      actorEmail: String(entry.actorEmail || '').toLowerCase().trim(),
      isAdmin: !!entry.isAdmin,
      timestamp: new Date().toISOString(),
      summary: String(entry.summary || '').trim(),
      meta: entry.meta || {}
    });
    if (normalizedRoadmap.session_audit_log.length > 120) {
      normalizedRoadmap.session_audit_log = normalizedRoadmap.session_audit_log.slice(0, 120);
    }
    return normalizedRoadmap;
  }

  static getVietnameseDayName(dayOfWeek) {
    const map = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
    return map[Number(dayOfWeek)] || 'Thứ Hai';
  }

  static formatDateTimeVN(d) {
    const dt = d instanceof Date ? d : new Date(d);
    if (Number.isNaN(dt.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(dt.getHours())}:${pad(dt.getMinutes())} • ${this.getVietnameseDayName(dt.getDay())}, ${pad(dt.getDate())}/${pad(dt.getMonth() + 1)}/${dt.getFullYear()}`;
  }

  static toLocalDateTimeInputValue(d) {
    const dt = d instanceof Date ? d : new Date(d);
    if (Number.isNaN(dt.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
  }

  /**
   * Tính buổi học kế tiếp từ lịch cố định hàng tuần của học sinh
   */
  static computeNextScheduledSession(weeklySlots = [], fromDate = new Date(), minOffsetMins = 30) {
    if (!Array.isArray(weeklySlots) || weeklySlots.length === 0) return null;
    const base = fromDate instanceof Date ? fromDate : new Date(fromDate);
    const minEpoch = base.getTime() + minOffsetMins * 60 * 1000;
    let bestDate = null;
    let bestSlot = null;

    for (let dayOffset = 0; dayOffset <= 14; dayOffset++) {
      const candidateDay = new Date(base.getFullYear(), base.getMonth(), base.getDate() + dayOffset);
      const dow = candidateDay.getDay();
      for (const slot of weeklySlots) {
        if (Number(slot.dayOfWeek) !== dow) continue;
        const [hhStr, mmStr] = String(slot.time || '19:00').split(':');
        const hh = parseInt(hhStr, 10);
        const mm = parseInt(mmStr, 10) || 0;
        if (Number.isNaN(hh)) continue;
        const candidate = new Date(candidateDay.getFullYear(), candidateDay.getMonth(), candidateDay.getDate(), hh, mm, 0);
        if (candidate.getTime() >= minEpoch) {
          if (!bestDate || candidate.getTime() < bestDate.getTime()) {
            bestDate = candidate;
            bestSlot = slot;
          }
        }
      }
      if (bestDate) break;
    }

    if (!bestDate) return null;
    return {
      dateObj: bestDate,
      iso: bestDate.toISOString(),
      epoch: bestDate.getTime(),
      dateTimeLocal: this.toLocalDateTimeInputValue(bestDate),
      displayLabel: this.formatDateTimeVN(bestDate),
      dayOfWeek: bestDate.getDay(),
      time: bestSlot?.time || '',
      durationMins: Number(bestSlot?.durationMins) || 90
    };
  }

  static addMinutesToTimeStr(timeStr = '19:30', addMins = 90) {
    const [hhStr, mmStr] = String(timeStr || '19:30').split(':');
    const total = (parseInt(hhStr, 10) || 19) * 60 + (parseInt(mmStr, 10) || 0) + (Number(addMins) || 90);
    const clamped = Math.min(23 * 60 + 55, Math.max(0, total));
    const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
    const mm = String(clamped % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  static getLocalIsoDate(d = new Date()) {
    const dt = d instanceof Date ? d : new Date(d);
    if (Number.isNaN(dt.getTime())) return this.getTodayDateKey();
    const pad = (n) => String(n).padStart(2, '0');
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
  }

  static parseEventStartEpoch(ev = {}) {
    if (!ev?.date) return 0;
    const parts = String(ev.date).split('-');
    if (parts.length !== 3) return 0;
    const [hhStr, mmStr] = String(ev.startTime || '19:00').split(':');
    const dt = new Date(
      parseInt(parts[0], 10),
      parseInt(parts[1], 10) - 1,
      parseInt(parts[2], 10),
      parseInt(hhStr, 10) || 0,
      parseInt(mmStr, 10) || 0,
      0
    );
    return Number.isNaN(dt.getTime()) ? 0 : dt.getTime();
  }

  /**
   * Sinh danh sách buổi học cụ thể lên lịch ngay khi học sinh điền/đổi lịch cố định
   * Bảo toàn 100% buổi quá khứ, buổi đã học, buổi dời/học bù, và buổi trước mốc effectiveFrom
   */
  static syncRecurringEvents(rawRoadmap, studentEmail = 'guest', studentName = '', options = {}) {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap, studentEmail);
    const cleanEmail = (studentEmail || normalized.studentEmail || 'guest').toLowerCase().trim();
    const displayName = String(studentName || normalized.studentName || cleanEmail.split('@')[0] || 'Học viên').trim();
    const sched = normalized.student_schedule;
    const slots = Array.isArray(sched.weeklySlots) ? sched.weeklySlots : [];
    const effectiveFrom = options.effectiveFrom || sched.effectiveFrom || this.getTodayDateKey();
    const weeksAhead = Math.max(4, Math.min(26, Number(options.weeksAhead) || 12));

    const existing = Array.isArray(sched.generatedEvents) ? sched.generatedEvents : [];

    // Giữ lại:
    // 1. Mọi buổi trước ngày effectiveFrom
    // 2. Mọi buổi không phải sinh tự động (dời lịch, học bù, buổi lẻ, buổi admin tạo)
    // 3. Mọi buổi sinh tự động nhưng đã có trạng thái đặc biệt (completed, in_progress, excused_absence, rescheduled_out, reschedule_requested)
    const preserved = existing.filter(ev => {
      if (!ev || !ev.date) return false;
      if (ev.date < effectiveFrom) return true;
      if (ev.source !== 'student_recurring') return true;
      if (ev.status && ev.status !== 'scheduled') return true;
      return false;
    });

    // Chống tạo trùng cùng ngày + giờ với các buổi đã giữ lại (VD đã dời hoặc đã học xong)
    const occupiedKeys = new Set(
      preserved.map(ev => `${ev.date}_${ev.startTime || ''}`)
    );

    const [y, m, d] = effectiveFrom.split('-').map(n => parseInt(n, 10));
    const startDate = (!Number.isNaN(y) && !Number.isNaN(m) && !Number.isNaN(d))
      ? new Date(y, m - 1, d)
      : new Date();
    const totalDays = weeksAhead * 7;
    const seriesId = `REC_${cleanEmail.replace(/[^a-z0-9]/g, '').slice(0, 12)}_${effectiveFrom.replace(/-/g, '')}`;

    const generated = [];
    for (let offset = 0; offset < totalDays; offset++) {
      const cur = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + offset);
      const dow = cur.getDay();
      const isoDate = this.getLocalIsoDate(cur);

      slots.forEach((slot, sIdx) => {
        if (Number(slot.dayOfWeek) !== dow) return;
        const startTime = String(slot.time || '19:30').trim();
        const key = `${isoDate}_${startTime}`;
        if (occupiedKeys.has(key)) return;
        occupiedKeys.add(key);

        const durationMins = Math.max(30, Math.min(240, Number(slot.durationMins) || 90));
        const endTime = this.addMinutesToTimeStr(startTime, durationMins);
        generated.push({
          id: `STUEV_${cleanEmail.replace(/[^a-z0-9]/g, '').slice(0, 10)}_${isoDate.replace(/-/g, '')}_${startTime.replace(':', '')}_${sIdx}`,
          studentEmail: cleanEmail,
          studentName: displayName,
          title: slot.label || 'Buổi học IELTS 1-1',
          date: isoDate,
          startTime,
          endTime,
          durationMins,
          skill: slot.skill || 'speaking',
          status: 'scheduled',
          source: 'student_recurring',
          seriesId,
          isMakeup: false,
          meetUrl: sched.meetLink || '',
          notes: `Lịch cố định (${this.getVietnameseDayName(dow)} ${startTime})`,
          updatedAt: new Date().toISOString()
        });
      });
    }

    const merged = [...preserved, ...generated].sort((a, b) => {
      const cmp = String(a.date || '').localeCompare(String(b.date || ''));
      if (cmp !== 0) return cmp;
      return String(a.startTime || '').localeCompare(String(b.startTime || ''));
    });

    sched.generatedEvents = merged;
    sched.effectiveFrom = effectiveFrom;
    return { roadmap: normalized, events: merged, newlyGenerated: generated };
  }

  static updateStudentSchedule(rawRoadmap, schedulePatch = {}, studentEmail = 'guest', actorInfo = {}) {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap, studentEmail);
    const prev = normalized.student_schedule || { meetLink: '', weeklySlots: [], effectiveFrom: this.getTodayDateKey(), scheduleHistory: [], generatedEvents: [] };

    const nextSlots = Array.isArray(schedulePatch.weeklySlots)
      ? schedulePatch.weeklySlots
          .map((s, idx) => ({
            id: s.id || `SLOT_${Date.now()}_${idx}`,
            dayOfWeek: Math.max(0, Math.min(6, Number(s.dayOfWeek) || 0)),
            time: String(s.time || '19:00').trim(),
            durationMins: Math.max(30, Math.min(240, Number(s.durationMins) || 90)),
            label: s.label ? String(s.label).trim() : ''
          }))
          .sort((a, b) => (a.dayOfWeek - b.dayOfWeek) || a.time.localeCompare(b.time))
      : prev.weeklySlots;

    const nextMeet = typeof schedulePatch.meetLink === 'string'
      ? schedulePatch.meetLink.trim()
      : prev.meetLink;

    const effectiveFrom = (schedulePatch.effectiveFrom && /^\d{4}-\d{2}-\d{2}$/.test(schedulePatch.effectiveFrom))
      ? schedulePatch.effectiveFrom
      : (prev.effectiveFrom || this.getTodayDateKey());

    const history = Array.isArray(prev.scheduleHistory) ? [...prev.scheduleHistory] : [];
    if (Array.isArray(schedulePatch.weeklySlots) && prev.weeklySlots?.length > 0) {
      history.push({
        effectiveFrom: prev.effectiveFrom || this.getTodayDateKey(),
        replacedAt: new Date().toISOString(),
        weeklySlots: prev.weeklySlots
      });
    }

    normalized.student_schedule = {
      ...prev,
      meetLink: nextMeet,
      weeklySlots: nextSlots,
      effectiveFrom,
      scheduleHistory: history.slice(-20),
      updatedAt: new Date().toISOString()
    };

    // Đồng bộ link Meet sang các buổi tương lai nếu Admin cập nhật meetLink
    if (typeof schedulePatch.meetLink === 'string' && Array.isArray(normalized.student_schedule.generatedEvents)) {
      const todayKey = this.getTodayDateKey();
      normalized.student_schedule.generatedEvents.forEach(ev => {
        if (ev.date >= todayKey && ev.status === 'scheduled') {
          ev.meetUrl = nextMeet;
        }
      });
    }

    // Tự động sinh ngay buổi học lên lịch từ mốc effectiveFrom
    if (Array.isArray(schedulePatch.weeklySlots)) {
      this.syncRecurringEvents(normalized, studentEmail, actorInfo.studentName || normalized.studentName || '', {
        effectiveFrom,
        weeksAhead: schedulePatch.weeksAhead || 12
      });
    }

    this.appendAuditLog(normalized, {
      action: 'SCHEDULE_UPDATED',
      actorEmail: actorInfo.actorEmail || studentEmail,
      isAdmin: !!actorInfo.isAdmin,
      summary: `${actorInfo.isAdmin ? 'Admin' : 'Học sinh'} đã cập nhật lịch học (${nextSlots.length} buổi/tuần, áp dụng từ ${effectiveFrom})`
    });

    return { updated: true, roadmap: normalized, schedule: normalized.student_schedule };
  }

  /**
   * Dời 1 buổi học sang ngày & giờ khác (áp dụng ngay trên lịch + lưu vết dời để Admin nắm)
   */
  static rescheduleSingleEvent(rawRoadmap, eventId, payload = {}, studentEmail = 'guest', actorInfo = {}) {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap, studentEmail);
    const events = normalized.student_schedule.generatedEvents || [];
    const oldEv = events.find(e => e.id === eventId);
    if (!oldEv) return { updated: false, roadmap: normalized };

    const newDate = String(payload.newDate || '').trim();
    const newStartTime = String(payload.newStartTime || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(newDate) || !/^\d{2}:\d{2}$/.test(newStartTime)) {
      return { updated: false, roadmap: normalized };
    }

    const durationMins = Number(payload.durationMins) || oldEv.durationMins || 90;
    const newEndTime = this.addMinutesToTimeStr(newStartTime, durationMins);
    const reason = String(payload.reason || '').trim();
    const nowIso = new Date().toISOString();

    oldEv.status = 'rescheduled_out';
    oldEv.movedToDate = newDate;
    oldEv.movedToTime = newStartTime;
    oldEv.rescheduleReason = reason;
    oldEv.updatedAt = nowIso;

    const newEvent = {
      id: `STUMOV_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      studentEmail: oldEv.studentEmail || normalized.studentEmail,
      studentName: oldEv.studentName || actorInfo.studentName || normalized.studentName || 'Học viên',
      title: oldEv.title || 'Buổi học IELTS (Dời lịch)',
      date: newDate,
      startTime: newStartTime,
      endTime: newEndTime,
      durationMins,
      skill: oldEv.skill || 'speaking',
      status: 'scheduled',
      source: 'student_reschedule',
      isMakeup: true,
      movedFromEventId: oldEv.id,
      movedFromDate: oldEv.date,
      movedFromTime: oldEv.startTime,
      meetUrl: oldEv.meetUrl || normalized.student_schedule.meetLink || '',
      notes: `Dời từ ${oldEv.date} (${oldEv.startTime})${reason ? ` • Lý do: ${reason}` : ''}`,
      rescheduleRequest: {
        reason: reason || 'Học sinh dời lịch',
        suggestedTime: `${newDate} ${newStartTime}`,
        requestedAt: nowIso,
        autoApplied: true
      },
      updatedAt: nowIso
    };

    events.push(newEvent);
    events.sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.startTime).localeCompare(String(b.startTime)));

    this.appendAuditLog(normalized, {
      action: 'SESSION_RESCHEDULED',
      actorEmail: actorInfo.actorEmail || studentEmail,
      isAdmin: !!actorInfo.isAdmin,
      summary: `Dời buổi ${oldEv.date} (${oldEv.startTime}) ➔ ${newDate} (${newStartTime})${reason ? ` — ${reason}` : ''}`,
      meta: { oldEventId: oldEv.id, newEventId: newEvent.id }
    });

    return { updated: true, roadmap: normalized, oldEvent: oldEv, newEvent };
  }

  /**
   * Xin nghỉ có phép (bảo lưu) + tùy chọn xếp luôn buổi học bù
   */
  static markExcusedAndOptionalMakeup(rawRoadmap, eventId, payload = {}, studentEmail = 'guest', actorInfo = {}) {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap, studentEmail);
    const events = normalized.student_schedule.generatedEvents || [];
    const oldEv = events.find(e => e.id === eventId);
    if (!oldEv) return { updated: false, roadmap: normalized };

    const reason = String(payload.reason || 'Xin nghỉ có phép').trim();
    const nowIso = new Date().toISOString();
    oldEv.status = 'excused_absence';
    oldEv.rescheduleReason = reason;
    oldEv.notes = `Nghỉ có phép (bảo lưu): ${reason}`;
    oldEv.updatedAt = nowIso;

    let makeupEvent = null;
    const makeupDate = String(payload.makeupDate || '').trim();
    const makeupStartTime = String(payload.makeupStartTime || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(makeupDate) && /^\d{2}:\d{2}$/.test(makeupStartTime)) {
      const durationMins = Number(payload.durationMins) || oldEv.durationMins || 90;
      makeupEvent = {
        id: `STUMAKEUP_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        studentEmail: oldEv.studentEmail || normalized.studentEmail,
        studentName: oldEv.studentName || actorInfo.studentName || normalized.studentName || 'Học viên',
        title: `Học bù (${oldEv.title || 'IELTS'})`,
        date: makeupDate,
        startTime: makeupStartTime,
        endTime: this.addMinutesToTimeStr(makeupStartTime, durationMins),
        durationMins,
        skill: oldEv.skill || 'speaking',
        status: 'scheduled',
        source: 'student_makeup',
        isMakeup: true,
        makeupForEventId: oldEv.id,
        movedFromDate: oldEv.date,
        meetUrl: oldEv.meetUrl || normalized.student_schedule.meetLink || '',
        notes: `Học bù cho buổi nghỉ ${oldEv.date} • ${reason}`,
        updatedAt: nowIso
      };
      events.push(makeupEvent);
      events.sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.startTime).localeCompare(String(b.startTime)));
    }

    this.appendAuditLog(normalized, {
      action: 'SESSION_EXCUSED_MAKEUP',
      actorEmail: actorInfo.actorEmail || studentEmail,
      isAdmin: !!actorInfo.isAdmin,
      summary: `Xin nghỉ buổi ${oldEv.date} (${oldEv.startTime})${makeupEvent ? ` & xếp học bù ${makeupDate} (${makeupStartTime})` : ' (bảo lưu bù sau)'} — ${reason}`,
      meta: { oldEventId: oldEv.id, makeupEventId: makeupEvent?.id || null }
    });

    return { updated: true, roadmap: normalized, oldEvent: oldEv, makeupEvent };
  }

  /**
   * Thêm 1 buổi học bù / học tăng cường lẻ vào lịch
   */
  static addAdhocMakeupEvent(rawRoadmap, payload = {}, studentEmail = 'guest', actorInfo = {}) {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap, studentEmail);
    const date = String(payload.date || '').trim();
    const startTime = String(payload.startTime || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(startTime)) {
      return { updated: false, roadmap: normalized };
    }

    const durationMins = Math.max(30, Math.min(240, Number(payload.durationMins) || 90));
    const isMakeup = payload.isMakeup !== false;
    const nowIso = new Date().toISOString();

    const newEvent = {
      id: `STUADHOC_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      studentEmail: (studentEmail || normalized.studentEmail || 'guest').toLowerCase().trim(),
      studentName: actorInfo.studentName || normalized.studentName || 'Học viên',
      title: String(payload.title || (isMakeup ? 'Buổi học bù IELTS' : 'Buổi học tăng cường')).trim(),
      date,
      startTime,
      endTime: this.addMinutesToTimeStr(startTime, durationMins),
      durationMins,
      skill: payload.skill || 'speaking',
      status: 'scheduled',
      source: isMakeup ? 'student_makeup' : 'student_adhoc',
      isMakeup,
      meetUrl: normalized.student_schedule.meetLink || '',
      notes: String(payload.reason || (isMakeup ? 'Học sinh đăng ký buổi học bù' : 'Buổi học thêm')).trim(),
      updatedAt: nowIso
    };

    normalized.student_schedule.generatedEvents.push(newEvent);
    normalized.student_schedule.generatedEvents.sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.startTime).localeCompare(String(b.startTime)));

    this.appendAuditLog(normalized, {
      action: 'SESSION_ADHOC_ADDED',
      actorEmail: actorInfo.actorEmail || studentEmail,
      isAdmin: !!actorInfo.isAdmin,
      summary: `Đăng ký thêm buổi ${isMakeup ? 'học bù' : 'tăng cường'}: ${date} (${startTime})`
    });

    return { updated: true, roadmap: normalized, event: newEvent };
  }

  /**
   * Lấy buổi học kế tiếp theo lịch hiệu lực thực tế (đã bao gồm dời lịch, học bù, đổi lịch từ ngày X)
   */
  static getNextEffectiveSession(rawRoadmap, fromDate = new Date(), minOffsetMins = 0) {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap);
    const events = normalized.student_schedule?.generatedEvents || [];
    const base = fromDate instanceof Date ? fromDate : new Date(fromDate);
    const minEpoch = base.getTime() + minOffsetMins * 60 * 1000;

    let bestEv = null;
    let bestEpoch = Infinity;

    for (const ev of events) {
      if (!ev || (ev.status !== 'scheduled' && ev.status !== 'in_progress')) continue;
      const ep = this.parseEventStartEpoch(ev);
      if (ep >= minEpoch && ep < bestEpoch) {
        bestEpoch = ep;
        bestEv = ev;
      }
    }

    if (bestEv) {
      const dt = new Date(bestEpoch);
      return {
        event: bestEv,
        dateObj: dt,
        iso: dt.toISOString(),
        epoch: bestEpoch,
        dateTimeLocal: this.toLocalDateTimeInputValue(dt),
        displayLabel: this.formatDateTimeVN(dt),
        dayOfWeek: dt.getDay(),
        time: bestEv.startTime || '',
        durationMins: Number(bestEv.durationMins) || 90
      };
    }

    // Fallback về lịch tuần nếu chưa sinh event
    return this.computeNextScheduledSession(normalized.student_schedule?.weeklySlots || [], base, minOffsetMins);
  }

  /**
   * Kiểm tra nhắc nhở trước 1 giờ (dao động từ -60 phút trước giờ học đến +45 phút sau giờ bắt đầu)
   * Tự động tính theo giờ mới nhất (đã dời lịch / học bù / đổi lịch cố định)
   */
  static getUpcomingReminderInfo(rawRoadmap, now = new Date()) {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap);
    if (normalized.active_session) {
      return { shouldRemind: false, reason: 'already_active' };
    }

    const nowEpoch = now.getTime();
    const events = normalized.student_schedule?.generatedEvents || [];
    const candidates = [];

    for (const ev of events) {
      if (!ev || ev.status !== 'scheduled') continue;
      const startEpoch = this.parseEventStartEpoch(ev);
      if (!startEpoch) continue;
      const diffMins = Math.round((startEpoch - nowEpoch) / 60000);
      // Cửa sổ nhắc nhở: từ 60 phút trước giờ học đến 45 phút sau giờ học
      if (diffMins <= 60 && diffMins >= -45) {
        candidates.push({ event: ev, startEpoch, diffMins });
      }
    }

    // Fallback nếu chưa có generatedEvents nhưng có weeklySlots
    if (candidates.length === 0 && (normalized.student_schedule?.weeklySlots || []).length > 0) {
      const checkFrom = new Date(nowEpoch - 45 * 60000);
      const nextSlot = this.computeNextScheduledSession(normalized.student_schedule.weeklySlots, checkFrom, 0);
      if (nextSlot) {
        const diffMins = Math.round((nextSlot.epoch - nowEpoch) / 60000);
        if (diffMins <= 60 && diffMins >= -45) {
          candidates.push({
            event: {
              id: `SLOT_NOW_${nextSlot.epoch}`,
              title: 'Buổi học IELTS theo lịch cố định',
              date: this.getLocalIsoDate(nextSlot.dateObj),
              startTime: nextSlot.time,
              endTime: this.addMinutesToTimeStr(nextSlot.time, nextSlot.durationMins),
              isMakeup: false
            },
            startEpoch: nextSlot.epoch,
            diffMins
          });
        }
      }
    }

    if (candidates.length === 0) return { shouldRemind: false };
    candidates.sort((a, b) => Math.abs(a.diffMins) - Math.abs(b.diffMins));
    const best = candidates[0];
    return {
      shouldRemind: true,
      event: best.event,
      minutesUntilStart: best.diffMins,
      isLate: best.diffMins < 0,
      isStartingNow: best.diffMins >= -5 && best.diffMins <= 5,
      startDisplay: this.formatDateTimeVN(new Date(best.startEpoch))
    };
  }

  /**
   * Đồng bộ trạng thái buổi trên lịch khi bấm Bắt đầu / Kết thúc
   */
  static syncCalendarEventWithSessionLifecycle(normalized, phase = 'start', meta = {}) {
    const events = normalized.student_schedule?.generatedEvents;
    if (!Array.isArray(events)) return null;

    const now = meta.referenceDate ? new Date(meta.referenceDate) : new Date();
    const todayKey = this.getLocalIsoDate(now);
    const pad = (n) => String(n).padStart(2, '0');
    const nowTime = `${pad(now.getHours())}:${pad(now.getMinutes())}`;

    if (phase === 'start') {
      // Tìm buổi hôm nay gần nhất chưa học xong
      let target = events.find(ev => ev.date === todayKey && ev.status === 'scheduled');
      if (!target) {
        target = {
          id: `STULIVE_${Date.now()}`,
          studentEmail: normalized.studentEmail || 'guest',
          studentName: meta.studentName || normalized.studentName || 'Học viên',
          title: `Buổi học #${meta.sessionNumber || ''}`.trim(),
          date: todayKey,
          startTime: nowTime,
          endTime: this.addMinutesToTimeStr(nowTime, 90),
          durationMins: 90,
          skill: 'speaking',
          status: 'in_progress',
          source: 'student_adhoc',
          isMakeup: false,
          meetUrl: normalized.student_schedule?.meetLink || '',
          notes: 'Buổi học bắt đầu trực tiếp trên web',
          updatedAt: now.toISOString()
        };
        events.push(target);
      } else {
        target.status = 'in_progress';
        target.updatedAt = now.toISOString();
      }
      target.startedAt = meta.startedAt || now.toISOString();
      target.linkedSessionId = meta.sessionId || '';
      return target;
    }

    if (phase === 'end') {
      let target = events.find(ev => ev.linkedSessionId && meta.sessionId && ev.linkedSessionId === meta.sessionId)
        || events.find(ev => ev.status === 'in_progress')
        || events.find(ev => ev.date === todayKey && ev.status === 'scheduled');

      if (!target) {
        const startDt = meta.startedAt ? new Date(meta.startedAt) : now;
        const startDateKey = this.getLocalIsoDate(startDt);
        const startHm = `${pad(startDt.getHours())}:${pad(startDt.getMinutes())}`;
        target = {
          id: `STULIVE_${Date.now()}`,
          studentEmail: normalized.studentEmail || 'guest',
          studentName: meta.studentName || normalized.studentName || 'Học viên',
          title: meta.sessionTitle || 'Buổi học IELTS',
          date: startDateKey,
          startTime: startHm,
          endTime: this.addMinutesToTimeStr(startHm, 90),
          durationMins: 90,
          skill: 'speaking',
          status: 'completed',
          source: 'student_adhoc',
          isMakeup: false,
          meetUrl: normalized.student_schedule?.meetLink || '',
          notes: meta.autoEnded ? 'Tự động kết thúc sau 4 giờ' : 'Đã hoàn thành buổi học',
          updatedAt: now.toISOString()
        };
        events.push(target);
      } else {
        target.status = 'completed';
        target.updatedAt = now.toISOString();
        if (meta.autoEnded) {
          target.notes = `${target.notes ? target.notes + ' • ' : ''}Tự động kết thúc sau 4h`;
        }
      }
      target.startedAt = meta.startedAt || target.startedAt || now.toISOString();
      target.endedAt = meta.endedAt || now.toISOString();
      target.autoEnded = !!meta.autoEnded;
      target.linkedCycleId = meta.cycleId || '';
      return target;
    }

    if (phase === 'cancel') {
      const target = events.find(ev => ev.status === 'in_progress');
      if (target) {
        if (target.source === 'student_adhoc' && target.notes === 'Buổi học bắt đầu trực tiếp trên web') {
          const idx = events.indexOf(target);
          if (idx >= 0) events.splice(idx, 1);
        } else {
          target.status = 'scheduled';
          target.startedAt = null;
          target.linkedSessionId = '';
          target.updatedAt = now.toISOString();
        }
      }
      return target;
    }
    return null;
  }

  /**
   * BACKUP TỰ ĐỘNG KẾT THÚC BUỔI HỌC SAU 4 TIẾNG KỂ TỪ LÚC BẮT ĐẦU (nếu HS quên bấm Kết thúc)
   */
  static checkAndAutoEndExpiredSession(rawRoadmap, studentEmail = 'guest', actorInfo = {}, maxHours = 4) {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap, studentEmail);
    const active = normalized.active_session;
    if (!active || !active.startedAtEpoch) {
      return { autoEnded: false, roadmap: normalized };
    }

    const maxMs = maxHours * 60 * 60 * 1000;
    const elapsedMs = Date.now() - Number(active.startedAtEpoch);
    if (elapsedMs < maxMs) {
      return { autoEnded: false, roadmap: normalized, remainingMs: maxMs - elapsedMs };
    }

    const autoEndDate = new Date(Number(active.startedAtEpoch) + maxMs);
    const startDt = new Date(Number(active.startedAtEpoch));
    const pad = (n) => String(n).padStart(2, '0');
    const sessionNumber = active.sessionNumber || (normalized.live_session_log.length + 1);
    const sessionTitle = `Buổi #${sessionNumber} • ${this.getVietnameseDayName(startDt.getDay())}, ${pad(startDt.getDate())}/${pad(startDt.getMonth() + 1)}/${startDt.getFullYear()} (Tự động kết thúc sau 4h)`;

    const nextSes = this.getNextEffectiveSession(normalized, autoEndDate, 60);
    const deadlineLabel = nextSes ? nextSes.displayLabel : 'Buổi học kế tiếp';

    const { roadmap: updatedRoadmap, cycle } = this.appendLiveCycle(normalized, {
      source: 'live_class',
      countsForTuition: true,
      autoEnded: true,
      startedAt: active.startedAt,
      endedAt: autoEndDate.toISOString(),
      assignedAt: autoEndDate.toISOString(),
      assignedAtEpoch: autoEndDate.getTime(),
      deadlineAt: nextSes ? nextSes.iso : null,
      sessionTitle,
      nextSessionLabel: deadlineLabel,
      inClassLearnedNotes: active.inClassLearnedNotes || '',
      inClassManualWork: active.inClassManualWork || '',
      inClassAutoCaptured: [],
      in_class_completed: [
        '⏱️ Hệ thống tự động kết thúc buổi học sau 4 giờ (học sinh quên bấm nút Kết thúc).'
      ],
      homework_schedule: []
    }, studentEmail);

    this.syncCalendarEventWithSessionLifecycle(updatedRoadmap, 'end', {
      sessionId: active.sessionId,
      startedAt: active.startedAt,
      endedAt: autoEndDate.toISOString(),
      cycleId: cycle.cycleId,
      sessionTitle,
      autoEnded: true,
      studentName: actorInfo.studentName || ''
    });

    updatedRoadmap.active_session = null;
    this.appendAuditLog(updatedRoadmap, {
      action: 'SESSION_AUTO_ENDED',
      actorEmail: actorInfo.actorEmail || studentEmail,
      isAdmin: false,
      summary: `Tự động kết thúc ${sessionTitle} sau ${maxHours} giờ (+1 buổi học phí)`,
      meta: { cycleId: cycle.cycleId, autoEnded: true }
    });

    return { autoEnded: true, roadmap: updatedRoadmap, cycle };
  }

  /**
   * BỘ ĐẾM THỐNG NHẤT DUY NHẤT TOÀN HỆ THỐNG: HỌC PHÍ + ĐẾM NGƯỢC LỘ TRÌNH
   */
  static getUnifiedSessionStats(rawRoadmap, cloudTuition = null) {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap);
    const liveStats = this.countLiveClassCompletedSessions(normalized);
    const baseline = normalized.onboarding_baseline || {};
    const delayInfo = this.getDelaySummary(normalized);
    const t = cloudTuition || {};
    const baseCloudCompleted = Number(t.completedSessions || 0);
    const baselineCompleted = Number(baseline.initialCompletedSessions || 0);
    const effectiveBaseCompleted = Math.max(baseCloudCompleted, baselineCompleted);
    const totalCompleted = Math.max(0, effectiveBaseCompleted + liveStats.total);

    const ledger = normalized.tuition_ledger || {};
    const ledgerPaidSessions = Number(ledger.totalPaidSessions || 0);
    const pricePerSession = Number(ledger.pricePerSession || 300000);

    const paidSessions = ledgerPaidSessions > 0
      ? ledgerPaidSessions
      : (Number(t.paidSessions || 0) || Number(baseline.tuitionPackageSessions || 0));

    let remainingTuition = 0;
    if (ledgerPaidSessions > 0) {
      remainingTuition = Math.max(0, ledgerPaidSessions - totalCompleted);
    } else if (Number(t.paidSessions || 0) > 0) {
      remainingTuition = Math.max(0, Number(t.paidSessions) - totalCompleted);
    } else if (typeof t.remainingSessions === 'number') {
      remainingTuition = Math.max(0, t.remainingSessions - liveStats.total);
    } else if (Number(baseline.tuitionRemainingAtBaseline || 0) > 0 || Number(baseline.tuitionPackageSessions || 0) > 0) {
      remainingTuition = Math.max(0, Number(baseline.tuitionRemainingAtBaseline || 0) - liveStats.total);
    }

    const roadmapTotal = Number(
      normalized?.master_sale_plan?.totals?.totalLiveSessions
      || normalized?.totals?.totalLiveSessions
      || 0
    );
    const roadmapRemaining = roadmapTotal > 0 ? Math.max(0, roadmapTotal - totalCompleted) : 0;
    const roadmapPercent = roadmapTotal > 0 ? Math.min(100, Math.round((totalCompleted / roadmapTotal) * 100)) : 0;
    const unpaidRoadmapSessions = roadmapTotal > 0 ? Math.max(0, roadmapTotal - paidSessions) : 0;
    const unpaidRoadmapVND = unpaidRoadmapSessions * pricePerSession;

    const baseDays = Number(
      normalized?.master_sale_plan?.totals?.totalDays
      || normalized?.totals?.totalDays
      || (Array.isArray(normalized?.schedule) ? normalized.schedule.length : 0)
    );
    const effectiveTotalDays = baseDays + delayInfo.totalDelayDaysAdded;

    return {
      fromLog: liveStats.fromLog,
      delta: liveStats.delta,
      baseCloudCompleted,
      baselineCompleted,
      totalCompleted,
      paidSessions,
      remainingTuition,
      pricePerSession,
      totalPaidVND: Number(ledger.totalPaidVND || 0),
      deferredSessions: Number(ledger.deferredSessions || 0),
      deferredBalanceVND: Number(ledger.deferredBalanceVND || 0),
      deferredNote: String(ledger.deferredNote || ''),
      unpaidRoadmapSessions,
      unpaidRoadmapVND,
      isTuitionAlert: paidSessions > 0 && remainingTuition <= 2,
      packageName: ledgerPaidSessions > 0
        ? `Sổ tích lũy (${(pricePerSession / 1000).toFixed(0)}k/b)`
        : (t.packageName || (paidSessions > 0 ? `${paidSessions} buổi` : 'Chưa cài gói')),
      roadmapTotal,
      roadmapRemaining,
      roadmapPercent,
      baseDays,
      delayDaysAdded: delayInfo.totalDelayDaysAdded,
      effectiveTotalDays,
      delayStrikes: delayInfo.consecutiveStrikes
    };
  }

  static startActiveSession(rawRoadmap, studentEmail = 'guest', actorInfo = {}) {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap, studentEmail);
    const now = new Date();
    const nextSes = this.getNextEffectiveSession(normalized, now, 60);
    const fallbackDeadline = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);
    const sessionNumber = (normalized.live_session_log?.length || 0) + 1;

    normalized.active_session = {
      sessionId: `SES_${Date.now()}_${sessionNumber}`,
      sessionNumber,
      status: 'in_progress',
      startedAt: now.toISOString(),
      startedAtEpoch: now.getTime(),
      inClassLearnedNotes: '',
      inClassManualWork: '',
      hwDraft: {
        deadlineLocal: nextSes ? nextSes.dateTimeLocal : this.toLocalDateTimeInputValue(fallbackDeadline),
        noHomework: false,
        items: []
      }
    };

    this.syncCalendarEventWithSessionLifecycle(normalized, 'start', {
      sessionId: normalized.active_session.sessionId,
      sessionNumber,
      startedAt: normalized.active_session.startedAt,
      studentName: actorInfo.studentName || normalized.studentName || ''
    });

    this.appendAuditLog(normalized, {
      action: 'SESSION_STARTED',
      actorEmail: actorInfo.actorEmail || studentEmail,
      isAdmin: !!actorInfo.isAdmin,
      summary: `Bắt đầu Buổi học #${sessionNumber} lúc ${this.formatDateTimeVN(now)}`
    });

    return { updated: true, roadmap: normalized, activeSession: normalized.active_session };
  }

  static updateActiveSessionDraft(rawRoadmap, patch = {}, studentEmail = 'guest') {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap, studentEmail);
    if (!normalized.active_session) return { updated: false, roadmap: normalized };
    normalized.active_session = {
      ...normalized.active_session,
      ...patch,
      hwDraft: patch.hwDraft ? { ...normalized.active_session.hwDraft, ...patch.hwDraft } : normalized.active_session.hwDraft
    };
    return { updated: true, roadmap: normalized, activeSession: normalized.active_session };
  }

  static cancelActiveSession(rawRoadmap, studentEmail = 'guest', actorInfo = {}) {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap, studentEmail);
    if (!normalized.active_session) return { updated: false, roadmap: normalized };
    const cancelled = normalized.active_session;
    this.syncCalendarEventWithSessionLifecycle(normalized, 'cancel', {
      sessionId: cancelled.sessionId
    });
    normalized.active_session = null;
    this.appendAuditLog(normalized, {
      action: 'SESSION_CANCELLED',
      actorEmail: actorInfo.actorEmail || studentEmail,
      isAdmin: !!actorInfo.isAdmin,
      summary: `${actorInfo.isAdmin ? 'Admin' : 'Học sinh'} đã hủy buổi học đang mở (#${cancelled.sessionNumber || '?'})`
    });
    return { updated: true, roadmap: normalized };
  }

  static adjustTuitionDelta(rawRoadmap, deltaChange = 0, note = '', studentEmail = 'guest', actorInfo = {}) {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap, studentEmail);
    const prev = Number(normalized.session_tuition_adjustments?.delta || 0);
    const nextDelta = prev + Number(deltaChange || 0);
    normalized.session_tuition_adjustments = {
      delta: nextDelta,
      note: String(note || normalized.session_tuition_adjustments?.note || '').trim(),
      updatedAt: new Date().toISOString()
    };
    this.appendAuditLog(normalized, {
      action: 'TUITION_ADJUSTED',
      actorEmail: actorInfo.actorEmail || studentEmail,
      isAdmin: !!actorInfo.isAdmin,
      summary: `Admin điều chỉnh số buổi đã học ${deltaChange >= 0 ? `+${deltaChange}` : deltaChange} (tổng bù trừ: ${nextDelta >= 0 ? `+${nextDelta}` : nextDelta})${note ? ` — ${note}` : ''}`
    });
    return { updated: true, roadmap: normalized, adjustments: normalized.session_tuition_adjustments };
  }

  static countLiveClassCompletedSessions(rawRoadmap) {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap);
    const fromLog = (normalized.live_session_log || []).filter(c => c.countsForTuition === true).length;
    const delta = Number(normalized.session_tuition_adjustments?.delta || 0);
    return {
      fromLog,
      delta,
      total: Math.max(0, fromLog + delta)
    };
  }

  /**
   * Xóa mềm 1 ngày trong chu kỳ (giữ nguyên dữ liệu để có thể khôi phục)
   */
  static deleteLiveDay(rawRoadmap, cycleId, dayIndex) {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap);
    const cycle = normalized.live_session_log.find(c => c.cycleId === cycleId);
    if (!cycle || !Array.isArray(cycle.homework_schedule) || dayIndex < 0 || dayIndex >= cycle.homework_schedule.length) {
      return { updated: false, roadmap: normalized };
    }
    cycle.homework_schedule[dayIndex].isHidden = true;
    cycle.homework_schedule[dayIndex].hiddenAt = new Date().toISOString();
    return { updated: true, roadmap: normalized };
  }

  /**
   * Khôi phục 1 ngày đã xóa mềm trong chu kỳ
   */
  static restoreLiveDay(rawRoadmap, cycleId, dayIndex) {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap);
    const cycle = normalized.live_session_log.find(c => c.cycleId === cycleId);
    if (!cycle || !Array.isArray(cycle.homework_schedule) || dayIndex < 0 || dayIndex >= cycle.homework_schedule.length) {
      return { updated: false, roadmap: normalized };
    }
    cycle.homework_schedule[dayIndex].isHidden = false;
    cycle.homework_schedule[dayIndex].hiddenAt = null;
    return { updated: true, roadmap: normalized };
  }

  /**
   * Thêm 1 ngày mới trực tiếp vào chu kỳ
   */
  static addLiveDay(rawRoadmap, cycleId, dayLabel = '', dueDate = '') {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap);
    const cycle = normalized.live_session_log.find(c => c.cycleId === cycleId);
    if (!cycle) return { updated: false, roadmap: normalized };
    if (!Array.isArray(cycle.homework_schedule)) cycle.homework_schedule = [];
    const dIdx = cycle.homework_schedule.length;
    const now = new Date();
    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const defaultLabel = `Ngày ${dIdx + 1} (${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')})`;
    const newDay = {
      dayLabel: String(dayLabel || defaultLabel).trim(),
      dueDate: String(dueDate || todayKey).trim(),
      dayDateKey: this.resolveDayDateKey({ dayLabel: dayLabel || defaultLabel, dueDate: dueDate || todayKey }, cycle.createdAt, dIdx),
      isHidden: false,
      hiddenAt: null,
      tasks: []
    };
    cycle.homework_schedule.push(newDay);
    return { updated: true, roadmap: normalized, dayIndex: dIdx, day: newDay };
  }

  /**
   * Chuẩn hóa ngày YYYY-MM-DD của 1 thẻ ngày:
   * - Ưu tiên 1: Lấy từ dueDate hoặc nhãn ngày (dayLabel) trên thẻ giao bài.
   * - Ưu tiên 2 (Fallback): Tính theo 00:00 từng ngày từ ngày tạo chu kỳ + dayIndex.
   */
  static resolveDayDateKey(day = {}, cycleCreatedAt = '', dayIndex = 0) {
    const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const baseDate = cycleCreatedAt ? new Date(cycleCreatedAt) : new Date();
    const validBase = Number.isNaN(baseDate.getTime()) ? new Date() : baseDate;

    const tryParseStr = (str) => {
      const s = String(str || '').trim();
      if (!s) return null;
      const ymd = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
      if (ymd) {
        return `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
      }
      const dmy = s.match(/(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?/);
      if (dmy) {
        const dd = parseInt(dmy[1], 10);
        const mm = parseInt(dmy[2], 10);
        if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12) {
          let yy = dmy[3] ? parseInt(dmy[3], 10) : validBase.getFullYear();
          if (yy < 100) yy += 2000;
          // Xử lý chuyển năm (ví dụ giao cuối tháng 12, hạn tháng 1)
          if (!dmy[3] && validBase.getMonth() === 11 && mm === 1) yy += 1;
          return `${yy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
        }
      }
      return null;
    };

    const fromDue = tryParseStr(day?.dueDate);
    if (fromDue) return fromDue;

    const fromLabel = tryParseStr(day?.dayLabel);
    if (fromLabel) return fromLabel;

    if (day?.dayDateKey && /^\d{4}-\d{2}-\d{2}$/.test(day.dayDateKey)) {
      return day.dayDateKey;
    }

    // Fallback: tính theo 00:00 mỗi ngày kể từ ngày tạo chu kỳ
    const fallback = new Date(validBase.getFullYear(), validBase.getMonth(), validBase.getDate() + Number(dayIndex || 0));
    return fmt(fallback);
  }

  static getCycleCutoffEpoch(cycle = {}) {
    if (!cycle) return 0;
    const ep = Number(cycle.assignedAtEpoch);
    if (ep > 0) return ep;
    const parsed = Date.parse(cycle.assignedAt || cycle.createdAt || '');
    return Number.isNaN(parsed) ? 0 : parsed;
  }

  static resolveAttemptEpoch(attempt = {}) {
    if (attempt?.epochTime && Number(attempt.epochTime) > 1500000000000) {
      return Number(attempt.epochTime);
    }
    const ts = String(attempt?.timestamp || attempt?.date || '').trim();
    const dmy = ts.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (dmy) {
      const hm = ts.match(/(\d{1,2}):(\d{2})/);
      const hh = hm ? parseInt(hm[1], 10) : 12;
      const mm = hm ? parseInt(hm[2], 10) : 0;
      const d = new Date(parseInt(dmy[3], 10), parseInt(dmy[2], 10) - 1, parseInt(dmy[1], 10), hh, mm, 0);
      if (!Number.isNaN(d.getTime())) return d.getTime();
    }
    const iso = Date.parse(ts);
    if (!Number.isNaN(iso)) return iso;
    const idMatch = String(attempt?.id || '').match(/(\d{13})/);
    if (idMatch) return Number(idMatch[1]);
    return 0;
  }

  static isAttemptInCycle(attempt = {}, cycle = {}) {
    const cutoff = this.getCycleCutoffEpoch(cycle);
    if (!cutoff) return true;
    const attEp = this.resolveAttemptEpoch(attempt);
    return attEp >= cutoff;
  }

  static getTodayDateKey() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  static isDayOverdue(day = {}, cycleCreatedAt = '', dayIndex = 0, todayKey = null) {
    if (day?.isHidden) return false;
    const targetKey = this.resolveDayDateKey(day, cycleCreatedAt, dayIndex);
    const today = todayKey || this.getTodayDateKey();
    return targetKey < today;
  }

  static normalizeUrlForMatch(u = '') {
    return String(u || '')
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\/[^/]+/, '')
      .replace(/^(\.\.\/)+/, '')
      .replace(/^\/+/, '');
  }

  /**
   * Tự động dò khớp bài vừa nộp với các bài trong live_session_log (trước hạn/trong chu kỳ)
   */
  static autoMatchAttemptToCycles(rawRoadmap, attempt = {}) {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap, attempt.studentEmail || 'guest');
    const log = normalized.live_session_log || [];
    if (log.length === 0) return { updated: false, roadmap: normalized, matchedTasks: [] };

    const attUrl = this.normalizeUrlForMatch(attempt.pageUrl || '');
    const attTitle = String(attempt.testTitle || '').toLowerCase().trim();
    const attNodeId = String(attempt.nodeId || '').toUpperCase().trim();
    const matchedTasks = [];
    let updated = false;

    const isTaskUrlMatch = (taskUrl, taskNodeId) => {
      const cleanTaskUrl = this.normalizeUrlForMatch(taskUrl);
      const cleanTaskId = String(taskNodeId || '').toUpperCase().trim();
      if (attNodeId && cleanTaskId && attNodeId === cleanTaskId) return true;
      if (cleanTaskUrl && attUrl) {
        if (attUrl === cleanTaskUrl || attUrl.endsWith(cleanTaskUrl) || cleanTaskUrl.endsWith(attUrl)) {
          return true;
        }
      }
      return false;
    };

    // Quét từ chu kỳ mới nhất trở về trước
    for (let cIdx = log.length - 1; cIdx >= 0; cIdx--) {
      const cycle = log[cIdx];
      for (const day of cycle.homework_schedule || []) {
        if (day.isHidden) continue;
        for (const task of day.tasks || []) {
          if (task.taskType === 'range_group' && Array.isArray(task.items)) {
            for (const sub of task.items) {
              if (isTaskUrlMatch(sub.url, sub.nodeId)) {
                sub.completed = true;
                sub.lastScore = attempt.score || 'Đạt';
                sub.matchedAt = new Date().toISOString();
                updated = true;
                matchedTasks.push({ cycleId: cycle.cycleId, taskId: task.taskId, subNodeId: sub.nodeId, label: sub.title || task.label });
              }
            }
          } else if (task.taskType === 'assigned' || (task.taskType === 'unassigned_slot' && task.pickedNodeId)) {
            const targetUrl = task.taskType === 'assigned' ? task.url : task.pickedUrl;
            const targetId = task.taskType === 'assigned' ? task.nodeId : task.pickedNodeId;
            if (isTaskUrlMatch(targetUrl, targetId)) {
              task.autoMatched = true;
              task.matchedAttemptId = attempt.id || '';
              task.matchedAt = new Date().toISOString();
              task.lastScore = attempt.score || 'Đạt';
              updated = true;
              matchedTasks.push({ cycleId: cycle.cycleId, taskId: task.taskId, label: task.pickedTitle || task.label });
            }
          } else if (task.taskType === 'custom_task' && !task.completed && attTitle) {
            const lbl = String(task.label || '').toLowerCase().trim();
            if (lbl.length >= 6 && (attTitle.includes(lbl) || lbl.includes(attTitle))) {
              task.completed = true;
              task.completedAt = new Date().toISOString();
              task.autoMatched = true;
              updated = true;
              matchedTasks.push({ cycleId: cycle.cycleId, taskId: task.taskId, label: task.label });
            }
          }
        }
      }
    }

    return { updated, roadmap: normalized, matchedTasks };
  }

  /**
   * Xóa 1 bài tập trong ngày
   */
  static deleteLiveTask(rawRoadmap, cycleId, dayIndex, taskId) {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap);
    const cycle = normalized.live_session_log.find(c => c.cycleId === cycleId);
    const day = cycle?.homework_schedule?.[dayIndex];
    if (!day || !Array.isArray(day.tasks)) return { updated: false, roadmap: normalized };
    const before = day.tasks.length;
    day.tasks = day.tasks.filter(t => t.taskId !== taskId);
    return { updated: day.tasks.length !== before, roadmap: normalized };
  }

  /**
   * Cập nhật hoàn thành thủ công cho bài ngoài web (custom_task)
   */
  static updateCustomTaskStatus(rawRoadmap, cycleId, taskId, completed, studentNote = '') {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap);
    const cycle = normalized.live_session_log.find(c => c.cycleId === cycleId);
    if (!cycle) return { updated: false, roadmap: normalized };

    for (const day of cycle.homework_schedule || []) {
      const target = (day.tasks || []).find(t => t.taskId === taskId);
      if (target && target.taskType === 'custom_task') {
        target.completed = !!completed;
        target.completedAt = completed ? new Date().toISOString() : null;
        if (typeof studentNote === 'string' && studentNote.trim()) {
          target.studentNote = studentNote.trim();
        }
        return { updated: true, roadmap: normalized, task: target };
      }
    }
    return { updated: false, roadmap: normalized };
  }

  // =========================================================================
  // MERGE LỘ TRÌNH CỨNG & FLEXIBLE + THEO DÕI CHẬM TIẾN ĐỘ 3 NẤC (STRIKE 1-2-3)
  // =========================================================================

  static formatShortDateVN(input) {
    const d = input instanceof Date ? input : new Date(input);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${this.getVietnameseDayName(d.getDay())} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
  }

  /**
   * Tính cửa sổ ngày bị "rút lõi" (overrideStartDay ➔ overrideEndDay) khi GV giao bài giữa 2 buổi học.
   * VD: T2 16/12 ➔ T4 18/12 = 3 ngày (Ngày 1 ➔ Ngày 3).
   */
  static computeOverrideWindow(normalizedRoadmap, opts = {}) {
    const assignedDate = opts.assignedAtIso ? new Date(opts.assignedAtIso) : new Date();
    const deadlineDate = opts.deadlineAtIso ? new Date(opts.deadlineAtIso) : null;

    let spanDays = Number(opts.overrideSpanDays || 0);
    if (!spanDays || spanDays < 1) {
      if (deadlineDate && !Number.isNaN(deadlineDate.getTime()) && !Number.isNaN(assignedDate.getTime())) {
        const startDayStart = new Date(assignedDate.getFullYear(), assignedDate.getMonth(), assignedDate.getDate()).getTime();
        const endDayStart = new Date(deadlineDate.getFullYear(), deadlineDate.getMonth(), deadlineDate.getDate()).getTime();
        const diff = Math.round((endDayStart - startDayStart) / (24 * 60 * 60 * 1000));
        spanDays = Math.max(1, Math.min(14, diff + 1));
      } else {
        spanDays = 3;
      }
    }

    const logs = Array.isArray(normalizedRoadmap?.live_session_log) ? normalizedRoadmap.live_session_log : [];
    let startDay = Number(opts.overrideStartDay || 0);
    if (!startDay || startDay < 1) {
      const prevEnd = logs.reduce((mx, c) => Math.max(mx, Number(c.overrideEndDay || 0)), 0);
      if (prevEnd > 0) {
        startDay = prevEnd + 1;
      } else {
        const baseDay = Number(normalizedRoadmap?.currentDay || 1);
        startDay = Math.max(1, baseDay);
      }
    }

    const endDay = startDay + spanDays - 1;
    const startLabel = this.formatShortDateVN(assignedDate);
    const endLabel = deadlineDate && !Number.isNaN(deadlineDate.getTime()) ? this.formatShortDateVN(deadlineDate) : '';
    const dateRangeLabel = endLabel
      ? `${startLabel} ➔ ${endLabel} (${spanDays} ngày)`
      : `${startLabel} (${spanDays} ngày)`;
    const dayRangeLabel = startDay === endDay ? `Ngày ${startDay}` : `Ngày ${startDay} ➔ Ngày ${endDay}`;

    return { startDay, endDay, spanDays, dayRangeLabel, dateRangeLabel };
  }

  /**
   * Trộn Lộ trình cứng (schedule[]) với Lộ trình Flexible (live_session_log[]):
   * - Các ngày nằm trong [overrideStartDay..overrideEndDay] bị RÚT RA khỏi khung cứng
   *   và thay thế bằng 1 KHỐI BÀI TẬP LỚN (override_block) do GV giao.
   * - Các ngày tương lai chưa học giữ nguyên khung gốc (master_day).
   * - Các ngày đã hoàn thành trước baseline (dayNumber <= initialCompletedDays) được gom gọn (baseline_completed).
   */
  static buildMergedTimeline(rawRoadmap) {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap);
    const masterDays = Array.isArray(normalized.schedule) ? normalized.schedule : [];
    const logs = Array.isArray(normalized.live_session_log) ? normalized.live_session_log : [];
    const baselineDays = Number(normalized.onboarding_baseline?.initialCompletedDays || 0);

    // Gán lại cửa sổ mặc định cho các cycle cũ chưa có overrideStartDay
    let runningDay = Math.max(1, baselineDays + 1);
    const cyclesWithRange = logs.map((cycle) => {
      const span = Math.max(1, Number(cycle.overrideSpanDays || 3));
      const startDay = Number(cycle.overrideStartDay || runningDay);
      const endDay = Number(cycle.overrideEndDay || (startDay + span - 1));
      runningDay = Math.max(runningDay, endDay + 1);
      const dayRangeLabel = cycle.dayRangeLabel || (startDay === endDay ? `Ngày ${startDay}` : `Ngày ${startDay} ➔ Ngày ${endDay}`);
      let dateRangeLabel = cycle.dateRangeLabel || '';
      if (!dateRangeLabel && cycle.assignedAt) {
        const sLbl = this.formatShortDateVN(cycle.assignedAt);
        const eLbl = cycle.deadlineAt ? this.formatShortDateVN(cycle.deadlineAt) : '';
        dateRangeLabel = eLbl ? `${sLbl} ➔ ${eLbl} (${endDay - startDay + 1} ngày)` : `${sLbl} (${endDay - startDay + 1} ngày)`;
      }
      return {
        ...cycle,
        overrideStartDay: startDay,
        overrideEndDay: endDay,
        overrideSpanDays: endDay - startDay + 1,
        dayRangeLabel,
        dateRangeLabel
      };
    });

    // Đánh dấu ngày nào thuộc override block nào
    const overriddenDayToCycle = new Map();
    const startDayToCycles = new Map();
    cyclesWithRange.forEach((c) => {
      for (let d = c.overrideStartDay; d <= c.overrideEndDay; d++) {
        overriddenDayToCycle.set(d, c.cycleId);
      }
      if (!startDayToCycles.has(c.overrideStartDay)) startDayToCycles.set(c.overrideStartDay, []);
      startDayToCycles.get(c.overrideStartDay).push(c);
    });

    const items = [];
    const insertedCycleIds = new Set();

    if (baselineDays > 0) {
      items.push({
        type: 'baseline_summary',
        startDay: 1,
        endDay: baselineDays,
        initialCompletedSessions: Number(normalized.onboarding_baseline?.initialCompletedSessions || 0),
        baselineDate: normalized.onboarding_baseline?.baselineDate || '',
        note: normalized.onboarding_baseline?.note || ''
      });
    }

    masterDays.forEach((day) => {
      const dn = Number(day.dayNumber || 0);
      if (dn <= 0) return;

      // Chèn Override Block đúng vị trí startDay
      if (startDayToCycles.has(dn)) {
        startDayToCycles.get(dn).forEach((c) => {
          if (insertedCycleIds.has(c.cycleId)) return;
          insertedCycleIds.add(c.cycleId);
          items.push({
            type: 'override_block',
            cycle: c,
            startDay: c.overrideStartDay,
            endDay: c.overrideEndDay,
            spanDays: c.overrideSpanDays,
            dayRangeLabel: c.dayRangeLabel,
            dateRangeLabel: c.dateRangeLabel
          });
        });
      }

      // Bỏ qua các ngày đã bị rút lõi thay bằng bài GV giao
      if (overriddenDayToCycle.has(dn)) return;

      // Bỏ qua các ngày đã học xong trước ngày chốt baseline (đã gom vào baseline_summary)
      if (baselineDays > 0 && dn <= baselineDays) return;

      items.push({
        type: 'master_day',
        dayNumber: dn,
        day
      });
    });

    // Nếu có cycle vượt quá độ dài masterDays (hoặc masterDays rỗng), vẫn hiển thị ở cuối
    cyclesWithRange.forEach((c) => {
      if (!insertedCycleIds.has(c.cycleId)) {
        insertedCycleIds.add(c.cycleId);
        items.push({
          type: 'override_block',
          cycle: c,
          startDay: c.overrideStartDay,
          endDay: c.overrideEndDay,
          spanDays: c.overrideSpanDays,
          dayRangeLabel: c.dayRangeLabel,
          dateRangeLabel: c.dateRangeLabel
        });
      }
    });

    const overriddenDaysCount = overriddenDayToCycle.size;
    return {
      items,
      totalMasterDays: masterDays.length,
      overriddenDaysCount,
      baselineDays,
      overrideBlocksCount: insertedCycleIds.size,
      delayInfo: this.getDelaySummary(normalized)
    };
  }

  /**
   * Ghi nhận trạng thái chậm tiến độ (thiếu BTVN xếp chồng / nghỉ học) hoặc đã bù kịp.
   * Quy tắc 3 nấc:
   * - Strike 1: Cảnh báo nhẹ (chưa cộng ngày vào lộ trình, hạn bù trong 2 buổi tới).
   * - Strike 2: Cảnh báo mạnh lần 2 (nhắc phụ huynh khối lượng tồn đọng).
   * - Strike 3: Chưa khắc phục được -> Chính thức cộng dồn số ngày chậm vào lộ trình + tạo tin nhắn báo cáo PH.
   */
  static recordDelayOrRecovery(rawRoadmap, payload = {}, studentEmail = 'guest', actorInfo = {}) {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap, studentEmail);
    const dt = normalized.delay_tracker;
    const nowIso = new Date().toISOString();
    const dateKey = this.getTodayDateKey();
    const type = payload.type || 'incomplete_hw'; // 'incomplete_hw' | 'absent' | 'recovered'
    const sessionTitle = String(payload.sessionTitle || this.getLatestLiveCycle(normalized)?.sessionTitle || 'Buổi gần nhất').trim();
    const studentName = String(payload.studentName || normalized.studentName || studentEmail).trim();
    const reason = String(payload.reason || '').trim();
    const daysDelayed = Math.max(1, Number(payload.daysDelayed || this.getLatestLiveCycle(normalized)?.overrideSpanDays || 2));

    let entry = null;

    if (type === 'recovered') {
      dt.consecutiveStrikes = 0;
      dt.pendingDelayDays = 0;
      const notice = `✅ [CẬP NHẬT TIẾN ĐỘ - ${studentName}] Em đã hoàn tất bù phần bài tập tồn đọng tại ${sessionTitle}. Tiến độ lộ trình đã trở lại bình thường (0 cảnh báo chậm).`;
      entry = {
        id: `DLY_${Date.now()}`,
        dateKey,
        cycleId: payload.cycleId || '',
        sessionTitle,
        type: 'recovered',
        strikeLevel: 0,
        daysDelayed: 0,
        committedToRoadmap: false,
        reason: reason || 'Học viên đã hoàn thành bù bài kịp thời',
        parentNoticeText: notice,
        createdAt: nowIso
      };
    } else {
      const nextStrike = Math.min(3, Number(dt.consecutiveStrikes || 0) + 1);
      dt.consecutiveStrikes = nextStrike;
      const causeLabel = type === 'absent' ? 'nghỉ học' : 'chưa hoàn thành đủ bài tập về nhà (kiến thức xếp chồng)';
      let committed = false;
      let addedNow = 0;
      let notice = '';

      if (nextStrike === 1) {
        dt.pendingDelayDays = Number(dt.pendingDelayDays || 0) + daysDelayed;
        notice = `⚠️ [CẢNH BÁO TIẾN ĐỘ LẦN 1/3 - ${studentName}]\nTại ${sessionTitle}, em ${causeLabel}${reason ? ` (${reason})` : ''}.\nDo bài học có tính xếp chồng, em cần hoàn tất bù khối lượng ${daysDelayed} ngày bài này trong 2 buổi học tới. Lộ trình cam kết hiện CHƯA bị kéo dài nếu em bù kịp.`;
      } else if (nextStrike === 2) {
        dt.pendingDelayDays = Number(dt.pendingDelayDays || 0) + daysDelayed;
        notice = `🟠 [CẢNH BÁO TIẾN ĐỘ LẦN 2/3 - ${studentName}]\nĐã 2 buổi liên tiếp em chưa kịp bù phần bài tồn đọng (${causeLabel}${reason ? ` — ${reason}` : ''}). Khối lượng chậm hiện tích tụ ~${dt.pendingDelayDays} ngày.\nNếu buổi tới vẫn chưa hoàn tất bù bài, hệ thống sẽ tự động cộng dồn số ngày chậm này vào tổng thời gian dự kiến của lộ trình. Mong phụ huynh phối hợp nhắc nhở em hoàn thành sớm.`;
      } else {
        committed = true;
        addedNow = Math.max(daysDelayed, Number(dt.pendingDelayDays || 0) + daysDelayed);
        dt.totalDelayDaysAdded = Number(dt.totalDelayDaysAdded || 0) + addedNow;
        dt.pendingDelayDays = 0;
        notice = `🔴 [THÔNG BÁO ĐIỀU CHỈNH TIẾN ĐỘ LẦN 3/3 - ${studentName}]\nSau 3 buổi liên tiếp chưa khắc phục được phần bài tồn đọng (${causeLabel}${reason ? ` — ${reason}` : ''}), lộ trình học chính thức bị chậm thêm +${addedNow} ngày (tổng cộng dồn đã kéo dài: +${dt.totalDelayDaysAdded} ngày so với dự kiến ban đầu).\nMong phụ huynh đồng hành sát hơn để em hoàn tất phần bài nền, tránh tiếp tục kéo dài thời gian đạt mục tiêu IELTS.`;
      }

      entry = {
        id: `DLY_${Date.now()}`,
        dateKey,
        cycleId: payload.cycleId || '',
        sessionTitle,
        type,
        strikeLevel: nextStrike,
        daysDelayed: committed ? addedNow : daysDelayed,
        committedToRoadmap: committed,
        reason,
        parentNoticeText: notice,
        createdAt: nowIso
      };
    }

    dt.history.unshift(entry);
    if (dt.history.length > 50) dt.history = dt.history.slice(0, 50);

    this.appendAuditLog(normalized, {
      action: type === 'recovered' ? 'DELAY_RECOVERED' : `DELAY_STRIKE_${entry.strikeLevel}`,
      actorEmail: actorInfo.actorEmail || studentEmail,
      isAdmin: !!actorInfo.isAdmin,
      summary: type === 'recovered'
        ? `Đã bù bài kịp — reset cảnh báo chậm về 0`
        : `Ghi nhận chậm tiến độ Lần ${entry.strikeLevel}/3 (${entry.committedToRoadmap ? `cộng +${entry.daysDelayed} ngày vào lộ trình` : `tạm tích lũy ${dt.pendingDelayDays} ngày`})`
    });

    return { updated: true, roadmap: normalized, entry, delaySummary: this.getDelaySummary(normalized) };
  }

  static getDelaySummary(rawRoadmap) {
    const dt = rawRoadmap?.delay_tracker || {};
    const consecutiveStrikes = Number(dt.consecutiveStrikes || 0);
    const totalDelayDaysAdded = Number(dt.totalDelayDaysAdded || 0);
    const pendingDelayDays = Number(dt.pendingDelayDays || 0);
    const history = Array.isArray(dt.history) ? dt.history : [];
    const latestEntry = history[0] || null;

    let statusLevel = 'ok';
    if (consecutiveStrikes >= 3) statusLevel = 'delayed';
    else if (consecutiveStrikes === 2) statusLevel = 'warn2';
    else if (consecutiveStrikes === 1) statusLevel = 'warn1';

    return {
      consecutiveStrikes,
      totalDelayDaysAdded,
      pendingDelayDays,
      statusLevel,
      latestEntry,
      latestParentNotice: latestEntry?.parentNoticeText || '',
      history
    };
  }

  /**
   * Ghi nhận 1 đợt đóng học phí mới vào Sổ Cái Cộng Dồn (Tuition Ledger)
   */
  static recordTuitionPayment(rawRoadmap, payload = {}, studentEmail = 'guest', actorInfo = {}) {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap, studentEmail);
    const ledger = normalized.tuition_ledger;
    const price = Number(payload.pricePerSession || ledger.pricePerSession || 300000);
    if (payload.pricePerSession) ledger.pricePerSession = price;

    const amountVND = Math.max(0, Number(payload.amountVND || 0));
    const sessionsAdded = payload.sessionsAdded !== undefined && payload.sessionsAdded !== null
      ? Math.max(0, Number(payload.sessionsAdded))
      : (price > 0 ? Math.round(amountVND / price) : 0);

    const expectedVND = sessionsAdded * price;
    const autoDeferredVND = expectedVND > amountVND ? (expectedVND - amountVND) : 0;
    const autoDeferredSessions = autoDeferredVND > 0 && price > 0 ? Math.round((autoDeferredVND / price) * 10) / 10 : 0;

    const payment = {
      id: `PAY_${Date.now()}`,
      dateKey: String(payload.dateKey || this.getTodayDateKey()).trim(),
      amountVND,
      sessionsAdded,
      pricePerSessionAtPayment: price,
      deferredVNDAdded: autoDeferredVND,
      deferredSessionsAdded: autoDeferredSessions,
      txCode: String(payload.txCode || '').trim(),
      note: String(payload.note || '').trim(),
      source: payload.source || 'manual',
      createdAt: new Date().toISOString()
    };

    ledger.payments.unshift(payment);
    ledger.totalPaidSessions = Number(ledger.totalPaidSessions || 0) + sessionsAdded;
    ledger.totalPaidVND = Number(ledger.totalPaidVND || 0) + amountVND;
    if (autoDeferredVND > 0) {
      ledger.deferredBalanceVND = Number(ledger.deferredBalanceVND || 0) + autoDeferredVND;
      ledger.deferredSessions = Number(ledger.deferredSessions || 0) + autoDeferredSessions;
      if (payment.note) ledger.deferredNote = payment.note;
    }

    this.appendAuditLog(normalized, {
      action: 'TUITION_PAYMENT_RECORDED',
      actorEmail: actorInfo.actorEmail || studentEmail,
      isAdmin: true,
      summary: `Ghi nhận đóng học phí +${sessionsAdded} buổi (${amountVND.toLocaleString('vi-VN')}đ${payment.txCode ? ` • MGD: ${payment.txCode}` : ''}) — Tổng đã đóng: ${ledger.totalPaidSessions} buổi`
    });

    return { updated: true, roadmap: normalized, payment, ledger };
  }
}
