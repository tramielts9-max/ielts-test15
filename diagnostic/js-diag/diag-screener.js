/**
 * diagnostic/js-diag/diag-screener.js
 * TRẠM THỬ SỨC 4 KỸ NĂNG (4–5 PHÚT — HYBRID 2 MÀN HÌNH)
 * - Màn 1 (2 phút): Cho học sinh trực tiếp soi mẫu thật 4 kỹ năng (Đọc lướt Reading + Nghe thử 20s Audio + Nhìn đề Writing + Nghe/Nhìn câu Speaking) qua 3 cấp độ:
 *     + Mức 1: Nền tảng (Test 1 — Band 0–4.5)
 *     + Mức 2: Chuẩn hóa (Test 2 — Band 4.5–6.0)
 *     + Mức 3: Đỉnh cao / Full Mock (Test 3 / Full — Band 6.0+)
 * - Màn 2 (2 phút): Kiểm chứng phản xạ nhanh đúng 4 câu tại chính mức học sinh vừa chọn (2 Ngữ pháp/Vocab + 1 Đọc nhanh + 1 Nghe nhanh 20s) để chống chọn nhầm mức quá nặng/quá nhẹ!
 * - Chốt mở khóa đúng 1 bài thi phù hợp nhất (không ép đi tuần tự từ Test 1).
 */

import { diagVideoGuides } from './diag-video-guides.js';
import { diagAccessQuota } from './diag-access-quota.js';

const AUDIO_TRIAL_L1 = 'audio-diag/trial-l1.mp3';
const AUDIO_TRIAL_L2 = 'audio-diag/trial-l2.mp3';
const AUDIO_TRIAL_L3 = 'audio-diag/trial-l3.mp3';

