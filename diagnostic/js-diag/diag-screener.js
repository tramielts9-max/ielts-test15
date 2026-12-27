/**
 * diagnostic/js-diag/diag-screener.js
 * BẢN TRIAL / QUICK SCREENER (5–7 PHÚT — 12 CÂU PHÂN LUỒNG THÔNG MINH)
 * - 6 câu Ngữ pháp & Từ vựng bậc thang (A2 -> B1 -> B2/C1)
 * - 3 câu Đọc hiểu mini (TFNG + Paraphrase)
 * - 3 câu Nghe nhanh 55 giây cắt trực tiếp từ audio cố định có sẵn (startTime: 0 -> endTime: 55)
 * - Tự động mở khóa & khuyến nghị đúng nấc: Test 1 (Nền tảng) | Test 2 (Chuẩn hóa) | Test 3 (Đỉnh cao) | Full Mock Test
 */

const SCREENER_AUDIO_URL = 'https://archive.org/download/lisb2-3/lisa2-1.mp3';
const SCREENER_AUDIO_END_SEC = 55;

const SCREENER_QUESTIONS = [
  // 6 câu Ngữ pháp & Từ vựng bậc thang
  {
    id: 'sc_1', group: 'Ngữ pháp & Từ vựng (Bậc thang A2 ➔ C1)', level: 'A2',
    prompt: '1. She ______ to the library every Saturday morning to borrow novels.',
    options: ['A. go', 'B. goes', 'C. going', 'D. went'], answer: 'B'
  },
  {
    id: 'sc_2', group: 'Ngữ pháp & Từ vựng (Bậc thang A2 ➔ C1)', level: 'A2',
    prompt: '2. Chọn nghĩa đúng của từ "affordable":',
    options: ['A. Rất đắt đỏ', 'B. Có thể chi trả được, giá phải chăng', 'C. Bị hỏng nặng', 'D. Khó tìm kiếm'], answer: 'B'
  },
  {
    id: 'sc_3', group: 'Ngữ pháp & Từ vựng (Bậc thang A2 ➔ C1)', level: 'B1',
    prompt: '3. ______ the heavy rain, the outdoor concert attracted thousands of fans.',
    options: ['A. Although', 'B. Despite of', 'C. Despite', 'D. Because'], answer: 'C'
  },
  {
    id: 'sc_4', group: 'Ngữ pháp & Từ vựng (Bậc thang A2 ➔ C1)', level: 'B1',
    prompt: '4. If public transport ______ more reliable, fewer commuters would drive private cars.',
    options: ['A. is', 'B. were', 'C. will be', 'D. has been'], answer: 'B'
  },
  {
    id: 'sc_5', group: 'Ngữ pháp & Từ vựng (Bậc thang A2 ➔ C1)', level: 'B2',
    prompt: '5. The new regulation aims to ______ carbon emissions by 40% over the next decade.',
    options: ['A. exacerbate', 'B. curb', 'C. provoke', 'D. endure'], answer: 'B'
  },
  {
    id: 'sc_6', group: 'Ngữ pháp & Từ vựng (Bậc thang A2 ➔ C1)', level: 'C1',
    prompt: '6. Not only ______ the deadline, but the team also delivered results exceeding expectations.',
    options: ['A. they met', 'B. did they meet', 'C. they did meet', 'D. had met they'], answer: 'B'
  },
  // 3 câu Đọc hiểu mini
  {
    id: 'sc_7', group: 'Đọc hiểu Mini (1 đoạn ngắn — TFNG & Hiểu ý)', level: 'B1',
    passage: 'Urban vertical farms grow crops in stacked indoor layers using LED lighting and recycled water. Because produce is harvested close to consumers, transport emissions drop sharply. However, high electricity bills still prevent most vertical farms from competing on price with staple crops like wheat or rice; instead, they mainly succeed with leafy greens and herbs.',
    prompt: '7. Vertical farms have completely replaced traditional farming for staple crops like wheat. (TRUE / FALSE / NOT GIVEN)',
    options: ['TRUE', 'FALSE', 'NOT GIVEN'], answer: 'FALSE'
  },
  {
    id: 'sc_8', group: 'Đọc hiểu Mini (1 đoạn ngắn — TFNG & Hiểu ý)', level: 'B1',
    prompt: '8. Growing food closer to cities helps cut down greenhouse gases from shipping. (TRUE / FALSE / NOT GIVEN)',
    options: ['TRUE', 'FALSE', 'NOT GIVEN'], answer: 'TRUE'
  },
  {
    id: 'sc_9', group: 'Đọc hiểu Mini (1 đoạn ngắn — TFNG & Hiểu ý)', level: 'B2',
    prompt: '9. Most consumers prefer the taste of indoor-grown herbs over outdoor herbs. (TRUE / FALSE / NOT GIVEN)',
    options: ['TRUE', 'FALSE', 'NOT GIVEN'], answer: 'NOT GIVEN'
  },
  // 3 câu Nghe nhanh (55s đầu của audio cố định)
  {
    id: 'sc_10', group: 'Nghe nhanh 55 giây (Audio thực tế)', level: 'A2',
    isListening: true,
    prompt: '10. What is the guest\'s surname?',
    options: ['A. Berardelli', 'B. Bernard', 'C. Baradelli'], answer: 'A'
  },
  {
    id: 'sc_11', group: 'Nghe nhanh 55 giây (Audio thực tế)', level: 'A2',
    isListening: true,
    prompt: '11. What type of room was booked for one night?',
    options: ['A. Double room', 'B. Single room', 'C. Suite room'], answer: 'B'
  },
  {
    id: 'sc_12', group: 'Nghe nhanh 55 giây (Audio thực tế)', level: 'A2',
    isListening: true,
    prompt: '12. What number should the guest dial for the reception desk?',
    options: ['A. Dial 0', 'B. Dial 9', 'C. Dial 1'], answer: 'A'
  }
];

