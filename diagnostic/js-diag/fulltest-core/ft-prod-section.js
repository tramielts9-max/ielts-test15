/**
 * diagnostic/js-diag/fulltest-core/ft-prod-section.js
 * CHUYÊN TRÁCH PRODUCTIVE SKILLS (WRITING & SPEAKING) CHO FULL MOCK TEST (CAMBRIDGE 21)
 * - WRITING: Biểu đồ Task 1 lớn, sắc nét (kèm click phóng to lightbox + nạp base64 gửi AI Vision) + Task 2 chuẩn 150/250 từ
 * - SPEAKING: Dùng chung Phòng thi Speaking Mô phỏng hiện đại (diagSpeakingEngine — y hệt Speaking Studio / Luyện Nói:
 *   chọn giọng Giám khảo, hỏi từng câu, ẩn chữ + [Nghe lại]/[Hiện chữ], Part 2 60s chuẩn bị + note, thu Audio thật + phím Space)
 */

import { diagSpeakingEngine } from '../diag-speaking.js';

const FULLTEST_SPEAKING_DATA = {
  testId: 'fulltest',
  title: 'IELTS Speaking Thực Chiến (Full 3 Parts — Chuẩn phòng thi thật)',
  parts: [
    {
      partNum: 1,
      title: 'Part 1: Phỏng vấn trực tiếp (8 câu — 2 chủ đề)',
      questions: [
        { id: 'ft_spk_p1_1', num: 1, text: 'What city or town do you live in, and is it a big city or a small place?' },
        { id: 'ft_spk_p1_2', num: 2, text: 'What do you like most about your hometown, and is there anything you dislike about it?' },
        { id: 'ft_spk_p1_3', num: 3, text: 'What is your hometown famous for?' },
        { id: 'ft_spk_p1_4', num: 4, text: 'Is your hometown a good place for young people to pursue their future careers? Why?' },
        { id: 'ft_spk_p1_5', num: 5, text: 'Do you prefer to spend your free time with one close friend or with a large group of friends?' },
        { id: 'ft_spk_p1_6', num: 6, text: 'Where do you and your friends usually meet when you hang out?' },
        { id: 'ft_spk_p1_7', num: 7, text: 'Do you have a friend that you have known for a very long time?' },
        { id: 'ft_spk_p1_8', num: 8, text: 'Why are true friends so important in modern stressful life?' }
      ]
    },
    {
      partNum: 2,
      title: 'Part 2: Thuyết trình Cue Card (1 phút chuẩn bị + 2 phút nói)',
      cueCard: {
        id: 'ft_spk_part2',
        prompt: 'Describe a person who did something difficult and was successful.',
        subPrompts: [
          'Who this person is and how you know him/her',
          'What difficult challenge this person tackled',
          'Why and how he or she was able to succeed',
          "And explain how you feel about this person's achievement"
        ]
      }
    },
    {
      partNum: 3,
      title: 'Part 3: Thảo luận & Phản biện chuyên sâu (4 câu)',
      questions: [
        { id: 'ft_spk_p3_1', num: 1, text: 'What factors drive people toward ambitious goals in competitive societies?' },
        { id: 'ft_spk_p3_2', num: 2, text: "Do you think financial wealth alone is an accurate measure of a person's life success?" },
        { id: 'ft_spk_p3_3', num: 3, text: 'Is it always healthy for young people to be intensely ambitious in their early careers?' },
        { id: 'ft_spk_p3_4', num: 4, text: "Should parents unconditionally support their children's unconventional career ambitions?" }
      ]
    }
  ]
};

export class FtProdSection {
  constructor() {
    this.userAnswers = {
      writing: { task1: '', task2: '' },
      speaking: {}
    };
    this.isReviewMode = false;
    this.task1ImageUrl = '../writing-task-1/images_task1/task1_img_104.jpeg';
    this.task1Base64Image = null;
  }

