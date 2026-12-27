/**
 * curriculum-system/ui-modules/ui-live-class-hub.js
 * MODULE CỔNG BUỔI HỌC TRỰC TIẾP:
 * - Lịch học cố định do học sinh tự điền & chỉnh sửa thoải mái + Link Google Meet cố định (Admin cài)
 * - Nút Bắt đầu / Kết thúc buổi học (Start/End) theo thời gian thực
 * - Song song 2 lớp: Tự động gom bài làm trên web (Auto-Capture) + HS tự ghi kiến thức & bài ngoài web
 * - Form Chốt BTVN theo đầu mục chuẩn (8 kỹ năng) với 1 hạn cuối chung = Buổi học kế tiếp
 * - Phiếu Tóm Tắt Buổi Học 1-click Tải ảnh PNG (Canvas HD) & Copy text gửi Zalo
 */

import { LiveSessionStore } from '../engine-core/live-session-store.js';
import { SkillTrackEngine } from '../engine-core/skill-track-engine.js';
import { showToast } from '../../js/shared/ui-toast.js';

export const HOMEWORK_FORM_CATEGORIES = [
  { key: 'vocab', icon: '📘', label: 'Từ vựng (Vocab)', pickerSkill: 'vocab', pickerPack: 'vocab_300', placeholder: 'VD: Học thuộc 30 từ Unit 5 + đặt câu...' },
  { key: 'reading', icon: '📖', label: 'Reading', pickerSkill: 'reading', pickerPack: 'reading_cam', placeholder: 'VD: Cam 21 Test 1 Passage 1, gạch chân keyword...' },
  { key: 'listening', icon: '🎧', label: 'Listening', pickerSkill: 'listening', pickerPack: 'listening_all', placeholder: 'VD: Cam 20 Test 2 Part 1-2, nghe chép chính tả...' },
  { key: 'grammar', icon: '📐', label: 'Ngữ pháp (Grammar)', pickerSkill: 'grammar', pickerPack: 'grammar_all', placeholder: 'VD: Ôn thì Hiện tại hoàn thành + làm bài tập...' },
  { key: 'theory', icon: '🎧', label: 'Nghe giảng', pickerSkill: 'theory', pickerPack: 'theory_videos', placeholder: 'VD: Nghe giảng chiến thuật T/F/NG và ghi chú...' },
  { key: 'writing', icon: '✍️', label: 'Writing', pickerSkill: 'writing_t2', pickerPack: 'writing_t2', placeholder: 'VD: Viết dàn ý + Body 1 đề Task 2...' },
  { key: 'speaking', icon: '🗣️', label: 'Speaking', pickerSkill: 'speaking', pickerPack: 'speaking_all', placeholder: 'VD: Quay video trả lời 4 câu Part 1...' },
  { key: 'other', icon: '📦', label: 'Bài ngoài web / Khác', pickerSkill: 'pre_ielts', pickerPack: 'pre_ielts', placeholder: 'VD: Bài thử nghiệm PDF thầy gửi, video YouTube dài...' }
];

const DAY_OPTIONS = [
  { val: 1, label: 'Thứ Hai' },
  { val: 2, label: 'Thứ Ba' },
  { val: 3, label: 'Thứ Tư' },
  { val: 4, label: 'Thứ Năm' },
  { val: 5, label: 'Thứ Sáu' },
  { val: 6, label: 'Thứ Bảy' },
  { val: 0, label: 'Chủ Nhật' }
];

export class UILiveClassHub {
  constructor(contextUI) {
    this.context = contextUI;
    this.scheduleEditorOpen = false;
    this.mapExpanded = true;
    this.draftSlots = [];
    this.draftEffectiveFrom = LiveSessionStore.getTodayDateKey();
    this.latestReceiptCycle = null;
    this._monitorTimer = null;
    this._remindedEventIds = new Set();
    this._lastReminderTickMinute = -1;
    this.startBackgroundMonitor();
  }

  startBackgroundMonitor() {
    if (typeof window === 'undefined' || this._monitorTimer) return;
    this._monitorTimer = setInterval(() => {
      try {
        const email = this.context?.getActiveWorkingEmail?.();
        if (!email || email === 'guest') return;

        // 1. Backup tự động kết thúc sau 4 tiếng nếu học sinh quên bấm Kết thúc
        const autoEnded = this.context?.runAutoEndBackupCheck?.(email);
        if (autoEnded) {
          showToast('⏱️ Buổi học đã tự động kết thúc sau 4 giờ (backup) và cộng +1 buổi học phí!');
          this.context.render();
          return;
        }

        // 2. Cập nhật đồng hồ đang học + kiểm tra nhắc nhở trước 1 giờ mỗi phút
        const nowMin = Math.floor(Date.now() / 60000);
        if (nowMin !== this._lastReminderTickMinute) {
          this._lastReminderTickMinute = nowMin;
          const roadmap = this.context.getSavedRoadmap(email);
          if (!roadmap) return;

          if (roadmap.active_session) {
            const elapsedEl = document.getElementById('liveSessionElapsedBadge');
            if (elapsedEl) {
              elapsedEl.textContent = this.formatActiveElapsedText(roadmap.active_session.startedAtEpoch);
            }
          } else {
            const rem = LiveSessionStore.getUpcomingReminderInfo(roadmap, new Date());
            if (rem.shouldRemind && rem.event?.id) {
              const key = `${rem.event.id}_${rem.event.date}_${rem.event.startTime}`;
              if (!this._remindedEventIds.has(key)) {
                this._remindedEventIds.add(key);
                const msg = rem.isLate
                  ? `⏰ Đã đến giờ học (${rem.event.startTime})! Em nhớ bấm "Bắt đầu buổi học" nhé!`
                  : `⏰ Còn ${rem.minutesUntilStart} phút nữa đến giờ học (${rem.event.startTime})! Chuẩn bị bấm "Bắt đầu buổi học" nhé!`;
                showToast(msg);
                this.tryBrowserNotification('Nhắc lịch học Trạm IELTS', msg);
                // Re-render nhẹ nếu đang không mở editor để hiện banner nhắc nhở
                if (!this.scheduleEditorOpen) {
                  this.context.render();
                }
              }
            }
          }
        }
      } catch (e) {}
    }, 15000);
  }

  tryBrowserNotification(title, body) {
    try {
      if (typeof Notification === 'undefined') return;
      if (Notification.permission === 'granted') {
        new Notification(title, { body });
      }
    } catch (e) {}
  }

  formatActiveElapsedText(startedAtEpoch) {
    if (!startedAtEpoch) return 'Đang học';
    const elapsedMins = Math.max(0, Math.floor((Date.now() - Number(startedAtEpoch)) / 60000));
    const h = Math.floor(elapsedMins / 60);
    const m = elapsedMins % 60;
    const remainMins = Math.max(0, 240 - elapsedMins);
    const rh = Math.floor(remainMins / 60);
    const rm = remainMins % 60;
    return `Đã học ${h > 0 ? `${h}g ` : ''}${m}p • Tự kết thúc backup sau ${rh}g ${rm}p`;
  }

