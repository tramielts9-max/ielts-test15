/**
 * curriculum-system/engine-system.js
 * CỔNG TRUNG GIAN MASTER (GATEWAY / FACADE) ĐIỀU PHỐI TOÀN BỘ LỘ TRÌNH 5 CHẶNG
 * BẢN FULL ĐẦY ĐỦ 100% - HÒA MẠNG ĐỐT VIDEO LÝ THUYẾT VÀO KHO BÀI TẬP MASTER
 * - KẾT NỐI 3 MODULE CON: SESSION MATRIX, REMEDIAL PRUNER, PHASE SCHEDULER
 * - TỰ ĐỘNG HÚT TOÀN BỘ VIDEO LÝ THUYẾT TỪ THEORY-VIDEO-ENGINE VÀO LỘ TRÌNH
 * - TỰ ĐỘNG ĐỒNG BỘ MỖI KHI ADMIN THÊM / SỬA / XÓA VIDEO TRÊN WEB
 * - DUY TRÌ 100% TƯƠNG THÍCH VỚI UI-SYSTEM.JS, ROADMAP.HTML VÀ BÀI THI DIAGNOSTIC
 */

import { EngineSessionMatrix } from './engine-core/engine-session-matrix.js';
import { EngineRemedialPruner } from './engine-core/engine-remedial-pruner.js';
import { EnginePhaseScheduler } from './engine-core/engine-phase-scheduler.js';
import { theoryVideoEngine } from '../js/theory-video-engine.js';

export class CurriculumEngineSystem {
  constructor() {
    this.allNodes = [];
  }

  /**
   * CẦU NỐI ĐỘNG: Lấy toàn bộ Video Lý Thuyết từ theoryVideoEngine và hòa mạng
   * cùng 858 bài tập tĩnh thành một kho bài thống nhất (Master Curriculum Pool)
   */
  getMergedNodesWithTheory() {
    let theoryNodes = [];
    try {
      if (typeof theoryVideoEngine !== 'undefined' && theoryVideoEngine.getCurriculumTheoryNodes) {
        theoryNodes = theoryVideoEngine.getCurriculumTheoryNodes();
      } else if (typeof window !== 'undefined' && window.theoryVideoEngine?.getCurriculumTheoryNodes) {
        theoryNodes = window.theoryVideoEngine.getCurriculumTheoryNodes();
      }
    } catch (e) {
      console.warn("⚠️ [EngineSystem] Không thể lấy video lý thuyết động, sử dụng kho bài tĩnh:", e);
      theoryNodes = [];
    }

    if (!Array.isArray(theoryNodes) || theoryNodes.length === 0) {
      return [...this.allNodes];
    }

    // Lọc trùng lặp mã đốt nếu video đã tồn tại trong danh sách
    const existingIds = new Set(this.allNodes.map(n => n.id));
    const uniqueTheoryNodes = theoryNodes.filter(tn => !existingIds.has(tn.id));

    // Đảm bảo mọi Đốt Lý Thuyết đều có trường benefit sư phạm
    const enrichedTheoryNodes = uniqueTheoryNodes.map(tn => ({
      ...tn,
      benefit: tn.benefit || EngineSessionMatrix.generateBenefit(tn)
    }));

    return [...enrichedTheoryNodes, ...this.allNodes];
  }

  /**
   * Nạp danh sách toàn bộ các bài học (nodes) và tự động sinh câu giải thích Benefit
   */
  setNodes(nodes) {
    if (!Array.isArray(nodes)) {
      this.allNodes = [];
      return;
    }
    this.allNodes = nodes.map(n => ({
      ...n,
      benefit: n.benefit || EngineSessionMatrix.generateBenefit(n)
    }));
  }

  /**
   * Sinh câu giải thích lợi ích học thuật
   */
  generateBenefit(node) {
    return EngineSessionMatrix.generateBenefit(node);
  }

  /**
   * Tính số buổi học theo công thức lũy tiến sư phạm (300k/buổi - 12 buổi/tháng)
   */
  calculateSessionsByBands(startBand, targetBand) {
    return EngineSessionMatrix.calculateSessionsByBands(startBand, targetBand);
  }

