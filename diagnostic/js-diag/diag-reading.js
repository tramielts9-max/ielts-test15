/**
 * diagnostic/js-diag/diag-reading.js
 * BỘ MÁY READING HYBRID CHO CẢ 3 TEST (TEST 1, 2, 3 & FULL TEST)
 * BẢN FULL ĐẦY ĐỦ 100% - KHÔNG CẮT BỚT BẤT KỲ DÒNG NÀO
 * - TÍCH HỢP HIGHLIGHT KHÔNG GIỚI HẠN & BẢO LƯU VẾT BÔI VÀNG KHI CHUYỂN BÀI
 * - XÓA HIGHLIGHT TRỰC TIẾP BẰNG CLICK CHUỘT
 * - PHÒNG NGỰ BỎ TRỐNG BÀI: 0 CÂU ĐÚNG ➔ SCORE = 0
 * - GIỮ NGUYÊN RESIZER 3D DUOLINGO KÉO THẢ MÀN HÌNH
 * - BỔ SUNG TỰ NHẬN DIỆN DẠNG CÂU HỎI READING CHUẨN (TFNG, YNNG, NOTE_COMP, MATCH_INFO...) KỂ CẢ KHI ĐỀ CHƯA PHÂN LOẠI SẴN
 */

export class DiagReadingEngine {
  constructor(options = {}) {
    this.containerId = options.containerId || 'readingQuestionsMount';
    this.testData = null;
    this.mode = "FLAT_CAM"; // 'TWO_TIER' | 'FLAT_CAM' | 'GROUPED_CAM'
    this.title = "";
    this.passageHtml = "";
    this.passageText = "";
    
    this.questionsList = [];
    this.groups = [];
    this.questionsMap = {};
    this.expectedAnswers = {};

    this.userAnswers = {};
    this.metrics = {};
    this.isReviewMode = false;

    // Bộ nhớ đệm lưu vết DOM đã highlight của bài đọc
    this.savedPassageDom = null;
  }

  // =========================================================================
  // 1. NẠP DỮ LIỆU ĐỀ THI
  // =========================================================================
  async loadTestFromJson(jsonUrl) {
    try {
      const res = await fetch(`${jsonUrl}?t=${Date.now()}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}: Không thể tải file ${jsonUrl}`);
      const data = await res.json();

      this.testData = data;
      this.title = data.title || data.passageTitle || "Reading Diagnostic";
      this.passageText = data.passageText || "";
      this.passageHtml = data.passageHtml || data.passageText || "";

      this.userAnswers = {};
      this.metrics = {};
      this.isReviewMode = false;
      this.savedPassageDom = null;

      // 1. Two-Tier (Test 1)
      if (data.formatType === "TWO_TIER" || (Array.isArray(data.questions) && data.questions[0]?.tier1Options)) {
        this.mode = "TWO_TIER";
        this.questionsList = data.questions || [];
      // 2. Grouped Cambridge (Full Test)
      } else if (Array.isArray(data.groups) && data.groups.length > 0) {
        this.mode = "GROUPED_CAM";
        this.groups = data.groups;
        this.questionsMap = data.questions || {};
        this.expectedAnswers = data.answers || {};
      // 3. Flat Cambridge (Test 2 & Test 3)
      } else {
        this.mode = "FLAT_CAM";
        this.questionsList = Array.isArray(data.questions) ? data.questions : Object.values(data.questions || {});
      }

      return true;
    } catch (err) {
      console.error("[DiagReadingEngine] Lỗi:", err);
      const mount = document.getElementById(this.containerId);
      if (mount) {
        mount.innerHTML = `<div style="text-align:center; padding:30px; color:#DC2626; font-weight:800;">⚠️ Lỗi nạp Reading: ${err.message}</div>`;
      }
      return false;
    }
  }

  // =========================================================================
  // 2. RENDER GIAO DIỆN
  // =========================================================================
  render() {
    const mount = document.getElementById(this.containerId);
    if (!mount || !this.testData) return;

    if (this.mode === "TWO_TIER") {
      this.renderTwoTierView(mount);
    } else if (this.mode === "FLAT_CAM") {
      this.renderFlatCamView(mount);
    } else {
      this.renderGroupedCamView(mount);
    }

    this.restoreUserInputsUI();
    this.initDraggableResizer('diagSplitWrap', 'diagLeftPane', 'diagResizerBar', 'diagRightPane');
    
    // Gắn highlighter trực tiếp vào cột bài đọc bên trái để tính toán tọa độ chuẩn xác
    const leftPane = document.getElementById('diagLeftPane');
    if (leftPane) {
      this.initTextHighlighter(leftPane);
    }
  }