const LEVEL_PROFILES = {
  level1: {
    key: 'level1',
    shortName: 'Mức 1 · Nền tảng (Test 1)',
    bandRange: 'Band 0 – 4.5 · Thời gian thi ~45 phút',
    color: '#16A34A',
    bgSoft: '#F0FDF4',
    targetTestId: 'test_01',
    targetHref: 'runner-diag.html?testId=test_01&set=1',
    readingSample: 'Born into a comfortable middle-class family in London in 1866, Beatrix Potter spent much of her early life in her own company. She was educated at home by a governess and rarely saw her brother, Bertram, who was sent to boarding school. When she was 15, she began to keep a diary written in a secret code.',
    audio: { url: AUDIO_TRIAL_L1, startSec: 0, endSec: 42, label: 'Đoạn nghe thực tế Level A1: Giới thiệu căn hộ (tốc độ chậm, rõ chữ — 42 giây)' },
    writingSample: 'Task 1: Brainstorm xu hướng biểu đồ giá bánh mì bằng tiếng Việt ➔ Dịch câu ngắn có gợi ý từ vựng. Task 2: Trả lời ngắn có khung dẫn dắt.',
    speakingSample: '"Do you work or are you a student? What do you like most about your studies or daily routine?" (Part 1 — 4 câu giao tiếp quen thuộc)',
    verifyQuestions: [
      {
        id: 'l1_1', type: 'Ngữ pháp gốc',
        prompt: '1. She ______ to the library every Saturday morning.',
        options: ['A. go', 'B. goes', 'C. going', 'D. went'], answer: 'B'
      },
      {
        id: 'l1_2', type: 'Từ vựng Core 3000',
        prompt: '2. Nghĩa của từ "affordable" trong tiếng Anh là gì?',
        options: ['A. Giá phải chăng, có thể chi trả được', 'B. Cực kỳ đắt đỏ', 'C. Bị hỏng nặng', 'D. Khó tìm thấy'], answer: 'A'
      },
      {
        id: 'l1_3', type: 'Đọc nhanh đoạn trên',
        prompt: '3. Theo đoạn Beatrix Potter ở trên, hồi nhỏ bà học ở đâu?',
        options: ['A. Trường nội trú cùng anh trai', 'B. Học tại nhà với gia sư nữ', 'C. Học ở trường nghệ thuật London'], answer: 'B'
      },
      {
        id: 'l1_4', type: 'Nghe nhanh 42s (Audio Mức 1)',
        isAudio: true,
        prompt: '4. Trong đoạn nghe giới thiệu căn hộ, căn hộ của người nói nằm ở tầng mấy?',
        options: ['A. Tầng 4', 'B. Tầng trệt', 'C. Tầng 3'], answer: 'A'
      }
    ]
  },
  level2: {
    key: 'level2',
    shortName: 'Mức 2 · Chuẩn hóa (Test 2)',
    bandRange: 'Band 4.5 – 6.0 · Thời gian thi ~90 phút',
    color: '#0284C7',
    bgSoft: '#F0F9FF',
    targetTestId: 'test_02',
    targetHref: 'runner-diag.html?testId=test_02&set=1',
    readingSample: 'Richard Parncutt discussed the idea that music originated from "motherese", the playful voices mothers adopt when speaking to infants. Increased human brain sizes between one and two million years ago resulted in earlier births and a critical need for stronger maternal bonds to help fragile newborns survive.',
    audio: { url: AUDIO_TRIAL_L2, startSec: 0, endSec: 40, label: 'Đoạn nghe Cambridge thật Part 1: Gọi điện đặt lịch tham quan công viên (40 giây)' },
    writingSample: 'Task 1 & Task 2: Viết câu & đoạn ngắn dựa theo cụm từ khóa học thuật định hướng (20 phút — chưa bắt viết full 400 từ).',
    speakingSample: '"Describe a useful skill you learned recently. You should say what it is, how you learned it, and why it is important to you." (Part 1 + Cue Card Part 2)',
    verifyQuestions: [
      {
        id: 'l2_1', type: 'Ngữ pháp trung cấp',
        prompt: '1. ______ the heavy rain, the outdoor concert attracted thousands of fans.',
        options: ['A. Although', 'B. Despite of', 'C. Despite', 'D. Because'], answer: 'C'
      },
      {
        id: 'l2_2', type: 'Từ vựng IELTS 300',
        prompt: '2. The new policy aims to ______ carbon emissions by 40% over the next decade.',
        options: ['A. exacerbate', 'B. curb', 'C. provoke', 'D. ignore'], answer: 'B'
      },
      {
        id: 'l2_3', type: 'Đọc nhanh đoạn trên',
        prompt: '3. Theo đoạn Richard Parncutt, "motherese" giúp ích chính cho điều gì?',
        options: ['A. Giúp trẻ sơ sinh gắn kết với mẹ và sống sót tốt hơn', 'B. Giúp mẹ học thêm ngoại ngữ mới', 'C. Giúp trẻ biết chơi nhạc cụ sớm'], answer: 'A'
      },
      {
        id: 'l2_4', type: 'Nghe nhanh 40s (Audio Mức 2)',
        isAudio: true,
        prompt: '4. Trong đoạn nghe về Hinchingbrooke Country Park, công viên có diện tích bao nhiêu hecta?',
        options: ['A. 40 hecta', 'B. 69 hecta', 'C. 170 hecta'], answer: 'B'
      }
    ]
  },
  level3: {
    key: 'level3',
    shortName: 'Mức 3 · Đỉnh cao / Full (Test 3)',
    bandRange: 'Band 6.0 – 7.5+ · Test 3 (100p) hoặc Full Mock (3h)',
    color: '#D97706',
    bgSoft: '#FFFBEB',
    targetTestId: 'test_03',
    targetHref: 'runner-diag.html?testId=test_03&set=1',
    readingSample: 'While contemporary policymakers often portray artificial intelligence as an unprecedented disruption, historians of technology note that every wave of automation has redistributed rather than eliminated human labour—provided institutions adapt swiftly enough to retrain displaced workers.',
    audio: { url: AUDIO_TRIAL_L3, startSec: 0, endSec: 47, label: 'Đoạn nghe Cambridge thật Part 3: Thảo luận đồ án khoa học thực phẩm (47 giây)' },
    writingSample: 'Task 1 & Task 2: Tự viết trọn 2 đoạn thân bài học thuật Task 1 (90–120 từ) + Task 2 theo mạch PEEL (160–250 từ).',
    speakingSample: '"To what extent should governments regulate artificial intelligence even if it slows down economic innovation?" (Part 3 phản biện chuyên sâu)',
    verifyQuestions: [
      {
        id: 'l3_1', type: 'Ngữ pháp nâng cao',
        prompt: '1. Not only ______ the deadline, but the team also exceeded every quality benchmark.',
        options: ['A. they met', 'B. did they meet', 'C. they did meet', 'D. had met they'], answer: 'B'
      },
      {
        id: 'l3_2', type: 'Từ vựng IELTS 540',
        prompt: '2. Trong đoạn trên, cụm "unprecedented disruption" gần nghĩa nhất với:',
        options: ['A. Sự xáo trộn chưa từng có tiền lệ', 'B. Một kế hoạch đã dự báo trước', 'C. Sự trì hoãn ngắn hạn'], answer: 'A'
      },
      {
        id: 'l3_3', type: 'Đọc nhanh (YNNG)',
        prompt: '3. Historians of technology argue that automation permanently destroys all human jobs. (YES / NO / NOT GIVEN)',
        options: ['YES', 'NO', 'NOT GIVEN'], answer: 'NO'
      },
      {
        id: 'l3_4', type: 'Nghe nhanh 47s (Audio Mức 3)',
        isAudio: true,
        prompt: '4. Trong đoạn nghe giữa Marie và Colin, Marie đang dùng nguyên liệu gì để làm trứng thuần chay?',
        options: ['A. Bánh mì cũ (stale bread)', 'B. Đậu gà (chickpeas)', 'C. Đậu nành (soybeans)'], answer: 'B'
      }
    ]
  }
};

