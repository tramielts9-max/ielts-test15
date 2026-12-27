/**
 * diagnostic/js-diag/engine-diag/diag-band-calibrator.js
 * MODULE ĐỊNH VỊ BAND 4 KỸ NĂNG CHUẨN IELTS (L + R + W + S)/4 & TRÍCH XUẤT BLUEPRINT LỖ HỔNG
 * - Tính Band độc lập từng kỹ năng (Listening, Reading, Writing AI, Speaking AI)
 * - Áp dụng trần đề thi chuẩn xác: Test 1 (Max 5.0), Test 2 (Max 6.5), Test 3 (Max 8.0), Full Test (9.0)
 * - Chấm thật Bản 1 (Chuẩn giờ 00:00) vs Bản 2 (Toàn diện), bỏ hoàn toàn lỗi trừ cứng -10 điểm
 * - Trích xuất chuẩn mã grammarTag (G_PAST_SIMPLE...), weakWritingCriteria, weakSpeakingCriteria & vocabProfile (Core 3000)
 */

import { roundIELTS, calculateSmartOverCap } from '../diag-ai.js';

export class DiagBandCalibrator {
  constructor() {}

  countWords(str) {
    if (!str || typeof str !== 'string') return 0;
    const cleaned = str
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/[^\p{L}\p{N}\s]/gu, '')
      .trim();
    if (!cleaned) return 0;
    return cleaned.split(/\s+/).filter(Boolean).length;
  }

  // Quy đổi tỷ lệ đúng Listening / Reading sang Band kỹ năng chuẩn theo trần của từng bài test
  convertObjectiveToBand(score, total, testId = 'test_01') {
    const s = Number(score) || 0;
    const t = Number(total) || 0;
    if (t <= 0 || s <= 0) return 0.0;
    const ratio = Math.max(0, Math.min(1, s / t));

    if (testId === 'test_01') {
      // Test 1 đo dải 1.0 -> 5.0 (80% -> 4.0, 95%+ -> 5.0)
      return roundIELTS(Math.min(5.0, 1.0 + ratio * 4.0));
    }
    if (testId === 'test_02') {
      // Test 2 đo dải 2.5 -> 6.5 (80% -> 5.5-6.0, 95%+ -> 6.5)
      return roundIELTS(Math.min(6.5, 2.0 + ratio * 4.5));
    }
    if (testId === 'test_03') {
      // Test 3 đo dải 3.5 -> 8.0
      return roundIELTS(Math.min(8.0, 3.0 + ratio * 5.0));
    }
    // Full test chuẩn Cambridge (thang 40 câu -> 0.0 - 9.0)
    const raw = ratio * 9.0;
    return roundIELTS(Math.min(9.0, raw));
  }

  // Tính Band tổng chuẩn IELTS 4 kỹ năng: (L + R + W + S) / 4, có yếu tố xác nhận từ Ngữ pháp & Từ vựng
  calculate4SkillBand(testId, lBand, rBand, wBand, sBand, grammarPct = 0, vocabPct = 0) {
    const L = Math.max(0, Number(lBand) || 0);
    const R = Math.max(0, Number(rBand) || 0);
    const W = Math.max(0, Number(wBand) || 0);
    const S = Math.max(0, Number(sBand) || 0);

    const avg4 = (L + R + W + S) / 4;
    let overallNum = roundIELTS(avg4);

    // Áp trần bài test để không ảo điểm ở bài kiểm tra cấp độ thấp
    const maxCap = testId === 'test_01' ? 5.0 : (testId === 'test_02' ? 6.5 : (testId === 'test_03' ? 8.0 : 9.0));
    overallNum = Math.min(maxCap, overallNum);

    const estimatedBand = overallNum.toFixed(1);
    const skills = [
      { key: 'Listening', val: L },
      { key: 'Reading', val: R },
      { key: 'Writing', val: W },
      { key: 'Speaking', val: S }
    ].sort((a, b) => a.val - b.val);

    const weakest = skills[0];
    const strongest = skills[skills.length - 1];

    let bandReason = '';
    if (overallNum === 0) {
      bandReason = 'Chưa có đủ dữ liệu làm bài để định vị năng lực.';
    } else if (overallNum < 3.5) {
      bandReason = `Nền tảng còn mỏng (Ngữ pháp ${grammarPct}%, Từ vựng ${vocabPct}%). Điểm nghẽn lớn nhất là ${weakest.key} (Band ${weakest.val.toFixed(1)}). Cần củng cố gốc Core 3000 & Ngữ pháp nền trước khi vào đề.`;
    } else if (overallNum < 5.0) {
      bandReason = `Đã có nền nhận diện cơ bản (${strongest.key} nổi bật hơn ở Band ${strongest.val.toFixed(1)}), nhưng ${weakest.key} (Band ${weakest.val.toFixed(1)}) đang kéo điểm tổng. Cần xử lý điểm nghẽn này ngay ở Chặng 1–2.`;
    } else if (overallNum < 6.5) {
      bandReason = `Năng lực trung cấp khá vững (${strongest.key} Band ${strongest.val.toFixed(1)}). Để bật lên 6.5+, cần bứt phá ${weakest.key} (hiện Band ${weakest.val.toFixed(1)}) và tăng tốc độ tránh cạn giờ.`;
    } else {
      bandReason = `Nền tảng học thuật tốt (Overall Band ${estimatedBand}). Tập trung tinh chỉnh kỹ thuật tránh bẫy chuyên sâu ở ${weakest.key} (Band ${weakest.val.toFixed(1)}) để chinh phục mục tiêu cao.`;
    }

    return {
      estimatedBand,
      overallNum,
      lBand: L.toFixed(1),
      rBand: R.toFixed(1),
      wBand: W.toFixed(1),
      sBand: S.toFixed(1),
      weakestSkill: weakest.key,
      strongestSkill: strongest.key,
      bandReason
    };
  }

  // Giữ tương thích ngược cho các module cũ gọi calculateOverallScore
  calculateOverallScore(liveGrammar, liveLis, liveRead, liveWBand, liveSBand = 0, liveVocab = null) {
    const gRatio = (liveGrammar && liveGrammar.total > 0) ? (liveGrammar.score / liveGrammar.total) : 0;
    const vRatio = (liveVocab && liveVocab.total > 0) ? (liveVocab.score / liveVocab.total) : gRatio;
    const lRatio = (liveLis && liveLis.total > 0) ? (liveLis.score / liveLis.total) : 0;
    const rRatio = (liveRead && liveRead.total > 0) ? (liveRead.score / liveRead.total) : 0;
    const wRatio = (parseFloat(liveWBand) || 0) / 9.0;
    const sRatio = (parseFloat(liveSBand) || 0) / 9.0;

    // 4 kỹ năng chính (20% mỗi kỹ năng = 80%) + Ngữ pháp/Từ vựng (20%)
    const overallScore = Math.round(
      (lRatio * 20) + (rRatio * 20) + (wRatio * 20) + (sRatio * 20) + (((gRatio + vRatio) / 2) * 20)
    );
    return Math.max(0, Math.min(100, overallScore));
  }

  estimateWritingBand(task1Words, task2Words, testId) {
    const t1Words = parseInt(task1Words, 10) || 0;
    const t2Words = parseInt(task2Words, 10) || 0;
    let t1Band = t1Words === 0 ? 0.0 : (t1Words < 20 ? 2.0 : (t1Words < 50 ? 3.5 : 4.5));
    let t2Band = t2Words === 0 ? 0.0 : (t2Words < 40 ? 1.5 : (t2Words < 100 ? 3.5 : 4.5));
    const rawCombined = roundIELTS((t1Band * 1 + t2Band * 2) / 3);
    const finalBand = parseFloat(calculateSmartOverCap(rawCombined, testId));
    return { t1Band, t2Band, finalBand };
  }

  estimateSpeakingBand(totalWords, testId) {
    const words = parseInt(totalWords, 10) || 0;
    const sBand = words === 0 ? 0.0 : (words < 25 ? 2.0 : (words < 60 ? 3.5 : 4.5));
    return parseFloat(calculateSmartOverCap(sBand, testId));
  }

  extractReadingSkillTagsFromWrong(w) {
    if (!w || typeof w !== 'object') return [];
    const results = [];
    if (w.skillTag) results.push(String(w.skillTag).toUpperCase().trim());

    const meta = `${String(w.questionType || '')} ${String(w.questionGroup || '')} ${String(w.behaviorTag || '')}`.toUpperCase();
    if (meta.includes('YES') && meta.includes('NO')) results.push('YNNG');
    else if (meta.includes('TRUE') && meta.includes('FALSE')) results.push('TFNG');
    if (meta.includes('SUMMARY') && meta.includes('BOX')) results.push('SUMMARY_BOX');
    else if (meta.includes('SUMMARY')) results.push('SUMMARY_COMP');
    if (meta.includes('NOTE') || meta.includes('SENTENCE COMPLETION')) results.push('NOTE_COMP');
    if (meta.includes('MATCHING INFO')) results.push('MATCH_INFO');
    if (meta.includes('MATCHING FEATURE') || meta.includes('MATCHING NAME')) results.push('MATCH_FEATURES');
    if (meta.includes('MATCHING ENDING') || meta.includes('SENTENCE ENDING')) results.push('MATCH_ENDINGS');
    if (meta.includes('MULTIPLE CHOICE')) results.push('MCQ');

    if (w.behaviorTag) results.push(String(w.behaviorTag).trim());
    if (w.questionNum) results.push(`READ_Q${w.questionNum}`);
    return results.filter(Boolean);
  }

  extractBlueprintProfile(testId, liveGrammar, liveRead, liveLis, liveWritingSub, liveSpkWords, liveVocab = null, wAiResult = null, sAiResult = null) {
    const failedReadingSet = new Set();
    ((liveRead && liveRead.wrongList) || []).forEach(w => {
      this.extractReadingSkillTagsFromWrong(w).forEach(tag => failedReadingSet.add(tag));
    });

    // Ưu tiên mã chuẩn grammarTag (G_PAST_SIMPLE, G_ARTICLES...) khớp 1-1 với manifest-s1-s2-system.js
    const wrongGrammarTags = Array.from(new Set(
      ((liveGrammar && liveGrammar.wrongList) || [])
        .map(w => w.grammarTag || w.topic || `G_Q${w.num}`)
        .filter(Boolean)
    ));

    const weakWritingCriteria = Array.isArray(wAiResult?.weakCriteria) && wAiResult.weakCriteria.length > 0
      ? wAiResult.weakCriteria
      : ((liveWritingSub && liveWritingSub.task2Words === 0) ? ["TR_TASK2_MISSING", "GRA"] : ["CC", "GRA"]);

    const weakSpeakingCriteria = Array.isArray(sAiResult?.weakCriteria) && sAiResult.weakCriteria.length > 0
      ? sAiResult.weakCriteria
      : ((liveSpkWords < 50) ? ["FC_SHORT_RESPONSE", "PR"] : ["GRA", "PR"]);

    const vocabProfile = liveVocab ? {
      score: liveVocab.score,
      total: liveVocab.total,
      scorePercent: liveVocab.scorePercent,
      corePercent: liveVocab.corePercent,
      needsCore3000: !!liveVocab.needsCore3000
    } : { score: 0, total: 0, scorePercent: 0, corePercent: 100, needsCore3000: testId === 'test_01' };

    return {
      testId: testId || 'test_01',
      wrongGrammarTags,
      failedReadingSkills: Array.from(failedReadingSet),
      failedListeningSkills: ((liveLis && liveLis.wrongList) || [])
        .map(w => `LIS_P${w.partNum || 1}_Q${w.num}`)
        .filter(Boolean),
      weakWritingCriteria,
      weakSpeakingCriteria,
      vocabProfile,
      includeCore3000: vocabProfile.needsCore3000
    };
  }
}

export const diagBandCalibrator = new DiagBandCalibrator();
