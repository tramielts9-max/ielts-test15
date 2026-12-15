/**
 * =========================================================================
 * GOOGLE DRIVE STORAGE SERVER MASTER - FULL QUẢN TRỊ ADMIN & TOÀN BỘ HỆ THỐNG
 * TRẠM IELTS - BẢN MASTER TÍCH HỢP HỆ THỐNG LỊCH HỌC NHÓM, HỌC PHÍ
 * & ĐỒNG BỘ TỰ ĐỘNG SANG GOOGLE CALENDAR CỦA ADMIN ("Trạm IELTS - Lịch Dạy")
 *
 * (BẢO LƯU 100% TÍNH NĂNG CŨ + BỔ SUNG:
 *  1. Action "student_sync_schedules": nhận lịch học sinh đăng ký / dời / học bù / Start-End
 *  2. Tự động đồng bộ 1 chiều vào lịch phụ "Trạm IELTS - Lịch Dạy" trên Google Calendar Admin
 *  3. Tự động sửa/xóa sự kiện trên Google Calendar Admin khi HS dời/đổi lịch hoặc Admin xóa lịch
 *  4. Chống đếm trùng học phí giữa buổi Start/End trên web và buổi tick tay cũ của Admin)
 * =========================================================================
 */

const FOLDER_NAME = "IELTS_History_Database";
const SETTINGS_FILE_NAME = "ielts_system_settings.json";
const ACTIVE_STUDENTS_FILE = "active_students_registry.json";
const SCHEDULES_FILE_NAME = "schedules_master.json";       // 📅 File lưu trữ toàn bộ lịch học
const TUITION_FILE_NAME = "student_tuition_registry.json"; // 💰 File lưu trữ gói học phí & số buổi
const ADMIN_GCAL_NAME = "Trạm IELTS - Lịch Dạy";           // 🗓️ Tên lịch phụ trên Google Calendar Admin

// 👑 DANH SÁCH EMAIL CÓ QUYỀN ADMIN TOÀN HỆ THỐNG
const ADMIN_WHITELIST = [
  "tramielts9@gmail.com",
  "dinhnguyenphuc019.2@gmail.com"
];

// 1. Tự động tìm hoặc tạo thư mục gốc trên Google Drive
function getOrCreateFolder() {
  const folders = DriveApp.getFoldersByName(FOLDER_NAME);
  if (folders.hasNext()) {
    return folders.next();
  }
  return DriveApp.createFolder(FOLDER_NAME);
}

// 2. Tiện ích chuẩn hóa tên file theo email
function cleanEmailString(email) {
  return (email || "guest").toLowerCase().trim().replace(/[^a-z0-9@._-]/g, "_");
}

// 3. Tiện ích đọc và ghi file JSON trên Drive
function saveJsonToDrive(folder, fileName, dataObj) {
  const content = JSON.stringify(dataObj, null, 2);
  const files = folder.getFilesByName(fileName);
  if (files.hasNext()) {
    files.next().setContent(content);
  } else {
    folder.createFile(fileName, content, MimeType.PLAIN_TEXT);
  }
}

function getJsonFromDrive(folder, fileName, defaultVal) {
  const files = folder.getFilesByName(fileName);
  if (!files.hasNext()) return defaultVal;
  try {
    const text = files.next().getBlob().getDataAsString("UTF-8");
    return JSON.parse(text) || defaultVal;
  } catch (e) {
    return defaultVal;
  }
}

function checkIsAdminUser(email) {
  if (!email) return false;
  const clean = email.toLowerCase().trim();
  return ADMIN_WHITELIST.map(e => e.toLowerCase().trim()).indexOf(clean) !== -1;
}

// Tiện ích tìm kiếm dự phòng toàn bộ thư mục khi thiếu email
function findAttemptAcrossAllFiles(folder, attemptId) {
  if (!attemptId) return null;
  const files = folder.getFiles();
  while (files.hasNext()) {
    const file = files.next();
    const fName = file.getName();
    if (fName.startsWith("user_") && fName.endsWith(".json")) {
      try {
        const content = file.getBlob().getDataAsString("UTF-8");
        const list = JSON.parse(content || "[]");
        const found = list.find(item => item.id === attemptId);
        if (found) return found;
      } catch (err) {}
    }
  }
  return null;
}

// =========================================================================
// 🗓️ BỘ ĐỒNG BỘ GOOGLE CALENDAR CỦA ADMIN (LỊCH PHỤ "Trạm IELTS - Lịch Dạy")
// =========================================================================
function getOrCreateAdminTeachingCalendar() {
  try {
    const cals = CalendarApp.getCalendarsByName(ADMIN_GCAL_NAME);
    if (cals && cals.length > 0) return cals[0];
    const created = CalendarApp.createCalendar(ADMIN_GCAL_NAME, {
      summary: "Lịch dạy IELTS đồng bộ tự động từ Web Trạm IELTS",
      timeZone: "Asia/Ho_Chi_Minh"
    });
    try { created.setColor("#8B1518"); } catch (e) {}
    return created;
  } catch (err) {
    return null;
  }
}

function parseVnDateTimeForGCal(dateStr, timeStr) {
  const d = String(dateStr || "").split("-");
  const t = String(timeStr || "19:00").split(":");
  if (d.length !== 3) return null;
  const dt = new Date(
    parseInt(d[0], 10),
    parseInt(d[1], 10) - 1,
    parseInt(d[2], 10),
    parseInt(t[0], 10) || 0,
    parseInt(t[1], 10) || 0,
    0
  );
  return isNaN(dt.getTime()) ? null : dt;
}