  escapeHtml(str = '') {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // =========================================================================
  // 1. CHỈNH SỬA LỊCH HỌC CỐ ĐỊNH (HỌC SINH TỰ ĐIỀN & ĐỔI LỊCH TỪ NGÀY...)
  // =========================================================================
  toggleScheduleEditor(email, forceOpen = null) {
    const roadmap = this.context.getSavedRoadmap(email);
    const normalized = LiveSessionStore.normalizeStudentRoadmap(roadmap, email);
    this.scheduleEditorOpen = forceOpen !== null ? !!forceOpen : !this.scheduleEditorOpen;
    if (this.scheduleEditorOpen) {
      const existing = normalized.student_schedule?.weeklySlots || [];
      this.draftSlots = existing.length > 0
        ? existing.map(s => ({ ...s }))
        : [{ id: `SLOT_${Date.now()}_0`, dayOfWeek: 1, time: '19:30', durationMins: 90 }];
      this.draftEffectiveFrom = LiveSessionStore.getTodayDateKey();
    }
    this.context.render();
  }

  updateDraftEffectiveFrom(val) {
    if (val && /^\d{4}-\d{2}-\d{2}$/.test(val)) {
      this.draftEffectiveFrom = val;
    }
  }

  addDraftSlot() {
    this.draftSlots.push({
      id: `SLOT_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      dayOfWeek: 4,
      time: '19:30',
      durationMins: 90
    });
    this.context.render();
  }

  removeDraftSlot(idx) {
    this.draftSlots.splice(idx, 1);
    this.context.render();
  }

  updateDraftSlotField(idx, field, value) {
    if (!this.draftSlots[idx]) return;
    this.draftSlots[idx][field] = field === 'dayOfWeek' || field === 'durationMins' ? Number(value) : value;
  }

  saveScheduleEditor(email) {
    const cleanSlots = (this.draftSlots || []).filter(s => s && s.time);
    const effectiveFrom = this.draftEffectiveFrom || LiveSessionStore.getTodayDateKey();
    this.context.updateStudentSchedule(email, {
      weeklySlots: cleanSlots,
      effectiveFrom
    });
    this.scheduleEditorOpen = false;
    showToast(`✅ Đã lưu lịch (${cleanSlots.length} buổi/tuần, từ ${effectiveFrom}) và hiển thị ngay lên Lịch của em!`);
    this.context.render();
  }

  promptAdminSetMeetLink(email) {
    const roadmap = this.context.getSavedRoadmap(email);
    const normalized = LiveSessionStore.normalizeStudentRoadmap(roadmap, email);
    const current = normalized.student_schedule?.meetLink || '';
    const next = prompt('🔗 Nhập link Google Meet cố định cho học sinh/lớp này (để trống để xóa):', current);
    if (next === null) return;
    this.context.updateStudentSchedule(email, { meetLink: next.trim() });
    showToast(next.trim() ? '✅ Đã lưu link Google Meet cố định!' : '🗑️ Đã xóa link Google Meet.');
    this.context.render();
  }

  // =========================================================================
  // 2. BẮT ĐẦU / CẬP NHẬT / HỦY / KẾT THÚC BUỔI HỌC
  // =========================================================================
  handleStartSession(email) {
    this.context.startActiveLiveSession(email);
    showToast('🟢 Đã bắt đầu buổi học! Hệ thống đang ghi nhận bài làm trong buổi.');
    this.context.render();
  }

  handleCancelSession(email) {
    if (!confirm('Hủy buổi học đang mở? Ghi chú tạm của buổi này sẽ bị hủy và được ghi vào nhật ký kiểm soát.')) return;
    this.context.cancelActiveLiveSession(email);
    showToast('Đã hủy buổi học đang mở.');
    this.context.render();
  }

  saveActiveNotesField(email, field, value) {
    this.context.updateActiveLiveSessionDraft(email, { [field]: value });
  }

  saveActiveDeadline(email, deadlineLocal) {
    const roadmap = this.context.getSavedRoadmap(email);
    const active = roadmap?.active_session;
    if (!active) return;
    this.context.updateActiveLiveSessionDraft(email, {
      hwDraft: { ...(active.hwDraft || {}), deadlineLocal }
    });
    const previewEl = document.getElementById('liveHwDeadlineReadable');
    if (previewEl && deadlineLocal) {
      previewEl.innerText = LiveSessionStore.formatDateTimeVN(new Date(deadlineLocal));
    }
  }

  toggleNoHomework(email, checked) {
    const roadmap = this.context.getSavedRoadmap(email);
    const active = roadmap?.active_session;
    if (!active) return;
    this.context.updateActiveLiveSessionDraft(email, {
      hwDraft: { ...(active.hwDraft || {}), noHomework: !!checked }
    });
    this.context.render();
  }

  openWebPickerForCategory(email, categoryKey) {
    const cat = HOMEWORK_FORM_CATEGORIES.find(c => c.key === categoryKey) || HOMEWORK_FORM_CATEGORIES[0];
    this.context.smartPicker.openModalWithCallback(
      cat.pickerSkill,
      cat.pickerPack,
      `Chọn 1 hoặc nhiều bài cho mục ${cat.icon} ${cat.label} (hỗ trợ Chọn cả Full Đề)`,
      (pickedInput) => {
        const pickedList = Array.isArray(pickedInput) ? pickedInput : (pickedInput ? [pickedInput] : []);
        if (pickedList.length === 0) return;
        const roadmap = this.context.getSavedRoadmap(email);
        const active = roadmap?.active_session;
        if (!active) return;
        const items = Array.isArray(active.hwDraft?.items) ? [...active.hwDraft.items] : [];
        const existingIds = new Set(items.map(it => it.nodeId).filter(Boolean));
        let addedCount = 0;
        pickedList.forEach((pickedNode) => {
          if (pickedNode.id && existingIds.has(pickedNode.id)) return;
          existingIds.add(pickedNode.id);
          items.push({
            id: `HWI_${Date.now()}_${Math.random().toString(36).slice(2, 5)}_${addedCount}`,
            category: categoryKey,
            mode: 'web',
            nodeId: pickedNode.id || '',
            title: pickedNode.title || pickedNode.id || 'Bài tập trên web',
            url: pickedNode.url || '',
            detail: '',
            routeType: 'forward',
            routeReason: ''
          });
          addedCount++;
        });
        this.context.updateActiveLiveSessionDraft(email, {
          hwDraft: { ...(active.hwDraft || {}), noHomework: false, items }
        });
        showToast(addedCount > 1
          ? `✅ Đã thêm ${addedCount} bài vào mục ${cat.label}!`
          : `✅ Đã thêm "${pickedList[0].title}" vào mục ${cat.label}`);
        this.context.render();
      },
      true,
      true
    );
  }

  addManualHomeworkItem(email, categoryKey) {
    const roadmap = this.context.getSavedRoadmap(email);
    const active = roadmap?.active_session;
    if (!active) return;
    const items = Array.isArray(active.hwDraft?.items) ? [...active.hwDraft.items] : [];
    items.push({
      id: `HWI_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      category: categoryKey,
      mode: 'manual',
      nodeId: '',
      title: '',
      url: '',
      detail: '',
      routeType: 'forward',
      routeReason: ''
    });
    this.context.updateActiveLiveSessionDraft(email, {
      hwDraft: { ...(active.hwDraft || {}), noHomework: false, items }
    });
    this.context.render();
  }

  updateHomeworkItemField(email, itemId, field, value) {
    const roadmap = this.context.getSavedRoadmap(email);
    const active = roadmap?.active_session;
    if (!active) return;
    const items = (active.hwDraft?.items || []).map(it =>
      it.id === itemId ? { ...it, [field]: value } : it
    );
    this.context.updateActiveLiveSessionDraft(email, {
      hwDraft: { ...(active.hwDraft || {}), items }
    });
    if (field === 'routeType') {
      this.context.render();
    }
  }

  removeHomeworkItem(email, itemId) {
    const roadmap = this.context.getSavedRoadmap(email);
    const active = roadmap?.active_session;
    if (!active) return;
    const items = (active.hwDraft?.items || []).filter(it => it.id !== itemId);
    this.context.updateActiveLiveSessionDraft(email, {
      hwDraft: { ...(active.hwDraft || {}), items }
    });
    this.context.render();
  }

  getAutoCapturedInClassAttempts(email, startedAtEpoch) {
    if (!startedAtEpoch) return [];
    const attempts = this.context.smartPicker?.getStudentAttemptsList?.(email) || [];
    return attempts.filter(att => {
      const ep = LiveSessionStore.resolveAttemptEpoch(att);
      return ep >= startedAtEpoch;
    });
  }

  handleFinishSession(email) {
    const roadmap = this.context.getSavedRoadmap(email);
    const normalized = LiveSessionStore.normalizeStudentRoadmap(roadmap, email);
    const active = normalized.active_session;
    if (!active) return;

    const hwDraft = active.hwDraft || {};
    const validItems = (hwDraft.items || []).filter(it =>
      it.mode === 'web' ? !!(it.nodeId || it.url || it.title) : !!String(it.title || '').trim()
    );

    if (!hwDraft.noHomework && validItems.length === 0) {
      showToast('⚠️ Em hãy điền ít nhất 1 mục BTVN (hoặc tick "Buổi này không có BTVN") trước khi kết thúc nhé!');
      return;
    }

    const now = new Date();
    const deadlineDate = hwDraft.deadlineLocal ? new Date(hwDraft.deadlineLocal) : null;
    if (!hwDraft.noHomework && (!deadlineDate || Number.isNaN(deadlineDate.getTime()))) {
      showToast('⚠️ Em vui lòng chọn ngày giờ Hạn cuối (buổi học kế tiếp)!');
      return;
    }

    const deadlineLabel = deadlineDate && !Number.isNaN(deadlineDate.getTime())
      ? LiveSessionStore.formatDateTimeVN(deadlineDate)
      : 'Buổi học kế tiếp';
    const deadlineDateKey = deadlineDate && !Number.isNaN(deadlineDate.getTime())
      ? `${deadlineDate.getFullYear()}-${String(deadlineDate.getMonth() + 1).padStart(2, '0')}-${String(deadlineDate.getDate()).padStart(2, '0')}`
      : LiveSessionStore.getTodayDateKey();

    // Thu thập bài làm tự động trong khung giờ buổi học
    const autoCaptured = this.getAutoCapturedInClassAttempts(email, active.startedAtEpoch).map(a => ({
      id: a.id || '',
      title: a.testTitle || a.nodeId || 'Bài làm trên web',
      score: a.score || 'Hoàn thành',
      timestamp: a.timestamp || '',
      pageUrl: a.pageUrl || ''
    }));

    const inClassSummary = [];
    if (String(active.inClassLearnedNotes || '').trim()) {
      inClassSummary.push(`📝 Kiến thức: ${String(active.inClassLearnedNotes).trim()}`);
    }
    autoCaptured.forEach(a => {
      inClassSummary.push(`✅ [Web] ${a.title} (${a.score})`);
    });
    if (String(active.inClassManualWork || '').trim()) {
      inClassSummary.push(`📂 [Ngoài web] ${String(active.inClassManualWork).trim()}`);
    }

    // Chuyển toàn bộ BTVN vào 1 nhóm chung duy nhất có chung hạn cuối = Buổi học kế tiếp
    const tasks = validItems.map((it, idx) => {
      const cat = HOMEWORK_FORM_CATEGORIES.find(c => c.key === it.category);
      const skill = it.category === 'other' ? 'other' : (cat?.key || 'vocab');
      const routeType = ['forward', 'boost', 'loop'].includes(it.routeType) ? it.routeType : 'forward';
      const routeReason = String(it.routeReason || '').trim();
      if (it.mode === 'web') {
        return {
          taskId: `T_LIVE_${Date.now()}_${idx}`,
          taskType: 'assigned',
          skill,
          label: it.detail ? `${it.title} — ${it.detail}` : it.title,
          nodeId: it.nodeId || '',
          url: it.url || '',
          routeType,
          routeReason
        };
      }
      return {
        taskId: `T_LIVE_${Date.now()}_${idx}`,
        taskType: 'custom_task',
        skill,
        label: `${cat ? `[${cat.label}] ` : ''}${String(it.title || '').trim()}${it.detail ? ` — ${String(it.detail).trim()}` : ''}`,
        url: String(it.url || '').trim(),
        completed: false,
        routeType,
        routeReason
      };
    });

    const sessionNumber = active.sessionNumber || (normalized.live_session_log.length + 1);
    const pad = (n) => String(n).padStart(2, '0');
    const sessionTitle = `Buổi #${sessionNumber} • ${LiveSessionStore.getVietnameseDayName(now.getDay())}, ${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`;

    const homeworkSchedule = tasks.length > 0 ? [{
      dayLabel: `Hạn nộp chung: ${deadlineLabel}`,
      dueDate: deadlineDateKey,
      dayDateKey: deadlineDateKey,
      isHidden: false,
      tasks
    }] : [];

    // Lưu chu kỳ mới + tắt active_session + ghi Audit Log (tự động tính +1 buổi học phí)
    const { roadmap: updatedRoadmap, cycle } = LiveSessionStore.appendLiveCycle(normalized, {
      source: 'live_class',
      countsForTuition: true,
      startedAt: active.startedAt,
      endedAt: now.toISOString(),
      assignedAt: now.toISOString(),
      assignedAtEpoch: now.getTime(),
      deadlineAt: deadlineDate ? deadlineDate.toISOString() : null,
      sessionTitle,
      nextSessionLabel: deadlineLabel,
      inClassLearnedNotes: active.inClassLearnedNotes || '',
      inClassManualWork: active.inClassManualWork || '',
      inClassAutoCaptured: autoCaptured,
      in_class_completed: inClassSummary,
      homework_schedule: homeworkSchedule
    }, email);

    updatedRoadmap.active_session = null;
    LiveSessionStore.syncCalendarEventWithSessionLifecycle(updatedRoadmap, 'end', {
      sessionId: active.sessionId,
      startedAt: active.startedAt,
      endedAt: now.toISOString(),
      cycleId: cycle.cycleId,
      sessionTitle,
      autoEnded: false,
      studentName: this.context.getStudentDisplayName?.(email) || ''
    });

    const actorEmail = (localStorage.getItem('ielts_student_email') || email).toLowerCase().trim();
    const isAdmin = !!(this.context.isRealAdmin?.() || this.context.checkIsAdmin?.());
    LiveSessionStore.appendAuditLog(updatedRoadmap, {
      action: 'SESSION_COMPLETED',
      actorEmail,
      isAdmin,
      summary: `Kết thúc ${sessionTitle} (${cycle.dayRangeLabel || ''}, ${cycle.dateRangeLabel || ''}) (+1 buổi học phí, ${tasks.length} mục BTVN, hạn: ${deadlineLabel})`,
      meta: { cycleId: cycle.cycleId, taskCount: tasks.length, overrideStartDay: cycle.overrideStartDay, overrideEndDay: cycle.overrideEndDay }
    });

    this.context.saveRoadmap(email, updatedRoadmap);
    this.context.syncStudentEventsToCloud?.(email, updatedRoadmap.student_schedule?.generatedEvents || []);
    showToast(`🏁 Đã chốt buổi học & rút lõi ${cycle.dayRangeLabel || 'khung BTVN'} thay bằng bài vừa giao (+1 buổi học phí)!`);
    this.context.render();
    this.openSessionReceiptModal(email, cycle.cycleId);
  }

  // =========================================================================
  // 2B. THEO DÕI CHẬM TIẾN ĐỘ 3 NẤC (STRIKE 1-2-3) & BÁO CÁO PHỤ HUYNH
  // =========================================================================
  promptAdminRecordDelay(email, type = 'incomplete_hw') {
    const roadmap = this.context.getSavedRoadmap(email);
    const normalized = LiveSessionStore.normalizeStudentRoadmap(roadmap, email);
    const curStrikes = Number(normalized.delay_tracker?.consecutiveStrikes || 0);
    const nextLevel = Math.min(3, curStrikes + 1);
    const defaultDays = LiveSessionStore.getLatestLiveCycle(normalized)?.overrideSpanDays || 2;

    const reason = prompt(
      `Ghi nhận chậm tiến độ LẦN ${nextLevel}/3 cho [${email}] (${type === 'absent' ? 'Nghỉ học' : 'Thiếu BTVN xếp chồng'}).\n` +
      (nextLevel === 3
        ? `⚠️ Lần 3 sẽ CHÍNH THỨC CỘNG DỒN số ngày chậm vào tổng thời gian lộ trình!\nNhập lý do ghi chú (có thể để trống):`
        : `Nhập lý do / phần bài tồn đọng (có thể để trống):`),
      ''
    );
    if (reason === null) return;

    const daysRaw = prompt(`Số ngày bài tập bị chậm/xếp chồng của buổi này:`, String(defaultDays));
    if (daysRaw === null) return;
    const daysDelayed = Math.max(1, parseInt(daysRaw, 10) || defaultDays);

    const actorEmail = (localStorage.getItem('ielts_student_email') || email).toLowerCase().trim();
    const { roadmap: updated, entry } = LiveSessionStore.recordDelayOrRecovery(normalized, {
      type,
      daysDelayed,
      reason,
      studentName: this.context.getStudentDisplayName?.(email) || email
    }, email, { actorEmail, isAdmin: true });

    this.context.saveRoadmap(email, updated);
    this.context.render();

    if (entry?.parentNoticeText) {
      navigator.clipboard?.writeText(entry.parentNoticeText).then(() => {
        showToast(`✅ Đã ghi nhận Lần ${entry.strikeLevel}/3 & tự động copy tin nhắn gửi Phụ huynh!`);
      }).catch(() => {
        showToast(`✅ Đã ghi nhận chậm tiến độ Lần ${entry.strikeLevel}/3!`);
      });
    }
  }

  handleAdminResetDelay(email) {
    const roadmap = this.context.getSavedRoadmap(email);
    const normalized = LiveSessionStore.normalizeStudentRoadmap(roadmap, email);
    if (!confirm(`Xác nhận học viên [${email}] đã làm bù kịp và reset cảnh báo chậm về 0/3?`)) return;
    const actorEmail = (localStorage.getItem('ielts_student_email') || email).toLowerCase().trim();
    const { roadmap: updated } = LiveSessionStore.recordDelayOrRecovery(normalized, {
      type: 'recovered',
      studentName: this.context.getStudentDisplayName?.(email) || email
    }, email, { actorEmail, isAdmin: true });
    this.context.saveRoadmap(email, updated);
    showToast('✅ Đã reset cảnh báo chậm tiến độ về 0/3!');
    this.context.render();
  }

  copyLatestDelayNotice(email) {
    const roadmap = this.context.getSavedRoadmap(email);
    const delayInfo = LiveSessionStore.getDelaySummary(roadmap);
    if (!delayInfo.latestParentNotice) {
      showToast('Chưa có tin nhắn cảnh báo tiến độ nào.');
      return;
    }
    navigator.clipboard?.writeText(delayInfo.latestParentNotice).then(() => {
      showToast('📋 Đã copy tin nhắn báo tiến độ gửi Phụ huynh!');
    }).catch(() => {
      prompt('Copy nội dung gửi Phụ huynh:', delayInfo.latestParentNotice);
    });
  }

  // =========================================================================
  // 3. PHIẾU TÓM TẮT BUỔI HỌC (1-CLICK TẢI ẢNH PNG & COPY TEXT GỬI ZALO)
  // =========================================================================
  buildParentReportUrl(email, cycleId = '') {
    try {
      const url = new URL('parent-report.html', window.location.href);
      // Nếu đang ở trong thư mục con (vd /curriculum-system/), lùi ra gốc
      if (url.pathname.includes('/curriculum-system/')) {
        url.pathname = url.pathname.replace('/curriculum-system/', '/');
      }
      url.searchParams.set('email', email);
      if (cycleId) url.searchParams.set('cycle', cycleId);
      return url.toString();
    } catch (e) {
      return `parent-report.html?email=${encodeURIComponent(email)}${cycleId ? `&cycle=${encodeURIComponent(cycleId)}` : ''}`;
    }
  }

  openLatestCycleReceipt(email, cycleId = '') {
    const roadmap = this.context.getSavedRoadmap(email);
    const normalized = LiveSessionStore.normalizeStudentRoadmap(roadmap, email);
    const cycles = Array.isArray(normalized?.live_cycles) ? normalized.live_cycles : [];
    const targetCycle = cycleId ? cycles.find(c => c.cycleId === cycleId) : cycles[0];
    if (!targetCycle) {
      showToast('⚠️ Chưa có buổi học nào được chốt để xuất phiếu ảnh.');
      return;
    }
    this.showSessionReceiptModal(email, targetCycle);
  }

  getReceiptSnapshot(email, cycle) {
    const roadmap = this.context.getSavedRoadmap(email);
    const attempts = this.context.smartPicker?.getStudentAttemptsList?.(email) || [];
    const cloudTuition = this.context?.scheduleTuitionMgr?.cachedTuition || null;
    return SkillTrackEngine.computeSnapshot(roadmap || {}, attempts, {
      email,
      cycleId: cycle?.cycleId,
      cloudTuition
    });
  }

  buildReceiptPlainText(email, cycle) {
    const startStr = cycle.startedAt ? LiveSessionStore.formatDateTimeVN(cycle.startedAt) : LiveSessionStore.formatDateTimeVN(cycle.createdAt);
    const endStr = cycle.endedAt ? LiveSessionStore.formatDateTimeVN(cycle.endedAt) : '';
    const snap = this.getReceiptSnapshot(email, cycle);
    const studentName = this.context.getStudentDisplayName?.(email) || email;
    const reportUrl = this.buildParentReportUrl(email, cycle.cycleId);

    const lines = [
      `📊 BÁO CÁO SAU BUỔI HỌC — TRẠM IELTS`,
      `👤 Học viên: ${studentName}`,
      `📚 ${cycle.sessionTitle}`,
      `🕒 Thời gian: ${startStr}${endStr ? ` ➔ ${endStr}` : ''}`,
      ``
    ];

    // 1. Bản đồ tiến độ kiểu Grab (hệ thống tự khóa số liệu)
    const mapLines = SkillTrackEngine.buildZaloMapSummaryLines(snap);
    if (mapLines.length > 0) {
      lines.push(...mapLines, ``);
    }

    // 2. Kết quả BTVN buổi trước (nếu có)
    if (snap?.prevCycleHomework && snap.prevCycleHomework.totalCount > 0) {
      const prev = snap.prevCycleHomework;
      const accStr = prev.avgAccuracy !== null ? ` • Độ chính xác TB: ${prev.avgAccuracy}%` : '';
      lines.push(`📌 BTVN BUỔI TRƯỚC: Hoàn thành ${prev.doneCount}/${prev.totalCount} bài (${prev.completionPercent}%)${accStr}`);
      if (prev.pendingList.length > 0) {
        lines.push(`   ⏳ Chưa xong: ${prev.pendingList.slice(0, 3).map(x => x.label).join('; ')}`);
      }
      lines.push(``);
    }

    // 3. Nội dung & bài làm trong buổi
    if (cycle.inClassLearnedNotes) {
      lines.push(`📝 ĐÃ HỌC TRONG BUỔI:`);
      lines.push(cycle.inClassLearnedNotes);
      lines.push(``);
    }

    const autoList = cycle.inClassAutoCaptured || [];
    if (autoList.length > 0 || cycle.inClassManualWork) {
      lines.push(`✅ ĐÃ LÀM TRONG BUỔI:`);
      autoList.forEach(a => lines.push(`- [Web] ${a.title} (${a.score})`));
      if (cycle.inClassManualWork) lines.push(`- [Ngoài web] ${cycle.inClassManualWork}`);
      lines.push(``);
    }

    // 4. BTVN giao cho buổi tiếp theo (tách rõ Đi tiếp / Tăng cường / Vòng lại)
    const allTasks = [];
    (cycle.homework_schedule || []).forEach(day => {
      if (!day?.isHidden) (day.tasks || []).forEach(t => allTasks.push(t));
    });

    const forwardTasks = allTasks.filter(t => (t.routeType || 'forward') === 'forward');
    const boostTasks = allTasks.filter(t => t.routeType === 'boost');
    const loopTasks = allTasks.filter(t => t.routeType === 'loop');

    lines.push(`🎯 BÀI TẬP VỀ NHÀ BUỔI TỚI (${allTasks.length} mục):`);
    lines.push(`⏰ Hạn cuối (Buổi học kế tiếp): ${cycle.nextSessionLabel || 'Buổi kế tiếp'}`);
    if (allTasks.length === 0) {
      lines.push(`- Không có BTVN trong buổi này.`);
    } else {
      const renderTaskLine = (t, idx) => {
        const tag = t.taskType === 'custom_task' ? '[Ngoài web]' : `[Web • ${t.nodeId || t.skill}]`;
        const reason = t.routeReason ? ` — Lý do: ${t.routeReason}` : '';
        return `${idx + 1}. ${tag} ${t.pickedTitle || t.label}${reason}`;
      };
      if (forwardTasks.length > 0) {
        if (boostTasks.length > 0 || loopTasks.length > 0) lines.push(`🟢 PHẦN ĐI TIẾP LỘ TRÌNH:`);
        forwardTasks.forEach((t, i) => lines.push(renderTaskLine(t, i)));
      }
      if (boostTasks.length > 0) {
        lines.push(`🟡 PHẦN TĂNG CƯỜNG / HỌC THÊM:`);
        boostTasks.forEach((t, i) => lines.push(renderTaskLine(t, i)));
      }
      if (loopTasks.length > 0) {
        lines.push(`🔄 PHẦN VÒNG LẠI CỦNG CỐ:`);
        loopTasks.forEach((t, i) => lines.push(renderTaskLine(t, i)));
      }
    }

    lines.push(``);
    lines.push(`🔗 Xem Bản đồ lộ trình & chi tiết bài làm: ${reportUrl}`);
    return lines.join('\n');
  }

  openSessionReceiptModal(email, cycleId) {
    const roadmap = this.context.getSavedRoadmap(email);
    const cycle = (roadmap?.live_session_log || []).find(c => c.cycleId === cycleId);
    if (!cycle) return;
    this.latestReceiptCycle = { email, cycle };
    const snap = this.getReceiptSnapshot(email, cycle);
    const reportUrl = this.buildParentReportUrl(email, cycle.cycleId);

    let modal = document.getElementById('liveSessionReceiptModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'liveSessionReceiptModal';
      modal.style.cssText = "display:none; position:fixed; inset:0; z-index:999999; background:rgba(15,23,42,0.78); backdrop-filter:blur(6px); align-items:center; justify-content:center; padding:14px; font-family:'Be Vietnam Pro', system-ui, sans-serif;";
      document.body.appendChild(modal);
    }

    const startStr = cycle.startedAt ? LiveSessionStore.formatDateTimeVN(cycle.startedAt) : LiveSessionStore.formatDateTimeVN(cycle.createdAt);
    const endStr = cycle.endedAt ? LiveSessionStore.formatDateTimeVN(cycle.endedAt) : '';
    const allTasks = [];
    (cycle.homework_schedule || []).forEach(day => {
      if (!day?.isHidden) (day.tasks || []).forEach(t => allTasks.push(t));
    });
    const autoList = cycle.inClassAutoCaptured || [];
    const ov = snap.overall;

    const routeBadge = (rt) => {
      if (rt === 'boost') return '<span style="font-size:10.5px; background:#FFF5D1; color:#9A6700; padding:1px 6px; border-radius:6px; margin-right:4px; font-weight:900;">🟡 Tăng cường</span>';
      if (rt === 'loop') return '<span style="font-size:10.5px; background:#FFDFE0; color:#B91C1C; padding:1px 6px; border-radius:6px; margin-right:4px; font-weight:900;">🔄 Vòng lại</span>';
      return '<span style="font-size:10.5px; background:#D7FFB8; color:#2F6F00; padding:1px 6px; border-radius:6px; margin-right:4px; font-weight:900;">🟢 Đi tiếp</span>';
    };

    modal.innerHTML = `
      <div style="background:#FFFFFF; border:3px solid #E8E2D8; border-radius:24px; width:100%; max-width:650px; max-height:92vh; display:flex; flex-direction:column; overflow:hidden; box-shadow:0 24px 48px rgba(0,0,0,0.35);">
        <div style="padding:14px 18px; background:linear-gradient(135deg, #8B1518 0%, #B91C1C 100%); color:white; display:flex; justify-content:space-between; align-items:center;">
          <div>
            <div style="font-size:11px; font-weight:900; opacity:0.9; letter-spacing:0.6px;">TRẠM IELTS • BÁO CÁO SAU BUỔI HỌC</div>
            <div style="font-size:16px; font-weight:900; margin-top:2px;">${this.escapeHtml(cycle.sessionTitle)}</div>
          </div>
          <button type="button" onclick="document.getElementById('liveSessionReceiptModal').style.display='none'" style="background:rgba(255,255,255,0.2); border:none; color:white; width:34px; height:34px; border-radius:50%; font-weight:900; cursor:pointer;">✕</button>
        </div>

        <div style="padding:16px 18px; overflow-y:auto; display:flex; flex-direction:column; gap:12px;">
          <!-- Dải Bản đồ Grab mini -->
          <div style="background:#F7F7F7; border:2px solid #E5E5E5; border-bottom:4px solid #CECECE; border-radius:16px; padding:12px 14px;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
              <div style="font-size:13px; font-weight:900; color:#2B2B2B;">🗺️ TIẾN ĐỘ TỔNG: <span style="color:#1899D6;">${ov.percent}%</span> ${ov.sessionsTotal > 0 ? `<span style="color:#777;">(${ov.sessionsCompleted}/${ov.sessionsTotal} buổi)</span>` : ''}</div>
              <span style="background:${ov.paceBg}; color:${ov.paceColor}; font-size:11.5px; font-weight:900; padding:3px 10px; border-radius:999px;">${this.escapeHtml(ov.paceBadgeText)}</span>
            </div>
            <div style="height:10px; background:#E5E5E5; border-radius:999px; overflow:hidden; margin-bottom:8px;">
              <div style="height:100%; width:${ov.percent}%; background:linear-gradient(90deg, #58CC02, #1CB0F6); border-radius:999px;"></div>
            </div>
            <div style="display:flex; flex-wrap:wrap; gap:6px;">
              ${snap.tracks.map(tr => `
                <span style="background:#FFFFFF; border:1.5px solid #E5E5E5; border-radius:10px; padding:4px 8px; font-size:11.5px; font-weight:800; color:#2B2B2B;">
                  ${tr.icon} ${tr.label}: <b>${tr.percent}%</b> <span style="color:#777;">(${tr.done}/${tr.total})</span>${tr.deltaUnits > 0 ? ` <b style="color:#46A302;">+${tr.deltaUnits}</b>` : ''}
                </span>
              `).join('')}
            </div>
          </div>

          <div style="background:#FAF7F2; border:1.5px solid #E8E2D8; border-radius:12px; padding:10px 12px; font-size:12.5px; color:#334155; font-weight:700; display:flex; flex-direction:column; gap:4px;">
            <div>👤 <b>Học viên:</b> ${this.escapeHtml(email)}</div>
            <div>🕒 <b>Thời gian:</b> ${this.escapeHtml(startStr)}${endStr ? ` ➔ ${this.escapeHtml(endStr)}` : ''}</div>
            <div style="color:#B91C1C;">⏰ <b>Hạn cuối BTVN (Buổi tới):</b> ${this.escapeHtml(cycle.nextSessionLabel || 'Buổi kế tiếp')}</div>
            ${snap.prevCycleHomework && snap.prevCycleHomework.totalCount > 0 ? `
              <div style="color:#0369A1;">📌 <b>BTVN buổi trước:</b> Hoàn thành ${snap.prevCycleHomework.doneCount}/${snap.prevCycleHomework.totalCount} bài (${snap.prevCycleHomework.completionPercent}%)${snap.prevCycleHomework.avgAccuracy !== null ? ` • TB ${snap.prevCycleHomework.avgAccuracy}%` : ''}</div>
            ` : ''}
          </div>

          ${(cycle.inClassLearnedNotes || autoList.length > 0 || cycle.inClassManualWork) ? `
            <div style="background:#F0FDF4; border:1.5px solid #86EFAC; border-radius:12px; padding:10px 12px;">
              <div style="font-size:12px; font-weight:900; color:#15803D; margin-bottom:6px;">✅ NỘI DUNG & BÀI ĐÃ LÀM TRONG BUỔI</div>
              ${cycle.inClassLearnedNotes ? `<div style="font-size:13px; color:#1E293B; font-weight:700; white-space:pre-line; margin-bottom:6px;">📝 ${this.escapeHtml(cycle.inClassLearnedNotes)}</div>` : ''}
              ${autoList.map(a => `<div style="font-size:12.5px; color:#166534; font-weight:700;">• [Web] ${this.escapeHtml(a.title)} (${this.escapeHtml(a.score)})</div>`).join('')}
              ${cycle.inClassManualWork ? `<div style="font-size:12.5px; color:#166534; font-weight:700; white-space:pre-line; margin-top:4px;">• [Ngoài web] ${this.escapeHtml(cycle.inClassManualWork)}</div>` : ''}
            </div>
          ` : ''}

          <div style="background:#EFF6FF; border:1.5px solid #93C5FD; border-radius:12px; padding:10px 12px;">
            <div style="font-size:12px; font-weight:900; color:#1D4ED8; margin-bottom:6px;">🎯 BÀI TẬP VỀ NHÀ (${allTasks.length} MỤC)</div>
            ${allTasks.length === 0
              ? '<div style="font-size:13px; color:#475569; font-weight:700;">Không có bài tập về nhà trong buổi này.</div>'
              : allTasks.map((t, i) => `
                <div style="background:#FFFFFF; border:1px solid #BFDBFE; border-radius:8px; padding:7px 10px; margin-bottom:5px; font-size:13px; font-weight:800; color:#1E293B;">
                  <span style="color:#0369A1;">${i + 1}.</span>
                  ${routeBadge(t.routeType)}
                  <span style="font-size:10.5px; background:${t.taskType === 'custom_task' ? '#F3E8FF' : '#DCFCE7'}; color:${t.taskType === 'custom_task' ? '#7E22CE' : '#15803D'}; padding:1px 6px; border-radius:5px; margin-right:4px;">${t.taskType === 'custom_task' ? 'Ngoài web' : (t.nodeId || 'Web')}</span>
                  ${this.escapeHtml(t.pickedTitle || t.label)}
                  ${t.routeReason ? `<div style="font-size:11.5px; color:#9A6700; font-weight:700; margin-top:3px;">↳ Lý do: ${this.escapeHtml(t.routeReason)}</div>` : ''}
                </div>
              `).join('')
            }
          </div>
        </div>

        <div style="padding:12px 18px; background:#F8FAFC; border-top:1.5px solid #E2E8F0; display:flex; gap:8px; flex-wrap:wrap; justify-content:space-between; align-items:center;">
          <a href="${this.escapeHtml(reportUrl)}" target="_blank" rel="noopener" style="background:#58CC02; color:#FFFFFF; border:none; border-bottom:4px solid #46A302; padding:9px 14px; border-radius:12px; font-weight:900; font-size:12.5px; text-decoration:none; display:inline-flex; align-items:center; gap:5px;">
            🗺️ Xem Bản đồ Phụ huynh
          </a>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" onclick="window.curriculumUI.liveClassHub.copyLatestReceiptText()" style="background:#FFFFFF; color:#0F172A; border:2px solid #CBD5E1; border-bottom:4px solid #94A3B8; padding:9px 14px; border-radius:12px; font-weight:900; font-size:12.5px; cursor:pointer;">
              📋 Copy gửi Zalo
            </button>
            <button type="button" onclick="window.curriculumUI.liveClassHub.downloadLatestReceiptImage()" style="background:#1CB0F6; color:#FFFFFF; border:none; border-bottom:4px solid #1899D6; padding:9px 14px; border-radius:12px; font-weight:900; font-size:12.5px; cursor:pointer;">
              📸 Tải ảnh PNG
            </button>
          </div>
        </div>
      </div>
    `;
    modal.style.display = 'flex';
  }

  // =========================================================================
  // 3B. CÀI ĐẶT MỤC TIÊU CÁ NHÂN HÓA TỪNG KỸ NĂNG (ADMIN)
  // =========================================================================
  openSkillTargetsModal(email) {
    const roadmap = this.context.getSavedRoadmap(email);
    const normalized = LiveSessionStore.normalizeStudentRoadmap(roadmap, email);
    const cur = SkillTrackEngine.resolveSkillTargets(normalized);

    let modal = document.getElementById('skillTargetsConfigModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'skillTargetsConfigModal';
      modal.style.cssText = "display:none; position:fixed; inset:0; z-index:999999; background:rgba(15,23,42,0.75); backdrop-filter:blur(5px); align-items:center; justify-content:center; padding:14px; font-family:'Be Vietnam Pro', system-ui, sans-serif;";
      document.body.appendChild(modal);
    }

    const bandOpts = [5.0, 5.5, 6.0, 6.5, 7.0, 7.5, 8.0, 8.5];
    const renderSelect = (id, val) => `
      <select id="${id}" style="padding:7px 10px; border:2px solid #E5E5E5; border-radius:10px; font-weight:800; font-size:13.5px; font-family:inherit; background:#FFFFFF; color:#2B2B2B;">
        ${bandOpts.map(b => `<option value="${b}" ${Number(val) === b ? 'selected' : ''}>Band ${b.toFixed(1)}</option>`).join('')}
      </select>
    `;

    modal.innerHTML = `
      <div style="background:#FFFFFF; border:2px solid #E5E5E5; border-bottom:5px solid #CECECE; border-radius:22px; width:100%; max-width:520px; overflow:hidden; box-shadow:0 20px 44px rgba(0,0,0,0.3);">
        <div style="padding:15px 20px; background:#8B1518; color:#FFFFFF; display:flex; justify-content:space-between; align-items:center;">
          <div>
            <div style="font-size:11px; font-weight:800; opacity:0.88;">CÁ NHÂN HÓA BẢN ĐỒ LỘ TRÌNH</div>
            <div style="font-size:16px; font-weight:900; margin-top:2px;">🎯 Mục tiêu từng kỹ năng (Max thanh)</div>
          </div>
          <button type="button" onclick="document.getElementById('skillTargetsConfigModal').style.display='none'" style="background:rgba(255,255,255,0.2); border:none; color:white; width:32px; height:32px; border-radius:50%; font-weight:900; cursor:pointer;">✕</button>
        </div>

        <div style="padding:18px 20px; display:flex; flex-direction:column; gap:14px;">
          <div style="font-size:12.5px; color:#4B4B4B; font-weight:600; background:#DDF4FF; padding:10px 12px; border-radius:12px;">
            💡 Mục tiêu của mỗi kỹ năng sẽ là <b>đích cuối (100%)</b> trên thanh lộ trình gửi phụ huynh.
          </div>

          <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
            <label style="display:flex; flex-direction:column; gap:4px; font-size:12.5px; font-weight:800; color:#2B2B2B;">
              📖 Đích Reading ${renderSelect('stTargetReading', cur.reading)}
            </label>
            <label style="display:flex; flex-direction:column; gap:4px; font-size:12.5px; font-weight:800; color:#2B2B2B;">
              🎧 Đích Listening ${renderSelect('stTargetListening', cur.listening)}
            </label>
            <label style="display:flex; flex-direction:column; gap:4px; font-size:12.5px; font-weight:800; color:#2B2B2B;">
              ✍️ Đích Writing ${renderSelect('stTargetWriting', cur.writing)}
            </label>
            <label style="display:flex; flex-direction:column; gap:4px; font-size:12.5px; font-weight:800; color:#2B2B2B;">
              🗣️ Đích Speaking ${renderSelect('stTargetSpeaking', cur.speaking)}
            </label>
          </div>

          <div style="border-top:2px solid #F1F5F9; padding-top:12px;">
            <div style="font-size:12px; font-weight:900; color:#777; text-transform:uppercase; margin-bottom:8px;">Bật / Tắt các nấc nền tảng</div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; font-size:12.5px; font-weight:700; color:#2B2B2B;">
              <label style="display:flex; align-items:center; gap:6px; cursor:pointer;"><input type="checkbox" id="stIncCore3000" ${cur.includeCore3000 ? 'checked' : ''}> 📘 3000 từ (60 unit)</label>
              <label style="display:flex; align-items:center; gap:6px; cursor:pointer;"><input type="checkbox" id="stIncVocab300" ${cur.includeVocab300 ? 'checked' : ''}> 📘 300 từ cốt lõi</label>
              <label style="display:flex; align-items:center; gap:6px; cursor:pointer;"><input type="checkbox" id="stIncVocab540" ${cur.includeVocab540 ? 'checked' : ''}> 📘 540 từ chuyên sâu</label>
              <label style="display:flex; align-items:center; gap:6px; cursor:pointer;"><input type="checkbox" id="stIncGrammar" ${cur.includeGrammar ? 'checked' : ''}> 📐 Ngữ pháp (18 bài)</label>
              <label style="display:flex; align-items:center; gap:6px; cursor:pointer;"><input type="checkbox" id="stIncPreRead" ${cur.includePreReading ? 'checked' : ''}> 📗 Pre-Reading</label>
              <label style="display:flex; align-items:center; gap:6px; cursor:pointer;"><input type="checkbox" id="stIncPreLis" ${cur.includePreListening ? 'checked' : ''}> 🎧 Pre-Listening</label>
              <label style="display:flex; align-items:center; gap:6px; cursor:pointer;"><input type="checkbox" id="stIncPreWrite" ${cur.includePreWriting ? 'checked' : ''}> ✏️ Pre-Writing</label>
              <label style="display:flex; align-items:center; gap:6px; cursor:pointer;"><input type="checkbox" id="stIncPreSpeak" ${cur.includePreSpeaking ? 'checked' : ''}> 🎙️ Pre-Speaking</label>
            </div>
          </div>
        </div>

        <div style="padding:12px 20px; background:#F7F7F7; border-top:2px solid #E5E5E5; display:flex; justify-content:flex-end; gap:8px;">
          <button type="button" onclick="document.getElementById('skillTargetsConfigModal').style.display='none'" style="background:#FFFFFF; color:#4B4B4B; border:2px solid #E5E5E5; border-bottom:4px solid #CECECE; padding:8px 16px; border-radius:12px; font-weight:800; font-size:13px; cursor:pointer;">Đóng</button>
          <button type="button" onclick="window.curriculumUI.liveClassHub.saveSkillTargetsModal('${email}')" style="background:#58CC02; color:#FFFFFF; border:none; border-bottom:4px solid #46A302; padding:8px 18px; border-radius:12px; font-weight:900; font-size:13px; cursor:pointer;">💾 Lưu mục tiêu</button>
        </div>
      </div>
    `;
    modal.style.display = 'flex';
  }

  saveSkillTargetsModal(email) {
    const roadmap = this.context.getSavedRoadmap(email);
    const normalized = LiveSessionStore.normalizeStudentRoadmap(roadmap, email);
    normalized.skill_targets = {
      reading: Number(document.getElementById('stTargetReading')?.value || 7.5),
      listening: Number(document.getElementById('stTargetListening')?.value || 7.5),
      writing: Number(document.getElementById('stTargetWriting')?.value || 6.5),
      speaking: Number(document.getElementById('stTargetSpeaking')?.value || 6.5),
      includeCore3000: !!document.getElementById('stIncCore3000')?.checked,
      includeVocab300: !!document.getElementById('stIncVocab300')?.checked,
      includeVocab540: !!document.getElementById('stIncVocab540')?.checked,
      includeGrammar: !!document.getElementById('stIncGrammar')?.checked,
      includePreReading: !!document.getElementById('stIncPreRead')?.checked,
      includePreListening: !!document.getElementById('stIncPreLis')?.checked,
      includePreWriting: !!document.getElementById('stIncPreWrite')?.checked,
      includePreSpeaking: !!document.getElementById('stIncPreSpeak')?.checked,
      updatedAt: new Date().toISOString()
    };
    this.context.saveRoadmap(email, normalized);
    const modal = document.getElementById('skillTargetsConfigModal');
    if (modal) modal.style.display = 'none';
    showToast('✅ Đã lưu mục tiêu cá nhân hóa từng kỹ năng lên bản đồ phụ huynh!');
    this.context.render();
  }

  toggleProgressMap() {
    this.mapExpanded = !this.mapExpanded;
    this.context.render();
  }

  // =========================================================================
  // 3C. ADMIN TINH CHỈNH SỐ LIỆU BẢN ĐỒ (PHÒNG KHI CẦN HIỆU CHỈNH TAY)
  // =========================================================================
  openTrackOverridesModal(email) {
    const roadmap = this.context.getSavedRoadmap(email);
    const normalized = LiveSessionStore.normalizeStudentRoadmap(roadmap, email);
    const attempts = this.context.smartPicker?.getStudentAttemptsList?.(email) || [];
    const cloudTuition = this.context?.scheduleTuitionMgr?.cachedTuition || null;
    const snap = SkillTrackEngine.computeSnapshot(normalized, attempts, { email, cloudTuition });
    const ov = normalized.skill_track_overrides || {};
    const trOv = ov.tracks || {};

    let modal = document.getElementById('trackOverridesConfigModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'trackOverridesConfigModal';
      modal.style.cssText = "display:none; position:fixed; inset:0; z-index:999999; background:rgba(15,23,42,0.75); backdrop-filter:blur(5px); align-items:center; justify-content:center; padding:14px; font-family:'Be Vietnam Pro', system-ui, sans-serif;";
      document.body.appendChild(modal);
    }

    const rowsHtml = snap.tracks.map(tr => {
      const cur = trOv[tr.id] || {};
      return `
        <div style="background:#F8FAFC; border:1.5px solid #E2E8F0; border-radius:12px; padding:10px 12px;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:7px;">
            <span style="font-size:13px; font-weight:900; color:#1E293B;">${tr.icon} ${this.escapeHtml(tr.label)} <span style="color:#64748B; font-weight:700;">(${this.escapeHtml(tr.targetLabel)})</span></span>
            <span style="font-size:11.5px; font-weight:800; color:#0369A1;">Tự động: ${tr.autoDone}/${tr.autoTotal} ${tr.unitName}</span>
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:8px;">
            <label style="font-size:11px; font-weight:800; color:#475569; display:flex; flex-direction:column; gap:3px;">
              Đã xong
              <input type="number" min="0" id="ovDone_${tr.id}" value="${cur.done ?? ''}" placeholder="Auto: ${tr.autoDone}" style="padding:6px 8px; border:1.5px solid #CBD5E1; border-radius:8px; font-size:12.5px; font-weight:800; font-family:inherit; background:#FFFFFF;">
            </label>
            <label style="font-size:11px; font-weight:800; color:#475569; display:flex; flex-direction:column; gap:3px;">
              Tổng đích
              <input type="number" min="1" id="ovTotal_${tr.id}" value="${cur.total ?? ''}" placeholder="Auto: ${tr.autoTotal}" style="padding:6px 8px; border:1.5px solid #CBD5E1; border-radius:8px; font-size:12.5px; font-weight:800; font-family:inherit; background:#FFFFFF;">
            </label>
            <label style="font-size:11px; font-weight:800; color:#475569; display:flex; flex-direction:column; gap:3px;">
              +Buổi này
              <input type="number" min="0" id="ovDelta_${tr.id}" value="${cur.delta ?? ''}" placeholder="Auto: ${tr.deltaUnits}" style="padding:6px 8px; border:1.5px solid #CBD5E1; border-radius:8px; font-size:12.5px; font-weight:800; font-family:inherit; background:#FFFFFF;">
            </label>
          </div>
        </div>
      `;
    }).join('');

    modal.innerHTML = `
      <div style="background:#FFFFFF; border:2px solid #E5E5E5; border-bottom:5px solid #CECECE; border-radius:22px; width:100%; max-width:600px; max-height:92vh; display:flex; flex-direction:column; overflow:hidden; box-shadow:0 20px 44px rgba(0,0,0,0.3);">
        <div style="padding:15px 20px; background:#8B1518; color:#FFFFFF; display:flex; justify-content:space-between; align-items:center;">
          <div>
            <div style="font-size:11px; font-weight:800; opacity:0.88;">ADMIN HIỆU CHỈNH BẢN ĐỒ</div>
            <div style="font-size:16px; font-weight:900; margin-top:2px;">🛠️ Tinh chỉnh số liệu lộ trình</div>
          </div>
          <button type="button" onclick="document.getElementById('trackOverridesConfigModal').style.display='none'" style="background:rgba(255,255,255,0.2); border:none; color:white; width:32px; height:32px; border-radius:50%; font-weight:900; cursor:pointer;">✕</button>
        </div>

        <div style="padding:16px 20px; overflow-y:auto; display:flex; flex-direction:column; gap:12px;">
          <div style="font-size:12px; color:#4B4B4B; font-weight:700; background:#FFF5D1; border:1.5px solid #FCD34D; padding:9px 12px; border-radius:12px;">
            💡 <b>Để trống ô nào = hệ thống tự tính 100% ô đó.</b> Chỉ điền tay vào ô cần hiệu chỉnh (vd: học sinh làm bài trên giấy ngoài web hoặc cần chỉnh lại nhịp độ). Số liệu đồng bộ ngay lên web, phiếu Zalo và báo cáo phụ huynh.
          </div>

          <div style="display:grid; grid-template-columns:1fr 2fr; gap:10px; background:#EFF6FF; border:1.5px solid #BFDBFE; border-radius:12px; padding:10px 12px;">
            <label style="font-size:11.5px; font-weight:800; color:#1E40AF; display:flex; flex-direction:column; gap:3px;">
              Tổng % (tùy chọn)
              <input type="number" min="0" max="100" id="ovOverallPct" value="${ov.overallPercent ?? ''}" placeholder="Auto: ${snap.overall.autoOverallPercent}%" style="padding:6px 8px; border:1.5px solid #93C5FD; border-radius:8px; font-size:13px; font-weight:800; font-family:inherit; background:#FFFFFF;">
            </label>
            <label style="font-size:11.5px; font-weight:800; color:#1E40AF; display:flex; flex-direction:column; gap:3px;">
              Nhãn nhịp độ (tùy chọn)
              <input type="text" id="ovPaceText" value="${this.escapeHtml(ov.paceText || '')}" placeholder="Để trống = tự tính (vd: 🟢 Nhanh hơn ~2 buổi)" style="padding:6px 9px; border:1.5px solid #93C5FD; border-radius:8px; font-size:12.5px; font-weight:700; font-family:inherit; background:#FFFFFF;">
            </label>
          </div>

          <div style="display:flex; flex-direction:column; gap:8px;">
            ${rowsHtml}
          </div>
        </div>

        <div style="padding:12px 20px; background:#F7F7F7; border-top:2px solid #E5E5E5; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
          <button type="button" onclick="window.curriculumUI.liveClassHub.resetTrackOverrides('${email}')" style="background:#FFDFE0; color:#B91C1C; border:1.5px solid #FCA5A5; padding:8px 13px; border-radius:12px; font-weight:800; font-size:12.5px; cursor:pointer;">🔄 Đặt lại tự động 100%</button>
          <div style="display:flex; gap:8px;">
            <button type="button" onclick="document.getElementById('trackOverridesConfigModal').style.display='none'" style="background:#FFFFFF; color:#4B4B4B; border:2px solid #E5E5E5; border-bottom:4px solid #CECECE; padding:8px 14px; border-radius:12px; font-weight:800; font-size:13px; cursor:pointer;">Đóng</button>
            <button type="button" onclick="window.curriculumUI.liveClassHub.saveTrackOverridesModal('${email}')" style="background:#58CC02; color:#FFFFFF; border:none; border-bottom:4px solid #46A302; padding:8px 18px; border-radius:12px; font-weight:900; font-size:13px; cursor:pointer;">💾 Lưu hiệu chỉnh</button>
          </div>
        </div>
      </div>
    `;
    modal.style.display = 'flex';
  }

  saveTrackOverridesModal(email) {
    const roadmap = this.context.getSavedRoadmap(email);
    const normalized = LiveSessionStore.normalizeStudentRoadmap(roadmap, email);
    const trackIds = ['vocab', 'grammar', 'reading', 'listening', 'writing', 'speaking'];
    const tracks = {};

    const parseOptNum = (id) => {
      const raw = document.getElementById(id)?.value;
      if (raw === undefined || raw === null || String(raw).trim() === '') return null;
      const n = Number(raw);
      return Number.isNaN(n) ? null : n;
    };

    trackIds.forEach(tid => {
      const done = parseOptNum(`ovDone_${tid}`);
      const total = parseOptNum(`ovTotal_${tid}`);
      const delta = parseOptNum(`ovDelta_${tid}`);
      if (done !== null || total !== null || delta !== null) {
        tracks[tid] = { done, total, delta };
      }
    });

    const overallPercent = parseOptNum('ovOverallPct');
    const paceText = String(document.getElementById('ovPaceText')?.value || '').trim();
    const hasAny = overallPercent !== null || !!paceText || Object.keys(tracks).length > 0;

    normalized.skill_track_overrides = hasAny ? {
      overallPercent,
      paceText,
      tracks,
      updatedAt: new Date().toISOString()
    } : null;

    const actorEmail = (localStorage.getItem('ielts_student_email') || 'admin').toLowerCase().trim();
    LiveSessionStore.appendAuditLog(normalized, {
      action: 'TRACK_MAP_CALIBRATED',
      actorEmail,
      isAdmin: true,
      summary: hasAny ? 'Admin đã tinh chỉnh tay số liệu Bản đồ lộ trình' : 'Admin đặt lại Bản đồ lộ trình về tự động 100%'
    });

    this.context.saveRoadmap(email, normalized);
    const modal = document.getElementById('trackOverridesConfigModal');
    if (modal) modal.style.display = 'none';
    showToast('✅ Đã lưu hiệu chỉnh bản đồ và đồng bộ sang báo cáo phụ huynh!');
    this.context.render();
  }

  resetTrackOverrides(email) {
    const roadmap = this.context.getSavedRoadmap(email);
    const normalized = LiveSessionStore.normalizeStudentRoadmap(roadmap, email);
    normalized.skill_track_overrides = null;
    this.context.saveRoadmap(email, normalized);
    const modal = document.getElementById('trackOverridesConfigModal');
    if (modal) modal.style.display = 'none';
    showToast('🔄 Đã khôi phục bản đồ về chế độ tính tự động 100%!');
    this.context.render();
  }

  // =========================================================================
  // 3D. RENDER BẢN ĐỒ TIẾN TRÌNH KIỂU GRAB NGAY TRÊN WEB CHÍNH (HS + ADMIN)
  // =========================================================================
  renderGrabProgressMapCard(email, normalized, isAdmin, cloudTuition) {
    const attempts = this.context.smartPicker?.getStudentAttemptsList?.(email) || [];
    const snap = SkillTrackEngine.computeSnapshot(normalized, attempts, { email, cloudTuition });
    const ov = snap.overall;
    const pinLeft = Math.min(97, Math.max(3, ov.percent));
    const reportUrl = this.buildParentReportUrl(email, snap.currentCycle?.cycleId || '');

    const tracksHtml = snap.tracks.map(tr => {
      const tPinLeft = Math.min(97, Math.max(3, tr.percent));
      let acc = 0;
      const ticks = [];
      for (let i = 0; i < tr.milestones.length - 1; i++) {
        acc += tr.milestones[i].total;
        const pct = tr.total > 0 ? Math.round((acc / tr.total) * 100) : 0;
        if (pct > 2 && pct < 98) {
          ticks.push(`<div style="position:absolute; top:0; bottom:0; left:${pct}%; width:2px; background:rgba(255,255,255,0.85); z-index:2;"></div>`);
        }
      }

      const deltaPill = tr.deltaUnits > 0
        ? `<span data-keep-color style="background:#D7FFB8; color:#2F6F00; font-size:10.5px; font-weight:900; padding:2px 7px; border-radius:999px;">+${tr.deltaPercent > 0 ? `${tr.deltaPercent}% • ` : ''}+${tr.deltaUnits} ${tr.unitName}</span>`
        : '';

      const msHtml = tr.milestones.map(ms => {
        const icon = ms.status === 'done' ? '✅' : (ms.status === 'loop' ? '🔄' : (ms.status === 'active' ? '📍' : '○'));
        const bg = ms.status === 'done' ? '#D7FFB8' : (ms.status === 'loop' ? '#FFDFE0' : (ms.status === 'active' ? '#DDF4FF' : 'var(--bg-subtle, #F7F7F7)'));
        const col = ms.status === 'done' ? '#2F6F00' : (ms.status === 'loop' ? '#B91C1C' : (ms.status === 'active' ? '#0369A1' : 'var(--text-muted, #777777)'));
        return `<span ${ms.status !== 'pending' ? 'data-keep-color' : ''} style="background:${bg}; color:${col}; border:1px solid var(--border, #E5E5E5); font-size:11px; font-weight:800; padding:2px 7px; border-radius:8px;">${icon} ${this.escapeHtml(ms.label)}: ${ms.done}/${ms.total}</span>`;
      }).join('');

      const boostHtml = tr.activeBoost ? `
        <div data-keep-color style="margin-top:7px; background:#FFF5D1; border:1.5px solid #FCD34D; color:#78350F; border-radius:10px; padding:6px 10px; font-size:11.5px; font-weight:700;">
          <b>🟡 Tăng cường:</b> ${tr.activeBoost.done}/${tr.activeBoost.total} bài${tr.activeBoost.reasons.length ? ` • ${this.escapeHtml(tr.activeBoost.reasons.join('; '))}` : ''}
        </div>
      ` : '';

      const loopHtml = tr.activeLoop ? `
        <div data-keep-color style="margin-top:7px; background:#FFDFE0; border:1.5px solid #FCA5A5; color:#991B1B; border-radius:10px; padding:6px 10px; font-size:11.5px; font-weight:700;">
          <b>🔄 Vòng lại củng cố:</b> ${tr.activeLoop.done}/${tr.activeLoop.total} bài${tr.activeLoop.reasons.length ? ` • ${this.escapeHtml(tr.activeLoop.reasons.join('; '))}` : ''}
        </div>
      ` : '';

      return `
        <div style="background:var(--bg-subtle, #F7F7F7); border:2px solid var(--border, #E5E5E5); border-bottom:3px solid var(--border-dark, #CECECE); border-radius:15px; padding:11px 13px;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:4px;">
            <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
              <span style="font-size:15px;">${tr.icon}</span>
              <span style="font-size:13.5px; font-weight:900; color:var(--text-strong, #2B2B2B);">${this.escapeHtml(tr.label)}</span>
              <span data-keep-color style="background:${tr.bgColor}; color:${tr.accentDark}; font-size:10.5px; font-weight:900; padding:2px 8px; border-radius:999px;">${this.escapeHtml(tr.targetLabel)}</span>
              ${tr.isManualCalibrated && isAdmin ? `<span data-keep-color style="background:#FFF5D1; color:#9A6700; font-size:10px; font-weight:900; padding:1px 6px; border-radius:6px;">🛠️ Đã chỉnh</span>` : ''}
            </div>
            <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
              <span style="font-size:14px; font-weight:900; color:var(--text-strong, #2B2B2B);">${tr.percent}%</span>
              <span style="font-size:11.5px; font-weight:700; color:var(--text-muted, #777777);">(${tr.done}/${tr.total})</span>
              ${deltaPill}
            </div>
          </div>

          <div style="position:relative; padding:14px 0 4px 0;">
            <div style="position:absolute; top:-2px; left:${tPinLeft}%; transform:translateX(-50%); font-size:14px; line-height:1; z-index:3;">📍</div>
            <div style="position:relative; height:10px; background:var(--border, #E5E5E5); border-radius:999px; overflow:hidden;">
              <div style="height:100%; width:${tr.percent}%; background:${tr.accentColor}; border-radius:999px; transition:width 0.35s ease;"></div>
              ${ticks.join('')}
            </div>
          </div>

          <div style="display:flex; flex-wrap:wrap; gap:5px; margin-top:6px;">${msHtml}</div>
          ${boostHtml}
          ${loopHtml}
        </div>
      `;
    }).join('');

    return `
      <div style="background:var(--bg-card, #FFFFFF); border:2px solid var(--border, #E5E5E5); border-bottom:4px solid var(--border-dark, #CECECE); border-radius:18px; padding:15px 18px; margin-bottom:16px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            <span style="font-size:15px; font-weight:900; color:var(--text-strong, #2B2B2B);">🗺️ Bản đồ lộ trình: <span style="color:#1899D6;">${ov.percent}%</span></span>
            <span data-keep-color style="background:${ov.paceBg}; color:${ov.paceColor}; font-size:11.5px; font-weight:900; padding:3px 10px; border-radius:999px;">${this.escapeHtml(ov.paceBadgeText)}</span>
            ${snap.hasAnyOverride && isAdmin ? `<span data-keep-color style="background:#FFF5D1; color:#9A6700; font-size:11px; font-weight:800; padding:2px 8px; border-radius:999px;">🛠️ Có chỉnh tay</span>` : ''}
          </div>
          <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
            ${isAdmin ? `
              <button type="button" onclick="window.curriculumUI.liveClassHub.openTrackOverridesModal('${email}')" style="background:#FFF5D1; color:#9A6700; border:1.5px solid #F59E0B; padding:4px 10px; border-radius:9px; font-size:11.5px; font-weight:800; cursor:pointer; font-family:inherit;">🛠️ Tinh chỉnh</button>
            ` : ''}
            <a href="${this.escapeHtml(reportUrl)}" target="_blank" rel="noopener" style="background:var(--bg-subtle, #F7F7F7); color:var(--text-strong, #2B2B2B); border:1.5px solid var(--border, #E5E5E5); padding:4px 10px; border-radius:9px; font-size:11.5px; font-weight:800; text-decoration:none;">📄 Báo cáo PH</a>
            <button type="button" onclick="window.curriculumUI.liveClassHub.toggleProgressMap()" style="background:var(--bg-subtle, #F7F7F7); color:var(--text-muted, #777777); border:1.5px solid var(--border, #E5E5E5); padding:4px 10px; border-radius:9px; font-size:11.5px; font-weight:800; cursor:pointer; font-family:inherit;">${this.mapExpanded ? '▲ Thu gọn' : '▼ Xem chi tiết'}</button>
          </div>
        </div>

        <!-- Thanh tổng kiểu Grab -->
        <div style="position:relative; padding:18px 0 6px 0;">
          <div style="position:absolute; top:0; left:${pinLeft}%; transform:translateX(-50%); font-size:16px; line-height:1;">📍</div>
          <div style="height:12px; background:var(--border, #E5E5E5); border-radius:999px; overflow:hidden;">
            <div style="height:100%; width:${ov.percent}%; background:linear-gradient(90deg, #58CC02 0%, #1CB0F6 100%); border-radius:999px; transition:width 0.35s ease;"></div>
          </div>
        </div>
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; font-size:12px; font-weight:700; color:var(--text-muted, #777777); margin-top:4px;">
          <span>${ov.sessionsTotal > 0 ? `Đã học <b style="color:var(--text-strong, #2B2B2B);">${ov.sessionsCompleted}/${ov.sessionsTotal} buổi</b> (${ov.sessionPercent}%)` : `Đã học <b style="color:var(--text-strong, #2B2B2B);">${ov.sessionsCompleted} buổi</b>`}</span>
          <span>Mục tiêu: <b style="color:var(--text-strong, #2B2B2B);">R ${snap.targets.reading.toFixed(1)} · L ${snap.targets.listening.toFixed(1)} · W ${snap.targets.writing.toFixed(1)} · S ${snap.targets.speaking.toFixed(1)}</b></span>
        </div>

        ${this.mapExpanded ? `
          <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(290px, 1fr)); gap:10px; margin-top:12px; padding-top:12px; border-top:1.5px solid var(--border, #E5E5E5);">
            ${tracksHtml}
          </div>
        ` : ''}
      </div>
    `;
  }

  async copyLatestReceiptText() {
    if (!this.latestReceiptCycle) return;
    const text = this.buildReceiptPlainText(this.latestReceiptCycle.email, this.latestReceiptCycle.cycle);
    try {
      await navigator.clipboard.writeText(text);
      showToast('📋 Đã copy nội dung phiếu buổi học! Em dán thẳng vào Zalo cho Thầy nhé.');
    } catch (e) {
      prompt('Copy nội dung bên dưới để gửi Zalo:', text);
    }
  }

  downloadLatestReceiptImage() {
    if (!this.latestReceiptCycle) return;
    const { email, cycle } = this.latestReceiptCycle;
    const W = 900;
    const padX = 42;
    const contentW = W - padX * 2;

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    const wrapLines = (text, font, maxW) => {
      ctx.font = font;
      const out = [];
      String(text || '').split('\n').forEach(para => {
        const words = para.split(' ');
        let line = '';
        for (const w of words) {
          const test = line ? `${line} ${w}` : w;
          if (ctx.measureText(test).width > maxW && line) {
            out.push(line);
            line = w;
          } else {
            line = test;
          }
        }
        if (line) out.push(line);
      });
      return out;
    };

    const allTasks = [];
    (cycle.homework_schedule || []).forEach(day => {
      if (!day?.isHidden) (day.tasks || []).forEach(t => allTasks.push(t));
    });
    const autoList = cycle.inClassAutoCaptured || [];
    const startStr = cycle.startedAt ? LiveSessionStore.formatDateTimeVN(cycle.startedAt) : LiveSessionStore.formatDateTimeVN(cycle.createdAt);
    const endStr = cycle.endedAt ? LiveSessionStore.formatDateTimeVN(cycle.endedAt) : '';

    // Tính chiều cao động
    const blocks = [];
    if (cycle.inClassLearnedNotes) {
      blocks.push({ kind: 'section', title: 'ĐÃ HỌC TRONG BUỔI', color: '#15803D', bg: '#F0FDF4', border: '#86EFAC', lines: wrapLines(cycle.inClassLearnedNotes, '600 20px sans-serif', contentW - 36) });
    }
    const workLines = [];
    autoList.forEach(a => workLines.push(`• [Web] ${a.title} (${a.score})`));
    if (cycle.inClassManualWork) workLines.push(`• [Ngoài web] ${cycle.inClassManualWork}`);
    if (workLines.length > 0) {
      const wrappedWork = workLines.flatMap(l => wrapLines(l, '600 19px sans-serif', contentW - 36));
      blocks.push({ kind: 'section', title: 'ĐÃ LÀM TRONG BUỔI', color: '#0369A1', bg: '#F0F9FF', border: '#7DD3FC', lines: wrappedWork });
    }
    const hwLines = allTasks.length === 0
      ? ['• Không có bài tập về nhà trong buổi này.']
      : allTasks.flatMap((t, i) => wrapLines(`${i + 1}. [${t.taskType === 'custom_task' ? 'Ngoài web' : (t.nodeId || 'Web')}] ${t.pickedTitle || t.label}`, '700 20px sans-serif', contentW - 36));
    blocks.push({ kind: 'section', title: `BÀI TẬP VỀ NHÀ (${allTasks.length} MỤC)`, color: '#8B1518', bg: '#FFF7ED', border: '#FDBA74', lines: hwLines });

    let totalH = 260;
    blocks.forEach(b => {
      totalH += 56 + b.lines.length * 29 + 24;
    });
    totalH += 50;

    canvas.width = W;
    canvas.height = Math.max(540, totalH);

    // Background
    ctx.fillStyle = '#FAF7F2';
    ctx.fillRect(0, 0, W, canvas.height);

    // Header bar
    ctx.fillStyle = '#8B1518';
    ctx.fillRect(0, 0, W, 118);
    ctx.fillStyle = '#FEF08A';
    ctx.font = '800 16px sans-serif';
    ctx.fillText('TRẠM IELTS • PHIẾU TỔNG KẾT BUỔI HỌC', padX, 42);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 28px sans-serif';
    ctx.fillText(cycle.sessionTitle || 'Buổi học', padX, 86);

    // Meta card
    let y = 138;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(padX, y, contentW, 102);
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2;
    ctx.strokeRect(padX, y, contentW, 102);

    ctx.fillStyle = '#1E293B';
    ctx.font = '700 19px sans-serif';
    ctx.fillText(`Học viên: ${email}`, padX + 18, y + 32);
    ctx.fillStyle = '#475569';
    ctx.font = '600 18px sans-serif';
    ctx.fillText(`Thời gian: ${startStr}${endStr ? ` -> ${endStr}` : ''}`, padX + 18, y + 60);
    ctx.fillStyle = '#DC2626';
    ctx.font = '800 19px sans-serif';
    ctx.fillText(`Hạn cuối BTVN (Buổi kế tiếp): ${cycle.nextSessionLabel || 'Buổi kế tiếp'}`, padX + 18, y + 88);

    y += 120;

    blocks.forEach(b => {
      const boxH = 48 + b.lines.length * 29 + 14;
      ctx.fillStyle = b.bg;
      ctx.fillRect(padX, y, contentW, boxH);
      ctx.strokeStyle = b.border;
      ctx.lineWidth = 2;
      ctx.strokeRect(padX, y, contentW, boxH);

      ctx.fillStyle = b.color;
      ctx.font = '900 18px sans-serif';
      ctx.fillText(b.title, padX + 18, y + 32);

      ctx.fillStyle = '#1E293B';
      ctx.font = '600 19px sans-serif';
      let ly = y + 62;
      b.lines.forEach(line => {
        ctx.fillText(line, padX + 18, ly);
        ly += 29;
      });
      y += boxH + 18;
    });

    ctx.fillStyle = '#64748B';
    ctx.font = '600 14px sans-serif';
    ctx.fillText('Xuất tự động từ hệ thống Trạm IELTS — Gửi trực tiếp qua Zalo cho giáo viên', padX, canvas.height - 18);

    const a = document.createElement('a');
    a.download = `Phieu-Buoi-Hoc-${cycle.cycleNumber || 1}-${new Date().toISOString().slice(0, 10)}.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
    showToast('📸 Đã tải ảnh Phiếu Buổi Học sắc nét! Gửi thẳng vào Zalo thôi.');
  }

  // =========================================================================
  // 4. RENDER CHÍNH: TRUNG TÂM LỊCH HỌC + NHẮC 1 GIỜ + HỌC PHÍ + ĐẾM NGƯỢC LỘ TRÌNH + START/END
  // =========================================================================
  renderHubSection(email, roadmapData) {
    // Kiểm tra backup tự động kết thúc sau 4 tiếng ngay khi mở trang
    let workingData = roadmapData;
    if (workingData?.active_session?.startedAtEpoch) {
      const checkRes = LiveSessionStore.checkAndAutoEndExpiredSession(workingData, email, {
        actorEmail: email,
        studentName: this.context.getStudentDisplayName?.(email) || ''
      }, 4);
      if (checkRes.autoEnded) {
        workingData = checkRes.roadmap;
        this.context.saveRoadmap(email, workingData);
        this.context.syncStudentEventsToCloud?.(email, workingData.student_schedule?.generatedEvents || []);
      }
    }

    const normalized = LiveSessionStore.normalizeStudentRoadmap(workingData, email);
    const schedule = normalized.student_schedule || { meetLink: '', weeklySlots: [], generatedEvents: [] };

    // Tự động đồng bộ buổi lên lịch nếu HS đã điền weeklySlots từ trước nhưng chưa có generatedEvents
    if ((schedule.weeklySlots || []).length > 0 && (schedule.generatedEvents || []).length === 0) {
      LiveSessionStore.syncRecurringEvents(normalized, email, this.context.getStudentDisplayName?.(email) || '', {
        effectiveFrom: schedule.effectiveFrom || LiveSessionStore.getTodayDateKey(),
        weeksAhead: 12
      });
      this.context.saveRoadmap(email, normalized);
      this.context.syncStudentEventsToCloud?.(email, normalized.student_schedule.generatedEvents || []);
    }

    const active = normalized.active_session;
    const isAdmin = !!(this.context.isRealAdmin?.() || this.context.checkIsAdmin?.());
    const nextSes = LiveSessionStore.getNextEffectiveSession(normalized, new Date(), 0);
    const reminder = LiveSessionStore.getUpcomingReminderInfo(normalized, new Date());
    const cloudTuition = this.context?.scheduleTuitionMgr?.cachedTuition || null;
    const stats = LiveSessionStore.getUnifiedSessionStats(normalized, cloudTuition);
    const auditLogs = Array.isArray(normalized.session_audit_log) ? normalized.session_audit_log : [];

    // Banner nhắc nhở trước 1 giờ (điều chỉnh tự động theo lịch đã dời/đổi/học bù)
    const reminderBannerHtml = (reminder.shouldRemind && !active) ? `
      <div class="live-reminder-banner">
        <div class="live-reminder-left">
          <span class="live-reminder-bell">⏰</span>
          <div style="min-width:0;">
            <div class="live-reminder-title">
              ${reminder.isLate
                ? `ĐÃ ĐẾN GIỜ HỌC LÚC ${this.escapeHtml(reminder.event?.startTime || '')}!`
                : (reminder.minutesUntilStart <= 5
                    ? `SẮP VÀO HỌC NGAY (${this.escapeHtml(reminder.event?.startTime || '')})!`
                    : `CÒN ${reminder.minutesUntilStart} PHÚT NỮA ĐẾN GIỜ HỌC (${this.escapeHtml(reminder.event?.startTime || '')})!`)}
            </div>
            <div class="live-reminder-sub">
              ${reminder.event?.isMakeup ? '🔄 Buổi học bù / đã dời lịch • ' : ''}Em nhớ bấm <b>"Bắt đầu buổi học"</b> khi vào lớp để hệ thống ghi nhận bài làm và tính đủ buổi học nhé!
            </div>
          </div>
        </div>
        <div class="live-reminder-actions">
          ${schedule.meetLink ? `
            <a href="${this.escapeHtml(schedule.meetLink)}" target="_blank" rel="noopener" class="live-hub-btn live-hub-btn-blue">
              🎥 Vào Meet
            </a>
          ` : ''}
          <button type="button" onclick="window.curriculumUI.liveClassHub.handleStartSession('${email}')" class="live-hub-btn live-hub-btn-green">
            ▶ Bắt đầu ngay
          </button>
        </div>
      </div>
    ` : '';

    // 3 thẻ tổng quan thống nhất: Lộ trình (đếm ngược) + Học phí + Buổi kế tiếp
    const roadmapCardHtml = stats.roadmapTotal > 0 ? `
      <div class="live-stat-card live-stat-roadmap">
        <div class="live-stat-label">🗺️ ĐẾM NGƯỢC LỘ TRÌNH</div>
        <div class="live-stat-value">Còn <b>${stats.roadmapRemaining}</b> / ${stats.roadmapTotal} buổi</div>
        <div class="live-stat-bar"><div class="live-stat-bar-fill" style="width:${stats.roadmapPercent}%;"></div></div>
        <div class="live-stat-sub">Đã hoàn thành ${stats.totalCompleted} buổi (${stats.roadmapPercent}%)</div>
      </div>
    ` : `
      <div class="live-stat-card live-stat-roadmap">
        <div class="live-stat-label">🗺️ TIẾN ĐỘ BUỔI HỌC</div>
        <div class="live-stat-value">Đã học <b>${stats.totalCompleted}</b> buổi</div>
        <div class="live-stat-sub">Tự động cộng khi bấm Bắt đầu → Kết thúc</div>
      </div>
    `;

    const tuitionCardHtml = `
      <div class="live-stat-card ${stats.isTuitionAlert ? 'live-stat-alert' : 'live-stat-tuition'}">
        <div class="live-stat-label">💰 GÓI HỌC PHÍ (${this.escapeHtml(stats.packageName)})</div>
        <div class="live-stat-value">
          ${stats.paidSessions > 0
            ? `${stats.isTuitionAlert ? '⚠️ ' : ''}Còn <b>${stats.remainingTuition}</b> / ${stats.paidSessions} buổi`
            : `Tổng đã chốt: <b>${stats.totalCompleted}</b> buổi`}
        </div>
        <div class="live-stat-sub">
          ${stats.isTuitionAlert
            ? 'Sắp hết gói — chuẩn bị gia hạn học phí'
            : `Đã học ${stats.totalCompleted} buổi${stats.delta !== 0 ? ` (Admin bù trừ ${stats.delta > 0 ? `+${stats.delta}` : stats.delta})` : ''}`}
        </div>
      </div>
    `;

    const nextSessionCardHtml = `
      <div class="live-stat-card live-stat-next">
        <div class="live-stat-label">📅 BUỔI HỌC KẾ TIẾP</div>
        <div class="live-stat-value" style="font-size:13.5px;">
          ${nextSes ? this.escapeHtml(nextSes.displayLabel) : 'Chưa đăng ký lịch học'}
        </div>
        <div class="live-stat-sub">
          ${nextSes?.event?.isMakeup
            ? '🟠 Đã cập nhật theo lịch dời / học bù'
            : ((schedule.weeklySlots || []).length > 0 ? `Lịch cố định: ${schedule.weeklySlots.length} buổi/tuần` : 'Bấm "Điền lịch học" để hiện ngay lên Lịch')}
        </div>
      </div>
    `;

    const delayInfo = LiveSessionStore.getDelaySummary(normalized);
    const delayBadgeText = delayInfo.totalDelayDaysAdded > 0
      ? `Chậm ${delayInfo.consecutiveStrikes}/3 • +${delayInfo.totalDelayDaysAdded} ngày`
      : (delayInfo.consecutiveStrikes > 0
          ? `Cảnh báo ${delayInfo.consecutiveStrikes}/3 (tồn ~${delayInfo.pendingDelayDays} ngày)`
          : `Đúng tiến độ (0/3)`);

    const adminControlsHtml = isAdmin ? `
      <div class="live-admin-bar">
        <span style="font-size:12px; font-weight:800; color:#78350F;">🛠️ Admin học phí (bù trừ: ${stats.delta >= 0 ? `+${stats.delta}` : stats.delta}):</span>
        <button type="button" onclick="window.curriculumUI.scheduleTuitionMgr.promptAdminAdjustTuition('${email}', 1)" class="live-mini-btn live-mini-green">+1 buổi</button>
        <button type="button" onclick="window.curriculumUI.scheduleTuitionMgr.promptAdminAdjustTuition('${email}', -1)" class="live-mini-btn live-mini-red">-1 buổi</button>
        <button type="button" onclick="window.curriculumUI.scheduleTuitionMgr.openAuditLogModal('${email}')" class="live-mini-btn live-mini-blue">📜 Nhật ký (${auditLogs.length})</button>
        <button type="button" onclick="window.curriculumUI.liveClassHub.promptAdminSetMeetLink('${email}')" class="live-mini-btn live-mini-neutral">🔗 ${schedule.meetLink ? 'Sửa link Meet' : 'Cài link Meet'}</button>
        <span style="width:100%; height:1px; background:rgba(120,53,15,0.12); margin:2px 0;"></span>
        <span style="font-size:12px; font-weight:800; color:${delayInfo.consecutiveStrikes >= 2 || delayInfo.totalDelayDaysAdded > 0 ? '#B91C1C' : '#0F172A'};">⏳ Tiến độ 3 nấc: <b>${delayBadgeText}</b></span>
        <button type="button" onclick="window.curriculumUI.liveClassHub.promptAdminRecordDelay('${email}', 'incomplete_hw')" class="live-mini-btn live-mini-red">⚠️ Thiếu bài (+1 nấc)</button>
        <button type="button" onclick="window.curriculumUI.liveClassHub.promptAdminRecordDelay('${email}', 'absent')" class="live-mini-btn live-mini-neutral">🚫 Nghỉ buổi (+1 nấc)</button>
        ${delayInfo.consecutiveStrikes > 0 ? `<button type="button" onclick="window.curriculumUI.liveClassHub.handleAdminResetDelay('${email}')" class="live-mini-btn live-mini-green">✅ Đã bù kịp</button>` : ''}
        ${delayInfo.latestParentNotice ? `<button type="button" onclick="window.curriculumUI.liveClassHub.copyLatestDelayNotice('${email}')" class="live-mini-btn live-mini-blue">📋 Copy báo PH</button>` : ''}
      </div>
    ` : (delayInfo.consecutiveStrikes > 0 || delayInfo.totalDelayDaysAdded > 0 ? `
      <div class="live-admin-bar" style="background:#FEF2F2; border-color:#FCA5A5;">
        <span style="font-size:12px; font-weight:900; color:#991B1B;">⏳ Cảnh báo tiến độ: ${delayBadgeText}${delayInfo.consecutiveStrikes < 3 ? ' — Em hãy làm bù sớm để không bị cộng ngày vào lộ trình nhé!' : ''}</span>
      </div>
    ` : '');

    const slotsChipsHtml = (schedule.weeklySlots || []).length > 0
      ? schedule.weeklySlots.map(s => `
          <span class="live-slot-chip">
            📅 ${LiveSessionStore.getVietnameseDayName(s.dayOfWeek)} • ${this.escapeHtml(s.time)} (${s.durationMins || 90}p)
          </span>
        `).join('')
      : `<span class="live-slot-chip live-slot-chip-warn">⚠️ Chưa điền lịch học cố định — bấm "Điền lịch học" để hiện ngay trên Lịch và bật nhắc trước 1 tiếng!</span>`;

    const scheduleEditorHtml = this.scheduleEditorOpen ? `
      <div class="live-schedule-editor">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
          <b style="font-size:13.5px; color:#1E3A8A;">📅 ĐĂNG KÝ / ĐỔI LỊCH HỌC CỐ ĐỊNH HÀNG TUẦN</b>
          <button type="button" onclick="window.curriculumUI.liveClassHub.addDraftSlot()" class="live-mini-btn live-mini-blue">+ Thêm buổi/tuần</button>
        </div>

        <div style="background:#EFF6FF; border:1.5px solid #BFDBFE; border-radius:10px; padding:9px 12px; margin-bottom:10px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
          <label style="font-size:12.5px; font-weight:800; color:#1E40AF;">
            📆 Áp dụng lịch này kể từ ngày (các buổi trước ngày này giữ nguyên):
          </label>
          <input type="date" value="${this.escapeHtml(this.draftEffectiveFrom || LiveSessionStore.getTodayDateKey())}" onchange="window.curriculumUI.liveClassHub.updateDraftEffectiveFrom(this.value)" style="padding:6px 10px; border-radius:8px; border:1.5px solid #60A5FA; font-weight:800; font-size:13px; font-family:inherit; background:#FFFFFF;">
        </div>

        <div style="display:flex; flex-direction:column; gap:8px;">
          ${this.draftSlots.map((slot, idx) => `
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; background:#FFFFFF; padding:8px 10px; border-radius:10px; border:1.5px solid #E2E8F0;">
              <select onchange="window.curriculumUI.liveClassHub.updateDraftSlotField(${idx}, 'dayOfWeek', this.value)" style="padding:6px 10px; border-radius:8px; border:1.5px solid #CBD5E1; font-weight:700; font-size:13px; font-family:inherit;">
                ${DAY_OPTIONS.map(d => `<option value="${d.val}" ${Number(slot.dayOfWeek) === d.val ? 'selected' : ''}>${d.label}</option>`).join('')}
              </select>
              <input type="time" value="${this.escapeHtml(slot.time || '19:30')}" onchange="window.curriculumUI.liveClassHub.updateDraftSlotField(${idx}, 'time', this.value)" style="padding:6px 10px; border-radius:8px; border:1.5px solid #CBD5E1; font-weight:700; font-size:13px; font-family:inherit;">
              <label style="font-size:12px; font-weight:700; color:#475569; display:inline-flex; align-items:center; gap:4px;">
                Thời lượng:
                <input type="number" min="30" max="240" step="15" value="${slot.durationMins || 90}" onchange="window.curriculumUI.liveClassHub.updateDraftSlotField(${idx}, 'durationMins', this.value)" style="width:68px; padding:5px 8px; border-radius:8px; border:1.5px solid #CBD5E1; font-weight:700; font-size:12.5px; font-family:inherit;"> phút
              </label>
              <button type="button" onclick="window.curriculumUI.liveClassHub.removeDraftSlot(${idx})" style="margin-left:auto; background:#FEE2E2; color:#DC2626; border:none; padding:5px 10px; border-radius:7px; font-weight:800; font-size:12px; cursor:pointer;">✕</button>
            </div>
          `).join('')}
        </div>
        <div style="margin-top:12px; display:flex; gap:8px; justify-content:flex-end; flex-wrap:wrap;">
          <button type="button" onclick="window.curriculumUI.liveClassHub.toggleScheduleEditor('${email}')" class="live-hub-btn live-hub-btn-white">Đóng</button>
          <button type="button" onclick="window.curriculumUI.liveClassHub.saveScheduleEditor('${email}')" class="live-hub-btn live-hub-btn-green">💾 Lưu & Hiện ngay trên Lịch</button>
        </div>
      </div>
    ` : '';

    const activeWorkspaceHtml = active ? this.renderActiveSessionWorkspace(email, active) : '';

    const progressText = stats.roadmapTotal > 0
      ? `Tiến độ: ${stats.totalCompleted}/${stats.roadmapTotal} buổi`
      : `Đã học ${stats.totalCompleted} buổi`;

    const tuitionText = stats.paidSessions > 0
      ? `Gói học phí: còn ${stats.remainingTuition}/${stats.paidSessions} buổi`
      : `Tổng đã chốt: ${stats.totalCompleted} buổi`;

    const cleanAdminBarHtml = isAdmin ? `
      <div style="margin-top:12px; padding-top:10px; border-top:1.5px solid var(--border, #E5E5E5); display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
        <span style="font-size:12px; font-weight:700; color:var(--text-muted, #777777);">
          Học phí (bù trừ: <b style="color:var(--text-strong, #2B2B2B);">${stats.delta >= 0 ? `+${stats.delta}` : stats.delta}</b>)
        </span>
        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
          <button type="button" data-keep-color onclick="window.curriculumUI.scheduleTuitionMgr.promptAdminAdjustTuition('${email}', 1)" style="background:#58CC02; color:#FFFFFF; border:none; padding:5px 10px; border-radius:8px; font-size:12px; font-weight:800; cursor:pointer; font-family:inherit;">+1 buổi</button>
          <button type="button" data-keep-color onclick="window.curriculumUI.scheduleTuitionMgr.promptAdminAdjustTuition('${email}', -1)" style="background:#FF4B4B; color:#FFFFFF; border:none; padding:5px 10px; border-radius:8px; font-size:12px; font-weight:800; cursor:pointer; font-family:inherit;">-1 buổi</button>
          <button type="button" onclick="window.curriculumUI.scheduleTuitionMgr.openAuditLogModal('${email}')" style="background:var(--bg-subtle, #F7F7F7); color:var(--text-strong, #4B4B4B); border:1.5px solid var(--border, #E5E5E5); padding:4px 10px; border-radius:8px; font-size:12px; font-weight:800; cursor:pointer; font-family:inherit;">Nhật ký (${auditLogs.length})</button>
          <button type="button" onclick="window.curriculumUI.liveClassHub.openSkillTargetsModal('${email}')" style="background:#DDF4FF; color:#1899D6; border:1.5px solid #1CB0F6; padding:4px 10px; border-radius:8px; font-size:12px; font-weight:800; cursor:pointer; font-family:inherit;">🎯 Mục tiêu kỹ năng</button>
          <button type="button" onclick="window.curriculumUI.liveClassHub.promptAdminSetMeetLink('${email}')" style="background:var(--bg-subtle, #F7F7F7); color:var(--text-strong, #4B4B4B); border:1.5px solid var(--border, #E5E5E5); padding:4px 10px; border-radius:8px; font-size:12px; font-weight:800; cursor:pointer; font-family:inherit;">🔗 ${schedule.meetLink ? 'Sửa link Meet' : 'Cài link Meet'}</button>
        </div>
      </div>
    ` : '';

    const hasWeeklySchedule = (schedule.weeklySlots || []).length > 0;
    const grabMapHtml = this.renderGrabProgressMapCard(email, normalized, isAdmin, cloudTuition);

    return `
      <div style="background:${active ? 'var(--duo-red-bg, #FFF5F5)' : 'var(--bg-card, #FFFFFF)'}; border:2px solid ${active ? '#FF4B4B' : 'var(--border, #E5E5E5)'}; border-bottom:4px solid ${active ? '#EA2B2B' : 'var(--border-dark, #CECECE)'}; border-radius:18px; padding:16px 18px; margin-bottom:16px;">
        ${reminderBannerHtml}

        <!-- THẺ GỌN DUY NHẤT: BUỔI HỌC TIẾP THEO + 1 NÚT CHÍNH THEO TRẠNG THÁI -->
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
          <div style="min-width:220px; flex:1;">
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              ${active ? `
                <span data-keep-color style="background:#FF4B4B; color:#FFFFFF; font-size:12px; font-weight:900; padding:3px 10px; border-radius:999px;">🔴 Đang học buổi #${active.sessionNumber}</span>
                <span id="liveSessionElapsedBadge" style="font-size:12.5px; font-weight:800; color:#FF4B4B;">${this.escapeHtml(this.formatActiveElapsedText(active.startedAtEpoch))}</span>
              ` : `
                <span style="font-size:15.5px; font-weight:900; color:var(--text-strong, #2B2B2B);">
                  📅 Buổi học tiếp theo: <span style="color:#1CB0F6;">${nextSes ? this.escapeHtml(nextSes.displayLabel) : 'Chưa cài lịch học'}</span>
                </span>
              `}
            </div>
            <div style="margin-top:5px; font-size:12.5px; font-weight:700; color:var(--text-muted, #777777); display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <span>${progressText}</span>
              <span>•</span>
              <span style="${stats.isTuitionAlert ? 'color:#FF4B4B; font-weight:800;' : ''}">${stats.isTuitionAlert ? '⚠️ ' : ''}${tuitionText}</span>
            </div>
          </div>

          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            ${schedule.meetLink ? `
              <a href="${this.escapeHtml(schedule.meetLink)}" target="_blank" rel="noopener" data-keep-color style="background:#1CB0F6; color:#FFFFFF; border:none; border-bottom:4px solid #1899D6; padding:9px 15px; border-radius:13px; font-weight:800; font-size:13px; text-decoration:none; display:inline-flex; align-items:center; gap:6px;">
                🎥 Vào Meet
              </a>
            ` : ''}
            ${!active && !hasWeeklySchedule ? `
              <button type="button" data-keep-color onclick="window.curriculumUI.liveClassHub.toggleScheduleEditor('${email}')" style="background:#1CB0F6; color:#FFFFFF; border:none; border-bottom:4px solid #1899D6; padding:10px 18px; border-radius:13px; font-weight:900; font-size:13.5px; cursor:pointer; font-family:inherit; display:inline-flex; align-items:center; gap:6px;">
                📅 Điền lịch học
              </button>
            ` : ''}
            ${!active && hasWeeklySchedule ? `
              <button type="button" data-keep-color onclick="window.curriculumUI.liveClassHub.handleStartSession('${email}')" style="background:#58CC02; color:#FFFFFF; border:none; border-bottom:4px solid #46A302; padding:10px 18px; border-radius:13px; font-weight:900; font-size:13.5px; cursor:pointer; font-family:inherit; display:inline-flex; align-items:center; gap:6px;">
                ▶ Bắt đầu buổi học
              </button>
            ` : ''}
            ${(normalized?.live_cycles || []).length > 0 ? `
              <button type="button" onclick="window.curriculumUI.liveClassHub.openLatestCycleReceipt('${email}')" style="background:var(--bg-card, #FFFFFF); color:#1899D6; border:2px solid #84D8FF; border-bottom:4px solid #1CB0F6; padding:9px 14px; border-radius:13px; font-weight:900; font-size:13px; cursor:pointer; font-family:inherit; display:inline-flex; align-items:center; gap:6px;" title="Xuất lại ảnh PNG hoặc Copy Zalo mới nhất sau khi chỉnh sửa">
                📸 Xuất ảnh / Zalo
              </button>
            ` : ''}
            <details style="position:relative;">
              <summary style="list-style:none; background:var(--bg-card, #FFFFFF); color:var(--text-strong, #4B4B4B); border:2px solid var(--border, #E5E5E5); border-bottom:4px solid var(--border-dark, #CECECE); padding:8px 12px; border-radius:13px; font-weight:900; font-size:14px; cursor:pointer; user-select:none;">⋯</summary>
              <div style="position:absolute; right:0; top:calc(100% + 6px); min-width:210px; background:var(--bg-card, #FFFFFF); border:2px solid var(--border, #E5E5E5); border-bottom:4px solid var(--border-dark, #CECECE); border-radius:14px; padding:6px; z-index:999; box-shadow:0 10px 24px rgba(0,0,0,0.18); display:flex; flex-direction:column; gap:4px;">
                ${!active && !hasWeeklySchedule ? `
                  <button type="button" onclick="window.curriculumUI.liveClassHub.handleStartSession('${email}')" style="background:transparent; border:none; padding:9px 11px; border-radius:9px; text-align:left; font-size:13px; font-weight:700; color:#58CC02; cursor:pointer; font-family:inherit;">
                    ▶ Bắt đầu buổi học ngay
                  </button>
                ` : ''}
                <button type="button" onclick="window.toggleStudentCalendar && window.toggleStudentCalendar()" style="background:transparent; border:none; padding:9px 11px; border-radius:9px; text-align:left; font-size:13px; font-weight:700; color:var(--text-strong, #2B2B2B); cursor:pointer; font-family:inherit;">
                  📅 Xem lịch & Dời lịch
                </button>
                <button type="button" onclick="window.curriculumUI.liveClassHub.toggleScheduleEditor('${email}')" style="background:transparent; border:none; padding:9px 11px; border-radius:9px; text-align:left; font-size:13px; font-weight:700; color:var(--text-strong, #2B2B2B); cursor:pointer; font-family:inherit;">
                  ✏️ ${hasWeeklySchedule ? 'Đổi lịch cố định' : 'Điền lịch học cố định'}
                </button>
              </div>
            </details>
          </div>
        </div>

        ${cleanAdminBarHtml}
        ${scheduleEditorHtml}
        ${activeWorkspaceHtml}
      </div>
      ${grabMapHtml}
    `;
  }

  renderActiveSessionWorkspace(email, active) {
    const autoCaptured = this.getAutoCapturedInClassAttempts(email, active.startedAtEpoch);
    const hwDraft = active.hwDraft || { deadlineLocal: '', noHomework: false, items: [] };
    const items = Array.isArray(hwDraft.items) ? hwDraft.items : [];
    const deadlineReadable = hwDraft.deadlineLocal
      ? LiveSessionStore.formatDateTimeVN(new Date(hwDraft.deadlineLocal))
      : 'Chưa chọn hạn cuối';

    const categoriesHtml = HOMEWORK_FORM_CATEGORIES.map(cat => {
      const catItems = items.filter(it => it.category === cat.key);
      const rowsHtml = catItems.map(it => {
        const rt = ['forward', 'boost', 'loop'].includes(it.routeType) ? it.routeType : 'forward';
        const routeSelectHtml = `
          <select onchange="window.curriculumUI.liveClassHub.updateHomeworkItemField('${email}', '${it.id}', 'routeType', this.value)" style="padding:5px 8px; border-radius:8px; border:1.5px solid ${rt === 'loop' ? '#FF4B4B' : (rt === 'boost' ? '#F59E0B' : '#58CC02')}; background:${rt === 'loop' ? '#FFDFE0' : (rt === 'boost' ? '#FFF5D1' : '#D7FFB8')}; color:${rt === 'loop' ? '#B91C1C' : (rt === 'boost' ? '#9A6700' : '#2F6F00')}; font-weight:800; font-size:11.5px; font-family:inherit; cursor:pointer;">
            <option value="forward" ${rt === 'forward' ? 'selected' : ''}>🟢 Đi tiếp</option>
            <option value="boost" ${rt === 'boost' ? 'selected' : ''}>🟡 Tăng cường</option>
            <option value="loop" ${rt === 'loop' ? 'selected' : ''}>🔄 Vòng lại</option>
          </select>
        `;
        const reasonInputHtml = (rt === 'boost' || rt === 'loop') ? `
          <div style="width:100%; margin-top:4px;">
            <input type="text" value="${this.escapeHtml(it.routeReason || '')}" placeholder="${rt === 'loop' ? '🔄 Lý do cần vòng lại củng cố (hiển thị cho phụ huynh)...' : '🟡 Lý do học thêm / tăng cường (hiển thị cho phụ huynh)...'}" onchange="window.curriculumUI.liveClassHub.updateHomeworkItemField('${email}', '${it.id}', 'routeReason', this.value)" style="width:100%; box-sizing:border-box; padding:5px 10px; border:1.5px dashed ${rt === 'loop' ? '#F87171' : '#F59E0B'}; border-radius:8px; font-size:12px; font-weight:700; background:#FFFFFF; color:#2B2B2B;">
          </div>
        ` : '';

        if (it.mode === 'web') {
          return `
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; background:#F0FDF4; border:1.5px solid #86EFAC; border-radius:10px; padding:7px 10px;">
              ${routeSelectHtml}
              <span style="font-family:monospace; font-size:11px; font-weight:900; background:#15803D; color:white; padding:2px 6px; border-radius:5px;">${this.escapeHtml(it.nodeId || 'WEB')}</span>
              <span style="font-size:13px; font-weight:800; color:#166534; flex:1; min-width:150px;">${this.escapeHtml(it.title)}</span>
              <input type="text" value="${this.escapeHtml(it.detail || '')}" placeholder="Ghi chú thêm (nếu có)..." onchange="window.curriculumUI.liveClassHub.updateHomeworkItemField('${email}', '${it.id}', 'detail', this.value)" style="flex:1; min-width:130px; padding:5px 9px; border:1.5px solid #BBF7D0; border-radius:8px; font-size:12px; font-weight:700;">
              <button type="button" onclick="window.curriculumUI.liveClassHub.removeHomeworkItem('${email}', '${it.id}')" style="background:#FEE2E2; color:#DC2626; border:none; padding:4px 8px; border-radius:6px; font-weight:900; cursor:pointer;">✕</button>
              ${reasonInputHtml}
            </div>
          `;
        }
        return `
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; background:#FAF5FF; border:1.5px solid #D8B4FE; border-radius:10px; padding:7px 10px;">
            ${routeSelectHtml}
            <span style="font-size:11px; font-weight:900; background:#7E22CE; color:white; padding:2px 6px; border-radius:5px;">NGOÀI WEB</span>
            <input type="text" value="${this.escapeHtml(it.title || '')}" placeholder="${this.escapeHtml(cat.placeholder)}" onchange="window.curriculumUI.liveClassHub.updateHomeworkItemField('${email}', '${it.id}', 'title', this.value)" style="flex:2; min-width:190px; padding:6px 10px; border:1.5px solid #E9D5FF; border-radius:8px; font-size:12.5px; font-weight:700;">
            <input type="text" value="${this.escapeHtml(it.url || '')}" placeholder="Link ngoài (nếu có)..." onchange="window.curriculumUI.liveClassHub.updateHomeworkItemField('${email}', '${it.id}', 'url', this.value)" style="flex:1; min-width:130px; padding:6px 10px; border:1.5px solid #E9D5FF; border-radius:8px; font-size:12px; font-weight:700;">
            <button type="button" onclick="window.curriculumUI.liveClassHub.removeHomeworkItem('${email}', '${it.id}')" style="background:#FEE2E2; color:#DC2626; border:none; padding:4px 8px; border-radius:6px; font-weight:900; cursor:pointer;">✕</button>
            ${reasonInputHtml}
          </div>
        `;
      }).join('');

      return `
        <div style="background:#FFFFFF; border:1.5px solid #E2E8F0; border-radius:12px; padding:10px 12px;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
            <div style="font-size:13px; font-weight:900; color:#1E293B;">
              ${cat.icon} ${cat.label} ${catItems.length > 0 ? `<span style="background:#DCFCE7; color:#15803D; font-size:11px; padding:1px 7px; border-radius:999px; margin-left:4px;">${catItems.length} mục</span>` : ''}
            </div>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button type="button" onclick="window.curriculumUI.liveClassHub.openWebPickerForCategory('${email}', '${cat.key}')" style="background:#E0F2FE; color:#0369A1; border:1px solid #7DD3FC; padding:4px 10px; border-radius:8px; font-weight:900; font-size:11.5px; cursor:pointer;">🎯 Chọn từ kho web</button>
              <button type="button" onclick="window.curriculumUI.liveClassHub.addManualHomeworkItem('${email}', '${cat.key}')" style="background:#F3E8FF; color:#7E22CE; border:1px solid #D8B4FE; padding:4px 10px; border-radius:8px; font-weight:900; font-size:11.5px; cursor:pointer;">✍️ + Tự điền</button>
            </div>
          </div>
          ${rowsHtml ? `<div style="margin-top:8px; display:flex; flex-direction:column; gap:6px;">${rowsHtml}</div>` : ''}
        </div>
      `;
    }).join('');

    return `
      <div style="margin-top:16px; border-top:2px dashed #86EFAC; padding-top:16px; display:flex; flex-direction:column; gap:14px;">
        <!-- PHẦN 1: GHI CHÉP TRONG BUỔI HỌC (SONG SONG WEB AUTO-CAPTURE + HS TỰ ĐIỀN) -->
        <div style="background:#F0FDF4; border:2px solid #86EFAC; border-radius:16px; padding:14px;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
            <div style="font-size:14px; font-weight:900; color:#166534;">
              🟢 BUỔI HỌC #${active.sessionNumber} ĐANG DIỄN RA (Bắt đầu: ${this.escapeHtml(LiveSessionStore.formatDateTimeVN(active.startedAt))})
            </div>
            <button type="button" onclick="window.curriculumUI.render()" style="background:#FFFFFF; color:#15803D; border:1.5px solid #86EFAC; padding:4px 10px; border-radius:8px; font-weight:800; font-size:11.5px; cursor:pointer;">🔄 Cập nhật bài vừa làm</button>
          </div>

          <!-- Tự động bắt bài làm trên web -->
          <div style="background:#FFFFFF; border:1.5px solid #BBF7D0; border-radius:12px; padding:10px 12px; margin-bottom:10px;">
            <div style="font-size:12px; font-weight:900; color:#15803D; margin-bottom:5px;">⚡ BÀI ĐÃ LÀM TRÊN WEB TRONG BUỔI NÀY (TỰ ĐỘNG GHI NHẬN: ${autoCaptured.length} bài)</div>
            ${autoCaptured.length === 0
              ? '<div style="font-size:12px; color:#64748B; font-weight:700;">Chưa có bài nộp mới trên web từ lúc bấm Bắt đầu. Khi em làm bài trên web, hệ thống sẽ tự liệt kê tại đây.</div>'
              : autoCaptured.map(a => `<div style="font-size:12.5px; font-weight:800; color:#166534; padding:2px 0;">✓ ${this.escapeHtml(a.testTitle || a.nodeId)} — <b style="color:#0369A1;">${this.escapeHtml(a.score || 'Hoàn thành')}</b> <span style="color:#64748B; font-size:11px;">(${this.escapeHtml(a.timestamp || '')})</span></div>`).join('')
            }
          </div>

          <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(260px, 1fr)); gap:10px;">
            <div>
              <label style="font-size:12px; font-weight:900; color:#166534; display:block; margin-bottom:4px;">📝 Kiến thức đã học & Lỗi sai thầy sửa trong buổi:</label>
              <textarea rows="3" placeholder="Ghi lại cấu trúc, từ vựng, mẹo làm bài hoặc lỗi sai thầy vừa chỉ..." oninput="window.curriculumUI.liveClassHub.saveActiveNotesField('${email}', 'inClassLearnedNotes', this.value)" style="width:100%; box-sizing:border-box; padding:9px 11px; border:1.5px solid #86EFAC; border-radius:10px; font-family:inherit; font-size:13px; font-weight:600; resize:vertical;">${this.escapeHtml(active.inClassLearnedNotes || '')}</textarea>
            </div>
            <div>
              <label style="font-size:12px; font-weight:900; color:#166534; display:block; margin-bottom:4px;">📂 Bài làm ngoài web / Bài thử nghiệm trong buổi:</label>
              <textarea rows="3" placeholder="Ghi các bài làm ở file PDF/Docs/YouTube ngoài web trong buổi này..." oninput="window.curriculumUI.liveClassHub.saveActiveNotesField('${email}', 'inClassManualWork', this.value)" style="width:100%; box-sizing:border-box; padding:9px 11px; border:1.5px solid #86EFAC; border-radius:10px; font-family:inherit; font-size:13px; font-weight:600; resize:vertical;">${this.escapeHtml(active.inClassManualWork || '')}</textarea>
            </div>
          </div>
        </div>

        <!-- PHẦN 2: FORM CHỐT BÀI TẬP VỀ NHÀ (KIỂU GOOGLE FORM CÓ SẴN ĐẦU MỤC) -->
        <div style="background:#FFFBEB; border:2px solid #FCD34D; border-radius:16px; padding:14px;">
          <div style="font-size:14.5px; font-weight:900; color:#92400E; margin-bottom:10px;">
            📋 FORM CHỐT BÀI TẬP VỀ NHÀ TRƯỚC KHI KẾT THÚC BUỔI HỌC
          </div>

          <!-- Khung Hạn Cuối Chung -->
          <div style="background:#FFFFFF; border:1.5px solid #FDE68A; border-radius:12px; padding:10px 12px; margin-bottom:12px; display:flex; flex-wrap:wrap; gap:12px; align-items:center; justify-content:space-between;">
            <div style="display:flex; flex-direction:column; gap:3px;">
              <label style="font-size:12px; font-weight:900; color:#B45309;">⏰ Hạn cuối nộp toàn bộ BTVN (Bắt đầu buổi học kế tiếp):</label>
              <div id="liveHwDeadlineReadable" style="font-size:13px; font-weight:900; color:#DC2626;">${this.escapeHtml(deadlineReadable)}</div>
            </div>
            <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
              <input type="datetime-local" value="${this.escapeHtml(hwDraft.deadlineLocal || '')}" onchange="window.curriculumUI.liveClassHub.saveActiveDeadline('${email}', this.value)" style="padding:7px 10px; border:2px solid #F59E0B; border-radius:10px; font-weight:800; font-size:13px; color:#1E293B;">
              <label style="display:inline-flex; align-items:center; gap:6px; font-size:12px; font-weight:800; color:#475569; cursor:pointer; background:#F1F5F9; padding:7px 10px; border-radius:9px;">
                <input type="checkbox" ${hwDraft.noHomework ? 'checked' : ''} onchange="window.curriculumUI.liveClassHub.toggleNoHomework('${email}', this.checked)">
                Buổi này không có BTVN
              </label>
            </div>
          </div>

          ${!hwDraft.noHomework ? `
            <div style="display:flex; flex-direction:column; gap:8px;">
              ${categoriesHtml}
            </div>
          ` : `
            <div style="background:#FFFFFF; border:1.5px dashed #CBD5E1; border-radius:10px; padding:12px; text-align:center; font-size:13px; font-weight:800; color:#64748B;">
              ✅ Đã đánh dấu buổi này không có bài tập về nhà.
            </div>
          `}

          <div style="margin-top:14px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
            <button type="button" onclick="window.curriculumUI.liveClassHub.handleCancelSession('${email}')" style="background:#FFFFFF; color:#DC2626; border:1.5px solid #FCA5A5; padding:9px 14px; border-radius:11px; font-weight:800; font-size:12.5px; cursor:pointer;">
              ✕ Hủy buổi đang mở
            </button>
            <button type="button" onclick="window.curriculumUI.liveClassHub.handleFinishSession('${email}')" style="background:linear-gradient(135deg, #16A34A 0%, #15803D 100%); color:#FFFFFF; border:none; border-bottom:4px solid #166534; padding:11px 22px; border-radius:13px; font-weight:900; font-size:14px; cursor:pointer;">
              🏁 Kết thúc buổi học & Xuất phiếu Zalo (${items.length} mục BTVN)
            </button>
          </div>
        </div>
      </div>
    `;
  }
}
