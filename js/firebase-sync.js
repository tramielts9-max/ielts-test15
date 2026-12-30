/**
 * js/firebase-sync.js
 * BỘ ĐỒNG BỘ THỜI GIAN THỰC FIREBASE FIRESTORE + LAZY MIGRATION TỪ GOOGLE DRIVE
 * - Đọc/ghi tức thì (<150ms) & đẩy sự kiện Real-time (onSnapshot) cho Học sinh, Lộ trình thực tế & Phụ huynh.
 * - Lần đầu tiên nếu Firestore chưa có dữ liệu của học sinh, tự động kéo từ Google Drive về đổ sang Firestore.
 * - Giữ nguyên Google Drive làm bản sao lưu (backup) ở tầng gọi ngoài.
 */

import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/11.1.0/firebase-app.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  collection,
  getDocs,
  onSnapshot,
  query,
  orderBy,
  limit,
  writeBatch,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.1.0/firebase-firestore.js";

const FIREBASE_CONFIG = {
  apiKey: "AIzaSyB5LR_4cdmzzsr8_6gvXNPatE0e2Orj6NI",
  authDomain: "ielts-test-42dfa.firebaseapp.com",
  projectId: "ielts-test-42dfa",
  storageBucket: "ielts-test-42dfa.firebasestorage.app",
  messagingSenderId: "537908721454",
  appId: "1:537908721454:web:392ee416d00cd67956acbf"
};

let dbInstance = null;
let broadcastChannel = null;

function getDb() {
  if (dbInstance) return dbInstance;
  try {
    const app = getApps().length > 0 ? getApps()[0] : initializeApp(FIREBASE_CONFIG);
    dbInstance = getFirestore(app);
    return dbInstance;
  } catch (e) {
    console.warn("[FirebaseSync] Không thể khởi tạo Firestore:", e);
    return null;
  }
}

function getChannel() {
  if (broadcastChannel || typeof BroadcastChannel === "undefined") return broadcastChannel;
  try {
    broadcastChannel = new BroadcastChannel("ielts_realtime_sync");
  } catch (e) {}
  return broadcastChannel;
}

export function cleanStudentEmail(email) {
  return String(email || "").toLowerCase().trim();
}

export function toLocalDateKey(input = new Date()) {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function parseAttemptEpoch(attempt = {}) {
  if (attempt?.epochTime && Number(attempt.epochTime) > 1500000000000) {
    return Number(attempt.epochTime);
  }
  const ts = String(attempt?.timestamp || attempt?.date || "").trim();
  // Định dạng "16:10 - 09/12/2026" hoặc "09/12/2026 16:10" hoặc "09/12/2026"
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
  // Fallback từ id dạng attempt_1733731200000
  const idMatch = String(attempt?.id || "").match(/(\d{13})/);
  if (idMatch) return Number(idMatch[1]);
  return 0;
}

export function extractDateKeyFromAttempt(attempt = {}) {
  const ts = String(attempt.timestamp || attempt.date || "");
  // Ưu tiên 1: Chuỗi ngày hiển thị DD/MM/YYYY hoặc YYYY-MM-DD
  const dmy = ts.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  }
  const ymd = ts.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (ymd) {
    return `${ymd[1]}-${ymd[2].padStart(2, "0")}-${ymd[3].padStart(2, "0")}`;
  }
  if (attempt.dateKey && /^\d{4}-\d{2}-\d{2}$/.test(attempt.dateKey)) return attempt.dateKey;
  const ep = parseAttemptEpoch(attempt);
  if (ep > 0) return toLocalDateKey(new Date(ep));
  return "";
}

/**
 * Loại bỏ các trường undefined để Firestore không báo lỗi khi ghi JSON
 */
function sanitizeForFirestore(obj) {
  return JSON.parse(JSON.stringify(obj === undefined ? null : obj));
}