  // --- A. GIAO DIỆN TWO-TIER (TEST 1 NỀN TẢNG) ---
  renderTwoTierView(mount) {
    let qHtml = '';

    this.questionsList.forEach((q, idx) => {
      this.initQuestionMetric(q.id, Date.now());

      const snippet = q.passageSnippet ? `
        <div style="background:#FFFDF7; border:1px solid #CBD5E1; border-left:4px solid #8B1518; padding:10px 14px; border-radius:10px; font-size:13.5px; line-height:1.6; color:#334155; margin-bottom:10px; font-style:italic;">
          "${q.passageSnippet}"
        </div>
      ` : '';

      qHtml += `
        <div class="q-item-box" id="box_${q.id}" style="background:#FFFFFF; border:2px solid #E8E2D8; border-radius:16px; padding:18px; margin-bottom:16px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <span style="font-size:12px; font-weight:900; color:#8B1518; text-transform:uppercase;">
              CÂU ${idx + 1} (${q.level || 'A2'}) — ${q.type || 'Khảo sát nền tảng'}
            </span>
            <span id="badge_status_${q.id}" style="display:none; font-size:11.5px; font-weight:800; padding:2px 8px; border-radius:6px;"></span>
          </div>

          ${snippet}

          <b style="font-size:14.5px; color:#1E293B; display:block; margin-bottom:10px; line-height:1.5;">
            ${q.statement || q.questionText || q.prompt}
          </b>

          <div style="font-size:12px; font-weight:900; color:#0284C7; margin-bottom:6px; text-transform:uppercase;">
            Tầng 1: Lựa chọn của em
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            ${(q.tier1Options || []).map(opt => {
              const optLetter = opt.charAt(0);
              return `
                <label class="option-label" style="flex:1; min-width:140px; margin-top:0;" onclick="window.diagReadingEngine.onSelectTier1('${q.id}', '${optLetter}')">
                  <input type="radio" name="t1_${q.id}" value="${optLetter}">
                  <span>${opt}</span>
                </label>
              `;
            }).join('')}
          </div>

          <div id="tier2_box_${q.id}" style="display:none; margin-top:12px; padding:14px; background:#FFFBEB; border:2px dashed #F59E0B; border-radius:12px;">
            <div style="font-size:12px; font-weight:900; color:#92400E; margin-bottom:8px; text-transform:uppercase;">
              🔍 Tầng 2: Chọn câu trích dẫn chứng minh:
            </div>
            <div id="tier2_options_${q.id}" style="display:flex; flex-direction:column; gap:6px;"></div>
          </div>

          <div id="review_feedback_${q.id}" style="display:none; margin-top:10px; padding:10px 14px; border-radius:10px; font-size:13px; line-height:1.5;"></div>
        </div>
      `;
    });

    const passageContent = this.savedPassageDom || `
      <h3 style="margin:0 0 12px 0; color:#8B1518; font-size:18px;">📖 ${this.testData.passageTitle || 'BÀI ĐỌC KHẢO SÁT NỀN TẢNG'}</h3>
      <div style="background:#FAF7F2; border:1.5px solid #E8E2D8; border-radius:12px; padding:16px; margin-bottom:16px; font-size:14px; color:#475569;">
        <b>📌 Hướng dẫn cơ chế Two-Tier:</b> Chọn đúng phương án Tầng 1 và chọn đúng câu dẫn chứng Tầng 2 để nhận điểm trọn vẹn.
      </div>
      <div style="white-space:pre-wrap;">${this.passageText || 'Đọc kỹ từng đoạn trích dẫn đính kèm trực tiếp tại mỗi câu hỏi bên phải.'}</div>
    `;

    mount.innerHTML = `
      <div id="diagSplitWrap" style="display:flex; height:calc(100vh - 215px); position:relative; user-select:none;">
        <div id="diagLeftPane" style="width:45%; height:100%; overflow-y:auto; background:#FFFFFF; border:2px solid #E8E2D8; border-left:6px solid #8B1518; border-radius:18px; padding:24px 26px; box-sizing:border-box; line-height:1.8; font-size:15px; color:#1E293B;">
          ${passageContent}
        </div>

        <div id="diagResizerBar" style="width:20px; cursor:col-resize; display:flex; align-items:center; justify-content:center; z-index:10; flex-shrink:0;">
          <div style="width:34px; height:60px; background:#FFFFFF; border:2.5px solid #E8E2D8; border-bottom:5px solid #D3CBC0; border-radius:18px; display:flex; align-items:center; justify-content:center; color:#8B1518; font-size:14px; box-shadow:0 4px 12px rgba(0,0,0,0.08);">
            <i class="fa-solid fa-arrows-left-right"></i>
          </div>
        </div>

        <div id="diagRightPane" style="flex:1; height:100%; overflow-y:auto; padding-right:4px; box-sizing:border-box;">
          ${qHtml}
        </div>
      </div>
    `;
  }

  // --- B. GIAO DIỆN FLAT CAMBRIDGE (TEST 2 & TEST 3) ---
  renderFlatCamView(mount) {
    let qHtml = '';

    this.questionsList.forEach((q, idx) => {
      this.initQuestionMetric(q.id || `q_${idx + 1}`, Date.now());
      const qNum = q.num || idx + 1;
      const qId = q.id || `q_${qNum}`;
      const qText = q.questionText || q.statement || q.prompt || '';

      let answerAreaHtml = '';

      if (q.options && Array.isArray(q.options) && q.options.length > 0) {
        answerAreaHtml = `
          <div style="display:flex; flex-direction:column; gap:6px; margin-top:8px;">
            ${q.options.map(opt => {
              const letter = opt.charAt(0);
              return `
                <label class="option-label" onclick="window.diagReadingEngine.onSelectFlatChoice('${qId}', '${letter}')">
                  <input type="radio" name="flat_${qId}" value="${letter}">
                  <span style="font-weight:900; color:#8B1518; background:#FDEDEE; padding:2px 7px; border-radius:6px; margin-right:4px;">${letter}</span>
                  <span style="flex:1;">${opt.substring(opt.indexOf('.') + 1).trim() || opt}</span>
                </label>
              `;
            }).join('')}
          </div>
        `;
      } else {
        answerAreaHtml = `
          <div style="margin-top:8px;">
            <input type="text" id="flat_inp_${qId}" class="diag-input" placeholder="Gõ câu trả lời..." oninput="window.diagReadingEngine.onInputFlatText('${qId}', this.value)" style="width:100%; padding:10px 14px; border:2px solid #CBD5E1; border-radius:10px; font-weight:700;">
          </div>
        `;
      }

      qHtml += `
        <div class="q-item-box" id="box_${qId}" style="background:#FFFFFF; border:2px solid #E8E2D8; border-radius:16px; padding:18px; margin-bottom:16px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <span style="font-size:12px; font-weight:900; color:#8B1518; text-transform:uppercase;">
              CÂU ${qNum}: ${q.type || 'Cambridge Question'}
            </span>
            <span id="badge_status_${qId}" style="display:none; font-size:11.5px; font-weight:800; padding:2px 8px; border-radius:6px;"></span>
          </div>

          <b style="font-size:14.5px; color:#1E293B; display:block; margin-bottom:8px; line-height:1.5;">
            ${qText}
          </b>

          ${answerAreaHtml}
          <div id="review_feedback_${qId}" style="display:none; margin-top:10px; padding:10px 14px; border-radius:10px; font-size:13px; line-height:1.5;"></div>
        </div>
      `;
    });

    const passageContent = this.savedPassageDom || `
      <h3 style="margin:0 0 12px 0; color:#8B1518; font-size:18px;">${this.title || 'READING PASSAGE'}</h3>
      <div style="line-height:1.85; font-size:15px;">${this.passageHtml || this.passageText}</div>
    `;

    mount.innerHTML = `
      <div id="diagSplitWrap" style="display:flex; height:calc(100vh - 215px); position:relative; user-select:none;">
        <div id="diagLeftPane" style="width:50%; height:100%; overflow-y:auto; background:#FFFFFF; border:2px solid #E8E2D8; border-left:6px solid #8B1518; border-radius:18px; padding:24px 26px; box-sizing:border-box; line-height:1.8; font-size:15px; color:#1E293B;">
          ${passageContent}
        </div>

        <div id="diagResizerBar" style="width:20px; cursor:col-resize; display:flex; align-items:center; justify-content:center; z-index:10; flex-shrink:0;">
          <div style="width:34px; height:60px; background:#FFFFFF; border:2.5px solid #E8E2D8; border-bottom:5px solid #D3CBC0; border-radius:18px; display:flex; align-items:center; justify-content:center; color:#8B1518; font-size:14px; box-shadow:0 4px 12px rgba(0,0,0,0.08);">
            <i class="fa-solid fa-arrows-left-right"></i>
          </div>
        </div>

        <div id="diagRightPane" style="flex:1; height:100%; overflow-y:auto; padding-right:4px; box-sizing:border-box;">
          ${qHtml}
        </div>
      </div>
    `;
  }