function deleteEventFromAdminGCal(cal, gcalEventId) {
  if (!cal || !gcalEventId) return;
  try {
    const gEv = cal.getEventById(gcalEventId);
    if (gEv) gEv.deleteEvent();
  } catch (e) {}
}

function syncEventToAdminGCal(cal, ev) {
  if (!cal || !ev || !ev.date) return ev;

  const shouldRemove = ev.status === "rescheduled_out" || ev.status === "excused_absence";
  let existingGCal = null;
  if (ev.googleCalendarEventId) {
    try { existingGCal = cal.getEventById(ev.googleCalendarEventId); } catch (e) {}
  }

  if (shouldRemove) {
    if (existingGCal) {
      try { existingGCal.deleteEvent(); } catch (e) {}
    }
    ev.googleCalendarEventId = "";
    return ev;
  }

  const startDt = parseVnDateTimeForGCal(ev.date, ev.startTime || "19:00");
  const endDt = parseVnDateTimeForGCal(ev.date, ev.endTime || "20:30");
  if (!startDt || !endDt || endDt <= startDt) return ev;

  const prefix = ev.status === "completed"
    ? "✅ "
    : (ev.status === "in_progress"
        ? "🔴 "
        : (ev.isMakeup ? "🟠 [BÙ/DỜI] " : "📘 "));
  const studentLabel = ev.studentName || ev.studentEmail || "Học viên";
  const title = `${prefix}${studentLabel} — ${ev.title || "IELTS"}`;
  const desc = [
    `Học viên: ${studentLabel} (${ev.studentEmail || ""})`,
    `Trạng thái: ${ev.status || "scheduled"}`,
    ev.meetUrl ? `Google Meet: ${ev.meetUrl}` : "",
    ev.notes ? `Ghi chú: ${ev.notes}` : ""
  ].filter(Boolean).join("\n");

  try {
    if (existingGCal) {
      existingGCal.setTitle(title);
      existingGCal.setTime(startDt, endDt);
      existingGCal.setDescription(desc);
      if (ev.meetUrl) existingGCal.setLocation(ev.meetUrl);
    } else {
      const created = cal.createEvent(title, startDt, endDt, {
        description: desc,
        location: ev.meetUrl || ""
      });
      try { created.addPopupReminder(30); } catch (e) {}
      ev.googleCalendarEventId = created.getId();
    }
  } catch (e) {}
  return ev;
}

// Chỉ đếm các buổi completed do Admin tick tay trước đây (không đếm trùng buổi Start/End trên web đã có trong live_session_log)
function countLegacyAdminCompletedSessions(allEvents, studentEmail) {
  const clean = (studentEmail || "").toLowerCase().trim();
  return (allEvents || []).filter(ev => {
    const isMatch = (ev.studentEmail || "").toLowerCase().trim() === clean ||
                    (Array.isArray(ev.studentEmails) && ev.studentEmails.map(x => String(x || "").toLowerCase().trim()).includes(clean));
    if (!isMatch || ev.status !== "completed") return false;
    if (ev.linkedCycleId) return false;
    if (String(ev.source || "").indexOf("student_") === 0) return false;
    return true;
  }).length;
}

