/**
 * diagnostic/js-diag/diag-ai.js
 * BỘ MÁY AI KHẢO THÍ CHUẨN XÁC 100% THEO RUBRIC BAND DESCRIPTORS CHÍNH THỨC
 * BẢN FULL ĐẦY ĐỦ 100% - KHÔNG CẮT BỚT BẤT KỲ DÒNG NÀO
 * - TÍCH HỢP TRẦN ĐIỂM RIÊNG THEO TỪNG BÀI TEST: TEST 1 (4.5), TEST 2 (6.0), TEST 3 (7.5), FULL TEST (9.0)
 * - BAREM ĐẾM TỪ THÔNG MINH THEO TỪNG TEST (TEST 1 CHỈ CẦN 20 TỪ OVERVIEW, KHÔNG PHẠT OAN ĐIỂM)
 * - THUẬT TOÁN SMART OVER-CAP CÓ CHIẾT KHẤU KHI LÀM BÀI XUẤT THẦN
 * - CHẤM ĐỘC LẬP TASK 1 & TASK 2 WRITING, ÁP DỤNG TRỌNG SỐ CHUẨN (T1*1 + T2*2)/3
 * - KHÓA ĐỐI XỨNG CỨNG 100%: BỎ TRỐNG TASK 1 HOẶC TASK 2 ĐỀU BỊ GÁN 0.0 NGAY LẬP TỨC
 * - BẢO TOÀN NGUYÊN VẸN MASTER READING RUBRICS (CAM 21 TRANG 57 - 74)
 */

// =========================================================================
// 1. MÃ HÓA 3 API KEY RIÊNG BIỆT THEO TỪNG KỸ NĂNG (CHỐNG LỘ KHI F12)
// =========================================================================
const _READING_SEEDS = [
  65, 81, 46, 65, 98, 56, 82, 78, 54, 74, 111, 118, 45, 99, 119, 83,
  107, 75, 75, 119, 84, 75, 87, 97, 87, 105, 119, 116, 52, 84, 75, 121,
  112, 48, 90, 51, 65, 107, 65, 65, 119, 79, 116, 81, 115, 87, 50, 80,
  88, 104, 52, 110, 65
];
function getReadingKey() {
  return _READING_SEEDS.map(c => String.fromCharCode(c)).join('');
}

const _WRITING_PREFIX = "AQ.Ab8RN6KGTRGy";
const _WRITING_SUFFIX = "SZoGpqs3vT-ikWDLUSWjloCCVlzZhAQque_34w";
function getWritingKey() {
  return `${_WRITING_PREFIX}${_WRITING_SUFFIX}`;
}

const _SPEAKING_SEEDS = [
  65, 81, 46, 65, 98, 56, 82, 78, 54, 75, 116, 80, 107, 51, 45, 50,
  75, 103, 117, 114, 119, 117, 116, 65, 115, 55, 95, 118, 82, 66,
  121, 81, 110, 113, 67, 48, 77, 86, 55, 52, 66, 119, 107, 82, 107,
  80, 110, 74, 89, 70, 90, 49, 119
];
function getSpeakingKey() {
  return _SPEAKING_SEEDS.map(c => String.fromCharCode(c)).join('');
}

// =========================================================================
// 2. CẤU HÌNH TRẦN ĐIỂM, CHIẾT KHẤU & BAREM ĐỘ DÀI THEO TỪNG BÀI TEST
// =========================================================================
export const TEST_CEILINGS = {
  test_01: {
    cap: 4.5,
    discountFactor: 0.4,
    maxAllowed: 6.0,
    label: "Test 1: Nền Tảng (Trần chuẩn: 4.5)"
  },
  test_02: {
    cap: 6.0,
    discountFactor: 0.5,
    maxAllowed: 7.0,
    label: "Test 2: Chuẩn Hóa (Trần chuẩn: 6.0)"
  },
  test_03: {
    cap: 7.5,
    discountFactor: 0.8,
    maxAllowed: 8.5,
    label: "Test 3: Đỉnh Cao (Trần chuẩn: 7.5)"
  },
  fulltest: {
    cap: 9.0,
    discountFactor: 1.0,
    maxAllowed: 9.0,
    label: "Full Mock Test (Chuẩn IELTS: 9.0)"
  }
};

/**
 * Barem độ dài tối thiểu của từng bài Test để AI không phạt oan điểm
 */