  // --- C. GIAO DIỆN CHUẨN CAMBRIDGE / VOL (ĐỒNG BỘ 100% VỚI PHÒNG READING THẬT) ---
  parseReadingOptions(rawOptions) {
    if (!rawOptions) return [];
    if (Array.isArray(rawOptions)) {
      return rawOptions.map((opt, idx) => {
        const defKey = String.fromCharCode(65 + idx);
        if (opt && typeof opt === 'object') {
          return { key: String(opt.key || opt.letter || defKey).trim(), text: String(opt.text || opt.label || '').trim() };
        }
        if (typeof opt === 'string') {
          const m = opt.match(/^([A-Za-z0-9ivxlcdm]+)[\.\:\-\)\s]\s*(.*)$/i);
          if (m) return { key: m[1].trim(), text: m[2] ? m[2].trim() : opt.trim() };
          return { key: defKey, text: opt.trim() };
        }
        return { key: defKey, text: String(opt) };
      });
    }
    if (typeof rawOptions === 'object') {
      return Object.entries(rawOptions).map(([k, v]) => ({ key: String(k).trim(), text: String(v || '').trim() }));
    }
    return [];
  }

  extractMatchingKeys(g, isHeadings = false) {
    const instrPlain = String(g.instructions || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    if (isHeadings) {
      const roman = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii'];
      const found = roman.filter(r => new RegExp(`(?:^|[\\s(>])(${r})[\\.\\)\\:\\s]`, 'i').test(instrPlain));
      if (found.length >= 3) return found;
      const rm = instrPlain.match(/\b(i)\s*[-–—]\s*(iv|v|vi|vii|viii|ix|x|xi|xii)\b/i);
      if (rm) {
        const end = roman.indexOf(rm[2].toLowerCase());
        if (end >= 0) return roman.slice(0, end + 1);
      }
      return ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii'];
    }
    if (Array.isArray(g.paragraphs) && g.paragraphs.length > 0) return g.paragraphs;
    const gOpts = this.parseReadingOptions(g.options || g.endings || g.headings);
    if (gOpts.length > 0) return gOpts.map(o => o.key.toUpperCase());
    const firstQ = (g.questionIds && g.questionIds.length > 0) ? (this.questionsMap || {})[g.questionIds[0]] : null;
    const qOpts = this.parseReadingOptions(firstQ?.options);
    if (qOpts.length > 0) return qOpts.map(o => o.key.toUpperCase());
    const m = instrPlain.match(/\b([A-C])\s*[-–—]\s*([D-L])\b/);
    if (m) {
      const out = [];
      for (let c = m[1].charCodeAt(0); c <= m[2].charCodeAt(0); c++) out.push(String.fromCharCode(c));
      return out;
    }
    return ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
  }

  onToggleDiagMulti(groupKey, optKey, maxAllowed = 2) {
    const wrap = document.getElementById(`diag_choose_two_${groupKey}`);
    if (!wrap) return;
    const checked = Array.from(wrap.querySelectorAll('input[type="checkbox"]:checked'));
    if (checked.length > maxAllowed) {
      const cur = wrap.querySelector(`input[value="${optKey}"]`);
      if (cur) cur.checked = false;
      return;
    }
    const qIds = (wrap.dataset.qids || '').split(',').filter(Boolean);
    const vals = checked.map(c => c.value.trim().toUpperCase()).sort();
    qIds.forEach((qid, idx) => this.onInputAnswer(qid, vals[idx] || ''));
  }

  renderGroupedCamView(mount) {
    const subEl = document.getElementById('diagReadingSubTitle');
    const badgeEl = document.getElementById('diagReadingModeBadge');
    if (subEl) subEl.textContent = 'Đọc bài bên trái và hoàn thành từng nhóm câu hỏi bên phải theo đúng yêu cầu dạng bài và giới hạn số từ.';
    if (badgeEl) badgeEl.textContent = 'Chuẩn IELTS Reading';

    let qContentHtml = '';

    this.groups.forEach((g, gIdx) => {
      const gType = (g.type || '').toLowerCase();
      const gMeta = ((g.title || '') + ' ' + (g.instructions || '')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').toLowerCase();
      const isTFNG = gType.includes('tfng') || gType.includes('true_false') || gMeta.includes('true/false/not given') || (gMeta.includes('true') && gMeta.includes('false') && gMeta.includes('not given'));
      const isYNNG = !isTFNG && (gType.includes('ynng') || gType.includes('yes_no') || gMeta.includes('yes/no/not given') || (gMeta.includes('yes') && gMeta.includes('no') && gMeta.includes('not given')));
      const isMatchingHeadings = gType.includes('matching_headings') || gMeta.includes('list of headings') || gMeta.includes('correct heading');
      const isMatchingEndings = gType.includes('matching_endings') || gMeta.includes('complete each sentence with the correct ending');
      const isMatchingMatrix = !isMatchingHeadings && !isMatchingEndings && (
        gType.includes('matching_info') || gType.includes('matching_paragraphs') ||
        gType.includes('matching_names') || gType.includes('matching_features') ||
        gType === 'matching' || gMeta.includes('which paragraph') || gMeta.includes('contains the following information') || gMeta.includes('which section')
      );
      const isChooseMulti = gType === 'mcq_multi' || gType === 'multiselect' || gType === 'mcq_multiple' || (gMeta.includes('choose two') && (g.questionIds || []).length >= 2);

      const gOpts = this.parseReadingOptions(g.options || g.endings || g.headings);
      const firstQ = (g.questionIds && g.questionIds.length > 0) ? (this.questionsMap || {})[g.questionIds[0]] : null;
      const firstQOpts = this.parseReadingOptions(firstQ?.options);

      let inner = '';

      if (g.template) {
        let tmpl = g.template;
        (g.questionIds || []).forEach(qId => {
          const q = (this.questionsMap || {})[qId] || {};
          const num = q.num || qId.replace('q', '');
          const w = q.inputWidth || '130px';
          const inputEl = `
            <input type="text" class="diag-input" id="inp_grp_${qId}" style="width:${w}; display:inline-block; vertical-align:middle; padding:5px 9px; text-align:center; font-weight:800; color:#8B1518; margin:0 4px; border:1.5px solid #CBD5E1; border-radius:8px;" placeholder="[Câu ${num}]" autocomplete="off" oninput="window.diagReadingEngine.onInputAnswer('${qId}', this.value)">
          `;
          tmpl = tmpl.replace(new RegExp(`{{${qId}}}`, 'g'), inputEl);
        });
        inner = `
          <div style="background:#FFFFFF; border:2px solid #0284C7; border-radius:14px; padding:18px 20px; font-size:14.5px; line-height:1.9;">
            ${(g.noteTitle || g.summaryTitle) ? `<div style="font-size:16px; font-weight:900; color:#8B1518; margin-bottom:10px;">${g.noteTitle || g.summaryTitle}</div>` : ''}
            ${tmpl}
          </div>
        `;
      } else if (isChooseMulti && (gOpts.length >= 4 || firstQOpts.length >= 4)) {
        const optsList = gOpts.length >= 4 ? gOpts : firstQOpts;
        const maxSel = Number(g.maxSelections) || (g.questionIds || []).length || 2;
        const gKey = `dg_${gIdx}`;
        inner = `
          <div id="diag_choose_two_${gKey}" data-qids="${(g.questionIds || []).join(',')}" style="background:#FFFFFF; border:1.5px solid #E2E8F0; border-radius:12px; padding:14px; display:flex; flex-direction:column; gap:8px;">
            <div style="font-size:13px; font-weight:800; color:#8B1518;">Chọn đúng ${maxSel} phương án đúng:</div>
            ${optsList.map(o => `
              <label class="option-label" style="margin:0; cursor:pointer;">
                <input type="checkbox" value="${o.key}" onchange="window.diagReadingEngine.onToggleDiagMulti('${gKey}', '${o.key}', ${maxSel})">
                <span style="font-weight:900; color:#8B1518; margin-right:6px;">${o.key}.</span>
                <span>${o.text}</span>
              </label>
            `).join('')}
          </div>
        `;
      } else if (isMatchingHeadings || isMatchingMatrix || (isMatchingEndings && (gOpts.length > 0 || firstQOpts.length > 0))) {
        const keys = isMatchingEndings
          ? (gOpts.length > 0 ? gOpts : firstQOpts).map(o => o.key)
          : this.extractMatchingKeys(g, isMatchingHeadings);
        const listOpts = gOpts.length > 0 ? gOpts : firstQOpts;
        const listBoxHtml = listOpts.length > 0 && listOpts.some(o => o.text && o.text.length > 2) ? `
          <div style="background:#F0F9FF; border:1.5px solid #7DD3FC; border-radius:12px; padding:12px 15px; margin-bottom:12px; font-size:13.5px; line-height:1.6;">
            <b style="color:#0369A1; display:block; margin-bottom:6px;">${g.optionsTitle || (isMatchingEndings ? 'Danh sách vế câu' : 'Danh sách lựa chọn')}</b>
            ${listOpts.map(o => `<div><b style="color:#0369A1;">${o.key}.</b> ${o.text}</div>`).join('')}
          </div>
        ` : '';

        inner = `
          ${listBoxHtml}
          <div style="overflow-x:auto; background:#FFFFFF; border:1.5px solid #CBD5E1; border-radius:12px;">
            <table style="width:100%; border-collapse:collapse; font-size:13.5px;">
              <thead>
                <tr style="background:#FAF7F2; border-bottom:1.5px solid #E2E8F0;">
                  <th style="padding:10px 12px; text-align:left; min-width:170px;">Câu hỏi</th>
                  ${keys.map(k => `<th style="padding:10px 6px; text-align:center;">${k}</th>`).join('')}
                </tr>
              </thead>
              <tbody>
                ${(g.questionIds || []).map(qId => {
                  const q = (this.questionsMap || {})[qId] || {};
                  const num = q.num || qId.replace('q', '');
                  return `
                    <tr style="border-top:1px solid #E8E2D8;">
                      <td style="padding:10px 12px; font-weight:700; color:#1E293B;"><b>${num}.</b> ${q.text || ''}</td>
                      ${keys.map(k => `
                        <td style="text-align:center; padding:6px;">
                          <input type="radio" name="rad_grp_${qId}" value="${k}" onchange="window.diagReadingEngine.onInputAnswer('${qId}', '${k}')">
                        </td>
                      `).join('')}
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        `;
      } else {
        inner = (g.questionIds || []).map(qId => {
          const q = (this.questionsMap || {})[qId] || {};
          const num = q.num || qId.replace('q', '');
          const qOpts = this.parseReadingOptions(q.options);
          let opts = '';

          if (isTFNG || isYNNG) {
            const list = isTFNG ? ['TRUE', 'FALSE', 'NOT GIVEN'] : ['YES', 'NO', 'NOT GIVEN'];
            opts = list.map(ch => `
              <label class="option-label" style="display:inline-flex; width:auto; padding:8px 16px; margin:0; cursor:pointer;" onclick="window.diagReadingEngine.onInputAnswer('${qId}', '${ch}')">
                <input type="radio" name="rad_grp_${qId}" value="${ch}">
                <span style="font-weight:800;">${ch}</span>
              </label>
            `).join('');
          } else if (qOpts.length > 0) {
            opts = `<div style="display:flex; flex-direction:column; gap:6px; width:100%;">${qOpts.map(opt => `
              <label class="option-label" style="margin:0; cursor:pointer;" onclick="window.diagReadingEngine.onInputAnswer('${qId}', '${opt.key}')">
                <input type="radio" name="rad_grp_${qId}" value="${opt.key}">
                <span style="font-weight:900; color:#8B1518; margin-right:6px;">${opt.key}.</span>
                <span>${opt.text}</span>
              </label>
            `).join('')}</div>`;
          } else {
            opts = `<input type="text" class="diag-input" id="inp_grp_${qId}" placeholder="Nhập đáp án..." autocomplete="off" oninput="window.diagReadingEngine.onInputAnswer('${qId}', this.value)">`;
          }

          return `
            <div class="q-item-box" style="margin-bottom:12px; background:#FFFFFF;">
              <b style="font-size:14.5px; color:#1E293B; display:block; margin-bottom:8px; line-height:1.5;">${num}. ${q.text || ''}</b>
              <div style="display:flex; flex-wrap:wrap; gap:8px;">${opts}</div>
            </div>
          `;
        }).join('');
      }

      const instrHtml = g.instructions
        ? `<div style="font-size:13.5px; color:#475569; margin:8px 0 14px 0; line-height:1.6; font-style:italic;">${g.instructions}</div>`
        : '';

      qContentHtml += `
        <div style="margin-bottom:22px;">
          <div style="background:#FDF2F2; border-left:4px solid #8B1518; border-radius:10px; padding:10px 14px; font-size:15.5px; font-weight:900; color:#8B1518;">
            ${g.title || ''}
          </div>
          ${instrHtml}
          ${inner}
        </div>
      `;
    });

    const passageContent = this.savedPassageDom || `
      <h3 style="margin:0 0 12px 0; color:#8B1518; font-size:18px;">${this.title || 'READING PASSAGE'}</h3>
      <div>${this.passageHtml}</div>
    `;

    mount.innerHTML = `
      <div id="diagSplitWrap" style="display:flex; height:calc(100vh - 215px); position:relative; user-select:none;">
        <div id="diagLeftPane" style="width:50%; height:100%; overflow-y:auto; background:#FFFFFF; border:2px solid #E8E2D8; border-left:6px solid #8B1518; border-radius:18px; padding:24px 26px; box-sizing:border-box; line-height:1.8; font-size:15px; color:#1E293B;">
          ${passageContent}
        </div>
        <div id="diagResizerBar" style="width:20px; cursor:col-resize; display:flex; align-items:center; justify-content:center; z-index:10; flex-shrink:0;">
          <div style="width:34px; height:60px; background:#FFFFFF; border:2.5px solid #E8E2D8; border-bottom:5px solid #D3CBC0; border-radius:18px; display:flex; align-items:center; justify-content:center; color:#8B1518; font-size:14px; box-shadow:0 4px 12px rgba(0,0,0,0.08);">
            <i class="fa-solid fa-arrows-left-right"></i>
          </div>
        </div>
        <div id="diagRightPane" style="flex:1; height:100%; overflow-y:auto; padding-right:4px; box-sizing:border-box;">
          ${qContentHtml}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // 3. RESIZER 3D DUOLINGO
  // =========================================================================
  initDraggableResizer(wrapId, leftId, resizerId, rightId) {
    const wrap = document.getElementById(wrapId);
    const left = document.getElementById(leftId);
    const resizer = document.getElementById(resizerId);
    if (!wrap || !left || !resizer) return;

    let isDragging = false;
    const handle = resizer.querySelector('div');

    const onMouseDown = () => {
      isDragging = true;
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
      if (handle) {
        handle.style.transform = 'scale(0.92)';
        handle.style.borderBottomWidth = '2px';
        handle.style.background = '#FFF5F5';
      }
    };

    const onMouseMove = (e) => {
      if (!isDragging) return;
      const wrapRect = wrap.getBoundingClientRect();
      const pointerX = e.clientX || (e.touches && e.touches[0].clientX);
      if (!pointerX) return;

      const offset = pointerX - wrapRect.left;
      let pct = (offset / wrapRect.width) * 100;
      if (pct < 25) pct = 25;
      if (pct > 75) pct = 75;

      left.style.width = `${pct}%`;
    };

    const onMouseUp = () => {
      if (!isDragging) return;
      isDragging = false;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      if (handle) {
        handle.style.transform = 'scale(1)';
        handle.style.borderBottomWidth = '5px';
        handle.style.background = '#FFFFFF';
      }
    };

    resizer.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);

    resizer.addEventListener('touchstart', onMouseDown);
    window.addEventListener('touchmove', onMouseMove);
    window.addEventListener('touchend', onMouseUp);
  }

  // =========================================================================
  // 4. TIỆN ÍCH LƯU ĐÁP ÁN & TELEMETRY
  // =========================================================================
  initQuestionMetric(qId, timestamp) {
    if (!this.metrics[qId]) this.metrics[qId] = { renderTime: timestamp };
  }

  onSelectTier1(qId, selectedLetter) {
    if (!this.userAnswers[qId]) this.userAnswers[qId] = {};
    this.userAnswers[qId].t1Val = selectedLetter;
    window.diagTelemetry?.recordAnswerEvent('reading', qId, selectedLetter);
    window.diagEngine?.updateProgressUI?.();

    const q = this.questionsList.find(item => item.id === qId);
    if (!q || !q.tier2Options) return;

    const tier2Container = document.getElementById(`tier2_box_${qId}`);
    const tier2Mount = document.getElementById(`tier2_options_${qId}`);
    if (!tier2Container || !tier2Mount) return;

    const options = q.tier2Options[selectedLetter] || [];
    tier2Mount.innerHTML = options.map(opt => `
      <label class="option-label" style="background:#FFFFFF; border:1.5px solid #FCD34D; border-radius:8px; padding:8px 12px; margin-top:4px;" onclick="window.diagReadingEngine.onSelectTier2('${qId}', '${opt.code}')">
        <input type="radio" name="t2_${qId}" value="${opt.code}">
        <span style="font-size:13px; color:#1E293B;">${opt.text}</span>
      </label>
    `).join('');
    tier2Container.style.display = 'block';
  }

  onSelectTier2(qId, selectedCode) {
    if (!this.userAnswers[qId]) this.userAnswers[qId] = {};
    this.userAnswers[qId].t2Val = selectedCode;
    window.diagTelemetry?.recordAnswerEvent('reading', qId, selectedCode);
    window.diagEngine?.updateProgressUI?.();
  }

  onSelectFlatChoice(qId, letter) {
    if (!this.userAnswers[qId]) this.userAnswers[qId] = {};
    this.userAnswers[qId].answer = letter;
    window.diagTelemetry?.recordAnswerEvent('reading', qId, letter);
    window.diagEngine?.updateProgressUI?.();
  }

  onInputFlatText(qId, text) {
    if (!this.userAnswers[qId]) this.userAnswers[qId] = {};
    this.userAnswers[qId].answer = text.trim();
    window.diagTelemetry?.recordAnswerEvent('reading', qId, text.trim());
    window.diagEngine?.updateProgressUI?.();
  }

  onInputAnswer(qId, val) {
    this.userAnswers[qId] = String(val).trim();
    window.diagTelemetry?.recordAnswerEvent('reading', qId, String(val).trim());
    window.diagEngine?.updateProgressUI?.();
  }

  /**
   * Tự nhận diện & chuẩn hóa mã dạng câu hỏi Reading sang 10 tag chuẩn của kho 101-320
   * (Hoạt động chính xác cả khi đề đã gắn trường type lẫn khi đề chưa phân loại sẵn)
   */
  inferNormalizedSkillTag(rawType = '', rawGroup = '', options = [], expected = '', questionText = '') {
    const meta = `${String(rawType || '')} ${String(rawGroup || '')}`.toUpperCase();
    const qText = String(questionText || '').toUpperCase();
    const optsStr = Array.isArray(options) ? options.map(o => String(o).toUpperCase()).join(' | ') : '';
    const expStr = Array.isArray(expected) ? expected.join(' ').toUpperCase() : String(expected || '').toUpperCase();

    if (meta.includes('YES') && meta.includes('NO')) return 'YNNG';
    if (meta.includes('YNNG')) return 'YNNG';
    if (meta.includes('TRUE') && meta.includes('FALSE')) return 'TFNG';
    if (meta.includes('TFNG')) return 'TFNG';
    if (meta.includes('SUMMARY') && (meta.includes('BOX') || optsStr.length > 0)) return 'SUMMARY_BOX';
    if (meta.includes('SUMMARY')) return 'SUMMARY_COMP';
    if (meta.includes('NOTE') || meta.includes('SENTENCE COMPLETION')) return 'NOTE_COMP';
    if (meta.includes('MATCHING INFO') || meta.includes('MATCH_INFO') || meta.includes('WHICH PARAGRAPH')) return 'MATCH_INFO';
    if (meta.includes('MATCHING FEATURE') || meta.includes('MATCHING NAME') || meta.includes('MATCH_FEATURES')) return 'MATCH_FEATURES';
    if (meta.includes('MATCHING ENDING') || meta.includes('SENTENCE ENDING') || meta.includes('MATCH_ENDINGS')) return 'MATCH_ENDINGS';
    if (meta.includes('MATCHING HEADING') || meta.includes('MATCH_HEADINGS')) return 'MATCH_HEADINGS';
    if (meta.includes('CHOOSE TWO') || meta.includes('2 ANSWERS') || meta.includes('MCQ_TWO')) return 'MCQ_TWO';
    if (meta.includes('MULTIPLE CHOICE') || meta.includes('MCQ')) return 'MCQ';

    // Suy luận tự động nếu đề chưa gắn sẵn type/group
    if (optsStr.includes('YES') && optsStr.includes('NO')) return 'YNNG';
    if (optsStr.includes('TRUE') && optsStr.includes('FALSE')) return 'TFNG';
    if (expStr === 'TRUE' || expStr === 'FALSE') return 'TFNG';
    if (expStr === 'YES' || expStr === 'NO') return 'YNNG';
    if (qText.includes('WHICH PARAGRAPH') || qText.includes('WHICH SECTION') || optsStr.includes('PARAGRAPH ')) return 'MATCH_INFO';
    if (!Array.isArray(options) || options.length === 0) return 'NOTE_COMP';
    if (qText.includes('CHOOSE TWO') || qText.includes('TWO LETTERS')) return 'MCQ_TWO';
    return 'MCQ';
  }

  // =========================================================================
  // 5. CHẤM ĐIỂM CHUẨN XÁC TUYỆT ĐỐI (LOẠI BỎ ĐIỂM ẢO RỖNG)
  // =========================================================================
  evaluate(overrideAnswers = null) {
    const ansMap = overrideAnswers || this.userAnswers || {};
    let score = 0;
    const details = [];
    const wrongList = [];

    // Chấm Two-Tier
    if (this.mode === "TWO_TIER") {
      const total = this.questionsList.length;
      this.questionsList.forEach((q, idx) => {
        const u = ansMap[q.id] || {};
        const t1 = (u.t1Val || "").toUpperCase().trim();
        const t2 = (u.t2Val || "").toUpperCase().trim();
        
        const isT1 = t1 && t1 === (q.correctTier1 || "").toUpperCase().trim();
        const isT2 = t2 && t2 === (q.correctTier2 || "").toUpperCase().trim();
        const isCorrect = isT1 && isT2;
        if (isCorrect) score++;

        const inferredSkill = this.inferNormalizedSkillTag(q.type, q.group, q.tier1Options, q.correctTier1, q.statement);
        const d = {
          questionNum: idx + 1,
          questionId: q.id,
          questionType: q.type || '',
          skillTag: inferredSkill,
          userTier1: t1 || "Trống",
          userTier2: t2 || "Trống",
          userAnswer: t1 || "Trống",
          expectedTier1: q.correctTier1,
          expectedTier2: q.correctTier2,
          expectedAnswer: q.correctTier1,
          explanation: q.explanation || '',
          isCorrect: isCorrect,
          behaviorTag: isCorrect ? "Hiểu bản chất" : (isT1 ? "Đoán mò / Sai căn cứ" : (!t1 ? "Chưa làm" : "Sai đáp án"))
        };
        details.push(d);
        if (!isCorrect) wrongList.push(d);
      });

      return {
        title: this.title,
        score,
        total,
        scorePercent: Math.round((score / (total || 1)) * 100),
        details,
        wrongList,
        answersSnapshot: { ...ansMap }
      };
    }

    // Chấm Flat Cambridge
    if (this.mode === "FLAT_CAM") {
      const total = this.questionsList.length;
      this.questionsList.forEach((q, idx) => {
        const qNum = q.num || idx + 1;
        const qId = q.id || `q_${qNum}`;
        const u = (ansMap[qId]?.answer || ansMap[qId] || '').trim();
        const exp = q.correctAnswer || q.finalAnswer || '';
        const isCorrect = u ? this.checkMatch(u, exp) : false;
        if (isCorrect) score++;

        const expStr = Array.isArray(exp) ? exp.join(' / ') : String(exp);
        const inferredSkill = this.inferNormalizedSkillTag(q.type, q.group, q.options, exp, q.questionText || q.statement);
        const d = {
          questionNum: qNum,
          questionId: qId,
          questionType: q.type || '',
          questionGroup: q.group || '',
          skillTag: inferredSkill,
          userAnswer: u || "(Bỏ trống)",
          expectedAnswer: expStr,
          explanation: q.explanation || q.friendlyExplanation || '',
          isCorrect: isCorrect
        };
        details.push(d);
        if (!isCorrect) wrongList.push(d);
      });

      return {
        title: this.title,
        score,
        total,
        scorePercent: Math.round((score / (total || 1)) * 100),
        details,
        wrongList,
        answersSnapshot: { ...ansMap }
      };
    }

    // Chấm Grouped Cambridge
    const qKeys = Object.keys(this.expectedAnswers);
    const total = qKeys.length;
    qKeys.forEach((qId, idx) => {
      const q = this.questionsMap[qId] || {};
      const parentGroup = (this.groups || []).find(g => Array.isArray(g.questionIds) && g.questionIds.includes(qId)) || {};
      const expected = this.expectedAnswers[qId];
      const userVal = (ansMap[qId] || '').trim();
      const isCorrect = userVal ? this.checkMatch(userVal, expected) : false;
      if (isCorrect) score++;

      const expStr = Array.isArray(expected) ? expected.join(' / ') : String(expected);
      const inferredSkill = this.inferNormalizedSkillTag(
        q.type || parentGroup.type || '',
        `${parentGroup.title || ''} ${parentGroup.instructions || ''}`,
        q.options,
        expected,
        q.text
      );
      const d = {
        questionNum: q.num || idx + 1,
        questionId: qId,
        questionType: q.type || parentGroup.type || '',
        questionGroup: parentGroup.title || '',
        skillTag: inferredSkill,
        userAnswer: userVal || "(Bỏ trống)",
        expectedAnswer: expStr,
        explanation: q.friendlyExplanation || q.explanation?.shortTip || '',
        isCorrect: isCorrect
      };
      details.push(d);
      if (!isCorrect) wrongList.push(d);
    });

    return {
      title: this.title,
      score,
      total,
      scorePercent: Math.round((score / (total || 1)) * 100),
      details,
      wrongList,
      answersSnapshot: { ...ansMap }
    };
  }

  checkMatch(u, exp) {
    if (!u) return false;
    let s = u.toLowerCase().trim();
    if (s === 't') s = 'true';
    if (s === 'f') s = 'false';
    if (s === 'ng') s = 'not given';
    if (s === 'y') s = 'yes';
    if (s === 'n') s = 'no';

    if (Array.isArray(exp)) {
      return exp.some(e => String(e).toLowerCase().trim() === s || String(e).toLowerCase().trim() === u.toLowerCase().trim());
    }
    const e = String(exp).toLowerCase().trim();
    return s === e || u.toLowerCase().trim() === e;
  }

  // =========================================================================
  // 6. REVIEW MODE
  // =========================================================================
  renderReviewMode(evalResult) {
    this.isReviewMode = true;
    (evalResult.details || []).forEach(d => {
      const badge = document.getElementById(`badge_status_${d.questionId}`);
      const fb = document.getElementById(`review_feedback_${d.questionId}`);
      const box = document.getElementById(`box_${d.questionId}`);

      if (box) {
        box.dataset.isCorrect = d.isCorrect ? 'true' : 'false';
        box.style.borderColor = d.isCorrect ? '#22C55E' : '#EF4444';
      }
      if (badge) {
        badge.style.display = 'inline-block';
        badge.style.background = d.isCorrect ? '#DCFCE7' : '#FEE2E2';
        badge.style.color = d.isCorrect ? '#166534' : '#991B1B';
        badge.innerText = d.isCorrect ? '✓ ĐÚNG' : '✗ SAI';
      }
      if (fb) {
        fb.style.display = 'block';
        fb.style.background = d.isCorrect ? '#F0FDF4' : '#FEF2F2';
        fb.innerHTML = `
          <div><b>Đáp án chuẩn:</b> ${d.expectedTier1 || d.expectedAnswer} ${d.behaviorTag ? `(${d.behaviorTag})` : ''}</div>
          ${d.explanation ? `<div style="margin-top:4px; font-size:12.5px; color:#334155;">💡 ${d.explanation}</div>` : ''}
        `;
      }
    });
  }

  restoreUserInputsUI() {
    Object.entries(this.userAnswers).forEach(([qid, val]) => {
      if (typeof val === 'object') {
        if (val.t1Val) {
          const r = document.querySelector(`input[name="t1_${qid}"][value="${val.t1Val}"]`);
          if (r) { r.checked = true; this.onSelectTier1(qid, val.t1Val); }
        }
        if (val.t2Val) {
          const r2 = document.querySelector(`input[name="t2_${qid}"][value="${val.t2Val}"]`);
          if (r2) r2.checked = true;
        }
        if (val.answer) {
          const r3 = document.querySelector(`input[name="flat_${qid}"][value="${val.answer}"]`);
          if (r3) r3.checked = true;
          const textInp = document.getElementById(`flat_inp_${qid}`);
          if (textInp) textInp.value = val.answer;
        }
      } else {
        const rad = document.querySelector(`input[name="flat_${qid}"][value="${val}"]`) || document.querySelector(`input[name="rad_grp_${qid}"][value="${val}"]`);
        if (rad) rad.checked = true;
        const textInp = document.getElementById(`flat_inp_${qid}`) || document.getElementById(`inp_grp_${qid}`);
        if (textInp) textInp.value = val;
      }
    });
  }

  // =========================================================================
  // 7. HIGHLIGHT KHÔNG GIỚI HẠN (IELTS CBT TEXT HIGHLIGHTER)
  // =========================================================================
  initTextHighlighter(container) {
    if (!container) return;

    let pop = document.getElementById('ielts_reading_highlighter_pop');
    if (!pop) {
      pop = document.createElement('div');
      pop.id = 'ielts_reading_highlighter_pop';
      pop.style.cssText = `
        position: fixed; display: none; z-index: 999999;
        background: #1E293B; border-radius: 8px; padding: 4px 6px;
        box-shadow: 0 4px 16px rgba(0,0,0,0.3); gap: 4px; align-items: center;
      `;
      pop.innerHTML = `
        <button type="button" id="btnDoReadingHighlight" style="background:#FEF08A; color:#854D0E; border:none; border-radius:5px; padding:5px 9px; font-weight:800; font-size:12px; cursor:pointer;">
          🖍 Tô vàng
        </button>
        <button type="button" id="btnClearReadingHighlight" style="background:#475569; color:white; border:none; border-radius:5px; padding:5px 9px; font-weight:800; font-size:12px; cursor:pointer;">
          ✕ Hủy
        </button>
      `;
      document.body.appendChild(pop);
    }

    let savedRange = null;

    const checkSelection = (e) => {
      // Nếu click vào thẻ mark đã tô màu -> cho phép xóa trực tiếp
      if (e.target && e.target.classList.contains('ielts-user-highlight')) {
        if (confirm("Em có muốn xóa đoạn bôi vàng này không?")) {
          const markEl = e.target;
          const parent = markEl.parentNode;
          while (markEl.firstChild) parent.insertBefore(markEl.firstChild, markEl);
          parent.removeChild(markEl);
          this.savedPassageDom = container.innerHTML;
          if (pop) pop.style.display = 'none';
          return;
        }
      }

      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !sel.toString().trim()) {
        if (pop && !pop.contains(e.target)) pop.style.display = 'none';
        return;
      }

      savedRange = sel.getRangeAt(0).cloneRange();
      const rect = savedRange.getBoundingClientRect();

      // Đặt vị trí popup cố định ngay trên từ ngữ vừa bôi đen
      pop.style.top = `${Math.max(10, rect.top - 42)}px`;
      pop.style.left = `${Math.max(10, rect.left + rect.width / 2 - 50)}px`;
      pop.style.display = 'flex';
    };

    container.removeEventListener('mouseup', checkSelection);
    container.addEventListener('mouseup', checkSelection);

    document.getElementById('btnDoReadingHighlight').onclick = (e) => {
      e.stopPropagation();
      if (!savedRange) return;
      const span = document.createElement('mark');
      span.style.cssText = 'background:#FEF08A; color:inherit; padding:1px 2px; border-radius:3px; cursor:pointer;';
      span.className = 'ielts-user-highlight';
      span.title = 'Bấm vào để xóa bôi vàng';

      try {
        savedRange.surroundContents(span);
      } catch (err) {
        try {
          span.appendChild(savedRange.extractContents());
          savedRange.insertNode(span);
        } catch(e2) {}
      }

      // Lưu lại vết HTML đã highlight
      this.savedPassageDom = container.innerHTML;

      if (pop) pop.style.display = 'none';
      window.getSelection().removeAllRanges();
      savedRange = null;
    };

    document.getElementById('btnClearReadingHighlight').onclick = (e) => {
      e.stopPropagation();
      if (pop) pop.style.display = 'none';
      window.getSelection().removeAllRanges();
      savedRange = null;
    };
  }
}

export const diagReadingEngine = new DiagReadingEngine();
window.diagReadingEngine = diagReadingEngine;