  /**
   * Bóc tách các thẻ câu sai từ Blueprint bài thi chẩn đoán
   */
  extractRemedialTagsFromBlueprint(blueprintProfile = {}) {
    return EngineRemedialPruner.extractRemedialTagsFromBlueprint(blueprintProfile);
  }

  /**
   * Kiểm tra bài học có phải là bài cứu câu sai khẩn cấp hay không
   */
  isNodeMatchingRemedial(node, remedialTags = []) {
    return EngineRemedialPruner.isNodeMatchingRemedial(node, remedialTags);
  }

  /**
   * Lọc bài học theo Band, bảo vệ Đốt Lý Thuyết và cứu bài khẩn cấp khỏi Head-cut
   */
  pruneCurriculumByBands(startBand = 0.0, targetBand = 7.0, aiOptions = {}) {
    const mergedMasterNodes = this.getMergedNodesWithTheory();
    
    // Tách riêng các Đốt Lý Thuyết để bảo vệ không bị Head-cut nhầm
    const theoryNodes = mergedMasterNodes.filter(n => n.isTheoryVideo || n.type === 'THEORY');
    const practiceNodes = mergedMasterNodes.filter(n => !n.isTheoryVideo && n.type !== 'THEORY');

    // Chạy thuật toán gọt bài tập thực hành theo Band tiêu chuẩn
    const prunedPracticeNodes = EngineRemedialPruner.pruneCurriculumByBands(practiceNodes, startBand, targetBand, aiOptions);

    // Lọc Đốt Lý Thuyết phù hợp với mục tiêu:
    // Nếu targetBand >= 5.5: Giữ lại toàn bộ video Reading/Listening Cambridge Stage 3 & 4
    // Nếu startBand < 4.0: Giữ lại video Ngữ pháp và Pre-skills Stage 1 & 2
    const relevantTheoryNodes = theoryNodes.filter(tn => {
      const stage = (tn.stage || 'S3').toUpperCase();
      if (startBand >= 5.0 && (stage === 'S1')) return false; // Học sinh khá không cần video vỡ lòng
      if (targetBand < 5.0 && (stage === 'S4')) return false; // Mục tiêu thấp chưa cần video nâng cao
      return true;
    });

    return [...relevantTheoryNodes, ...prunedPracticeNodes];
  }

  /**
   * Tính toán toàn bộ thông số tổng kết (ngày, giờ, tuần, học phí, số buổi)
   */
  calculateTotals(retainedNodes, speedProfile = 'normal', dailyHours = 1.5, startBand = 0.0, targetBand = 7.0) {
    return EngineSessionMatrix.calculateTotals(retainedNodes, speedProfile, dailyHours, startBand, targetBand);
  }

  /**
   * Điều phối băm lịch học: Tự động chọn 5 Chặng tuần tự hoặc Xoay vòng Spiral
   */
  generateDailyCalendar(retainedNodes, speedProfile = 'normal', dailyHours = 1.5, startBand = 0.0, targetBand = 7.0, aiOptions = {}) {
    const stats = this.calculateSessionsByBands(startBand, targetBand);
    const targetDays = stats.days; // Chuẩn 91 ngày cho mốc 5.5 -> 7.0
    const dailyTargetMinutes = Math.round(dailyHours * 60); // 90 phút/ngày

    if (aiOptions.schedule_mode === 'SEQUENTIAL_PHASES' || aiOptions.blueprintProfile) {
      return EnginePhaseScheduler.generateSequentialPhasesCalendar(retainedNodes, targetDays, dailyTargetMinutes, speedProfile, stats, aiOptions);
    }

    return EnginePhaseScheduler.generateStandardSpiralCalendar(retainedNodes, targetDays, dailyTargetMinutes, speedProfile, stats, aiOptions);
  }

  /**
   * Ủy quyền thuật toán băm lịch 5 Chặng tuần tự
   */
  generateSequentialPhasesCalendar(retainedNodes, targetDays, dailyTargetMinutes, speedProfile, stats, aiOptions) {
    return EnginePhaseScheduler.generateSequentialPhasesCalendar(retainedNodes, targetDays, dailyTargetMinutes, speedProfile, stats, aiOptions);
  }