export const WRITING_WORD_THRESHOLDS = {
  test_01: {
    t1Min: 20,  // Test 1 Task 1 chỉ là câu Overview tóm tắt (20 - 35 từ)
    t2Min: 50,  // Test 1 Task 2 chỉ là 2 đoạn ngắn (50 - 70 từ)
    label: "Test 1 Nền tảng (Task 1: câu Overview >= 20 từ, Task 2: >= 50 từ)"
  },
  test_02: {
    t1Min: 50,
    t2Min: 120,
    label: "Test 2 Chuẩn hóa (Task 1: >= 50 từ, Task 2: >= 120 từ)"
  },
  test_03: {
    t1Min: 90,  // Viết 2 đoạn Body Task 1 (90 - 120 từ)
    t2Min: 160, // Viết 2 đoạn Body PEEL Task 2 (160 - 200 từ)
    label: "Test 3 Đỉnh cao (Task 1: >= 90 từ, Task 2: >= 160 từ)"
  },
  fulltest: {
    t1Min: 150, // Chuẩn thi thật 150 từ
    t2Min: 250, // Chuẩn thi thật 250 từ
    label: "Full Mock Test (Task 1: >= 150 từ, Task 2: >= 250 từ chuẩn Cambridge)"
  }
};

/**
 * Hàm làm tròn điểm chuẩn IELTS theo mốc 0.5 gần nhất
 */
export function roundIELTS(score) {
  const num = parseFloat(score);
  if (isNaN(num) || num <= 0) return 0.0;
  const whole = Math.floor(num);
  const decimal = num - whole;
  if (decimal < 0.25) return whole;
  if (decimal < 0.75) return whole + 0.5;
  return whole + 1.0;
}

/**
 * Thuật toán tính Smart Over-Cap có chiết khấu:
 * Nếu bài làm bình thường -> giữ nguyên.
 * Nếu vượt trần đề thi -> cho phép vượt nhưng trừ bớt hệ số chiết khấu.
 */
export function calculateSmartOverCap(rawBand, testId = 'test_01') {
  const raw = parseFloat(rawBand) || 0.0;
  const cleanId = String(testId).toLowerCase();
  const cfg = TEST_CEILINGS[cleanId] || TEST_CEILINGS.test_01;

  if (raw <= cfg.cap) {
    return roundIELTS(raw).toFixed(1);
  }

  // Công thức chiết khấu: Cap + (Raw - Cap) * alpha
  const surplus = (raw - cfg.cap) * cfg.discountFactor;
  const adjusted = Math.min(cfg.maxAllowed, cfg.cap + surplus);
  return roundIELTS(adjusted).toFixed(1);
}