export class DiagQuickScreener {
  constructor() {
    this.activeTab = 'level1';
    this.stage = 1; // 1: Soi mẫu 4 kỹ năng | 2: Check nhanh 4 câu | 3: Kết quả chốt nấc
    this.verifyAnswers = {};
    this.writingFeeling = 'medium';
    this.startedAt = null;
    this.activeAudioStopHandler = null;
  }

  async open() {
    this.activeTab = 'level1';
    this.stage = 1;
    this.verifyAnswers = {};
    this.writingFeeling = 'medium';
    this.startedAt = Date.now();
    await diagVideoGuides.load().catch(() => {});

    let modal = document.getElementById('diagQuickScreenerModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'diagQuickScreenerModal';
      modal.className = 'boost-modal-overlay';
      document.body.appendChild(modal);
    }
    modal.style.display = 'flex';
    this.renderShell(modal);
  }

  close() {
    this.stopPreviewAudio();
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    const modal = document.getElementById('diagQuickScreenerModal');
    if (modal) modal.style.display = 'none';
  }

  stopPreviewAudio() {
    const aud = document.getElementById('trialPreviewAudio');
    if (aud) {
      aud.pause();
      if (this.activeAudioStopHandler) {
        aud.removeEventListener('timeupdate', this.activeAudioStopHandler);
        this.activeAudioStopHandler = null;
      }
    }
  }