export const FirebaseSync = {
  cleanEmail: cleanStudentEmail,
  toLocalDateKey,
  parseAttemptEpoch,
  extractDateKeyFromAttempt,

  notifyLocalTabs(type, email, payload = null) {
    const ch = getChannel();
    if (!ch) return;
    try {
      ch.postMessage({ type, email: cleanStudentEmail(email), payload, at: Date.now() });
    } catch (e) {}
  },

  onLocalTabMessage(handler) {
    const ch = getChannel();
    if (!ch || typeof handler !== "function") return () => {};
    const listener = (ev) => {
      if (ev?.data) handler(ev.data);
    };
    ch.addEventListener("message", listener);
    return () => ch.removeEventListener("message", listener);
  },

  async saveRoadmap(email, roadmapData, extraMeta = {}) {
    const clean = cleanStudentEmail(email);
    const db = getDb();
    if (!db || !clean || clean === "guest") return false;
    try {
      const ref = doc(db, "students", clean);
      await setDoc(
        ref,
        sanitizeForFirestore({
          email: clean,
          roadmap: roadmapData,
          updatedAt: new Date().toISOString(),
          ...extraMeta
        }),
        { merge: true }
      );
      this.notifyLocalTabs("roadmap_updated", clean);
      return true;
    } catch (e) {
      console.warn("[FirebaseSync] Lỗi saveRoadmap:", e);
      return false;
    }
  },

  async getRoadmap(email) {
    const clean = cleanStudentEmail(email);
    const db = getDb();
    if (!db || !clean || clean === "guest") return null;
    try {
      const snap = await getDoc(doc(db, "students", clean));
      if (!snap.exists()) return null;
      const data = snap.data();
      return data?.roadmap || null;
    } catch (e) {
      console.warn("[FirebaseSync] Lỗi getRoadmap:", e);
      return null;
    }
  },

  subscribeRoadmap(email, callback) {
    const clean = cleanStudentEmail(email);
    const db = getDb();
    if (!db || !clean || clean === "guest" || typeof callback !== "function") return () => {};
    try {
      return onSnapshot(
        doc(db, "students", clean),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data();
            callback(data?.roadmap || null, data);
          }
        },
        (err) => console.warn("[FirebaseSync] subscribeRoadmap error:", err)
      );
    } catch (e) {
      return () => {};
    }
  },

  async saveAttempt(email, attemptData) {
    const clean = cleanStudentEmail(email || attemptData?.studentEmail);
    const db = getDb();
    if (!db || !clean || clean === "guest") return false;
    try {
      const attId = String(attemptData?.id || `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
      const ep = parseAttemptEpoch(attemptData) || Date.now();
      const dateKey = extractDateKeyFromAttempt({ ...attemptData, epochTime: ep }) || toLocalDateKey(new Date(ep));
      const record = {
        ...sanitizeForFirestore({
          ...attemptData,
          id: attId,
          studentEmail: clean,
          dateKey,
          epochTime: ep,
          syncedAt: new Date().toISOString()
        }),
        serverTime: serverTimestamp()
      };
      await setDoc(doc(db, "students", clean, "attempts", attId), record, { merge: true });
      this.notifyLocalTabs("attempt_saved", clean, record);
      return true;
    } catch (e) {
      console.warn("[FirebaseSync] Lỗi saveAttempt:", e);
      return false;
    }
  },

  async getAttemptById(email, attemptId) {
    const clean = cleanStudentEmail(email);
    const cleanId = String(attemptId || "").trim();
    if (!clean || clean === "guest" || !cleanId) return null;
    const db = getDb();
    if (db) {
      try {
        const snap = await getDoc(doc(db, "students", clean, "attempts", cleanId));
        if (snap.exists()) return snap.data();
      } catch (e) {
        console.warn("[FirebaseSync] getAttemptById SDK error:", e);
      }
    }
    return null;
  },

  async getAttempts(email, maxItems = 300) {
    const clean = cleanStudentEmail(email);
    const db = getDb();
    if (!db || !clean || clean === "guest") return [];
    try {
      const q = query(
        collection(db, "students", clean, "attempts"),
        orderBy("epochTime", "desc"),
        limit(maxItems)
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => d.data());
    } catch (e) {
      console.warn("[FirebaseSync] Lỗi getAttempts:", e);
      return [];
    }
  },

  subscribeAttempts(email, callback, maxItems = 300) {
    const clean = cleanStudentEmail(email);
    const db = getDb();
    if (!db || !clean || clean === "guest" || typeof callback !== "function") return () => {};
    try {
      const q = query(
        collection(db, "students", clean, "attempts"),
        orderBy("epochTime", "desc"),
        limit(maxItems)
      );
      return onSnapshot(
        q,
        (snap) => {
          const items = snap.docs.map((d) => d.data());
          callback(items);
        },
        (err) => console.warn("[FirebaseSync] subscribeAttempts error:", err)
      );
    } catch (e) {
      return () => {};
    }
  },

  /**
   * Lần đầu tiên nếu học sinh chưa có bản ghi trên Firestore -> tự kéo từ Google Drive đổ sang Firestore.
   */
  async migrateFromDriveIfNeeded(email, driveStorageUrl) {
    const clean = cleanStudentEmail(email);
    const db = getDb();
    if (!db || !clean || clean === "guest" || !driveStorageUrl) return { migrated: false };

    try {
      const studentRef = doc(db, "students", clean);
      const snap = await getDoc(studentRef);
      const existingData = snap.exists() ? snap.data() : null;
      if (existingData?.migratedFromDrive) {
        return {
          migrated: false,
          alreadyMigrated: true,
          roadmap: existingData.roadmap || null
        };
      }

      const [roadmapRes, historyRes] = await Promise.all([
        fetch(`${driveStorageUrl}?action=get_student_roadmap&studentEmail=${encodeURIComponent(clean)}&_t=${Date.now()}`)
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        fetch(`${driveStorageUrl}?action=get_student_history&studentEmail=${encodeURIComponent(clean)}&_t=${Date.now()}`)
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null)
      ]);

      const driveRoadmap = roadmapRes?.roadmap || existingData?.roadmap || null;
      const driveAttempts = Array.isArray(historyRes?.attempts) ? historyRes.attempts : [];

      await setDoc(
        studentRef,
        sanitizeForFirestore({
          email: clean,
          ...(driveRoadmap ? { roadmap: driveRoadmap } : {}),
          migratedFromDrive: true,
          migratedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        }),
        { merge: true }
      );

      if (driveAttempts.length > 0) {
        // Ghi theo batch tối đa 400 doc/lần
        const chunk = driveAttempts.slice(0, 400);
        const batch = writeBatch(db);
        chunk.forEach((att, idx) => {
          const attId = String(att?.id || `drive_${Date.now()}_${idx}`);
          const ep = parseAttemptEpoch(att) || (Date.now() - 86400000 - idx * 1000);
          const dateKey = extractDateKeyFromAttempt(att) || toLocalDateKey(new Date(ep));
          const attRef = doc(db, "students", clean, "attempts", attId);
          batch.set(
            attRef,
            sanitizeForFirestore({
              ...att,
              id: attId,
              studentEmail: clean,
              dateKey,
              epochTime: ep,
              migratedFromDrive: true
            }),
            { merge: true }
          );
        });
        await batch.commit();
      }

      return {
        migrated: true,
        roadmap: driveRoadmap,
        attemptsCount: driveAttempts.length
      };
    } catch (e) {
      console.warn("[FirebaseSync] migrateFromDriveIfNeeded error:", e);
      return { migrated: false, error: e.message };
    }
  },

  /**
   * ĐỒNG BỘ DANH SÁCH VIDEO LÝ THUYẾT REAL-TIME QUA FIRESTORE (app_data/theory_videos)
   * Có thêm fallback qua Firestore REST API nếu SDK WebChannel bị chậm/chặn.
   */
  async saveTheoryVideos(videos = [], categoryOrders = {}, updatedBy = "") {
    if (!Array.isArray(videos)) return { ok: false, error: "Invalid videos array" };
    const updatedAt = new Date().toISOString();
    const cleanEmail = cleanStudentEmail(updatedBy);
    const payload = sanitizeForFirestore({
      videos,
      categoryOrders: categoryOrders || {},
      updatedBy: cleanEmail,
      updatedAt,
      version: Date.now()
    });

    const db = getDb();
    let sdkError = "";
    if (db) {
      try {
        await setDoc(doc(db, "app_data", "theory_videos"), payload, { merge: true });
        this.notifyLocalTabs("theory_videos_updated", "global", {
          videos: payload.videos,
          categoryOrders: payload.categoryOrders,
          updatedAt: payload.updatedAt
        });
        return { ok: true, updatedAt, count: payload.videos.length, transport: "sdk" };
      } catch (e) {
        sdkError = e?.message || String(e);
        console.warn("[FirebaseSync] SDK saveTheoryVideos lỗi, chuyển sang REST fallback:", e);
      }
    }

    // Fallback qua Firestore REST API (chống trường hợp WebChannel bị chặn)
    try {
      const restUrl = `https://firestore.googleapis.com/v1/projects/${FIREBASE_CONFIG.projectId}/databases/(default)/documents/app_data/theory_videos`;
      const restBody = {
        fields: {
          videosJson: { stringValue: JSON.stringify(payload.videos) },
          categoryOrdersJson: { stringValue: JSON.stringify(payload.categoryOrders || {}) },
          updatedBy: { stringValue: cleanEmail },
          updatedAt: { stringValue: updatedAt },
          version: { integerValue: String(payload.version) }
        }
      };
      const res = await fetch(restUrl, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(restBody)
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        throw new Error(`REST ${res.status}: ${errText.slice(0, 140)}`);
      }
      this.notifyLocalTabs("theory_videos_updated", "global", {
        videos: payload.videos,
        categoryOrders: payload.categoryOrders,
        updatedAt
      });
      return { ok: true, updatedAt, count: payload.videos.length, transport: "rest" };
    } catch (restErr) {
      console.warn("[FirebaseSync] Lỗi saveTheoryVideos (cả SDK & REST):", restErr);
      return { ok: false, error: sdkError || restErr?.message || String(restErr) };
    }
  },

  _parseTheoryDocData(data) {
    if (!data) return null;
    let videos = Array.isArray(data.videos) ? data.videos : null;
    if (!videos && typeof data.videosJson === "string") {
      try {
        const parsed = JSON.parse(data.videosJson);
        if (Array.isArray(parsed)) videos = parsed;
      } catch (e) {}
    }
    if (!Array.isArray(videos)) return null;

    let categoryOrders = data.categoryOrders || {};
    if ((!categoryOrders || Object.keys(categoryOrders).length === 0) && typeof data.categoryOrdersJson === "string") {
      try {
        categoryOrders = JSON.parse(data.categoryOrdersJson) || {};
      } catch (e) {}
    }

    return {
      videos,
      categoryOrders,
      updatedAt: data.updatedAt || "",
      version: Number(data.version) || 0
    };
  },

  async getTheoryVideos() {
    const db = getDb();
    if (db) {
      try {
        const snap = await getDoc(doc(db, "app_data", "theory_videos"));
        if (snap.exists()) {
          const parsed = this._parseTheoryDocData(snap.data());
          if (parsed) return parsed;
        }
      } catch (e) {
        console.warn("[FirebaseSync] SDK getTheoryVideos lỗi, thử REST fallback:", e);
      }
    }

    // Fallback qua Firestore REST API
    try {
      const restUrl = `https://firestore.googleapis.com/v1/projects/${FIREBASE_CONFIG.projectId}/databases/(default)/documents/app_data/theory_videos`;
      const res = await fetch(restUrl, { method: "GET" });
      if (res.status === 404) return null;
      if (!res.ok) return null;
      const json = await res.json();
      const f = json?.fields || {};
      if (f.videosJson?.stringValue) {
        const videos = JSON.parse(f.videosJson.stringValue);
        const categoryOrders = f.categoryOrdersJson?.stringValue ? JSON.parse(f.categoryOrdersJson.stringValue) : {};
        return {
          videos: Array.isArray(videos) ? videos : [],
          categoryOrders,
          updatedAt: f.updatedAt?.stringValue || "",
          version: Number(f.version?.integerValue || 0)
        };
      }
      return null;
    } catch (e) {
      console.warn("[FirebaseSync] Lỗi getTheoryVideos:", e);
      return null;
    }
  },

  subscribeTheoryVideos(callback) {
    const db = getDb();
    if (!db || typeof callback !== "function") return () => {};
    try {
      return onSnapshot(
        doc(db, "app_data", "theory_videos"),
        (snap) => {
          if (!snap.exists()) return;
          const parsed = this._parseTheoryDocData(snap.data());
          if (parsed) callback(parsed);
        },
        (err) => console.warn("[FirebaseSync] subscribeTheoryVideos error:", err)
      );
    } catch (e) {
      return () => {};
    }
  },

  /**
   * KHO TÀI LIỆU HỌC TẬP (STUDY DOCS) & BẢN GHI CHÚ RIÊNG CỦA HỌC SINH
   */
  async saveStudyDocsCatalog(docs = [], updatedBy = "") {
    if (!Array.isArray(docs)) return { ok: false, error: "Invalid docs array" };
    const updatedAt = new Date().toISOString();
    const cleanEmail = cleanStudentEmail(updatedBy);
    const payload = sanitizeForFirestore({
      docs,
      updatedBy: cleanEmail,
      updatedAt,
      version: Date.now()
    });

    const db = getDb();
    if (db) {
      try {
        await setDoc(doc(db, "app_data", "study_docs_catalog"), payload, { merge: true });
        return { ok: true, updatedAt, count: docs.length };
      } catch (e) {
        console.warn("[FirebaseSync] SDK saveStudyDocsCatalog lỗi, thử REST:", e);
      }
    }

    try {
      const restUrl = `https://firestore.googleapis.com/v1/projects/${FIREBASE_CONFIG.projectId}/databases/(default)/documents/app_data/study_docs_catalog`;
      const res = await fetch(restUrl, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fields: {
            docsJson: { stringValue: JSON.stringify(payload.docs) },
            updatedBy: { stringValue: cleanEmail },
            updatedAt: { stringValue: updatedAt },
            version: { integerValue: String(payload.version) }
          }
        })
      });
      if (!res.ok) throw new Error(`REST ${res.status}`);
      return { ok: true, updatedAt, count: docs.length };
    } catch (err) {
      return { ok: false, error: err?.message || String(err) };
    }
  },

  async getStudyDocsCatalog() {
    const db = getDb();
    if (db) {
      try {
        const snap = await getDoc(doc(db, "app_data", "study_docs_catalog"));
        if (!snap.exists()) return [];
        const data = snap.data();
        if (Array.isArray(data?.docs)) return data.docs;
        if (typeof data?.docsJson === "string") return JSON.parse(data.docsJson);
        return [];
      } catch (e) {}
    }

    try {
      const restUrl = `https://firestore.googleapis.com/v1/projects/${FIREBASE_CONFIG.projectId}/databases/(default)/documents/app_data/study_docs_catalog`;
      const res = await fetch(restUrl);
      if (!res.ok) return [];
      const json = await res.json();
      if (json?.fields?.docsJson?.stringValue) {
        return JSON.parse(json.fields.docsJson.stringValue);
      }
      return [];
    } catch (e) {
      return [];
    }
  },

  async saveStudyDocContent(docId, htmlContent, updatedBy = "") {
    const cleanId = String(docId || "").replace(/[^a-zA-Z0-9_-]/g, "_");
    if (!cleanId) return { ok: false, error: "Invalid docId" };
    const updatedAt = new Date().toISOString();
    const db = getDb();
    if (db) {
      try {
        await setDoc(doc(db, "app_data", `study_doc_body_${cleanId}`), {
          docId: cleanId,
          html: String(htmlContent || ""),
          updatedBy: cleanStudentEmail(updatedBy),
          updatedAt
        });
        return { ok: true, updatedAt };
      } catch (e) {
        console.warn("[FirebaseSync] SDK saveStudyDocContent lỗi:", e);
      }
    }

    try {
      const restUrl = `https://firestore.googleapis.com/v1/projects/${FIREBASE_CONFIG.projectId}/databases/(default)/documents/app_data/study_doc_body_${cleanId}`;
      const res = await fetch(restUrl, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fields: {
            docId: { stringValue: cleanId },
            html: { stringValue: String(htmlContent || "") },
            updatedBy: { stringValue: cleanStudentEmail(updatedBy) },
            updatedAt: { stringValue: updatedAt }
          }
        })
      });
      if (!res.ok) throw new Error(`REST ${res.status}`);
      return { ok: true, updatedAt };
    } catch (err) {
      return { ok: false, error: err?.message || String(err) };
    }
  },

  async getStudyDocContent(docId) {
    const cleanId = String(docId || "").replace(/[^a-zA-Z0-9_-]/g, "_");
    if (!cleanId) return null;
    const db = getDb();
    if (db) {
      try {
        const snap = await getDoc(doc(db, "app_data", `study_doc_body_${cleanId}`));
        if (snap.exists()) return snap.data()?.html || null;
      } catch (e) {}
    }

    try {
      const restUrl = `https://firestore.googleapis.com/v1/projects/${FIREBASE_CONFIG.projectId}/databases/(default)/documents/app_data/study_doc_body_${cleanId}`;
      const res = await fetch(restUrl);
      if (!res.ok) return null;
      const json = await res.json();
      return json?.fields?.html?.stringValue || null;
    } catch (e) {
      return null;
    }
  },

  async saveStudentDocCopy(email, docId, htmlContent, meta = {}) {
    const clean = cleanStudentEmail(email);
    const cleanId = String(docId || "").replace(/[^a-zA-Z0-9_-]/g, "_");
    const db = getDb();
    if (!db || !clean || clean === "guest" || !cleanId) return { ok: false, localOnly: true };
    try {
      const updatedAt = new Date().toISOString();
      await setDoc(
        doc(db, "students", clean, "doc_copies", cleanId),
        sanitizeForFirestore({
          docId: cleanId,
          email: clean,
          html: String(htmlContent || ""),
          updatedAt,
          ...meta
        }),
        { merge: true }
      );
      return { ok: true, updatedAt };
    } catch (e) {
      console.warn("[FirebaseSync] Lỗi saveStudentDocCopy:", e);
      return { ok: false, error: e?.message || String(e) };
    }
  },

  async getStudentDocCopy(email, docId) {
    const clean = cleanStudentEmail(email);
    const cleanId = String(docId || "").replace(/[^a-zA-Z0-9_-]/g, "_");
    const db = getDb();
    if (!db || !clean || clean === "guest" || !cleanId) return null;
    try {
      const snap = await getDoc(doc(db, "students", clean, "doc_copies", cleanId));
      if (!snap.exists()) return null;
      const data = snap.data();
      return data?.html ? { html: data.html, updatedAt: data.updatedAt || "" } : null;
    } catch (e) {
      return null;
    }
  },

  async deleteStudentDocCopy(email, docId) {
    const clean = cleanStudentEmail(email);
    const cleanId = String(docId || "").replace(/[^a-zA-Z0-9_-]/g, "_");
    const db = getDb();
    if (!db || !clean || clean === "guest" || !cleanId) return false;
    try {
      await deleteDoc(doc(db, "students", clean, "doc_copies", cleanId));
      return true;
    } catch (e) {
      return false;
    }
  },

  // =========================================================================
  // 8. QUẢN LÝ HỒ SƠ HỌC VIÊN, MỞ KHÓA REAL-TIME & CẤU HÌNH HỆ THỐNG (FIRESTORE)
  // =========================================================================
  async upsertStudentProfile(email, profile = {}) {
    const clean = cleanStudentEmail(email);
    const db = getDb();
    if (!db || !clean || clean === "guest") return { ok: false, localOnly: true };
    try {
      const ref = doc(db, "students", clean);
      const snap = await getDoc(ref);
      const exists = snap.exists();
      const existing = exists ? (snap.data() || {}) : {};
      const nowIso = new Date().toISOString();

      const rawPayload = {
        email: clean,
        name: existing.name || profile.name || clean.split("@")[0] || "Học viên",
        // Luôn ưu tiên giữ nguyên mã học viên gốc trên Firestore, không cho máy mới ghi đè mã khác
        studentCode: existing.studentCode || profile.studentCode || "",
        lastSeenAt: nowIso,
        createdAt: existing.createdAt || nowIso
      };

      // TUYỆT ĐỐI không ghi trường accessStatus nếu tài khoản đã có accessStatus trên Firestore
      // (tránh hoàn toàn race-condition ghi đè ngược "pending" sau khi Admin vừa duyệt)
      if (!exists || !existing.accessStatus) {
        // Nếu doc cũ đã có lộ trình (học viên cũ từ trước khi bật duyệt), mặc định active để không khóa nhầm
        const inferredStatus = existing.roadmap ? "active" : (profile.defaultStatus || "pending");
        rawPayload.accessStatus = inferredStatus;
      }

      const payload = sanitizeForFirestore(rawPayload);
      await setDoc(ref, payload, { merge: true });
      return {
        ok: true,
        profile: {
          ...existing,
          ...payload,
          accessStatus: existing.accessStatus || payload.accessStatus || "pending"
        }
      };
    } catch (e) {
      console.warn("[FirebaseSync] Lỗi upsertStudentProfile:", e);
      return { ok: false, error: e?.message || String(e) };
    }
  },

  async getStudentAccessOnce(email) {
    const clean = cleanStudentEmail(email);
    if (!clean || clean === "guest") return null;

    // 1. Thử SDK getDoc trước
    const db = getDb();
    if (db) {
      try {
        const snap = await getDoc(doc(db, "students", clean));
        if (snap.exists()) {
          const data = snap.data() || {};
          return {
            exists: true,
            email: clean,
            name: data.name || "",
            studentCode: data.studentCode || "",
            accessStatus: data.accessStatus || (data.roadmap ? "active" : "pending"),
            lockedModules: data.lockedModules || {},
            updatedAt: data.updatedAt || ""
          };
        }
      } catch (e) {
        console.warn("[FirebaseSync] SDK getStudentAccessOnce lỗi, chuyển REST fallback:", e);
      }
    }

    // 2. Fallback REST API nếu mạng/AdBlocker chặn WebSocket Firestore
    try {
      const restUrl = `https://firestore.googleapis.com/v1/projects/${FIREBASE_CONFIG.projectId}/databases/(default)/documents/students/${encodeURIComponent(clean)}`;
      const res = await fetch(restUrl);
      if (res.status === 404) return { exists: false, accessStatus: "pending" };
      if (!res.ok) return null;
      const json = await res.json();
      const fields = json?.fields || {};
      const hasRoadmap = !!fields.roadmap;
      const status = fields.accessStatus?.stringValue || (hasRoadmap ? "active" : "pending");
      return {
        exists: true,
        email: clean,
        name: fields.name?.stringValue || "",
        studentCode: fields.studentCode?.stringValue || "",
        accessStatus: status,
        lockedModules: {},
        updatedAt: fields.updatedAt?.stringValue || ""
      };
    } catch (e) {
      return null;
    }
  },

  subscribeStudentAccess(email, callback) {
    const clean = cleanStudentEmail(email);
    const db = getDb();
    if (!db || !clean || clean === "guest" || typeof callback !== "function") return () => {};
    try {
      return onSnapshot(
        doc(db, "students", clean),
        (snap) => {
          if (!snap.exists()) {
            callback({ exists: false, accessStatus: "pending" });
            return;
          }
          const data = snap.data() || {};
          callback({
            exists: true,
            email: clean,
            name: data.name || "",
            studentCode: data.studentCode || "",
            accessStatus: data.accessStatus || (data.roadmap ? "active" : "pending"),
            lockedModules: data.lockedModules || {},
            updatedAt: data.updatedAt || ""
          });
        },
        (err) => {
          console.warn("[FirebaseSync] Lỗi subscribeStudentAccess, kích hoạt REST fallback:", err);
          this.getStudentAccessOnce(clean).then((info) => {
            if (info) callback(info);
          }).catch(() => {});
        }
      );
    } catch (e) {
      return () => {};
    }
  },

  async setStudentAccess(email, status, extra = {}) {
    const clean = cleanStudentEmail(email);
    const db = getDb();
    if (!db || !clean) return { ok: false, error: "Invalid email or DB" };
    try {
      const nowIso = new Date().toISOString();
      await setDoc(
        doc(db, "students", clean),
        sanitizeForFirestore({
          email: clean,
          accessStatus: status,
          accessUpdatedAt: nowIso,
          ...extra
        }),
        { merge: true }
      );
      return { ok: true, email: clean, accessStatus: status, updatedAt: nowIso };
    } catch (e) {
      console.warn("[FirebaseSync] Lỗi setStudentAccess:", e);
      return { ok: false, error: e?.message || String(e) };
    }
  },

  subscribeAllStudents(callback) {
    const db = getDb();
    if (!db || typeof callback !== "function") return () => {};
    try {
      return onSnapshot(
        collection(db, "students"),
        (snap) => {
          const list = [];
          snap.forEach((d) => {
            const data = d.data() || {};
            list.push({
              email: cleanStudentEmail(data.email || d.id),
              name: data.name || data.studentName || d.id.split("@")[0] || "Học viên",
              studentCode: data.studentCode || "",
              zaloPhone: data.zaloPhone || "",
              accessStatus: data.accessStatus || "pending",
              lastSeenAt: data.lastSeenAt || data.updatedAt || "",
              createdAt: data.createdAt || "",
              parentConfirmedAt: data.parentConfirmedAt || "",
              parentConfirmedCycleId: data.parentConfirmedCycleId || "",
              diagnosticQuota: data.diagnosticQuota || null,
              attemptCount: Number(data.attemptCount || 0),
              startBand: data.startBand ?? null,
              targetBand: data.targetBand ?? null,
              completedCount: Array.isArray(data.completedNodeIds) ? data.completedNodeIds.length : Number(data.completedCount || 0),
              totalNodes: Number(data.totalNodes || data.totals?.nodeCount || 0)
            });
          });
          list.sort((a, b) => (b.lastSeenAt || "").localeCompare(a.lastSeenAt || ""));
          callback(list);
        },
        (err) => console.warn("[FirebaseSync] Lỗi subscribeAllStudents:", err)
      );
    } catch (e) {
      return () => {};
    }
  },

  async getAllStudentsWithSchedules() {
    const db = getDb();
    if (!db) return [];
    try {
      const snap = await getDocs(collection(db, "students"));
      const list = [];
      snap.forEach((d) => {
        const data = d.data() || {};
        const email = cleanStudentEmail(data.email || d.id);
        if (!email) return;
        list.push({
          email,
          name: data.name || data.studentName || data.roadmap?.studentName || d.id.split("@")[0] || "Học viên",
          studentCode: data.studentCode || "",
          accessStatus: data.accessStatus || "active",
          roadmap: data.roadmap || null,
          student_schedule: data.roadmap?.student_schedule || null
        });
      });
      return list;
    } catch (e) {
      console.warn("[FirebaseSync] Lỗi getAllStudentsWithSchedules:", e);
      return [];
    }
  },

  async getStudentAttemptsForAdmin(email, maxItems = 150) {
    const clean = cleanStudentEmail(email);
    const db = getDb();
    if (!db || !clean) return [];
    try {
      const q = query(collection(db, "students", clean, "attempts"), limit(maxItems));
      const snap = await getDocs(q);
      const rows = [];
      snap.forEach((d) => {
        const data = d.data() || {};
        rows.push({ id: d.id, ...data });
      });
      rows.sort((a, b) => String(b.id || "").localeCompare(String(a.id || "")));
      return rows;
    } catch (e) {
      console.warn("[FirebaseSync] Lỗi getStudentAttemptsForAdmin:", e);
      return [];
    }
  },

  async saveModuleSettings(modules = {}) {
    const db = getDb();
    const updatedAt = new Date().toISOString();
    try {
      localStorage.setItem("ielts_system_settings", JSON.stringify({ modules, updatedAt }));
    } catch (e) {}
    if (!db) return { ok: false, localOnly: true };
    try {
      await setDoc(
        doc(db, "app_data", "system_settings"),
        sanitizeForFirestore({ modules, updatedAt }),
        { merge: true }
      );
      return { ok: true, updatedAt };
    } catch (e) {
      console.warn("[FirebaseSync] Lỗi saveModuleSettings:", e);
      return { ok: false, error: e?.message || String(e) };
    }
  },

  subscribeModuleSettings(callback) {
    const db = getDb();
    if (!db || typeof callback !== "function") return () => {};
    try {
      return onSnapshot(
        doc(db, "app_data", "system_settings"),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() || {};
            const modules = data.modules || {};
            try {
              localStorage.setItem("ielts_system_settings", JSON.stringify({ modules, updatedAt: data.updatedAt || "" }));
            } catch (e) {}
            callback({ modules, updatedAt: data.updatedAt || "" });
          } else {
            callback({ modules: {} });
          }
        },
        (err) => console.warn("[FirebaseSync] Lỗi subscribeModuleSettings:", err)
      );
    } catch (e) {
      return () => {};
    }
  },

  // =========================================================================
  // 9. PHỄU MỞ CÓ KHÓA (ZALO LEAD + RATE-LIMIT 3 LƯỢT/ĐỀ) & XÁC NHẬN PHỤ HUYNH
  // =========================================================================
  async saveLeadZalo(email, zaloPhone, studentName = "", studentRole = "") {
    const clean = cleanStudentEmail(email);
    const cleanPhone = String(zaloPhone || "").replace(/[^\d+]/g, "").trim();
    if (!clean || clean === "guest" || !cleanPhone) return { ok: false, error: "Missing email or phone" };
    const nowIso = new Date().toISOString();
    const db = getDb();
    if (!db) return { ok: false, localOnly: true };
    try {
      const ref = doc(db, "students", clean);
      const snap = await getDoc(ref);
      const existing = snap.exists() ? (snap.data() || {}) : {};
      const payload = {
        email: clean,
        zaloPhone: cleanPhone,
        name: existing.name || studentName || clean.split("@")[0] || "Học viên",
        studentRole: studentRole || existing.studentRole || "",
        leadCapturedAt: existing.leadCapturedAt || nowIso,
        lastSeenAt: nowIso
      };
      if (!snap.exists() || !existing.accessStatus) {
        payload.accessStatus = existing.roadmap ? "active" : "pending";
      }
      await setDoc(ref, sanitizeForFirestore(payload), { merge: true });
      return { ok: true, zaloPhone: cleanPhone };
    } catch (e) {
      console.warn("[FirebaseSync] Lỗi saveLeadZalo:", e);
      return { ok: false, error: e?.message || String(e) };
    }
  },

  async getDiagnosticQuota(email) {
    const clean = cleanStudentEmail(email);
    const defaultQuota = {
      used: { test_01: 0, test_02: 0, test_03: 0, fulltest: 0 },
      extraAllowance: { test_01: 0, test_02: 0, test_03: 0, fulltest: 0 },
      zaloPhone: "",
      accessStatus: "pending",
      parentConfirmedAt: ""
    };
    if (!clean || clean === "guest") return defaultQuota;
    const db = getDb();
    if (!db) return defaultQuota;
    try {
      const snap = await getDoc(doc(db, "students", clean));
      if (!snap.exists()) return defaultQuota;
      const data = snap.data() || {};
      const dq = data.diagnosticQuota || {};
      return {
        used: { ...defaultQuota.used, ...(dq.used || {}) },
        extraAllowance: { ...defaultQuota.extraAllowance, ...(dq.extraAllowance || {}) },
        zaloPhone: data.zaloPhone || "",
        accessStatus: data.accessStatus || (data.roadmap ? "active" : "pending"),
        parentConfirmedAt: data.parentConfirmedAt || ""
      };
    } catch (e) {
      console.warn("[FirebaseSync] Lỗi getDiagnosticQuota:", e);
      return defaultQuota;
    }
  },

  async incrementDiagnosticAttemptUsed(email, testKey) {
    const clean = cleanStudentEmail(email);
    const key = String(testKey || "test_01").trim();
    if (!clean || clean === "guest") return { ok: false, localOnly: true };
    const db = getDb();
    if (!db) return { ok: false, localOnly: true };
    try {
      const ref = doc(db, "students", clean);
      const snap = await getDoc(ref);
      const data = snap.exists() ? (snap.data() || {}) : {};
      const dq = data.diagnosticQuota || {};
      const used = { test_01: 0, test_02: 0, test_03: 0, fulltest: 0, ...(dq.used || {}) };
      const extraAllowance = { test_01: 0, test_02: 0, test_03: 0, fulltest: 0, ...(dq.extraAllowance || {}) };
      used[key] = Number(used[key] || 0) + 1;
      await setDoc(
        ref,
        sanitizeForFirestore({
          email: clean,
          diagnosticQuota: { used, extraAllowance, updatedAt: new Date().toISOString() }
        }),
        { merge: true }
      );
      return { ok: true, used, extraAllowance };
    } catch (e) {
      console.warn("[FirebaseSync] Lỗi incrementDiagnosticAttemptUsed:", e);
      return { ok: false, error: e?.message || String(e) };
    }
  },

  async adminAdjustDiagnosticQuota(email, testKey, mode = "add_one") {
    const clean = cleanStudentEmail(email);
    const key = String(testKey || "test_01").trim();
    const db = getDb();
    if (!db || !clean) return { ok: false, error: "Invalid email or DB" };
    try {
      const ref = doc(db, "students", clean);
      const snap = await getDoc(ref);
      const data = snap.exists() ? (snap.data() || {}) : {};
      const dq = data.diagnosticQuota || {};
      const used = { test_01: 0, test_02: 0, test_03: 0, fulltest: 0, ...(dq.used || {}) };
      const extraAllowance = { test_01: 0, test_02: 0, test_03: 0, fulltest: 0, ...(dq.extraAllowance || {}) };

      if (mode === "reset") {
        used[key] = 0;
        extraAllowance[key] = 0;
      } else if (mode === "reset_all") {
        ["test_01", "test_02", "test_03", "fulltest"].forEach(k => {
          used[k] = 0;
          extraAllowance[k] = 0;
        });
      } else {
        extraAllowance[key] = Number(extraAllowance[key] || 0) + 1;
      }

      const nextDq = { used, extraAllowance, updatedAt: new Date().toISOString() };
      await setDoc(ref, sanitizeForFirestore({ email: clean, diagnosticQuota: nextDq }), { merge: true });
      return { ok: true, diagnosticQuota: nextDq };
    } catch (e) {
      console.warn("[FirebaseSync] Lỗi adminAdjustDiagnosticQuota:", e);
      return { ok: false, error: e?.message || String(e) };
    }
  },

  async saveParentReportConfirm(email, cycleId = "") {
    const clean = cleanStudentEmail(email);
    if (!clean || clean === "guest") return { ok: false, error: "Invalid email" };
    const nowIso = new Date().toISOString();
    const db = getDb();
    if (db) {
      try {
        await setDoc(
          doc(db, "students", clean),
          sanitizeForFirestore({
            email: clean,
            parentConfirmedAt: nowIso,
            parentConfirmedCycleId: String(cycleId || "")
          }),
          { merge: true }
        );
        return { ok: true, parentConfirmedAt: nowIso };
      } catch (e) {
        console.warn("[FirebaseSync] SDK saveParentReportConfirm lỗi, thử REST:", e);
      }
    }

    try {
      const restUrl = `https://firestore.googleapis.com/v1/projects/${FIREBASE_CONFIG.projectId}/databases/(default)/documents/students/${encodeURIComponent(clean)}?updateMask.fieldPaths=parentConfirmedAt&updateMask.fieldPaths=parentConfirmedCycleId`;
      const res = await fetch(restUrl, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fields: {
            parentConfirmedAt: { stringValue: nowIso },
            parentConfirmedCycleId: { stringValue: String(cycleId || "") }
          }
        })
      });
      if (!res.ok) throw new Error(`REST ${res.status}`);
      return { ok: true, parentConfirmedAt: nowIso };
    } catch (err) {
      return { ok: false, error: err?.message || String(err) };
    }
  },

  // =========================================================================
  // HỆ THỐNG BÁO LỖI HỌC VIÊN (COLLECTION: bug_reports)
  // =========================================================================
  async saveBugReport(report) {
    if (!report || !report.id) return { ok: false, error: "Invalid report" };
    const cleanReport = sanitizeForFirestore({
      ...report,
      createdAtMs: Number(report.createdAtMs || Date.now()),
      status: report.status || "new",
      updatedAt: new Date().toISOString()
    });
    const db = getDb();
    if (db) {
      try {
        await setDoc(doc(db, "bug_reports", String(report.id)), cleanReport, { merge: true });
        return { ok: true, id: report.id };
      } catch (e) {
        console.warn("[FirebaseSync] saveBugReport lỗi:", e);
        return { ok: false, error: e?.message || String(e) };
      }
    }
    return { ok: false, error: "Firestore chưa sẵn sàng" };
  },

  async updateBugReportStatus(reportId, status, adminNote = undefined) {
    if (!reportId) return { ok: false, error: "Missing id" };
    const db = getDb();
    if (!db) return { ok: false, error: "Firestore chưa sẵn sàng" };
    try {
      const patch = { status: String(status || "new"), updatedAt: new Date().toISOString() };
      if (adminNote !== undefined) patch.adminNote = String(adminNote || "");
      await setDoc(doc(db, "bug_reports", String(reportId)), sanitizeForFirestore(patch), { merge: true });
      return { ok: true };
    } catch (e) {
      console.warn("[FirebaseSync] updateBugReportStatus lỗi:", e);
      return { ok: false, error: e?.message || String(e) };
    }
  },

  async deleteBugReport(reportId) {
    if (!reportId) return { ok: false, error: "Missing id" };
    const db = getDb();
    if (!db) return { ok: false, error: "Firestore chưa sẵn sàng" };
    try {
      await deleteDoc(doc(db, "bug_reports", String(reportId)));
      return { ok: true };
    } catch (e) {
      console.warn("[FirebaseSync] deleteBugReport lỗi:", e);
      return { ok: false, error: e?.message || String(e) };
    }
  },

  async getBugReports(maxCount = 200) {
    const db = getDb();
    if (!db) return [];
    try {
      const q = query(collection(db, "bug_reports"), orderBy("createdAtMs", "desc"), limit(maxCount));
      const snap = await getDocs(q);
      const list = [];
      snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
      return list;
    } catch (e) {
      try {
        const snap = await getDocs(collection(db, "bug_reports"));
        const list = [];
        snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
        return list.sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0));
      } catch (err) {
        console.warn("[FirebaseSync] getBugReports lỗi:", err);
        return [];
      }
    }
  },

  subscribeBugReports(callback, maxCount = 200) {
    const db = getDb();
    if (!db) return () => {};
    try {
      const q = query(collection(db, "bug_reports"), orderBy("createdAtMs", "desc"), limit(maxCount));
      return onSnapshot(
        q,
        (snap) => {
          const list = [];
          snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
          callback(list);
        },
        (err) => {
          console.warn("[FirebaseSync] subscribeBugReports lỗi:", err);
          this.getBugReports(maxCount).then(callback).catch(() => callback([]));
        }
      );
    } catch (e) {
      console.warn("[FirebaseSync] Không thể lắng nghe bug_reports:", e);
      return () => {};
    }
  }
};

if (typeof window !== "undefined") {
  window.FirebaseSync = FirebaseSync;
}