export class DiagQuickScreener {
  constructor() {
    this.answers = {};
    this.startedAt = null;
  }

  open() {
    this.answers = {};
    this.startedAt = Date.now();
    let modal = document.getElementById('diagQuickScreenerModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'diagQuickScreenerModal';
      modal.className = 'boost-modal-overlay';
      document.body.appendChild(modal);
    }
    modal.style.display = 'flex';
    this.renderForm(modal);
  }

  close() {
    const aud = document.getElementById('screenerAudioPlayer');
    if (aud) aud.pause();
    const modal = document.getElementById('diagQuickScreenerModal');
    if (modal) modal.style.display = 'none';
  }

  record(qid, val) {
    this.answers[qid] = val;
  }

  renderForm(modal) {
    let lastGroup = '';
    let bodyHtml = '';

    SCREENER_QUESTIONS.forEach(q => {
      if (q.group !== lastGroup) {
        lastGroup = q.group;
        bodyHtml += `<div style="font-size:14px; font-weight:900; color:#8B1518; margin:18px 0 8px 0; padding-bottom:6px; border-bottom:2px dashed var(--diag-border);">${q.group}</div>`;
        if (q.passage) {
          bodyHtml += `
            <div style="background:#FFFDF7; border:1.5px solid #FCD34D; border-left:5px solid #D97706; border-radius:12px; padding:12px 14px; margin-bottom:12px; font-size:13.5px; line-height:1.7; color:#1E293B;">
              ${q.passage}
            </div>
          `;
        }
        if (q.isListening) {
          bodyHtml += `
            <div style="background:#EFF6FF; border:1.5px solid #93C5FD; border-radius:12px; padding:10px 14px; margin-bottom:12px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px;">
              <div style="font-size:12.5px; font-weight:800; color:#1E40AF;">🎧 Bấm Play để nghe đoạn hội thoại ngắn (tự dừng ở 00:55):</div>
              <audio id="screenerAudioPlayer" controls src="${SCREENER_AUDIO_URL}" style="height:36px;"></audio>
            </div>
          `;
        }
      }

      bodyHtml += `
        <div style="background:var(--diag-subsurface); border:1.5px solid var(--diag-border); border-radius:12px; padding:12px 14px; margin-bottom:10px;">
          <div style="font-size:13.5px; font-weight:800; margin-bottom:8px; color:var(--diag-text);">${q.prompt}</div>
          <div style="display:flex; flex-wrap:wrap; gap:8px;">
            ${q.options.map(opt => {
              const val = (opt === 'TRUE' || opt === 'FALSE' || opt === 'NOT GIVEN') ? opt : opt.charAt(0);
              return `
                <label style="display:inline-flex; align-items:center; gap:6px; background:var(--diag-surface); border:1.5px solid var(--diag-border); border-radius:9px; padding:6px 12px; font-size:13px; font-weight:700; cursor:pointer;">
                  <input type="radio" name="sc_${q.id}" value="${val}" onchange="window.diagQuickScreener.record('${q.id}', '${val}')">
                  <span>${opt}</span>
                </label>
              `;
            }).join('')}
          </div>
        </div>
      `;
    });

    modal.innerHTML = `
      <div class="boost-modal-shell" style="max-width:860px;">
        <div style="padding:16px 22px; background:linear-gradient(135deg, #0284C7, #0369A1); color:#FFF; display:flex; justify-content:space-between; align-items:center;">
          <div>
            <div style="font-size:11px; font-weight:900; opacity:0.9;">⚡ BẢN TRIAL PHÂN LUỒNG NHANH (5–7 PHÚT)</div>
            <h3 style="margin:2px 0 0 0; font-size:18px; font-weight:900;">12 CÂU CHẨN ĐOÁN NHANH — MỞ KHÓA ĐÚNG NẤC THI</h3>
          </div>
          <button type="button" onclick="window.diagQuickScreener.close()" style="background:rgba(255,255,255,0.2); color:#FFF; border:none; width:32px; height:32px; border-radius:50%; font-weight:900; cursor:pointer;">✕</button>
        </div>
        <div id="screenerBody" style="padding:16px 22px; overflow-y:auto; flex:1;">
          ${bodyHtml}
        </div>
        <div style="padding:14px 22px; background:var(--diag-subsurface); border-top:2px solid var(--diag-border); display:flex; justify-content:space-between; align-items:center; gap:10px;">
          <span style="font-size:12.5px; font-weight:700; color:var(--diag-muted);">Làm nhanh không cần tra từ điển để hệ thống xếp đúng đề vừa sức nhất.</span>
          <button type="button" onclick="window.diagQuickScreener.submit()" class="btn-3d btn-3d-red" style="padding:10px 22px; font-size:13.5px;">
            🎯 Chấm & Xếp nấc thi ngay &rarr;
          </button>
        </div>
      </div>
    `;

    // Tự dừng audio tại giây 55 để khớp 3 câu nghe nhanh
    const aud = document.getElementById('screenerAudioPlayer');
    if (aud) {
      aud.addEventListener('timeupdate', () => {
        if (aud.currentTime >= SCREENER_AUDIO_END_SEC) {
          aud.pause();
        }
      });
    }
  }