  playSampleAudio(levelKey) {
    const prof = LEVEL_PROFILES[levelKey];
    const aud = document.getElementById('trialPreviewAudio');
    const status = document.getElementById('trialAudioStatus');
    if (!prof || !aud) return;

    this.stopPreviewAudio();
    aud.style.display = 'block';
    const isNewSrc = aud.getAttribute('data-loaded-url') !== prof.audio.url;
    if (isNewSrc) {
      aud.src = prof.audio.url;
      aud.setAttribute('data-loaded-url', prof.audio.url);
      aud.load();
    }

    const start = prof.audio.startSec || 0;
    const end = prof.audio.endSec || (start + 45);

    this.activeAudioStopHandler = () => {
      if (end > 0 && aud.currentTime >= end) {
        aud.pause();
        if (status) status.innerText = `✓ Đã nghe xong đoạn mẫu (${end - start}s — có thể bấm nghe lại).`;
      }
    };
    aud.addEventListener('timeupdate', this.activeAudioStopHandler);

    const startPlayback = () => {
      try { if (start > 0) aud.currentTime = start; } catch (e) {}
      const p = aud.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          if (status) status.innerText = `🔊 Đang phát đoạn mẫu (${prof.audio.label})...`;
        }).catch((err) => {
          if (status) status.innerText = `⚠️ Bấm nút Play trên thanh âm thanh phía trên để phát (${err.message || 'Autoplay blocked'}).`;
        });
      }
    };

    aud.onerror = () => {
      if (status) status.innerText = '❌ Không tải được file audio mẫu. Hãy kiểm tra lại kết nối hoặc tải lại trang.';
    };

    if (!isNewSrc && aud.readyState >= 2) {
      startPlayback();
    } else {
      if (status) status.innerText = '⏳ Đang tải đoạn audio mẫu...';
      aud.oncanplay = () => {
        aud.oncanplay = null;
        startPlayback();
      };
      // Kích hoạt play trực tiếp trong user gesture để trình duyệt không chặn autoplay
      startPlayback();
    }
  }

  speakSamplePrompt(levelKey) {
    const prof = LEVEL_PROFILES[levelKey];
    if (!prof || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const cleanText = prof.speakingSample.replace(/\([^)]*\)/g, '').replace(/"/g, '').trim();
    const u = new SpeechSynthesisUtterance(cleanText);
    u.lang = 'en-GB';
    u.rate = levelKey === 'level1' ? 0.92 : 1.0;
    window.speechSynthesis.speak(u);
  }

  selectTab(levelKey) {
    this.stopPreviewAudio();
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    this.activeTab = levelKey;
    this.renderStageBody();
  }

  goToStage2(levelKey) {
    this.stopPreviewAudio();
    this.activeTab = levelKey || this.activeTab;
    this.stage = 2;
    this.verifyAnswers = {};
    this.renderStageBody();
  }

  backToStage1() {
    this.stopPreviewAudio();
    this.stage = 1;
    this.renderStageBody();
  }

  recordVerify(qid, val) {
    this.verifyAnswers[qid] = val;
  }

  setWritingFeeling(val) {
    this.writingFeeling = val;
  }

  renderShell(modal) {
    modal.innerHTML = `
      <div class="boost-modal-shell" style="max-width:940px;">
        <div style="padding:15px 22px; background:linear-gradient(135deg, #0284C7, #0369A1); color:#FFF; display:flex; justify-content:space-between; align-items:center; gap:10px;">
          <div>
            <div style="font-size:11px; font-weight:900; opacity:0.92;">⚡ TRẠM THỬ SỨC 4 KỸ NĂNG (4–5 PHÚT)</div>
            <h3 style="margin:2px 0 0 0; font-size:18px; font-weight:900;">SOI MẪU 4 KỸ NĂNG & CHỌN ĐÚNG ĐỀ VỪA SỨC NHẤT</h3>
          </div>
          <button type="button" onclick="window.diagQuickScreener.close()" style="background:rgba(255,255,255,0.2); color:#FFF; border:none; width:32px; height:32px; border-radius:50%; font-weight:900; cursor:pointer;">✕</button>
        </div>
        <div style="padding:8px 22px 0 22px;">
          <audio id="trialPreviewAudio" controls preload="auto" style="display:none; width:100%; height:36px;"></audio>
        </div>
        <div id="screenerBody" style="padding:18px 22px; overflow-y:auto; flex:1;"></div>
      </div>
    `;
    this.renderStageBody();
  }

  renderStageBody() {
    const body = document.getElementById('screenerBody');
    if (!body) return;
    const prof = LEVEL_PROFILES[this.activeTab] || LEVEL_PROFILES.level1;

    if (this.stage === 1) {
      const videoHtml = diagVideoGuides.buildVideoBoxHtml(
        diagVideoGuides.getStep('trial_4skills'),
        { compact: true, slotCode: 'trial_4skills' }
      );

      const tabsHtml = Object.values(LEVEL_PROFILES).map(p => {
        const active = p.key === this.activeTab;
        return `
          <button type="button" onclick="window.diagQuickScreener.selectTab('${p.key}')" style="flex:1; min-width:190px; padding:11px 14px; border-radius:14px; border:2px solid ${active ? p.color : 'var(--diag-border)'}; border-bottom:4px solid ${active ? p.color : 'var(--diag-border)'}; background:${active ? p.bgSoft : 'var(--diag-surface)'}; color:${active ? p.color : 'var(--diag-text)'}; font-family:inherit; font-weight:900; font-size:13px; cursor:pointer; text-align:left;">
            <div>${p.shortName}</div>
            <div style="font-size:11px; font-weight:700; opacity:0.85; margin-top:2px;">${p.bandRange}</div>
          </button>
        `;
      }).join('');

      body.innerHTML = `
        ${videoHtml}
        <div style="font-size:13.5px; font-weight:800; color:var(--diag-text); margin-bottom:10px;">
          Bước 1/2: Bấm chuyển qua 3 mức dưới đây để <b>đọc lướt Reading · nghe thử 25s Audio · nhìn mẫu Writing & Speaking</b>, rồi chọn mức em thấy vừa sức nhất:
        </div>

        <div style="display:flex; gap:10px; flex-wrap:wrap; margin-bottom:16px;">${tabsHtml}</div>

        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(360px, 1fr)); gap:12px; margin-bottom:18px;">
          <!-- READING -->
          <div style="background:var(--diag-subsurface); border:1.5px solid var(--diag-border); border-radius:14px; padding:14px;">
            <div style="font-size:12px; font-weight:900; color:#8B1518; margin-bottom:6px;">📖 1. MẪU ĐỌC HIỂU (READING)</div>
            <div style="font-size:13.5px; line-height:1.65; color:var(--diag-text); font-weight:600;">"${prof.readingSample}"</div>
          </div>

          <!-- LISTENING -->
          <div style="background:var(--diag-subsurface); border:1.5px solid var(--diag-border); border-radius:14px; padding:14px; display:flex; flex-direction:column; justify-content:space-between;">
            <div>
              <div style="font-size:12px; font-weight:900; color:#0284C7; margin-bottom:6px;">🎧 2. MẪU NGHE (LISTENING — TỰ DỪNG SAU ~25 GIÂY)</div>
              <div style="font-size:13px; font-weight:700; color:var(--diag-text); margin-bottom:10px;">${prof.audio.label}</div>
            </div>
            <div>
              <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                <button type="button" onclick="window.diagQuickScreener.playSampleAudio('${prof.key}')" class="btn-3d btn-3d-blue" style="padding:8px 14px; font-size:12.5px;">▶ Nghe thử đoạn mẫu</button>
                <button type="button" onclick="window.diagQuickScreener.stopPreviewAudio()" class="btn-3d btn-3d-white" style="padding:8px 12px; font-size:12px;">⏹ Dừng</button>
              </div>
              <div id="trialAudioStatus" style="font-size:11.5px; color:var(--diag-muted); font-weight:700; margin-top:7px;">Bấm nghe thử xem em bắt được khoảng bao nhiêu % ý chính.</div>
            </div>
          </div>

          <!-- WRITING -->
          <div style="background:var(--diag-subsurface); border:1.5px solid var(--diag-border); border-radius:14px; padding:14px;">
            <div style="font-size:12px; font-weight:900; color:#2563EB; margin-bottom:6px;">✍️ 3. MẪU ĐỀ VIẾT (WRITING)</div>
            <div style="font-size:13px; line-height:1.6; color:var(--diag-text); font-weight:700;">${prof.writingSample}</div>
          </div>

          <!-- SPEAKING -->
          <div style="background:var(--diag-subsurface); border:1.5px solid var(--diag-border); border-radius:14px; padding:14px;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;">
              <span style="font-size:12px; font-weight:900; color:#D97706;">🎙️ 4. MẪU CÂU NÓI (SPEAKING)</span>
              <button type="button" onclick="window.diagQuickScreener.speakSamplePrompt('${prof.key}')" class="btn-3d btn-3d-white" style="padding:4px 10px; font-size:11.5px;">🔊 Nghe giám khảo đọc</button>
            </div>
            <div style="font-size:13px; line-height:1.6; color:var(--diag-text); font-weight:700;">${prof.speakingSample}</div>
          </div>
        </div>

        <div style="background:${prof.bgSoft}; border:2px solid ${prof.color}; border-radius:16px; padding:14px 18px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
          <div>
            <b style="font-size:14px; color:${prof.color};">Em thấy ${prof.shortName} vừa sức với mình?</b>
            <div style="font-size:12.5px; color:var(--diag-muted); font-weight:700;">Làm nhanh đúng 4 câu kiểm chứng (2 phút) để xác nhận và mở khóa ngay phòng thi này!</div>
          </div>
          <button type="button" onclick="window.diagQuickScreener.goToStage2('${prof.key}')" class="btn-3d btn-3d-red" style="padding:11px 20px; font-size:13.5px;">
            ✓ Chọn mức này & Kiểm chứng 4 câu &rarr;
          </button>
        </div>
      `;
      return;
    }

    if (this.stage === 2) {
      const qHtml = prof.verifyQuestions.map(q => `
        <div style="background:var(--diag-subsurface); border:1.5px solid var(--diag-border); border-radius:12px; padding:12px 14px; margin-bottom:10px;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;">
            <span style="font-size:11px; font-weight:900; color:${prof.color}; text-transform:uppercase;">${q.type}</span>
            ${q.isAudio ? `<button type="button" onclick="window.diagQuickScreener.playSampleAudio('${prof.key}')" class="btn-3d btn-3d-blue" style="padding:5px 12px; font-size:11.5px;">▶ Nghe lại đoạn mẫu</button>` : ''}
          </div>
          <div style="font-size:13.5px; font-weight:800; color:var(--diag-text); margin-bottom:8px;">${q.prompt}</div>
          <div style="display:flex; flex-wrap:wrap; gap:8px;">
            ${q.options.map(opt => {
              const val = (opt === 'YES' || opt === 'NO' || opt === 'NOT GIVEN') ? opt : opt.charAt(0);
              return `
                <label style="display:inline-flex; align-items:center; gap:6px; background:var(--diag-surface); border:1.5px solid var(--diag-border); border-radius:9px; padding:6px 12px; font-size:13px; font-weight:700; cursor:pointer;">
                  <input type="radio" name="ver_${q.id}" value="${val}" onchange="window.diagQuickScreener.recordVerify('${q.id}', '${val}')">
                  <span>${opt}</span>
                </label>
              `;
            }).join('')}
          </div>
        </div>
      `).join('');

      body.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:12px;">
          <div>
            <span style="font-size:11.5px; font-weight:900; background:${prof.bgSoft}; color:${prof.color}; padding:3px 10px; border-radius:999px; border:1px solid ${prof.color};">BƯỚC 2/2 · KIỂM CHỨNG NHANH ${prof.shortName.toUpperCase()}</span>
            <div style="font-size:13px; font-weight:700; color:var(--diag-muted); margin-top:4px;">Làm nhanh 4 câu để chắc chắn em không chọn đề quá nặng hoặc quá nhẹ (không cần tra từ điển).</div>
          </div>
          <button type="button" onclick="window.diagQuickScreener.backToStage1()" class="btn-3d btn-3d-white" style="padding:7px 12px; font-size:12px;">← Quay lại soi 3 mức</button>
        </div>

        <div id="trialAudioStatus" style="font-size:12px; font-weight:700; color:#0284C7; margin-bottom:10px;"></div>

        ${qHtml}

        <div style="background:#FFFBEB; border:1.5px solid #FCD34D; border-radius:12px; padding:12px 14px; margin-bottom:16px;">
          <div style="font-size:13px; font-weight:900; color:#92400E; margin-bottom:6px;">✍️ Tự đánh giá nhanh Writing & Speaking ở mức này:</div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <label style="display:inline-flex; align-items:center; gap:6px; background:#FFF; border:1.5px solid #FDE68A; border-radius:9px; padding:6px 12px; font-size:12.5px; font-weight:800; cursor:pointer;">
              <input type="radio" name="ver_ws" value="hard" onchange="window.diagQuickScreener.setWritingFeeling('hard')"> Còn khá bí từ, khó tự viết/nói
            </label>
            <label style="display:inline-flex; align-items:center; gap:6px; background:#FFF; border:1.5px solid #FDE68A; border-radius:9px; padding:6px 12px; font-size:12.5px; font-weight:800; cursor:pointer;">
              <input type="radio" name="ver_ws" value="medium" checked onchange="window.diagQuickScreener.setWritingFeeling('medium')"> Trả lời được ý chính (khoảng 50–70%)
            </label>
            <label style="display:inline-flex; align-items:center; gap:6px; background:#FFF; border:1.5px solid #FDE68A; border-radius:9px; padding:6px 12px; font-size:12.5px; font-weight:800; cursor:pointer;">
              <input type="radio" name="ver_ws" value="easy" onchange="window.diagQuickScreener.setWritingFeeling('easy')"> Tự tin viết & nói trôi chảy
            </label>
          </div>
        </div>

        <div style="display:flex; justify-content:flex-end; gap:10px;">
          <button type="button" onclick="window.diagQuickScreener.submit()" class="btn-3d btn-3d-red" style="padding:11px 24px; font-size:14px;">
            🎯 Chốt đề kiểm tra phù hợp nhất &rarr;
          </button>
        </div>
      `;
    }
  }

  submit() {
    this.stopPreviewAudio();
    const prof = LEVEL_PROFILES[this.activeTab] || LEVEL_PROFILES.level1;
    let rightCount = 0;
    prof.verifyQuestions.forEach(q => {
      if ((this.verifyAnswers[q.id] || '').toUpperCase() === q.answer.toUpperCase()) {
        rightCount++;
      }
    });

    // Logic chốt nấc chống ảo giác năng lực
    let recTestId = prof.targetTestId;
    let recTitle = 'TEST 1: KHẢO SÁT NỀN TẢNG (45 PHÚT)';
    let recDesc = 'Phù hợp nhất để đo kỹ gốc Ngữ pháp, bộ 3000 Từ Cơ Bản và phản xạ đọc/nghe nền tảng mà không bị ngợp.';
    let recHref = 'runner-diag.html?testId=test_01&set=1';
    let recColor = '#16A34A';
    let showFullMockOption = false;

    if (prof.key === 'level3') {
      if (rightCount >= 3 && this.writingFeeling !== 'hard') {
        localStorage.setItem('diag_unlocked_test2', 'true');
        localStorage.setItem('diag_unlocked_test3', 'true');
        recTestId = 'test_03';
        recTitle = 'TEST 3: THỬ THÁCH ĐỈNH CAO (100 PHÚT)';
        recDesc = `Em vượt qua ${rightCount}/4 câu kiểm chứng mức Đỉnh cao rất vững! Em nên vào thẳng Test 3 (hoặc thử lửa Full Mock Test 3 tiếng nếu muốn trải nghiệm đề thi thật).`;
        recHref = 'runner-diag.html?testId=test_03&set=1';
        recColor = '#D97706';
        showFullMockOption = (rightCount === 4 && this.writingFeeling === 'easy');
      } else {
        localStorage.setItem('diag_unlocked_test2', 'true');
        recTestId = 'test_02';
        recTitle = 'TEST 2: KHẢO THÍ CHUẨN HÓA (90 PHÚT)';
        recDesc = `Mức Đỉnh cao đang hơi nặng (${rightCount}/4 câu đúng). Hệ thống đề xuất em làm Test 2 trước để đo chính xác lỗ hổng nhất mà không bị ngợp nhé!`;
        recHref = 'runner-diag.html?testId=test_02&set=1';
        recColor = '#0284C7';
      }
    } else if (prof.key === 'level2') {
      if (rightCount >= 3 && this.writingFeeling !== 'hard') {
        localStorage.setItem('diag_unlocked_test2', 'true');
        recTestId = 'test_02';
        recTitle = 'TEST 2: KHẢO THÍ CHUẨN HÓA (90 PHÚT)';
        recDesc = `Em đạt ${rightCount}/4 câu mức Chuẩn hóa! Hệ thống đã mở khóa thẳng Test 2 (không cần làm qua Test 1).`;
        recHref = 'runner-diag.html?testId=test_02&set=1';
        recColor = '#0284C7';
      } else {
        recTestId = 'test_01';
        recTitle = 'TEST 1: KHẢO SÁT NỀN TẢNG (45 PHÚT)';
        recDesc = `Ở mức Chuẩn hóa em đúng ${rightCount}/4 câu — làm Test 1 (45 phút) sẽ giúp kiểm tra thật kỹ nền tảng Ngữ pháp & 3000 từ cơ bản trước nhé!`;
        recHref = 'runner-diag.html?testId=test_01&set=1';
        recColor = '#16A34A';
      }
    } else {
      if (rightCount === 4 && this.writingFeeling === 'easy') {
        localStorage.setItem('diag_unlocked_test2', 'true');
        recTestId = 'test_02';
        recTitle = 'TEST 2: KHẢO THÍ CHUẨN HÓA (90 PHÚT)';
        recDesc = 'Em làm đúng tuyệt đối 4/4 câu mức Nền tảng và rất tự tin viết/nói! Hệ thống đã mở khóa thẳng Test 2 cho em khỏi mất thời gian làm đề quá dễ.';
        recHref = 'runner-diag.html?testId=test_02&set=1';
        recColor = '#0284C7';
      }
    }

    try {
      localStorage.setItem('tram_recommended_diag_test', recTestId);
    } catch (e) {}

    const elapsedSec = Math.max(10, Math.round((Date.now() - (this.startedAt || Date.now())) / 1000));
    const body = document.getElementById('screenerBody');
    if (body) {
      body.innerHTML = `
        <div style="text-align:center; padding:14px 8px;">
          <div style="font-size:44px; margin-bottom:6px;">🎯</div>
          <h2 style="margin:0 0 6px 0; font-size:21px; font-weight:900; color:${recColor};">
            HOÀN TẤT THỬ SỨC 4 KỸ NĂNG: ${rightCount}/4 CÂU (${Math.floor(elapsedSec / 60)}p ${elapsedSec % 60}s)
          </h2>

          <div style="background:var(--diag-subsurface); border:2.5px solid ${recColor}; border-radius:18px; padding:18px 20px; max-width:650px; margin:14px auto 20px auto;">
            <div style="font-size:11.5px; font-weight:900; color:var(--diag-muted); text-transform:uppercase;">ĐỀ KIỂM TRA VỪA SỨC NHẤT DÀNH CHO EM</div>
            <div style="font-size:19px; font-weight:900; color:${recColor}; margin:6px 0;">${recTitle}</div>
            <p style="margin:0; font-size:13.5px; line-height:1.6; color:var(--diag-text); font-weight:600;">${recDesc}</p>
          </div>

          <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap;">
            <button type="button" onclick="window.diagQuickScreener.close(); window.location.reload();" class="btn-3d btn-3d-white">Quay lại Cổng Khảo Thí</button>
            <button type="button" onclick="window.diagQuickScreener.launchHref('${recHref}', '${recTestId}')" class="btn-3d btn-3d-red" style="padding:12px 24px;">
              🚀 Vào thẳng bài thi được đề xuất &rarr;
            </button>
            ${showFullMockOption ? `
              <button type="button" onclick="window.diagQuickScreener.launchHref('runner-fulltest.html?set=1', 'fulltest')" class="btn-3d btn-3d-purple" style="padding:12px 20px;">
                🔥 Hoặc thử sức Full Mock Test (3 tiếng)
              </button>
            ` : ''}
          </div>
        </div>
      `;
    }
  }

  launchHref(href, testKey) {
    diagAccessQuota.ensureZaloLeadCaptured(() => {
      const st = diagAccessQuota.getStatusForTest(testKey);
      if (!st.allowed) {
        diagAccessQuota.showQuotaExhaustedNotice();
        return;
      }
      window.location.href = href;
    });
  }
}

export const diagQuickScreener = new DiagQuickScreener();
window.diagQuickScreener = diagQuickScreener;