  async loadTask1ImageBase64() {
    if (this.task1Base64Image) return this.task1Base64Image;
    const candidates = [this.task1ImageUrl, this.task1ImageUrl.replace('.jpeg', '.jpg')];
    for (const url of candidates) {
      try {
        const res = await fetch(url);
        if (!res.ok) continue;
        const blob = await res.blob();
        if (!blob.type?.startsWith('image/')) continue;
        const dataUrl = await new Promise((resolve, reject) => {
          const r = new FileReader();
          r.onloadend = () => resolve(r.result);
          r.onerror = reject;
          r.readAsDataURL(blob);
        });
        const b64 = String(dataUrl || '').split(',')[1];
        if (b64) {
          this.task1Base64Image = { mimeType: blob.type || 'image/jpeg', data: b64 };
          return this.task1Base64Image;
        }
      } catch (e) {}
    }
    return null;
  }

  // =========================================================================
  // 1. RENDER GIAO DIỆN WRITING (BIỂU ĐỒ TO, SẮC NÉT + CLICK PHÓNG TO LIGHTBOX)
  // =========================================================================
  renderWriting(mountId = 'ftWritingMount') {
    const mount = document.getElementById(mountId);
    if (!mount) return;

    this.loadTask1ImageBase64();

    mount.innerHTML = `
      <!-- KHUNG BÀI LÀM TASK 1 -->
      <div style="background:#FAF7F2; border:2.5px solid #BFDBFE; border-radius:18px; padding:20px; margin-bottom:24px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; flex-wrap:wrap; gap:8px;">
          <b style="font-size:16.5px; color:#1E40AF;">📊 TASK 1: BÁO CÁO BIỂU ĐỒ (TỐI THIỂU 150 TỪ)</b>
          <div style="display:flex; gap:8px; align-items:center;">
            <button type="button" onclick="window.ftProdSection.openChartLightbox()" class="btn-3d btn-3d-white" style="padding:5px 12px; font-size:12px;">🔍 Phóng to biểu đồ</button>
            <span style="font-size:12.5px; font-weight:800; background:#DBEAFE; color:#1E40AF; padding:4px 12px; border-radius:10px;">Khuyến nghị 20 phút</span>
          </div>
        </div>
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(360px, 1fr)); gap:20px; align-items:start;">
          <div style="background:#FFFFFF; border:1.5px solid #CBD5E1; border-radius:14px; padding:16px;">
            <p style="font-size:14px; color:#1E293B; line-height:1.6; margin:0 0 12px 0;">
              <b>Đề bài:</b> "The graph below shows the price of different kinds of bread, in dollars, from 2001 to 2005. Summarise the information by selecting and reporting the main features, and make comparisons where relevant."
            </p>
            <div style="text-align:center; cursor:zoom-in;" onclick="window.ftProdSection.openChartLightbox()">
              <img src="${this.task1ImageUrl}"
                   alt="Biểu đồ Task 1"
                   style="width:100%; max-height:460px; border-radius:10px; object-fit:contain; display:block; margin:0 auto;"
                   onerror="if(this.src.endsWith('.jpeg')){this.src=this.src.replace('.jpeg','.jpg');}">
              <div style="font-size:11.5px; font-weight:800; color:#64748B; margin-top:6px;">🔍 Bấm vào hình để phóng to toàn màn hình</div>
            </div>
          </div>
          <div>
            <textarea id="ft_writing_task1"
                      class="diag-textarea"
                      style="height:460px;"
                      placeholder="Bắt đầu viết bài Task 1 tại đây..."
                      oninput="window.ftProdSection.updateWordCount('ft_writing_task1', 'wc_task1', 150)"></textarea>
            <div style="text-align:right; font-size:13px; font-weight:800; color:#D97706; margin-top:6px;" id="wc_task1">
              0 từ (Yêu cầu tối thiểu 150 từ)
            </div>
          </div>
        </div>
      </div>

      <!-- KHUNG BÀI LÀM TASK 2 -->
      <div style="background:#FAF7F2; border:2.5px solid #DDD6FE; border-radius:18px; padding:20px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; flex-wrap:wrap; gap:8px;">
          <b style="font-size:16.5px; color:#7C3AED;">📝 TASK 2: BÀI LUẬN NGHỊ LUẬN (TỐI THIỂU 250 TỪ)</b>
          <span style="font-size:12.5px; font-weight:800; background:#EDE9FE; color:#6D28D9; padding:4px 12px; border-radius:10px;">Khuyến nghị 40 phút</span>
        </div>
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(340px, 1fr)); gap:20px; align-items:start;">
          <div style="background:#FFFFFF; border:1.5px solid #CBD5E1; border-radius:14px; padding:18px;">
            <p style="font-size:14.5px; color:#1E293B; line-height:1.7; margin:0;">
              <b>Đề bài:</b> "The typical teaching situation between students and teachers in the classroom will be gone by the year 2050. To what extent do you agree or disagree?"
            </p>
            <div style="margin-top:14px; padding:10px; background:#F8FAFC; border-left:4px solid #7C3AED; border-radius:6px; font-size:12.5px; color:#475569;">
              💡 <b>Gợi ý:</b> Trả lời đầy đủ câu hỏi, chia đoạn rõ ràng theo cấu trúc PEEL (Point - Explanation - Example - Link).
            </div>
          </div>
          <div>
            <textarea id="ft_writing_task2"
                      class="diag-textarea"
                      style="height:420px;"
                      placeholder="Bắt đầu viết bài luận Task 2 tại đây..."
                      oninput="window.ftProdSection.updateWordCount('ft_writing_task2', 'wc_task2', 250)"></textarea>
            <div style="text-align:right; font-size:13px; font-weight:800; color:#D97706; margin-top:6px;" id="wc_task2">
              0 từ (Yêu cầu tối thiểu 250 từ)
            </div>
          </div>
        </div>
      </div>

      <!-- LIGHTBOX PHÓNG TO BIỂU ĐỒ -->
      <div id="ftChartLightbox" style="display:none; position:fixed; inset:0; background:rgba(15,23,42,0.85); z-index:99999; align-items:center; justify-content:center; padding:20px;" onclick="this.style.display='none'">
        <div style="position:relative; max-width:960px; max-height:92vh; background:#FFF; border-radius:18px; padding:14px;" onclick="event.stopPropagation()">
          <button type="button" onclick="document.getElementById('ftChartLightbox').style.display='none'" style="position:absolute; top:10px; right:12px; background:#EF4444; color:#FFF; border:none; border-radius:50%; width:30px; height:30px; font-weight:900; cursor:pointer;">✕</button>
          <img src="${this.task1ImageUrl}" alt="Biểu đồ phóng to" style="max-width:100%; max-height:84vh; display:block; margin:0 auto; border-radius:10px;">
        </div>
      </div>
    `;

    this.restoreWritingInputs();
  }

