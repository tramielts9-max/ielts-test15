/**
 * diagnostic/js-diag/diag-vocab.js
 * PHẦN 1B: KIỂM TRA VỐN TỪ VỰNG ĐẦU VÀO KẾT NỐI TRỰC TIẾP KHO CORE 3000 / IELTS 300 / IELTS 540
 * - Test 1: 15 câu trực tiếp từ bộ 3000 từ cơ bản (Core 3000) trải đều từ Unit 1 đến Unit 55
 * - Test 2: 5 câu Core 3000 (trung cấp) + 10 câu IELTS 300 (học thuật nền tảng)
 * - Test 3: 5 câu IELTS 300 + 10 câu IELTS 540 (học thuật nâng cao Band 6.5 - 7.5+)
 * - Kết hợp 10 câu Trắc nghiệm nghĩa trong ngữ cảnh + 5 câu Điền từ chủ động (gợi ý chữ cái đầu)
 * - Tự động kết luận cờ `needsCore3000` để Lộ trình tự bật/tắt bộ 3000 từ cơ bản
 */

export class DiagVocabEngine {
  constructor(options = {}) {
    this.containerId = options.containerId || 'vocabQuestionsMount';
    this.testId = 'test_01';
    this.questions = [];
    this.userAnswers = {};
    this.isReviewMode = false;
  }