  submit() {
    const aud = document.getElementById('screenerAudioPlayer');
    if (aud) aud.pause();

    let totalRight = 0;
    let gvRight = 0;
    let rRight = 0;
    let lRight = 0;

    SCREENER_QUESTIONS.forEach((q, idx) => {
      const ok = (this.answers[q.id] || '').toUpperCase() === q.answer.toUpperCase();
      if (ok) {
        totalRight++;
        if (idx < 6) gvRight++;
        else if (idx < 9) rRight++;
        else lRight++;
      }
    });

    // Phân luồng & tự động mở khóa đúng nấc thi
    let recTitle = 'TEST 1: KHẢO SÁT NỀN TẢNG (45 PHÚT)';
    let recDesc = 'Phù hợp nhất để đo kỹ gốc Ngữ pháp, bộ 3000 Từ Cơ Bản và phản xạ đọc/nghe nền tảng mà không bị ngợp.';
    let targetHref = 'runner-diag.html?testId=test_01&set=1';
    let badgeColor = '#16A34A';

    if (totalRight >= 11) {
      localStorage.setItem('diag_unlocked_test2', 'true');
      localStorage.setItem('diag_unlocked_test3', 'true');
      recTitle = 'FULL MOCK TEST (CAMBRIDGE 21) HOẶC TEST 3 ĐỈNH CAO';
      recDesc = 'Phản xạ ngôn ngữ của em rất tốt (đạt 11–12/12 câu)! Hệ thống đã mở khóa thẳng Test 2, Test 3 và Full Mock Test.';
      targetHref = 'runner-fulltest.html?set=1';
      badgeColor = '#7C3AED';
    } else if (totalRight >= 9) {
      localStorage.setItem('diag_unlocked_test2', 'true');
      localStorage.setItem('diag_unlocked_test3', 'true');
      recTitle = 'TEST 3: THỬ THÁCH ĐỈNH CAO (100 PHÚT)';
      recDesc = 'Em nắm vững nền tảng B2+! Hệ thống đã mở khóa thẳng Test 3 (kèm bộ Reading VOL ➔ CAM Song Sinh Passage 3).';
      targetHref = 'runner-diag.html?testId=test_03&set=1';
      badgeColor = '#D97706';
    } else if (totalRight >= 6) {
      localStorage.setItem('diag_unlocked_test2', 'true');
      recTitle = 'TEST 2: KHẢO THÍ CHUẨN HÓA (90 PHÚT)';
      recDesc = 'Em đã vượt ngưỡng nền tảng! Hệ thống đã mở khóa thẳng Test 2 (kèm bộ Reading VOL ➔ CAM Song Sinh Passage 2 độ khớp 98.2%).';
      targetHref = 'runner-diag.html?testId=test_02&set=1';
      badgeColor = '#0284C7';
    }

    const elapsedSec = Math.max(10, Math.round((Date.now() - (this.startedAt || Date.now())) / 1000));
    const body = document.getElementById('screenerBody');
    if (body) {
      body.innerHTML = `
        <div style="text-align:center; padding:18px 10px;">
          <div style="font-size:44px; margin-bottom:6px;">🎯</div>
          <h2 style="margin:0 0 6px 0; font-size:22px; font-weight:900; color:${badgeColor};">
            KẾT QUẢ TEST NHANH: ${totalRight} / 12 CÂU (${Math.floor(elapsedSec / 60)}p ${elapsedSec % 60}s)
          </h2>
          <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap; margin:12px 0 18px 0; font-size:13px; font-weight:800;">
            <span style="background:#DCFCE7; color:#166534; padding:4px 12px; border-radius:999px;">Ngữ pháp/Từ vựng: ${gvRight}/6</span>
            <span style="background:#FEE2E2; color:#991B1B; padding:4px 12px; border-radius:999px;">Reading Mini: ${rRight}/3</span>
            <span style="background:#DBEAFE; color:#1E40AF; padding:4px 12px; border-radius:999px;">Listening 55s: ${lRight}/3</span>
          </div>

          <div style="background:var(--diag-subsurface); border:2.5px solid ${badgeColor}; border-radius:18px; padding:18px 20px; max-width:620px; margin:0 auto 20px auto;">
            <div style="font-size:11.5px; font-weight:900; color:var(--diag-muted); text-transform:uppercase;">ĐỀ XUẤT PHÒNG THI PHÙ HỢP NHẤT CHO EM</div>
            <div style="font-size:19px; font-weight:900; color:${badgeColor}; margin:6px 0;">${recTitle}</div>
            <p style="margin:0; font-size:13.5px; line-height:1.6; color:var(--diag-text); font-weight:600;">${recDesc}</p>
          </div>

          <div style="display:flex; justify-content:center; gap:12px; flex-wrap:wrap;">
            <button type="button" onclick="window.diagQuickScreener.close(); window.location.reload();" class="btn-3d btn-3d-white">Quay lại Cổng Khảo Thí</button>
            <a href="${targetHref}" class="btn-3d btn-3d-red" style="padding:12px 24px;">🚀 Vào thẳng bài thi được đề xuất &rarr;</a>
          </div>
        </div>
      `;
    }
  }
}

export const diagQuickScreener = new DiagQuickScreener();
window.diagQuickScreener = diagQuickScreener;