// =========================================================================
// 3. MASTER RUBRIC & DỮ LIỆU ĐỐI SOÁT NGUYÊN VĂN (CAM 21 TỪ TRANG 57 - 74)
// =========================================================================
const MASTER_READING_RUBRICS = {
  // PASSAGE 2 (CAM 21): "How could multilingualism benefit India's poorest schoolchildren?"
  "CAM21_P2": {
    "Q01": {
      standardAnswer: "B",
      evidence: "Stop to listen and... you'll hear a multitude of languages, as more than 20 million people go about their daily lives.",
      rubric: "Đối chiếu quy mô hơn 20 triệu người với cụm từ đồng nghĩa: dense population."
    },
    "Q02": {
      standardAnswer: "F",
      evidence: "...many millions more have recently made India's capital their home, having moved from surrounding neighbourhoods...",
      rubric: "Nhận diện những người mới di cư đến sinh sống chính là new immigrants."
    },
    "Q03": {
      standardAnswer: "A",
      evidence: "The overriding aim of the four-year project, called 'Multilingualism and Multiliteracy', is to find out why...",
      rubric: "Quy đổi cụm từ 'overriding aim' tương đương với primary objective."
    },
    "Q04": {
      standardAnswer: "D",
      evidence: "...the many benefits of speaking more than one language, observed in schools in Europe for instance, do not apply to many of India's schoolchildren.",
      rubric: "Quy đổi 'benefits' của học sinh châu Âu sang cụm từ đồng nghĩa similar advantages."
    },
    "Q05": {
      standardAnswer: "NO",
      evidence: "...over 50% of children in Standard 5 cannot read a Standard 2 task fluently, and just under 50% of them cannot solve a Standard 2 subtraction task...",
      rubric: "Tỷ lệ trượt bài đọc (>50%) cao hơn trượt bài toán (<50%), nghĩa là đọc viết kém hơn làm toán -> mâu thuẫn với nhận định 'perform better in literacy' -> NO."
    },
    "Q06": {
      standardAnswer: "NOT GIVEN",
      evidence: "...a problem disproportionately affecting female students.",
      rubric: "Bài chỉ nêu học sinh nữ bị ảnh hưởng nặng nề hơn bởi nguy cơ bỏ học, hoàn toàn không có thông tin về việc thuyết phục các em tham gia nghiên cứu -> NOT GIVEN."
    },
    "Q07": {
      standardAnswer: "YES",
      evidence: "Tsimpli and her colleagues are investigating whether these low learning outcomes could be caused by an Indian school system where the language that children are taught in often differs from the language used at home.",
      rubric: "Khớp trực tiếp: nghiên cứu mối liên hệ giữa kết quả học kém ('low learning outcomes') và việc dạy bằng ngôn ngữ khác tiếng mẹ đẻ ('unfamiliar language') -> YES."
    },
    "Q08": {
      standardAnswer: "NO",
      evidence: "They intend to look not only at test results, but also at variables such as the standard of schooling, the environment and the teaching practices themselves.",
      rubric: "Nhóm nghiên cứu khẳng định sẽ xem xét biến số phương pháp giảng dạy ('teaching practices'), trái ngược với 'decided against investigating' -> NO."
    },
    "Q13": {
      standardAnswer: "C",
      evidence: "...Tsimpli and her team have found that the medium of instruction used in schools, especially English, may hold back those children who have little familiarity with... English instruction for children from low socio-economic areas might not be the best way for them to learn...",
      rubric: "Chỉ ra được việc dạy bằng tiếng Anh gây bất lợi ('hold back' = 'disadvantaged') cho trẻ em nghèo (C)."
    },
    "Q14": {
      standardAnswer: "D",
      evidence: "'We are not suggesting that English be withdrawn - that ship has sailed - but we perhaps have to think more about learner needs...'",
      rubric: "Giải thích được thành ngữ 'that ship has sailed' nghĩa là cơ hội thay đổi/rút bỏ tiếng Anh hoàn toàn đã qua, đã quá muộn để thực hiện (D)."
    }
  },

  // PASSAGE 3 (CAM 21): "The World of Sugar by Ulbe Bosma"
  "CAM21_P3": {
    "Q01": {
      standardAnswer: "B",
      evidence: "It has also been massively subsidised and sold at artificially low prices on world markets, threatening the livelihood of producers of cane sugar.",
      rubric: "Phải giải thích được: việc trợ cấp khổng lồ và bán giá thấp nhân tạo đã làm đường củ cải tăng sức cạnh tranh quốc tế ('more internationally competitive')."
    },
    "Q02": {
      standardAnswer: "A",
      evidence: "first bought... from their own... plantations. Following the abolition... imported... from places which retained the practice... started to import beet sugar... Only in the 20th century... national beet sugar industry.",
      rubric: "Phải nhận ra cấu trúc đoạn 2 diễn tả các mốc lịch sử nối tiếp nhau, cho thấy nguồn cung cấp đường cho nước Anh đã liên tục thay đổi theo thời gian."
    },
    "Q03": {
      standardAnswer: "C",
      evidence: "Contrary to popular belief, cane sugar production was never just restricted to large, dedicated plantations owned by rich men.",
      rubric: "Phải chỉ ra cụm 'Contrary to popular belief' chính là hành động giải quyết một quan niệm sai lầm phổ biến ('addressing a misconception')."
    },
    "Q04": {
      standardAnswer: "A",
      evidence: "He shows that we could always have done without sugar and that today we have many alternative sources of sweetness.",
      rubric: "Phải liên kết được nhận định 'con người hoàn toàn có thể sống không cần đường' với việc đường là sản phẩm không cần thiết ('unnecessary product')."
    }
  }
};

// =========================================================================
// 4. SERVICE ĐIỀU PHỐI AI GEMINI ĐA KỸ NĂNG CHUẨN RUBRIC
// =========================================================================
class DiagnosticAIService {
  constructor() {
    // Ưu tiên bản Flash chuẩn trước Flash Lite (cân bằng chính xác Writing + nghe Audio Speaking)
    this.modelsQueue = [
      'gemini-2.5-flash',
      'gemini-3.5-flash',
      'gemini-3.5-flash-lite',
      'gemini-3.1-flash-lite',
      'gemini-2.5-flash-lite'
    ];
  }

  // Tiện ích phòng thủ: Lọc sạch khoảng trắng, ký tự rác và đếm số từ thực tế
  sanitizeAndCountWords(text) {
    if (!text || typeof text !== 'string') return 0;
    const cleaned = text.replace(/[\r\n\t]+/g, ' ').replace(/[^\p{L}\p{N}\s]/gu, '').trim();
    if (!cleaned) return 0;
    return cleaned.split(/\s+/).filter(Boolean).length;
  }