  cleanWordHead(rawWord = '') {
    return String(rawWord || '').replace(/\s*\([^)]*\)\s*/g, '').trim();
  }

  // Deterministic pseudo-random selector so each testId+setNum gets a consistent curated word list
  pickDeterministic(list, count, seed = 1) {
    if (!Array.isArray(list) || list.length === 0) return [];
    const copy = [...list];
    const picked = [];
    let s = seed * 9301 + 49297;
    while (picked.length < count && copy.length > 0) {
      s = (s * 9301 + 49297) % 233280;
      const idx = s % copy.length;
      picked.push(copy.splice(idx, 1)[0]);
    }
    return picked;
  }

  async fetchJsonSafe(url) {
    try {
      const res = await fetch(url);
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data) ? data : (Array.isArray(data?.words) ? data.words : []);
    } catch (e) {
      return [];
    }
  }

  async loadForTest(testId = 'test_01', setNum = 1) {
    this.testId = testId || 'test_01';
    this.userAnswers = {};
    this.isReviewMode = false;

    const sOffset = (setNum - 1) * 3;
    const pad2 = (n) => String(Math.max(1, Math.min(60, n))).padStart(2, '0');

    let sources = [];
    if (this.testId === 'test_01') {
      sources = [
        { url: `../vocab/data-v/core3000/core3000_unit${pad2(1 + sOffset)}.json`, tier: 'core3000', take: 3 },
        { url: `../vocab/data-v/core3000/core3000_unit${pad2(12 + sOffset)}.json`, tier: 'core3000', take: 3 },
        { url: `../vocab/data-v/core3000/core3000_unit${pad2(24 + sOffset)}.json`, tier: 'core3000', take: 3 },
        { url: `../vocab/data-v/core3000/core3000_unit${pad2(38 + sOffset)}.json`, tier: 'core3000', take: 3 },
        { url: `../vocab/data-v/core3000/core3000_unit${pad2(52 + sOffset)}.json`, tier: 'core3000', take: 3 }
      ];
    } else if (this.testId === 'test_02') {
      sources = [
        { url: `../vocab/data-v/core3000/core3000_unit${pad2(30 + sOffset)}.json`, tier: 'core3000', take: 5 },
        { url: `../vocab/data-v/ielts300_unit${String(Math.min(10, 1 + setNum)).padStart(2, '0')}.json`, tier: 'ielts300', take: 5 },
        { url: `../vocab/data-v/ielts300_unit${String(Math.min(10, 5 + setNum)).padStart(2, '0')}.json`, tier: 'ielts300', take: 5 }
      ];
    } else {
      sources = [
        { url: `../vocab/data-v/ielts300_unit${String(Math.min(10, 6 + setNum)).padStart(2, '0')}.json`, tier: 'ielts300', take: 5 },
        { url: `../vocab/data-v/ielts540_unit${String(Math.min(18, 2 + sOffset)).padStart(2, '0')}.json`, tier: 'ielts540', take: 5 },
        { url: `../vocab/data-v/ielts540_unit${String(Math.min(18, 10 + sOffset)).padStart(2, '0')}.json`, tier: 'ielts540', take: 5 }
      ];
    }

    const loadedPools = await Promise.all(sources.map(async (src) => {
      const items = await this.fetchJsonSafe(src.url);
      return { ...src, items };
    }));

    const allDistractorPool = loadedPools.flatMap(p => p.items).filter(x => x && x.word && x.meaning);
    const selectedRaw = [];

    loadedPools.forEach((pool, idx) => {
      const valid = pool.items.filter(x => x && x.word && x.meaning && this.cleanWordHead(x.word).length >= 3);
      const chosen = this.pickDeterministic(valid, pool.take, setNum * 17 + idx + 1);
      chosen.forEach(w => selectedRaw.push({ ...w, tier: pool.tier }));
    });

    // Build 10 MCQ + 5 Active Recall Fill-in questions
    this.questions = selectedRaw.slice(0, 15).map((item, idx) => {
      const cleanWord = this.cleanWordHead(item.word);
      const isFill = idx >= 10; // last 5 items are active recall with first-letter hint
      const qId = `${this.testId}_v${String(idx + 1).padStart(2, '0')}`;

      // Extract clean English example sentence (before Vietnamese translation in parens)
      const rawEx = String(item.example || '').trim();
      const enExMatch = rawEx.match(/^([^(]+)/);
      const enExample = enExMatch ? enExMatch[1].trim() : '';

      if (isFill) {
        const maskedEx = enExample
          ? enExample.replace(new RegExp(`\\b${cleanWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[a-z]*\\b`, 'i'), '________')
          : `Từ tiếng Anh có nghĩa là "${item.meaning}"`;
        const firstLetter = cleanWord.charAt(0).toLowerCase();
        return {
          id: qId,
          num: idx + 1,
          type: 'fill',
          tier: item.tier,
          wordRaw: item.word,
          answer: cleanWord.toLowerCase(),
          phonetic: item.phonetic || '',
          meaning: item.meaning,
          example: rawEx,
          hint: (() => {
            const parts = cleanWord.trim().split(/\s+/).filter(Boolean);
            const lenDesc = parts.length > 1
              ? `${parts.length} từ (${parts.map(p => p.length).join(' + ')} chữ cái)`
              : `${cleanWord.length} chữ cái`;
            return `Bắt đầu bằng chữ "${firstLetter.toUpperCase()}..." (${lenDesc})`;
          })(),
          prompt: `Điền từ tiếng Anh phù hợp cho nghĩa <b>"${item.meaning}"</b>: <div style="margin-top:6px; color:#334155; font-style:italic;">"${maskedEx}"</div>`
        };
      }

      // Build 3 distractors from pool
      const distractors = this.pickDeterministic(
        allDistractorPool.filter(d => d.meaning && d.meaning.toLowerCase() !== item.meaning.toLowerCase()),
        3,
        idx * 31 + setNum * 7
      ).map(d => d.meaning);

      while (distractors.length < 3) {
        distractors.push(['Sự thay đổi đột ngột', 'Tình trạng ổn định', 'Khả năng thích nghi'][distractors.length]);
      }

      const rawChoices = [item.meaning, ...distractors];
      // Deterministic shuffle
      const shuffled = this.pickDeterministic(rawChoices, 4, idx * 13 + setNum * 5);
      const letters = ['A', 'B', 'C', 'D'];
      const correctIdx = shuffled.indexOf(item.meaning);
      const options = shuffled.map((m, i) => `${letters[i]}. ${m}`);

      return {
        id: qId,
        num: idx + 1,
        type: 'choice',
        tier: item.tier,
        wordRaw: item.word,
        phonetic: item.phonetic || '',
        meaning: item.meaning,
        example: rawEx,
        options,
        answer: letters[correctIdx >= 0 ? correctIdx : 0],
        prompt: `Chọn nghĩa tiếng Việt đúng nhất của từ <b style="color:#0284C7; font-size:15.5px;">${item.word}</b> ${item.phonetic ? `<span style="color:#64748B; font-weight:700;">${item.phonetic}</span>` : ''}:`
      };
    });

    return this.questions.length > 0;
  }

  render() {
    const mount = document.getElementById(this.containerId);
    if (!mount) return;
    if (this.questions.length === 0) {
      mount.innerHTML = '';
      return;
    }

    const tierLabel = this.testId === 'test_01'
      ? 'Bộ 3000 Từ Cơ Bản (Core 3000)'
      : (this.testId === 'test_02' ? 'Core 3000 + IELTS 300 Học Thuật' : 'IELTS 300 + IELTS 540 Học Thuật Nâng Cao');

    let html = `
      <div style="margin-top:28px; padding-top:20px; border-top:3px dashed #E8E2D8;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:14px;">
          <div>
            <h4 style="margin:0; font-size:16.5px; font-weight:900; color:#0284C7;">
              <i class="fa-solid fa-spell-check"></i> PHẦN 1B: KIỂM TRA VỐN TỪ VỰNG (${this.questions.length} CÂU)
            </h4>
            <div style="font-size:12.5px; font-weight:700; color:#64748B; margin-top:2px;">
              Nguồn đối chuẩn: <b>${tierLabel}</b> • Kết quả phần này quyết định việc bật/miễn bộ 3000 từ cơ bản trong Lộ trình.
            </div>
          </div>
          <span style="font-size:11.5px; font-weight:900; background:#E0F2FE; color:#0369A1; padding:4px 10px; border-radius:999px;">
            10 Trắc nghiệm + 5 Gợi nhớ chủ động
          </span>
        </div>
    `;

    this.questions.forEach((q) => {
      const tierBadge = q.tier === 'core3000'
        ? `<span style="font-size:11px; background:#FEF3C7; color:#92400E; padding:2px 8px; border-radius:6px; font-weight:800;">Core 3000</span>`
        : (q.tier === 'ielts300'
          ? `<span style="font-size:11px; background:#DBEAFE; color:#1E40AF; padding:2px 8px; border-radius:6px; font-weight:800;">IELTS 300</span>`
          : `<span style="font-size:11px; background:#F3E8FF; color:#6D28D9; padding:2px 8px; border-radius:6px; font-weight:800;">IELTS 540</span>`);

      if (q.type === 'choice') {
        html += `
          <div class="q-item-box" id="box_${q.id}" data-skill="vocab" data-qid="${q.id}" style="background:#FAF7F2; border:2px solid #E8E2D8; border-radius:16px; padding:16px; margin-bottom:12px;">
            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; margin-bottom:8px;">
              <div style="font-size:14px; font-weight:800; color:#1E293B; line-height:1.5;">
                Từ vựng ${q.num}. ${q.prompt}
              </div>
              ${tierBadge}
            </div>
            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(210px, 1fr)); gap:8px;">
              ${q.options.map(opt => {
                const letter = opt.charAt(0);
                return `
                  <label class="option-label" onclick="window.diagVocabEngine.recordAnswer('${q.id}', '${letter}')">
                    <input type="radio" name="ans_${q.id}" value="${letter}">
                    <span>${opt}</span>
                  </label>
                `;
              }).join('')}
            </div>
            <div id="fb_${q.id}" style="display:none; font-size:12.5px; font-weight:700; margin-top:10px; padding:8px 12px; border-radius:10px;"></div>
          </div>
        `;
      } else {
        html += `
          <div class="q-item-box" id="box_${q.id}" data-skill="vocab" data-qid="${q.id}" style="background:#FAF7F2; border:2px solid #E8E2D8; border-radius:16px; padding:16px; margin-bottom:12px;">
            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; margin-bottom:8px;">
              <div style="font-size:14px; font-weight:800; color:#1E293B; line-height:1.5;">
                Từ vựng ${q.num}. ${q.prompt}
              </div>
              ${tierBadge}
            </div>
            <div style="font-size:12px; font-weight:700; color:#0369A1; margin-bottom:6px;">💡 Gợi ý: ${q.hint}</div>
            <input type="text" id="inp_${q.id}" class="diag-input" placeholder="Gõ từ tiếng Anh đúng chính tả..." oninput="window.diagVocabEngine.recordAnswer('${q.id}', this.value)" style="margin-top:0;">
            <div id="fb_${q.id}" style="display:none; font-size:12.5px; font-weight:700; margin-top:10px; padding:8px 12px; border-radius:10px;"></div>
          </div>
        `;
      }
    });

    html += `</div>`;
    mount.innerHTML = html;
    this.restoreUserInputsUI();
  }

  recordAnswer(qId, val) {
    if (this.isReviewMode) return;
    this.userAnswers[qId] = String(val || '').trim();
    if (window.diagTelemetry?.recordAnswerEvent) {
      window.diagTelemetry.recordAnswerEvent('vocab', qId, this.userAnswers[qId]);
    }
    if (window.diagEngine?.updateProgressUI) {
      window.diagEngine.updateProgressUI();
    }
  }

  restoreUserInputsUI() {
    Object.entries(this.userAnswers).forEach(([qId, val]) => {
      const radio = document.querySelector(`input[name="ans_${qId}"][value="${val}"]`);
      if (radio) radio.checked = true;
      const inp = document.getElementById(`inp_${qId}`);
      if (inp) inp.value = val;
    });
  }

  evaluate(overrideAnswers = null) {
    const ansMap = overrideAnswers || this.userAnswers || {};
    let score = 0;
    let coreTotal = 0;
    let coreCorrect = 0;
    const total = this.questions.length;
    const wrongList = [];
    const details = [];

    this.questions.forEach((q) => {
      const chosen = String(ansMap[q.id] || '').trim();
      let isCorrect = false;
      if (q.type === 'choice') {
        isCorrect = chosen.toUpperCase() === String(q.answer || '').toUpperCase();
      } else {
        const cleanUser = chosen.toLowerCase().replace(/[^a-z-]/g, '');
        const cleanExp = String(q.answer || '').toLowerCase().replace(/[^a-z-]/g, '');
        isCorrect = cleanUser.length > 0 && cleanUser === cleanExp;
      }

      if (q.tier === 'core3000') {
        coreTotal++;
        if (isCorrect) coreCorrect++;
      }
      if (isCorrect) score++;

      const expectedDisplay = q.type === 'choice'
        ? `${q.answer} (${q.meaning})`
        : `${q.answer} (${q.meaning})`;

      const d = {
        num: q.num,
        questionId: q.id,
        tier: q.tier,
        word: q.wordRaw,
        meaning: q.meaning,
        example: q.example,
        userAnswer: chosen || '(Bỏ trống)',
        expectedAnswer: expectedDisplay,
        isCorrect
      };
      details.push(d);
      if (!isCorrect) wrongList.push(d);
    });

    const scorePercent = total > 0 ? Math.round((score / total) * 100) : 0;
    const corePercent = coreTotal > 0 ? Math.round((coreCorrect / coreTotal) * 100) : 100;
    // Bật Core 3000 nếu Test 1 đạt < 75% hoặc nhóm từ Core 3000 đạt < 65%
    const needsCore3000 = (this.testId === 'test_01' && scorePercent < 75) || (coreTotal > 0 && corePercent < 65);

    return {
      score,
      total,
      scorePercent,
      coreCorrect,
      coreTotal,
      corePercent,
      needsCore3000,
      wrongList,
      details,
      answersSnapshot: { ...ansMap }
    };
  }

  renderReviewMode(evalResult) {
    this.isReviewMode = true;
    if (evalResult?.answersSnapshot) {
      this.userAnswers = evalResult.answersSnapshot;
      this.restoreUserInputsUI();
    }

    (evalResult?.details || []).forEach((d) => {
      const box = document.getElementById(`box_${d.questionId}`);
      const fb = document.getElementById(`fb_${d.questionId}`);
      const inp = document.getElementById(`inp_${d.questionId}`);

      if (box) {
        box.dataset.isCorrect = d.isCorrect ? 'true' : 'false';
        box.style.borderColor = d.isCorrect ? '#22C55E' : '#EF4444';
        box.style.background = d.isCorrect ? '#F0FDF4' : '#FEF2F2';
      }
      if (inp) inp.disabled = true;
      box?.querySelectorAll('input[type="radio"]').forEach(r => r.disabled = true);

      if (fb) {
        fb.style.display = 'block';
        fb.style.background = d.isCorrect ? '#DCFCE7' : '#FEE2E2';
        fb.style.color = d.isCorrect ? '#166534' : '#991B1B';
        fb.innerHTML = `
          <div>${d.isCorrect ? '✓ CHÍNH XÁC' : '✗ CHƯA ĐÚNG'} • Đáp án: <b>${d.expectedAnswer}</b></div>
          ${d.example ? `<div style="margin-top:3px; font-weight:600; color:#334155;">📖 Ví dụ: ${d.example}</div>` : ''}
        `;
      }
    });
  }
}

export const diagVocabEngine = new DiagVocabEngine();
window.diagVocabEngine = diagVocabEngine;