  openChartLightbox() {
    const lb = document.getElementById('ftChartLightbox');
    if (lb) lb.style.display = 'flex';
  }

  updateWordCount(areaId, counterId, minReq = 150) {
    if (this.isReviewMode) return;
    const el = document.getElementById(areaId);
    const val = el ? el.value.trim() : '';
    const words = this.countWords(val);

    const cEl = document.getElementById(counterId);
    if (cEl) {
      if (words >= minReq) {
        cEl.style.color = "#059669";
        cEl.innerText = `✓ ${words} từ (Đã đạt chuẩn tối thiểu ${minReq} từ)`;
      } else {
        cEl.style.color = "#D97706";
        cEl.innerText = `⚠️ ${words} từ (Cần tối thiểu ${minReq} từ)`;
      }
    }

    if (areaId === 'ft_writing_task1') this.userAnswers.writing.task1 = val;
    if (areaId === 'ft_writing_task2') this.userAnswers.writing.task2 = val;
  }

  countWords(str) {
    if (!str || typeof str !== 'string') return 0;
    const cleaned = str.replace(/[\r\n\t]+/g, ' ').replace(/[^\p{L}\p{N}\s]/gu, '').trim();
    return cleaned ? cleaned.split(/\s+/).filter(Boolean).length : 0;
  }