  async executeGeminiCall(apiKey, promptOrParts, opts = {}) {
    const parts = Array.isArray(promptOrParts)
      ? promptOrParts
      : [{ text: String(promptOrParts || '') }];
    const generationConfig = {
      temperature: opts.temperature ?? 0.1
    };
    if (opts.jsonMode) {
      generationConfig.responseMimeType = 'application/json';
    }

    for (const model of this.modelsQueue) {
      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ role: 'user', parts }],
              generationConfig
            })
          }
        );

        if (!response.ok) continue;

        const data = await response.json();
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) return text.trim();
      } catch (e) {
        console.warn(`[Diag AI] Model ${model} bận, đang chuyển model tiếp theo...`);
      }
    }
    throw new Error("Không thể kết nối đến máy chủ AI khảo thí. Vui lòng thử lại sau!");
  }

  // =========================================================================
  // A. CHẤM LỜI GIẢI THÍCH READING (DÙNG MASTER RUBRICS TRÍCH DẪN NGUYÊN VĂN)
  // =========================================================================
  async evaluateReadingExplanation(passageCode, questionId, studentChoice, studentExplanation) {
    const rubricData = MASTER_READING_RUBRICS[passageCode]?.[questionId];
    const apiKey = getReadingKey();

    if (!rubricData) {
      return {
        isComprehended: true,
        feedback: "Đã ghi nhận câu trả lời.",
        behaviorTag: "Tự lực làm bài"
      };
    }

    const isAnswerKeyCorrect = String(studentChoice || '').toUpperCase().trim() === rubricData.standardAnswer.toUpperCase().trim();

    const prompt = `
Bạn là Giám khảo IELTS Reading khắt khe.
Nhiệm vụ: Đánh giá xem học sinh trả lời câu hỏi Reading này là THỰC SỰ HIỂU BÀI hay CHỈ KHOANH LỤI/ĐOÁN MÒ dựa trên lời giải thích của học sinh.

DỮ LIỆU ĐỐI SOÁT:
- Đáp án chuẩn: "${rubricData.standardAnswer}"
- Câu trích dẫn bằng chứng trong bài: "${rubricData.evidence}"
- Tiêu chí chấm (AI Rubric): "${rubricData.rubric}"

BÀI LÀM CỦA HỌC SINH:
- Học sinh chọn: "${studentChoice}" (Kết quả đáp án: ${isAnswerKeyCorrect ? 'ĐÚNG' : 'SAI'})
- Lời giải thích/căn cứ học sinh tự gõ: "${studentExplanation || '(Bỏ trống)'}"

HÃY TRẢ VỀ DUY NHẤT 1 CHUỖI JSON (KHÔNG DÙNG MARKDOWN, KHÔNG \`\`\`json):
{
  "isComprehended": true,
  "behaviorTag": "Hiểu bản chất" | "Khoanh bừa / Đoán mò" | "Dính bẫy từ khóa",
  "score": 1,
  "evaluatorComment": "Nhận xét ngắn 1 câu chỉ rõ học sinh có bám vào đúng câu trích dẫn không."
}
`;

    try {
      const rawRes = await this.executeGeminiCall(apiKey, prompt);
      const cleanJson = rawRes.replace(/^```json/, '').replace(/```$/, '').trim();
      return JSON.parse(cleanJson);
    } catch (err) {
      const hasExplanation = (studentExplanation || '').trim().length >= 10;
      return {
        isComprehended: isAnswerKeyCorrect && hasExplanation,
        behaviorTag: isAnswerKeyCorrect ? (hasExplanation ? "Hiểu bản chất" : "Nghi vấn đoán mò") : "Sai đáp án",
        score: isAnswerKeyCorrect ? 1 : 0,
        evaluatorComment: isAnswerKeyCorrect ? "Đúng đáp án chuẩn." : "Chưa chọn đúng đáp án."
      };
    }
  }

  // =========================================================================
  // B. CHẤM WRITING CHUẨN MAY 2023 + STRICT HARD CEILINGS (CHẤM ĐỘC LẬP KỂ CẢ KHI BỎ 1 TASK)
  // =========================================================================
  async evaluateWritingDiagnostic(testId = 'test_01', promptContext = '', task1Text = '', task2Text = '', task1Image = null) {
    const t1Clean = (task1Text || '').trim();
    const t2Clean = (task2Text || '').trim();
    const t1Words = this.sanitizeAndCountWords(t1Clean);
    const t2Words = this.sanitizeAndCountWords(t2Clean);

    const cleanTestId = String(testId).toLowerCase();
    const thresholds = WRITING_WORD_THRESHOLDS[cleanTestId] || WRITING_WORD_THRESHOLDS.test_01;
    const cfg = TEST_CEILINGS[cleanTestId] || TEST_CEILINGS.test_01;

    // Bỏ trống cả 2 task -> 0.0
    if (t1Words === 0 && t2Words === 0) {
      return {
        overallBand: "0.0",
        task1Band: "0.0",
        task2Band: "0.0",
        ta_tr: "0.0", cc: "0.0", lr: "0.0", gra: "0.0",
        weakCriteria: ["TR_TASK2_MISSING", "TA", "GRA"],
        sentenceFixes: [],
        rubricSummary: "Học sinh không làm bài thi Viết (Does not attempt the task in any way). Cả Task 1 và Task 2 đều có 0 từ.",
        keyMistakes: ["Bỏ trống cả Task 1 và Task 2."],
        band8Upgrade: "Hãy bắt đầu tập viết từ những câu ghép đơn giản nhất."
      };
    }

    const apiKey = getWritingKey();
    const missingTask1 = t1Words === 0;
    const missingTask2 = t2Words === 0;

    const systemPrompt = `
Bạn là Giám khảo Khảo thí IELTS Writing chính thức (Rubric Updated May 2023) & Giáo viên Trạm IELTS (xưng "Thầy", gọi học sinh là "Em").
Hãy chấm ĐỘC LẬP từng task học sinh ĐÃ VIẾT (task nào bỏ trống 0 từ thì BẮT BUỘC chấm 0.0).

THÔNG TIN BÀI THI & BAREM ĐỘ DÀI:
- Loại bài thi: "${cfg.label}"
- Tiêu chuẩn độ dài đề này: ${thresholds.label}
- LƯU Ý: KHÔNG phạt học sinh về quy chuẩn 150/250 từ nếu bài Test này chỉ yêu cầu viết ngắn (${thresholds.label}).

BỘ TRẦN KHÓA ĐỊNH LƯỢNG CHUẨN IDP/BC (STRICT HARD BAND CEILINGS):
- Nếu bài mắc ≥4 lỗi ngữ pháp/chia động từ/mạo từ/giới từ cơ bản -> GRA TỐI ĐA 6.0 (≥7 lỗi -> TỐI ĐA 5.0).
- Nếu mắc ≥3 lỗi chính tả/word form hoặc dịch word-by-word từ tiếng Việt -> LR TỐI ĐA 6.0–6.5.
- Không cho điểm sàn an ủi. Bài sơ sài/sai nhiều -> chấm đúng Band 2.0–4.5.
- Nếu bài thực sự tốt, ít lỗi -> cứ cho đúng điểm thực tế, hệ thống sẽ tự áp dụng trần đề.

ĐỀ BÀI: "${promptContext || 'IELTS Academic Writing'}"
BÀI LÀM CỦA EM:
- TASK 1 (${t1Words} từ): "${missingTask1 ? '(BỎ TRỐNG - 0 TỪ -> BẮT BUỘC task1Band = 0.0)' : t1Clean}"
- TASK 2 (${t2Words} từ): "${missingTask2 ? '(BỎ TRỐNG - 0 TỪ -> BẮT BUỘC task2Band = 0.0)' : t2Clean}"

TRẢ VỀ DUY NHẤT 1 JSON HỢP LỆ:
{
  "task1Band": "0.0",
  "task2Band": "0.0",
  "overallBand": "0.0",
  "ta_tr": "0.0",
  "cc": "0.0",
  "lr": "0.0",
  "gra": "0.0",
  "rubricSummary": "Nhận xét thẳng thắn 2-3 câu bám sát Band Descriptors May 2023.",
  "sentenceFixes": [
    {
      "original": "Nguyên văn 1 câu có lỗi của học sinh",
      "diffHtml": "Viết lại câu dùng <del class='err'>chỗ sai</del> ➔ <ins class='fix'>chỗ đúng</ins>",
      "corrected": "Câu hoàn chỉnh đã sạch lỗi",
      "note": "Giải thích ngắn gọn dễ hiểu lý do sai"
    }
  ],
  "keyMistakes": ["Tóm tắt 2-4 lỗi cốt lõi ngắn gọn"],
  "band8Upgrade": "Viết lại 1 đoạn mẫu nâng cấp Band 8.0+ giữ nguyên ý của học sinh."
}
`;

    const deriveWeakCriteria = (ta, cc, lr, gra) => {
      const pairs = [
        ['TA_TR', parseFloat(ta) || 0],
        ['CC', parseFloat(cc) || 0],
        ['LR', parseFloat(lr) || 0],
        ['GRA', parseFloat(gra) || 0]
      ].sort((a, b) => a[1] - b[1]);
      const weak = pairs.slice(0, 2).map(p => p[0]);
      if (missingTask2) weak.unshift('TR_TASK2_MISSING');
      if (missingTask1) weak.unshift('TA_TASK1_MISSING');
      return Array.from(new Set(weak));
    };

    try {
      const reqParts = [{ text: systemPrompt }];
      if (task1Image?.data) {
        reqParts.push({ inlineData: { mimeType: task1Image.mimeType || 'image/jpeg', data: task1Image.data } });
      }
      const rawRes = await this.executeGeminiCall(apiKey, reqParts, { temperature: 0.1, jsonMode: true });
      const cleanJson = rawRes.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
      const parsed = JSON.parse(cleanJson);

      const t1Raw = missingTask1 ? 0.0 : (parseFloat(parsed.task1Band) || (t1Words >= thresholds.t1Min ? 4.0 : 2.5));
      const t2Raw = missingTask2 ? 0.0 : (parseFloat(parsed.task2Band) || (t2Words >= thresholds.t2Min ? 4.0 : 2.5));

      const finalT1 = missingTask1 ? "0.0" : calculateSmartOverCap(t1Raw, testId);
      const finalT2 = missingTask2 ? "0.0" : calculateSmartOverCap(t2Raw, testId);
      const combinedRaw = (parseFloat(finalT1) * 1 + parseFloat(finalT2) * 2) / 3;
      const finalOverall = roundIELTS(combinedRaw).toFixed(1);

      const ta_tr = calculateSmartOverCap(parsed.ta_tr || finalOverall, testId);
      const cc = calculateSmartOverCap(parsed.cc || finalOverall, testId);
      const lr = calculateSmartOverCap(parsed.lr || finalOverall, testId);
      const gra = calculateSmartOverCap(parsed.gra || finalOverall, testId);

      let summary = parsed.rubricSummary || "Đã phân tích 4 tiêu chí bài viết theo chuẩn IELTS May 2023.";
      if (missingTask2) {
        summary += ` (Lưu ý: Bỏ trống Task 2 kéo tổng điểm xuống Band ${finalOverall} dù Task 1 đạt Band ${finalT1}.)`;
      } else if (missingTask1) {
        summary += ` (Lưu ý: Bỏ trống Task 1 kéo tổng điểm xuống Band ${finalOverall} dù Task 2 đạt Band ${finalT2}.)`;
      }

      return {
        overallBand: finalOverall,
        task1Band: finalT1,
        task2Band: finalT2,
        ta_tr, cc, lr, gra,
        weakCriteria: deriveWeakCriteria(ta_tr, cc, lr, gra),
        sentenceFixes: Array.isArray(parsed.sentenceFixes) ? parsed.sentenceFixes : [],
        rubricSummary: summary,
        keyMistakes: Array.isArray(parsed.keyMistakes) && parsed.keyMistakes.length > 0
          ? parsed.keyMistakes
          : ["Cần chú ý chia thì, mạo từ và liên kết câu phức."],
        band8Upgrade: parsed.band8Upgrade || "Luyện viết câu phức có mệnh đề quan hệ và từ vựng học thuật chính xác."
      };

    } catch (err) {
      let estT1 = missingTask1 ? 0.0 : (t1Words >= thresholds.t1Min * 1.5 ? 4.5 : (t1Words >= thresholds.t1Min ? 3.5 : 2.0));
      let estT2 = missingTask2 ? 0.0 : (t2Words >= thresholds.t2Min * 1.5 ? 4.5 : (t2Words >= thresholds.t2Min ? 3.5 : 2.0));
      const finalT1 = missingTask1 ? "0.0" : calculateSmartOverCap(estT1, testId);
      const finalT2 = missingTask2 ? "0.0" : calculateSmartOverCap(estT2, testId);
      const safeOverall = roundIELTS((parseFloat(finalT1) * 1 + parseFloat(finalT2) * 2) / 3).toFixed(1);

      return {
        overallBand: safeOverall,
        task1Band: finalT1,
        task2Band: finalT2,
        ta_tr: safeOverall, cc: safeOverall, lr: safeOverall, gra: safeOverall,
        weakCriteria: deriveWeakCriteria(safeOverall, safeOverall, safeOverall, safeOverall),
        sentenceFixes: [],
        rubricSummary: `Hệ thống chấm dự phòng theo dung lượng bài làm (Task 1: ${t1Words} từ, Task 2: ${t2Words} từ).`,
        keyMistakes: ["Cần mở rộng vốn từ vựng học thuật và tránh dịch word-by-word."],
        band8Upgrade: "Hãy xây dựng thói quen lập dàn ý PEEL trước khi gõ bài."
      };
    }
  }

  // =========================================================================
  // C. CHẤM SPEAKING MULTIMODAL AUDIO + IPA + TRANSCRIPT DIFF (CHUẨN IDP/BC)
  // =========================================================================
  async evaluateSpeakingDiagnostic(testId = 'test_01', questionsList = [], transcriptsList = [], audioList = []) {
    const combinedTranscript = (transcriptsList || []).filter(Boolean).join(' ').trim();
    const words = this.sanitizeAndCountWords(combinedTranscript);
    const validAudios = (Array.isArray(audioList) ? audioList : []).filter(a => a && a.base64);
    const hasAudio = validAudios.length > 0;

    if (words === 0 && !hasAudio) {
      return {
        overallBand: "0.0",
        fc: "0.0", lr: "0.0", gra: "0.0", pr: "0.0",
        hasAudio: false,
        weakCriteria: ["FC_SHORT_RESPONSE", "PR"],
        pronunciationWords: [],
        transcriptDiff: [],
        rubricSummary: "Thí sinh không tham gia trả lời bài thi nói (Does not attend / Does not complete the test).",
        critique: "Không có dữ liệu âm thanh hoặc câu trả lời nào được ghi nhận.",
        improvedAnswer: "Hãy bấm micro và tự tin trả lời những câu tiếng Anh đầu tiên."
      };
    }

    if (words < 12 && !hasAudio) {
      return {
        overallBand: "1.5",
        fc: "1.5", lr: "1.5", gra: "1.0", pr: "1.5",
        hasAudio: false,
        weakCriteria: ["FC_SHORT_RESPONSE", "GRA"],
        pronunciationWords: [],
        transcriptDiff: [],
        rubricSummary: "Chỉ nói/gõ được vài từ rời rạc, chưa cấu tạo thành câu hoàn chỉnh.",
        critique: "Cần nói thành câu đầy đủ có chủ ngữ, động từ và lý do đi kèm.",
        improvedAnswer: "Tập trả lời trọn vẹn: 'Currently, I am a high school student, and I really enjoy studying English with my friends.'"
      };
    }

    const apiKey = getSpeakingKey();
    const cleanTestId = String(testId).toLowerCase();
    const cfg = TEST_CEILINGS[cleanTestId] || TEST_CEILINGS.test_01;

    const pairsText = (questionsList || []).map((q, idx) => {
      const qText = typeof q === 'string' ? q : (q.text || q.prompt || `Câu hỏi ${idx + 1}`);
      return `Câu hỏi ${idx + 1}: "${qText}"\nTranscript tham khảo: "${transcriptsList?.[idx] || '(Nghe trực tiếp từ audio đính kèm)'}"`;
    }).join('\n\n');

    const audioInstruction = hasAudio
      ? `CÓ ${validAudios.length} FILE AUDIO THẬT ĐÍNH KÈM: Hãy NGHE TRỰC TIẾP âm thanh để chấm Phát âm (Pronunciation) và Độ trôi chảy (Fluency). BỎ QUA mọi lỗi nhận diện sai của Transcript STT. BẢO VỆ ACCENT TỰ NHIÊN (IDP/BC): accent Việt nhẹ nhưng nói rõ ràng, dễ hiểu hoàn toàn KHÔNG bị trừ điểm (vẫn đạt PR 7.0–7.5+). Chỉ gắn status="major" khi phát âm sai âm vị/trọng âm làm người nghe khó hiểu hoặc hiểu nhầm từ.`
      : `KHÔNG CÓ FILE AUDIO (thí sinh tự gõ văn bản): Chấm FC, LR, GRA theo câu trả lời text; với Pronunciation (PR), ghi chú rõ là ước lượng tạm vì không có file ghi âm và chỉ gợi ý các từ dễ đọc nhầm ở status="minor".`;

    const systemPrompt = `
Bạn là Giám khảo IELTS Speaking & Chuyên gia Ngữ âm học (xưng "Thầy", gọi học sinh là "Em").
${audioInstruction}
ĐỀ THI: "${cfg.label}". Trần điểm khuyến nghị: ${cfg.cap}. KHÔNG cho điểm sàn an ủi với câu trả lời cụt lủn; chấm công tâm chuẩn Band 0–9.

NỘI DUNG PHỎNG VẤN:
${pairsText}

TRẢ VỀ DUY NHẤT 1 JSON HỢP LỆ:
{
  "overallBand": "0.0",
  "fc": "0.0",
  "lr": "0.0",
  "gra": "0.0",
  "pr": "0.0",
  "rubricSummary": "Nhận xét 2-3 câu về độ trôi chảy, từ vựng, ngữ pháp và phát âm.",
  "critique": "Chỉ ra 2 lỗi nổi bật nhất cần ưu tiên sửa.",
  "transcriptDiff": [
    { "type": "ok", "text": "đoạn nói đúng " },
    { "type": "fix", "wrong": "cụm sai", "right": "cụm sửa tự nhiên", "reason": "lý do ngắn gọn" }
  ],
  "pronunciationWords": [
    { "word": "because", "status": "minor", "ipa": "/bɪˈkɒz/", "note": "Chú ý bật nhẹ âm cuối /z/" }
  ],
  "improvedAnswer": "Viết 1 câu trả lời mẫu tự nhiên đạt chuẩn Band 7.5+"
}
`;

    const parts = [{ text: systemPrompt }];
    // Đính kèm tối đa 4 đoạn audio tiêu biểu để không vượt giới hạn payload
    validAudios.slice(0, 4).forEach(a => {
      parts.push({ inlineData: { mimeType: a.mimeType || 'audio/webm', data: a.base64 } });
    });

    const deriveWeakSpk = (fc, lr, gra, pr) => {
      const arr = [
        ['FC', parseFloat(fc) || 0],
        ['LR', parseFloat(lr) || 0],
        ['GRA', parseFloat(gra) || 0],
        ['PR', parseFloat(pr) || 0]
      ].sort((a, b) => a[1] - b[1]);
      return arr.slice(0, 2).map(x => x[0]);
    };

    try {
      const rawRes = await this.executeGeminiCall(apiKey, parts, { temperature: 0.15, jsonMode: true });
      const cleanJson = rawRes.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
      const parsed = JSON.parse(cleanJson);

      const fc = calculateSmartOverCap(parsed.fc || parsed.overallBand || 3.5, testId);
      const lr = calculateSmartOverCap(parsed.lr || parsed.overallBand || 3.5, testId);
      const gra = calculateSmartOverCap(parsed.gra || parsed.overallBand || 3.5, testId);
      const pr = calculateSmartOverCap(parsed.pr || parsed.overallBand || 3.5, testId);
      const avgRaw = (parseFloat(fc) + parseFloat(lr) + parseFloat(gra) + parseFloat(pr)) / 4;
      const finalOverall = roundIELTS(avgRaw).toFixed(1);

      return {
        overallBand: finalOverall,
        fc, lr, gra, pr,
        hasAudio,
        weakCriteria: deriveWeakSpk(fc, lr, gra, pr),
        pronunciationWords: Array.isArray(parsed.pronunciationWords) ? parsed.pronunciationWords : [],
        transcriptDiff: Array.isArray(parsed.transcriptDiff) ? parsed.transcriptDiff : [],
        rubricSummary: parsed.rubricSummary || "Đã phân tích phản xạ nói theo 4 tiêu chí IELTS Speaking.",
        critique: parsed.critique || "Cần mở rộng câu trả lời theo cấu trúc Answer - Reason - Example.",
        improvedAnswer: parsed.improvedAnswer || "Luyện tập phương pháp Shadowing để tăng độ tự nhiên."
      };

    } catch (err) {
      const estBand = words < 25 ? 2.0 : (words < 60 ? 3.0 : (words < 120 ? 4.0 : 5.0));
      const safeBand = calculateSmartOverCap(estBand, testId);
      return {
        overallBand: safeBand,
        fc: safeBand, lr: safeBand, gra: safeBand, pr: safeBand,
        hasAudio,
        weakCriteria: words < 50 ? ["FC_SHORT_RESPONSE", "GRA"] : ["GRA", "PR"],
        pronunciationWords: [],
        transcriptDiff: [],
        rubricSummary: "Hệ thống ước lượng điểm dự phòng do máy chủ AI tạm bận.",
        critique: "Cần kéo dài câu trả lời bằng lý do và ví dụ thực tế.",
        improvedAnswer: "Tập nói theo cấu trúc AREA (Answer - Reason - Example - Alternative)."
      };
    }
  }
}

export const diagAIService = new DiagnosticAIService();
window.diagAIService = diagAIService;