// =========================================================================
// XỬ LÝ POST REQUEST (NHẬN VÀ LƯU DỮ LIỆU TỪ TOÀN BỘ HỆ THỐNG TRẠM IELTS)
// =========================================================================
function doPost(e) {
  try {
    const rawData = e.postData ? e.postData.contents : "{}";
    const payload = JSON.parse(rawData);
    const action = payload.action;
    const folder = getOrCreateFolder();

    // ---------------------------------------------------------------------
    // 1. LƯU BÀI NỘP & TỐI ƯU HÓA GHI ĐÈ BẢN NHÁP TỰ LƯU 2 PHÚT
    // ---------------------------------------------------------------------
    if (action === "save_attempt") {
      const attempt = payload.attempt;
      if (!attempt || !attempt.studentEmail) {
        return makeJsonResponse({ success: false, error: "Thiếu dữ liệu bài làm hoặc email học viên" });
      }

      const emailKey = cleanEmailString(attempt.studentEmail);
      const fileName = `user_${emailKey}.json`;
      let history = getJsonFromDrive(folder, fileName, []);

      const isDraft = (attempt.id && attempt.id.startsWith("draft_")) ||
                      attempt.statusTag === "draft_heartbeat" ||
                      payload.tag === "draft_heartbeat" ||
                      (attempt.testTitle && attempt.testTitle.includes("Tự lưu"));

      const isSnapshot = (attempt.id && attempt.id.startsWith("diag_snap_")) ||
                         attempt.statusTag === "official_timed_snapshot" ||
                         payload.tag === "official_timed_snapshot" ||
                         (attempt.testTitle && attempt.testTitle.includes("Snapshot"));

      const baseTestTitle = (attempt.testTitle || "").split('(')[0].trim();

      if (isDraft) {
        const draftIdx = history.findIndex(item => {
          if (!item) return false;
          const sameId = item.id === attempt.id;
          const isOlderDraft = (item.id && item.id.startsWith("draft_")) &&
                               (item.testTitle && item.testTitle.split('(')[0].trim() === baseTestTitle);
          return sameId || isOlderDraft;
        });

        if (draftIdx !== -1) {
          history[draftIdx] = attempt;
        } else {
          history.unshift(attempt);
        }
      }
      else if (isSnapshot) {
        const snapIdx = history.findIndex(item => {
          if (!item) return false;
          const sameId = item.id === attempt.id;
          const isOlderSnap = (item.statusTag === "official_timed_snapshot" || (item.testTitle && item.testTitle.includes("Snapshot"))) &&
                              (item.testTitle && item.testTitle.split('(')[0].trim() === baseTestTitle);
          return sameId || isOlderSnap;
        });

        if (snapIdx !== -1) {
          history[snapIdx] = attempt;
        } else {
          history.unshift(attempt);
        }
      }
      else {
        history = history.filter(item => {
          if (!item) return false;
          const isOldDraftOfThisTest = (item.id && item.id.startsWith("draft_")) &&
                                       (item.testTitle && item.testTitle.split('(')[0].trim() === baseTestTitle);
          return !isOldDraftOfThisTest;
        });

        const existIdx = history.findIndex(item => item.id === attempt.id);
        if (existIdx !== -1) {
          history[existIdx] = attempt;
        } else {
          history.unshift(attempt);
        }
      }

      saveJsonToDrive(folder, fileName, history);
      return makeJsonResponse({ success: true, message: "Đã lưu và chuẩn hóa bài thi thành công", attemptId: attempt.id });
    }

    // ---------------------------------------------------------------------
    // 2. LẤY LỊCH SỬ NỘP BÀI CỦA 1 HỌC VIÊN
    // ---------------------------------------------------------------------
    if (action === "get_history" || action === "get_student_history") {
      const email = payload.studentEmail || payload.email || "";
      if (!email) return makeJsonResponse({ success: false, attempts: [] });

      const emailKey = cleanEmailString(email);
      const history = getJsonFromDrive(folder, `user_${emailKey}.json`, []);
      return makeJsonResponse({ success: true, attempts: history });
    }

    // ---------------------------------------------------------------------
    // 3. XEM LẠI 1 BÀI NỘP CỤ THỂ (TÍCH HỢP TÌM KIẾM DỰ PHÒNG TOÀN DIỆN)
    // ---------------------------------------------------------------------
    if (action === "get_single_attempt") {
      const email = payload.studentEmail || payload.email || "";
      const attemptId = payload.attemptId;
      let target = null;

      if (email && email !== "guest") {
        const emailKey = cleanEmailString(email);
        const history = getJsonFromDrive(folder, `user_${emailKey}.json`, []);
        target = history.find(item => item.id === attemptId);
      }

      if (!target && attemptId) {
        target = findAttemptAcrossAllFiles(folder, attemptId);
      }

      if (target) {
        return makeJsonResponse({ success: true, attempt: target });
      } else {
        return makeJsonResponse({ success: false, error: "Không tìm thấy bài thi tương ứng" });
      }
    }

    // ---------------------------------------------------------------------
    // 4. LƯU & ĐỒNG BỘ LỘ TRÌNH ROADMAP HỌC VIÊN
    // ---------------------------------------------------------------------
    if (action === "save_student_roadmap") {
      const email = payload.studentEmail || payload.email || "";
      const roadmap = payload.roadmap;
      if (!email || !roadmap) {
        return makeJsonResponse({ success: false, error: "Thiếu email hoặc dữ liệu lộ trình" });
      }

      const emailKey = cleanEmailString(email);
      const fileName = `roadmap_${emailKey}.json`;
      saveJsonToDrive(folder, fileName, roadmap);
      return makeJsonResponse({ success: true, message: "Đã đồng bộ lộ trình học tập lên Cloud" });
    }

    if (action === "get_student_roadmap") {
      const email = payload.studentEmail || payload.email || "";
      const emailKey = cleanEmailString(email);
      const roadmap = getJsonFromDrive(folder, `roadmap_${emailKey}.json`, null);
      return makeJsonResponse({ success: true, roadmap: roadmap });
    }

    // ---------------------------------------------------------------------
    // 5. LƯU & KHÔI PHỤC BẢN NHÁP
    // ---------------------------------------------------------------------
    if (action === "save_draft") {
      const email = payload.studentEmail || payload.email || "";
      const draftKey = payload.draftKey || "default_draft";
      const draftContent = payload.draftData || {};

      const emailKey = cleanEmailString(email);
      const fileName = `drafts_${emailKey}.json`;
      let allDrafts = getJsonFromDrive(folder, fileName, {});
      allDrafts[draftKey] = draftContent;

      saveJsonToDrive(folder, fileName, allDrafts);
      return makeJsonResponse({ success: true, message: "Đã lưu bản nháp lên Cloud" });
    }

    if (action === "get_draft") {
      const email = payload.studentEmail || payload.email || "";
      const draftKey = payload.draftKey || "";
      const emailKey = cleanEmailString(email);
      const allDrafts = getJsonFromDrive(folder, `drafts_${emailKey}.json`, {});
      return makeJsonResponse({ success: true, draftData: allDrafts[draftKey] || null });
    }

    // ---------------------------------------------------------------------
    // 6. LƯU TRACKING LUYỆN NGHE YOUTUBE & RESUME PLAYBACK
    // ---------------------------------------------------------------------
    if (action === "save_youtube_tracking") {
      const email = payload.studentEmail || payload.email || "";
      const trackingData = payload.trackingData || {};
      const emailKey = cleanEmailString(email);
      const fileName = `yt_tracking_${emailKey}.json`;

      let currentTracking = getJsonFromDrive(folder, fileName, {});
      currentTracking = Object.assign(currentTracking, trackingData);
      saveJsonToDrive(folder, fileName, currentTracking);
      return makeJsonResponse({ success: true, message: "Đã lưu mốc dừng YouTube" });
    }

    if (action === "get_youtube_tracking") {
      const email = payload.studentEmail || payload.email || "";
      const emailKey = cleanEmailString(email);
      const tracking = getJsonFromDrive(folder, `yt_tracking_${emailKey}.json`, {});
      return makeJsonResponse({ success: true, tracking: tracking });
    }

    // ---------------------------------------------------------------------
    // 7. LƯU & ĐỌC SỔ TAY SỬA LỖI (ERROR NOTEBOOK)
    // ---------------------------------------------------------------------
    if (action === "save_error_notes") {
      const email = payload.studentEmail || payload.email || "";
      const notes = payload.notes || [];
      const emailKey = cleanEmailString(email);
      saveJsonToDrive(folder, `errors_${emailKey}.json`, notes);
      return makeJsonResponse({ success: true, message: "Đã lưu sổ tay sửa lỗi" });
    }

    if (action === "get_error_notes") {
      const email = payload.studentEmail || payload.email || "";
      const emailKey = cleanEmailString(email);
      const notes = getJsonFromDrive(folder, `errors_${emailKey}.json`, []);
      return makeJsonResponse({ success: true, notes: notes });
    }

    // ---------------------------------------------------------------------
    // 8. LƯU TIẾN ĐỘ & BÀI LÀM NGỮ PHÁP
    // ---------------------------------------------------------------------
    if (action === "save_grammar_progress") {
      const email = payload.studentEmail || payload.email || "";
      const grammarData = payload.grammarData || {};
      if (!email) {
        return makeJsonResponse({ success: false, error: "Thiếu email học viên" });
      }

      const emailKey = cleanEmailString(email);
      const grammarFileName = `grammar_${emailKey}.json`;

      let currentGrammar = getJsonFromDrive(folder, grammarFileName, {});
      currentGrammar = Object.assign(currentGrammar, grammarData);
      saveJsonToDrive(folder, grammarFileName, currentGrammar);

      if (payload.attemptRecord) {
        const historyFileName = `user_${emailKey}.json`;
        let history = getJsonFromDrive(folder, historyFileName, []);
        const att = payload.attemptRecord;
        const existIdx = history.findIndex(item => item.id === att.id);
        if (existIdx !== -1) {
          history[existIdx] = att;
        } else {
          history.unshift(att);
        }
        saveJsonToDrive(folder, historyFileName, history);
      }

      return makeJsonResponse({ success: true, message: "Đã lưu kết quả bài tập ngữ pháp vào lịch sử" });
    }

    if (action === "get_grammar_progress") {
      const email = payload.studentEmail || payload.email || "";
      const emailKey = cleanEmailString(email);
      const grammarProgress = getJsonFromDrive(folder, `grammar_${emailKey}.json`, {});
      return makeJsonResponse({ success: true, grammarProgress: grammarProgress });
    }

    // ---------------------------------------------------------------------
    // 9. ADMIN DUYỆT TỪ XA MÃ HỌC VIÊN (TR-XXXX) & MÁY HỌC SINH TỰ CHECK
    // ---------------------------------------------------------------------
    if (action === "admin_set_student_status") {
      const studentId = (payload.studentId || "").toUpperCase().trim();
      const status = payload.status || "active";

      let registry = getJsonFromDrive(folder, ACTIVE_STUDENTS_FILE, {});
      registry[studentId] = {
        status: status,
        updatedAt: new Date().toISOString()
      };
      saveJsonToDrive(folder, ACTIVE_STUDENTS_FILE, registry);

      return makeJsonResponse({ success: true, message: `Đã cập nhật mã ${studentId} thành ${status}` });
    }

    if (action === "check_student_access") {
      const rawId = (payload.studentId || payload.email || "").trim();
      let registry = getJsonFromDrive(folder, ACTIVE_STUDENTS_FILE, {});

      const studentInfo = registry[rawId.toUpperCase()] || registry[rawId.toLowerCase()] || registry[rawId];
      const isUnlocked = studentInfo && studentInfo.status === "active";

      return makeJsonResponse({ success: true, isUnlocked: !!isUnlocked });
    }

    // ---------------------------------------------------------------------
    // 10. DÀNH CHO ADMIN: LẤY TOÀN BỘ HỌC SINH & BÀI NỘP TRÊN HỆ THỐNG
    // ---------------------------------------------------------------------
    if (action === "admin_get_all") {
      const adminEmail = (payload.adminEmail || "").toLowerCase().trim();
      const isAuthorized = checkIsAdminUser(adminEmail);

      if (!isAuthorized) {
        return makeJsonResponse({ success: false, error: "Từ chối truy cập: Bạn không có quyền Admin!" });
      }

      const files = folder.getFiles();
      let allAttempts = [];

      while (files.hasNext()) {
        const file = files.next();
        if (file.getName().startsWith("user_") && file.getName().endsWith(".json")) {
          try {
            const content = file.getBlob().getDataAsString("UTF-8");
            const list = JSON.parse(content || "[]");
            allAttempts = allAttempts.concat(list);
          } catch (err) {}
        }
      }

      allAttempts.sort((a, b) => (b.id || "").localeCompare(a.id || ""));
      return makeJsonResponse({ success: true, attempts: allAttempts });
    }

    // ---------------------------------------------------------------------
    // 11. QUẢN LÝ BẬT / TẮT MODULE BÀI TẬP (ADMIN CONTROLS)
    // ---------------------------------------------------------------------
    if (action === "save_settings") {
      saveJsonToDrive(folder, SETTINGS_FILE_NAME, payload.settings || {});
      return makeJsonResponse({ success: true, message: "Đã lưu cấu hình phân hệ" });
    }

    if (action === "get_settings") {
      const settings = getJsonFromDrive(folder, SETTINGS_FILE_NAME, {});
      return makeJsonResponse({ success: true, settings: settings });
    }

    // =====================================================================
    // 12. 📅 HỆ THỐNG LỊCH HỌC GOOGLE CALENDAR PRO (HỌC 1-1 HOẶC NHÓM)
    // =====================================================================

    // A. LẤY LỊCH HỌC (ADMIN THẤY TẤT CẢ, HỌC SINH CHỈ THẤY LỊCH CỦA RIÊNG MÌNH)
    if (action === "get_schedules") {
      const userEmail = (payload.userEmail || payload.email || "").toLowerCase().trim();
      const allEvents = getJsonFromDrive(folder, SCHEDULES_FILE_NAME, []);

      if (checkIsAdminUser(userEmail)) {
        return makeJsonResponse({ success: true, events: allEvents, isAdmin: true });
      } else {
        const studentEvents = allEvents.filter(ev => {
          const singleMatch = (ev.studentEmail || "").toLowerCase().trim() === userEmail;
          const groupMatch = Array.isArray(ev.studentEmails) && ev.studentEmails.map(e => String(e || "").toLowerCase().trim()).includes(userEmail);
          return singleMatch || groupMatch;
        });
        return makeJsonResponse({ success: true, events: studentEvents, isAdmin: false });
      }
    }

    // A2. HỌC SINH ĐỒNG BỘ LỊCH ĐĂNG KÝ / DỜI / HỌC BÙ / START-END -> LƯU CHUNG + ĐẨY GOOGLE CALENDAR ADMIN
    if (action === "student_sync_schedules") {
      const studentEmail = (payload.studentEmail || payload.email || "").toLowerCase().trim();
      const incoming = Array.isArray(payload.events) ? payload.events : [];
      if (!studentEmail) {
        return makeJsonResponse({ success: false, error: "Thiếu studentEmail" });
      }

      let allEvents = getJsonFromDrive(folder, SCHEDULES_FILE_NAME, []);
      const cal = getOrCreateAdminTeachingCalendar();

      const incomingIds = {};
      incoming.forEach(ev => { if (ev && ev.id) incomingIds[ev.id] = true; });

      const oldMapById = {};
      const kept = [];
      allEvents.forEach(ev => {
        if (!ev || !ev.id) return;
        oldMapById[ev.id] = ev;
        const isThisStudent = (ev.studentEmail || "").toLowerCase().trim() === studentEmail;
        const isStudentManaged = isThisStudent && String(ev.source || "").indexOf("student_") === 0;
        if (isStudentManaged && !incomingIds[ev.id]) {
          // Buổi học cố định cũ bị thay thế khi HS đổi lịch từ ngày mới -> xóa khỏi Google Calendar Admin
          deleteEventFromAdminGCal(cal, ev.googleCalendarEventId);
          return;
        }
        if (!incomingIds[ev.id]) {
          kept.push(ev);
        }
      });

      // Đồng bộ các buổi trong khoảng [-1 ngày, +45 ngày] sang Google Calendar Admin để phản hồi nhanh
      const nowMs = Date.now();
      const maxSyncMs = nowMs + 45 * 24 * 60 * 60 * 1000;

      const syncedIncoming = incoming.map(ev => {
        const cleanEv = Object.assign({}, ev, {
          studentEmail: studentEmail,
          studentName: ev.studentName || payload.studentName || "Học viên",
          studentEmails: [studentEmail],
          studentNames: [ev.studentName || payload.studentName || "Học viên"],
          updatedAt: ev.updatedAt || new Date().toISOString()
        });
        const prev = oldMapById[cleanEv.id];
        if (prev && prev.googleCalendarEventId && !cleanEv.googleCalendarEventId) {
          cleanEv.googleCalendarEventId = prev.googleCalendarEventId;
        }
        const stDt = parseVnDateTimeForGCal(cleanEv.date, cleanEv.startTime || "19:00");
        if (cal && stDt && stDt.getTime() >= (nowMs - 24 * 3600 * 1000) && stDt.getTime() <= maxSyncMs) {
          return syncEventToAdminGCal(cal, cleanEv);
        }
        return cleanEv;
      });

      const merged = kept.concat(syncedIncoming);
      merged.sort((a, b) => ((a.date || "") + (a.startTime || "")).localeCompare((b.date || "") + (b.startTime || "")));
      saveJsonToDrive(folder, SCHEDULES_FILE_NAME, merged);

      return makeJsonResponse({
        success: true,
        syncedCount: syncedIncoming.length,
        calendarName: ADMIN_GCAL_NAME
      });
    }

    // B. ADMIN TẠO MỚI HOẶC CẬP NHẬT 1 BUỔI HỌC (ĐỒNG BỘ GOOGLE CALENDAR ADMIN)
    if (action === "admin_save_schedule") {
      const adminEmail = (payload.adminEmail || "").toLowerCase().trim();
      if (!checkIsAdminUser(adminEmail)) {
        return makeJsonResponse({ success: false, error: "Từ chối: Bạn không có quyền Admin để xếp lịch!" });
      }

      const eventData = payload.event;
      if (!eventData || !eventData.date) {
        return makeJsonResponse({ success: false, error: "Thiếu dữ liệu ngày học!" });
      }

      let studentEmails = [];
      let studentNames = [];

      if (Array.isArray(eventData.studentEmails) && eventData.studentEmails.length > 0) {
        studentEmails = eventData.studentEmails.map(e => e.toLowerCase().trim());
        studentNames = Array.isArray(eventData.studentNames) ? eventData.studentNames : [eventData.studentName || "Học viên"];
      } else if (eventData.studentEmail) {
        studentEmails = [eventData.studentEmail.toLowerCase().trim()];
        studentNames = [eventData.studentName || "Học viên"];
      }

      if (studentEmails.length === 0) {
        return makeJsonResponse({ success: false, error: "Vui lòng chọn ít nhất 1 học sinh cho buổi học!" });
      }

      let allEvents = getJsonFromDrive(folder, SCHEDULES_FILE_NAME, []);
      const eventId = eventData.id || `evt_${Date.now()}`;
      const existingIndex = allEvents.findIndex(ev => ev.id === eventId);
      const prevGCalId = existingIndex !== -1 ? (allEvents[existingIndex].googleCalendarEventId || "") : "";

      let newEvent = {
        id: eventId,
        seriesId: eventData.seriesId || null,
        skillType: eventData.skillType || "speaking",
        isMakeup: !!eventData.isMakeup,
        originalEventId: eventData.originalEventId || null,
        studentEmail: studentEmails[0],
        studentName: studentNames.join(', '),
        studentEmails: studentEmails,
        studentNames: studentNames,
        isGroup: studentEmails.length > 1,
        title: eventData.title || (studentEmails.length > 1 ? `Lớp nhóm (${studentNames.join(', ')})` : "Speaking 1-1 & Sửa Writing"),
        date: eventData.date,
        startTime: eventData.startTime || "19:30",
        endTime: eventData.endTime || "21:30",
        durationMinutes: eventData.durationMinutes || 120,
        meetUrl: eventData.meetUrl || "",
        status: eventData.status || "scheduled",
        notes: eventData.notes || "",
        googleCalendarEventId: eventData.googleCalendarEventId || prevGCalId,
        updatedAt: new Date().toISOString()
      };

      if (eventData.rescheduleRequest) {
        newEvent.rescheduleRequest = eventData.rescheduleRequest;
      }

      const cal = getOrCreateAdminTeachingCalendar();
      if (cal) newEvent = syncEventToAdminGCal(cal, newEvent);

      if (existingIndex !== -1) {
        allEvents[existingIndex] = newEvent;
      } else {
        allEvents.push(newEvent);
      }

      allEvents.sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
      saveJsonToDrive(folder, SCHEDULES_FILE_NAME, allEvents);

      return makeJsonResponse({ success: true, message: "Đã lưu lịch học thành công", event: newEvent });
    }

    // B2. ADMIN LƯU CHUỖI BUỔI HỌC HÀNG LOẠT (ATOMIC BATCH WRITE + GOOGLE CALENDAR ADMIN)
    if (action === "admin_save_schedules_batch") {
      const adminEmail = (payload.adminEmail || "").toLowerCase().trim();
      if (!checkIsAdminUser(adminEmail)) {
        return makeJsonResponse({ success: false, error: "Từ chối: Bạn không có quyền Admin!" });
      }

      const batchEvents = payload.events;
      if (!Array.isArray(batchEvents) || batchEvents.length === 0) {
        return makeJsonResponse({ success: false, error: "Danh sách buổi học lưu batch không hợp lệ hoặc rỗng!" });
      }

      let allEvents = getJsonFromDrive(folder, SCHEDULES_FILE_NAME, []);
      const cal = getOrCreateAdminTeachingCalendar();
      const nowMs = Date.now();
      const maxSyncMs = nowMs + 45 * 24 * 60 * 60 * 1000;

      batchEvents.forEach(item => {
        if (!item.id) item.id = `evt_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
        item.updatedAt = new Date().toISOString();

        const existIdx = allEvents.findIndex(ev => ev.id === item.id);
        if (existIdx !== -1 && allEvents[existIdx].googleCalendarEventId && !item.googleCalendarEventId) {
          item.googleCalendarEventId = allEvents[existIdx].googleCalendarEventId;
        }

        const stDt = parseVnDateTimeForGCal(item.date, item.startTime || "19:00");
        if (cal && stDt && stDt.getTime() >= (nowMs - 24 * 3600 * 1000) && stDt.getTime() <= maxSyncMs) {
          item = syncEventToAdminGCal(cal, item);
        }

        if (existIdx !== -1) {
          allEvents[existIdx] = item;
        } else {
          allEvents.push(item);
        }
      });

      allEvents.sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
      saveJsonToDrive(folder, SCHEDULES_FILE_NAME, allEvents);

      return makeJsonResponse({
        success: true,
        message: `Đã lưu nguyên tử thành công ${batchEvents.length} buổi học lên Cloud!`,
        count: batchEvents.length
      });
    }

    // C. ADMIN XOÁ BUỔI HỌC (ĐỒNG THỜI XOÁ KHỎI GOOGLE CALENDAR ADMIN)
    if (action === "admin_delete_schedule") {
      const adminEmail = (payload.adminEmail || "").toLowerCase().trim();
      if (!checkIsAdminUser(adminEmail)) {
        return makeJsonResponse({ success: false, error: "Từ chối: Bạn không có quyền Admin!" });
      }

      const eventId = payload.eventId;
      if (!eventId) {
        return makeJsonResponse({ success: false, error: "Thiếu Event ID để xoá" });
      }

      let allEvents = getJsonFromDrive(folder, SCHEDULES_FILE_NAME, []);
      const target = allEvents.find(ev => ev.id === eventId);
      if (target && target.googleCalendarEventId) {
        const cal = getOrCreateAdminTeachingCalendar();
        deleteEventFromAdminGCal(cal, target.googleCalendarEventId);
      }

      allEvents = allEvents.filter(ev => ev.id !== eventId);
      saveJsonToDrive(folder, SCHEDULES_FILE_NAME, allEvents);

      return makeJsonResponse({ success: true, message: "Đã xoá buổi học thành công" });
    }

    // D. HỌC SINH GỬI YÊU CẦU XIN DỜI LỊCH
    if (action === "student_request_reschedule") {
      const studentEmail = (payload.studentEmail || "").toLowerCase().trim();
      const eventId = payload.eventId;
      const reason = payload.reason || "Em xin phép dời lịch học";
      const suggestedTime = payload.suggestedTime || "";

      if (!studentEmail || !eventId) {
        return makeJsonResponse({ success: false, error: "Thiếu thông tin học sinh hoặc buổi học" });
      }

      let allEvents = getJsonFromDrive(folder, SCHEDULES_FILE_NAME, []);
      const targetEvent = allEvents.find(ev => {
        if (ev.id !== eventId) return false;
        if ((ev.studentEmail || "").toLowerCase().trim() === studentEmail) return true;
        if (Array.isArray(ev.studentEmails) && ev.studentEmails.includes(studentEmail)) return true;
        return false;
      });

      if (!targetEvent) {
        return makeJsonResponse({ success: false, error: "Không tìm thấy buổi học tương ứng của em!" });
      }

      targetEvent.status = "reschedule_requested";
      targetEvent.rescheduleRequest = {
        requestedBy: studentEmail,
        requestedAt: new Date().toISOString(),
        reason: reason,
        suggestedTime: suggestedTime
      };

      saveJsonToDrive(folder, SCHEDULES_FILE_NAME, allEvents);
      return makeJsonResponse({ success: true, message: "Yêu cầu dời lịch đã được gửi tới Thầy! Vui lòng chờ Thầy phản hồi." });
    }

    // =====================================================================
    // 13. 💰 HỆ THỐNG QUẢN LÝ GÓI HỌC PHÍ & ĐẾM BUỔI (TUITION TRACKER)
    // =====================================================================

    // A. ADMIN THIẾT LẬP GÓI HỌC PHÍ
    if (action === "admin_set_tuition") {
      const adminEmail = (payload.adminEmail || "").toLowerCase().trim();
      if (!checkIsAdminUser(adminEmail)) {
        return makeJsonResponse({ success: false, error: "Từ chối: Bạn không có quyền Admin!" });
      }

      const studentEmail = (payload.studentEmail || "").toLowerCase().trim();
      const paidSessions = parseInt(payload.paidSessions, 10) || 12;
      const packageName = payload.packageName || `Gói ${paidSessions} buổi`;

      if (!studentEmail) {
        return makeJsonResponse({ success: false, error: "Thiếu email học viên cần cài đặt học phí!" });
      }

      let registry = getJsonFromDrive(folder, TUITION_FILE_NAME, {});
      const existing = registry[studentEmail] || {};

      registry[studentEmail] = {
        studentEmail: studentEmail,
        studentName: payload.studentName || existing.studentName || "Học viên",
        paidSessions: paidSessions,
        packageName: packageName,
        updatedAt: new Date().toISOString(),
        notes: payload.notes || ""
      };

      saveJsonToDrive(folder, TUITION_FILE_NAME, registry);
      return makeJsonResponse({ success: true, message: `Đã cập nhật gói học phí (${paidSessions} buổi) cho ${studentEmail}`, data: registry[studentEmail] });
    }

    // B. LẤY THÔNG TIN HỌC PHÍ (CHỐNG ĐẾM TRÙNG VỚI BUỔI START/END TRÊN WEB)
    if (action === "get_student_tuition") {
      const studentEmail = (payload.studentEmail || payload.email || "").toLowerCase().trim();
      if (!studentEmail) {
        return makeJsonResponse({ success: false, error: "Thiếu email học viên" });
      }

      const registry = getJsonFromDrive(folder, TUITION_FILE_NAME, {});
      const tuitionInfo = registry[studentEmail] || {
        studentEmail: studentEmail,
        paidSessions: 12,
        packageName: "Gói tiêu chuẩn 12 buổi",
        updatedAt: null
      };

      const allEvents = getJsonFromDrive(folder, SCHEDULES_FILE_NAME, []);
      const completedCount = countLegacyAdminCompletedSessions(allEvents, studentEmail);

      const remainingSessions = Math.max(0, tuitionInfo.paidSessions - completedCount);
      const isExpired = remainingSessions <= 1;

      return makeJsonResponse({
        success: true,
        tuition: {
          ...tuitionInfo,
          completedSessions: completedCount,
          remainingSessions: remainingSessions,
          isExpired: isExpired
        }
      });
    }

    return makeJsonResponse({ success: false, error: "Hành động (action) không hợp lệ" });

  } catch (err) {
    return makeJsonResponse({ success: false, error: err.toString() });
  }
}

// =========================================================================
// XỬ LÝ GET REQUEST (TỰ ĐỘNG TẢI DỮ LIỆU TỪ XA CHO MÁY HỌC VIÊN QUA URL)
// =========================================================================
function doGet(e) {
  try {
    if (!e || !e.parameter || !e.parameter.action) {
      return ContentService
        .createTextOutput("IELTS Master Google Drive Server is running smoothly.")
        .setMimeType(ContentService.MimeType.TEXT);
    }

    const action = e.parameter.action;
    const folder = getOrCreateFolder();
    const email = e.parameter.studentEmail || e.parameter.email || "";
    const emailKey = cleanEmailString(email);

    if (action === "get_student_roadmap") {
      const roadmap = getJsonFromDrive(folder, `roadmap_${emailKey}.json`, null);
      return makeJsonResponse({ success: true, roadmap: roadmap });
    }

    if (action === "get_student_history" || action === "get_history") {
      const history = getJsonFromDrive(folder, `user_${emailKey}.json`, []);
      return makeJsonResponse({ success: true, attempts: history });
    }

    if (action === "get_single_attempt") {
      const attemptId = e.parameter.attemptId || "";
      let target = null;

      if (emailKey && emailKey !== "guest") {
        const history = getJsonFromDrive(folder, `user_${emailKey}.json`, []);
        target = history.find(item => item.id === attemptId);
      }

      if (!target && attemptId) {
        target = findAttemptAcrossAllFiles(folder, attemptId);
      }

      return makeJsonResponse({ success: !!target, attempt: target || null });
    }

    if (action === "check_student_access") {
      const rawId = (e.parameter.studentId || e.parameter.email || "").trim();
      let registry = getJsonFromDrive(folder, ACTIVE_STUDENTS_FILE, {});

      const studentInfo = registry[rawId.toUpperCase()] || registry[rawId.toLowerCase()] || registry[rawId];
      const isUnlocked = studentInfo && studentInfo.status === "active";
      return makeJsonResponse({ success: true, isUnlocked: !!isUnlocked });
    }

    if (action === "get_settings") {
      const settings = getJsonFromDrive(folder, SETTINGS_FILE_NAME, {});
      return makeJsonResponse({ success: true, settings: settings });
    }

    if (action === "get_grammar_progress") {
      const grammarProgress = getJsonFromDrive(folder, `grammar_${emailKey}.json`, {});
      return makeJsonResponse({ success: true, grammarProgress: grammarProgress });
    }

    if (action === "get_error_notes") {
      const notes = getJsonFromDrive(folder, `errors_${emailKey}.json`, []);
      return makeJsonResponse({ success: true, notes: notes });
    }

    if (action === "get_youtube_tracking") {
      const tracking = getJsonFromDrive(folder, `yt_tracking_${emailKey}.json`, {});
      return makeJsonResponse({ success: true, tracking: tracking });
    }

    if (action === "get_draft") {
      const draftKey = e.parameter.draftKey || "";
      const allDrafts = getJsonFromDrive(folder, `drafts_${emailKey}.json`, {});
      return makeJsonResponse({ success: true, draftData: allDrafts[draftKey] || null });
    }

    // 📅 LẤY LỊCH HỌC QUA GET
    if (action === "get_schedules") {
      const userEmail = (e.parameter.userEmail || e.parameter.email || "").toLowerCase().trim();
      const allEvents = getJsonFromDrive(folder, SCHEDULES_FILE_NAME, []);

      if (checkIsAdminUser(userEmail)) {
        return makeJsonResponse({ success: true, events: allEvents, isAdmin: true });
      } else {
        const studentEvents = allEvents.filter(ev => {
          const singleMatch = (ev.studentEmail || "").toLowerCase().trim() === userEmail;
          const groupMatch = Array.isArray(ev.studentEmails) && ev.studentEmails.map(x => String(x || "").toLowerCase().trim()).includes(userEmail);
          return singleMatch || groupMatch;
        });
        return makeJsonResponse({ success: true, events: studentEvents, isAdmin: false });
      }
    }

    // 💰 LẤY SỐ BUỔI HỌC PHÍ CÒN LẠI QUA GET
    if (action === "get_student_tuition") {
      const studentEmail = email.toLowerCase().trim();
      const registry = getJsonFromDrive(folder, TUITION_FILE_NAME, {});
      const tuitionInfo = registry[studentEmail] || {
        studentEmail: studentEmail,
        paidSessions: 12,
        packageName: "Gói tiêu chuẩn 12 buổi"
      };

      const allEvents = getJsonFromDrive(folder, SCHEDULES_FILE_NAME, []);
      const completedCount = countLegacyAdminCompletedSessions(allEvents, studentEmail);
      const remainingSessions = Math.max(0, tuitionInfo.paidSessions - completedCount);

      return makeJsonResponse({
        success: true,
        tuition: {
          ...tuitionInfo,
          completedSessions: completedCount,
          remainingSessions: remainingSessions,
          isExpired: remainingSessions <= 1
        }
      });
    }

    return makeJsonResponse({ success: false, error: "Hành động GET không hợp lệ" });

  } catch (err) {
    return makeJsonResponse({ success: false, error: err.toString() });
  }
}

function makeJsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