  // =========================================================================
  // 2. RENDER PHÒNG THI SPEAKING MÔ PHỎNG Y HỆT SPEAKING STUDIO / LUYỆN NÓI
  // =========================================================================
  async renderSpeaking(mountId = 'ftSpeakingMount') {
    diagSpeakingEngine.containerId = mountId;
    diagSpeakingEngine.init(true, 'fulltest');

    // Ưu tiên nạp JSON fulltest-speaking.json nếu có, fallback bộ FULLTEST_SPEAKING_DATA
    try {
      const res = await fetch(`data-diag/speaking/fulltest-speaking.json?t=${Date.now()}`);
      if (res.ok) {
        const json = await res.json();
        if (json && Array.isArray(json.parts) && json.parts.length > 0) {
          diagSpeakingEngine.data = json;
        } else {
          diagSpeakingEngine.data = FULLTEST_SPEAKING_DATA;
        }
      } else {
        diagSpeakingEngine.data = FULLTEST_SPEAKING_DATA;
      }
    } catch (e) {
      diagSpeakingEngine.data = FULLTEST_SPEAKING_DATA;
    }

    diagSpeakingEngine.buildFlatItems();
    diagSpeakingEngine.viewMode = 'setup';
    diagSpeakingEngine.render(mountId);
  }

  // =========================================================================
  // 3. CHẤM WRITING & SPEAKING (TÍCH HỢP AI THẬT + AUDIO THẬT)
  // =========================================================================
  evaluateWriting() {
    const t1 = (document.getElementById('ft_writing_task1')?.value || this.userAnswers.writing.task1 || '').trim();
    const t2 = (document.getElementById('ft_writing_task2')?.value || this.userAnswers.writing.task2 || '').trim();
    this.userAnswers.writing.task1 = t1;
    this.userAnswers.writing.task2 = t2;

    const wt1Words = this.countWords(t1);
    const wt2Words = this.countWords(t2);

    let t1Band = wt1Words === 0 ? 0.0 : (wt1Words < 30 ? 2.0 : (wt1Words < 80 ? 3.5 : (wt1Words < 150 ? 5.0 : 6.0)));
    let t2Band = wt2Words === 0 ? 0.0 : (wt2Words < 40 ? 2.0 : (wt2Words < 120 ? 3.5 : (wt2Words < 250 ? 5.0 : 6.0)));

    let writeBand = "0.0";
    if (wt1Words > 0 || wt2Words > 0) {
      const combined = (t1Band * 1 + t2Band * 2) / 3;
      writeBand = (Math.round(combined * 2) / 2).toFixed(1);
    }

    return {
      writeBand,
      t1Band: t1Band.toFixed(1),
      t2Band: t2Band.toFixed(1),
      wt1Words,
      wt2Words,
      t1Text: t1,
      t2Text: t2,
      task1Image: this.task1Base64Image
    };
  }

  evaluateSpeaking() {
    const sub = diagSpeakingEngine.getSpeakingSubmissionData();
    this.userAnswers.speaking = sub.answersSnapshot || {};
    const totalWords = this.countWords((sub.transcriptsList || []).join(' '));
    let spkBand = (totalWords === 0 && !sub.hasAudio) ? "0.0" : (totalWords < 30 ? "2.5" : (totalWords < 100 ? "4.0" : "5.5"));
    return {
      spkBand,
      totalWords,
      hasAudio: sub.hasAudio,
      transcripts: sub.answersSnapshot || {},
      submission: sub
    };
  }

  // Legacy proxy stubs
  toggleSpeech() {}
  recordSpeakingText() {}

  restoreWritingInputs() {
    const t1 = document.getElementById('ft_writing_task1');
    const t2 = document.getElementById('ft_writing_task2');
    if (t1 && this.userAnswers.writing.task1) {
      t1.value = this.userAnswers.writing.task1;
      this.updateWordCount('ft_writing_task1', 'wc_task1', 150);
      if (this.isReviewMode) t1.disabled = true;
    }
    if (t2 && this.userAnswers.writing.task2) {
      t2.value = this.userAnswers.writing.task2;
      this.updateWordCount('ft_writing_task2', 'wc_task2', 250);
      if (this.isReviewMode) t2.disabled = true;
    }
  }

  restore(writingAnswers, speakingAnswers) {
    this.isReviewMode = true;
    if (writingAnswers) {
      this.userAnswers.writing.task1 = writingAnswers.task1 || '';
      this.userAnswers.writing.task2 = writingAnswers.task2 || '';
      this.restoreWritingInputs();
    }
    if (speakingAnswers) {
      this.userAnswers.speaking = speakingAnswers || {};
      diagSpeakingEngine.renderReviewMode({ answersSnapshot: speakingAnswers });
    }
  }
}

export const ftProdSection = new FtProdSection();
window.ftProdSection = ftProdSection;