  /**
   * Ủy quyền thuật toán băm lịch xoay vòng tiêu chuẩn (Spiral)
   */
  generateStandardSpiralCalendar(retainedNodes, targetDays, dailyTargetMinutes, speedProfile, stats, aiOptions) {
    return EnginePhaseScheduler.generateStandardSpiralCalendar(retainedNodes, targetDays, dailyTargetMinutes, speedProfile, stats, aiOptions);
  }

  /**
   * BẮC CẦU TỰ ĐỘNG MINH BẠCH TỪ BÀI THI DIAGNOSTIC SANG LỘ TRÌNH 5 CHẶNG
   * - Tôn trọng targetBand & dailyStudyHours từ bước Khảo sát Đầu vào (Intake)
   * - Nhận đúng wrongGrammarTags chuẩn (G_*), weakWritingCriteria, weakSpeakingCriteria & cờ includeCore3000
   * - Xuất khối roadmapRationale giải thích minh bạch "Vì sao hệ thống xếp lộ trình này cho em?"
   */
  generateRoadmapFromDiagnostic(attemptSnapshot = {}) {
    const details = attemptSnapshot.details || {};
    const blueprintProfile = details.blueprintProfile || {};
    const intake = attemptSnapshot.intakeProfile || details.intakeProfile || {};

    // 1. Xác định điểm xuất phát: Ưu tiên officialBand (hoặc potentialBand) -> score -> 4.0
    let startBand = 4.0;
    if (details.potentialBand && !isNaN(parseFloat(details.potentialBand))) {
      startBand = parseFloat(details.potentialBand);
    } else if (details.officialBand && !isNaN(parseFloat(details.officialBand))) {
      startBand = parseFloat(details.officialBand);
    } else if (attemptSnapshot.score) {
      const match = String(attemptSnapshot.score).match(/(\d+(\.\d+)?)/);
      if (match) startBand = parseFloat(match[1]);
    }
    startBand = Math.round(startBand * 2) / 2;

    // 2. KHÓA ĐÚNG TARGET BAND TỪ KHẢO SÁT INTAKE (thay vì bỏ qua và ép cứng +1.5)
    const rawTargetStr = String(intake.targetBand || attemptSnapshot.targetBand || details.targetBand || '').replace('+', '').trim();
    let targetBand = parseFloat(rawTargetStr);
    if (isNaN(targetBand) || targetBand <= startBand) {
      targetBand = Math.min(7.5, Math.round((startBand + 1.5) * 2) / 2);
      if (targetBand <= startBand) targetBand = Math.min(8.0, startBand + 0.5);
    }
    targetBand = Math.round(targetBand * 2) / 2;

    // 3. KHÓA ĐÚNG DAILY STUDY HOURS TỪ KHẢO SÁT INTAKE
    let dailyHours = 1.5;
    const rawHours = String(intake.dailyStudyHours || '').toLowerCase();
    if (rawHours.includes('2') || rawHours.includes('3')) dailyHours = 2.5;
    else if (rawHours.includes('1.5')) dailyHours = 1.5;
    else if (rawHours.includes('1')) dailyHours = 1.0;

    // 4. TỰ ĐỘNG BẬT / TẮT BỘ 3000 TỪ CƠ BẢN (CORE 3000) DỰA TRÊN BÀI KIỂM TRA TỪ VỰNG
    const includeCore3000 = typeof blueprintProfile.includeCore3000 === 'boolean'
      ? blueprintProfile.includeCore3000
      : (startBand < 4.5);

    const wrongG = blueprintProfile.wrongGrammarTags || [];
    const weakR = blueprintProfile.failedReadingSkills || [];
    const weakW = blueprintProfile.weakWritingCriteria || [];
    const weakS = blueprintProfile.weakSpeakingCriteria || [];

    const waivedParts = [];
    if (!includeCore3000) waivedParts.push("Miễn bộ 3000 Từ Cơ Bản (đã đạt ngưỡng vốn từ nền)");
    if (startBand >= 5.0) waivedParts.push("Miễn các bài vỡ lòng A1/Chặng 1 cơ bản");

    const prioritizedFixes = [];
    if (includeCore3000) prioritizedFixes.push("Bật bộ 3000 Từ Cơ Bản (Core 3000) để vá gốc từ vựng");
    if (wrongG.length > 0) prioritizedFixes.push(`Đặc trị ${wrongG.length} chuyên đề Ngữ pháp vừa sai (${wrongG.slice(0, 4).join(', ')})`);
    if (weakR.length > 0) prioritizedFixes.push(`Cứu dạng Reading yếu (${weakR.slice(0, 4).join(', ')})`);
    if (weakW.length > 0) prioritizedFixes.push(`Cải thiện tiêu chí Writing (${weakW.slice(0, 3).join(', ')})`);
    if (weakS.length > 0) prioritizedFixes.push(`Luyện phản xạ Speaking (${weakS.slice(0, 3).join(', ')})`);

    // 5. Đóng gói lựa chọn AI & Chính sách hạn ngạch
    const aiOptions = {
      schedule_mode: 'SEQUENTIAL_PHASES',
      vocab_requirement: 'FULL_100_PERCENT',
      includeCore3000,
      quota_policy: {
        max_pre_skill_ratio: 0.25,
        min_official_exam_ratio: 0.75,
        prohibited_levels: startBand >= 5.0 ? ["A1"] : [],
        review_interval_days: 3,
        review_skills: ["READING", "LISTENING"]
      },
      roadmapRationale: {
        startBand,
        targetBand,
        dailyHours,
        includeCore3000,
        waivedParts,
        prioritizedFixes
      },
      academic_summary: `Lộ trình cá nhân hóa từ Band ${startBand} ➔ mục tiêu Band ${targetBand} (${dailyHours} tiếng/ngày). ${prioritizedFixes.join(' • ')}.`,
      blueprintProfile: blueprintProfile
    };

    // 6. Lọc kho bài tập (Cứu bài khẩn cấp 100% câu sai + Bài nghe giảng)
    const retainedNodes = this.pruneCurriculumByBands(startBand, targetBand, aiOptions);
    const totals = this.calculateTotals(retainedNodes, 'normal', dailyHours, startBand, targetBand);
    const scheduleData = this.generateDailyCalendar(retainedNodes, 'normal', dailyHours, startBand, targetBand, aiOptions);

    const studentEmail = (attemptSnapshot.studentEmail || 'guest').toLowerCase().trim();

    return {
      createdAt: new Date().toISOString(),
      studentEmail: studentEmail,
      startBand: startBand,
      targetBand: targetBand,
      speedProfile: dailyHours >= 2.0 ? 'fast' : (dailyHours <= 1.0 ? 'relaxed' : 'normal'),
      dailyHours: dailyHours,
      includeCore3000: includeCore3000,
      currentDay: 1,
      totals: totals,
      schedule: scheduleData.dailySchedule,
      completedNodeIds: [],
      aiDiagnosticData: aiOptions,

      approvalStatus: "approved",
      isLockedByAdmin: false,

      diagnosticSource: {
        attemptId: attemptSnapshot.id || null,
        testTitle: attemptSnapshot.testTitle || "TEST CHẨN ĐOÁN",
        officialBand: details.officialBand || String(startBand),
        potentialBand: details.potentialBand || String(startBand),
        overallScore: details.overallScore || attemptSnapshot.score || "N/A",
        timeSpent: attemptSnapshot.timeSpent || "N/A",
        completedAt: attemptSnapshot.timestamp || new Date().toISOString(),
        blueprintProfile: blueprintProfile,
        roadmapRationale: aiOptions.roadmapRationale
      }
    };
  }
}

// Khởi tạo đối tượng Singleton và xuất khẩu toàn cục
export const curriculumEngineSystem = new CurriculumEngineSystem();
if (typeof window !== 'undefined') window.curriculumEngineSystem = curriculumEngineSystem;

// Xuất khẩu các lớp con để các module khác có thể dùng độc lập khi cần
export { EngineSessionMatrix, EngineRemedialPruner, EnginePhaseScheduler };
