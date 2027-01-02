#!/usr/bin/env node
/**
 * tools/student-qa.mjs — BỘ QUÉT TỰ ĐỘNG TẦNG 1 (0 TOKEN AI) CHO TRẠM IELTS
 * ---------------------------------------------------------------------------
 * Kiến trúc 0-dependency (chỉ dùng Node.js chuẩn + Chrome/Edge có sẵn trên máy qua CDP).
 * Không cần npm install, không tạo node_modules, không làm nặng repo khi deploy.bat.
 *
 * Cách dùng:
 *   node tools/student-qa.mjs                                  (quét code bản hiện tại trên máy)
 *   node tools/student-qa.mjs --url=https://tramielts9-max.github.io/ielts-test15/  (quét bản live)
 *   node tools/student-qa.mjs --static-only                    (chỉ quét JSON/File, không mở Chrome)
 */

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const REPORT_PATH = path.join(__dirname, 'last-qa-report.txt');

const args = process.argv.slice(2);
const urlArg = args.find(a => a.startsWith('--url='));
const REMOTE_URL = urlArg ? urlArg.slice('--url='.length).replace(/\/+$/, '') : '';
const STATIC_ONLY = args.includes('--static-only');
const VERBOSE = args.includes('--verbose');

const findings = [];
const passedChecks = [];
let startTime = Date.now();

function addFinding(severity, scope, title, detail = '') {
  findings.push({ severity, scope, title, detail });
}

function addPass(scope, title) {
  passedChecks.push({ scope, title });
}

function walkFiles(dir, filterFn, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === '__pycache__') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, filterFn, acc);
    else if (filterFn(full, entry.name)) acc.push(full);
  }
  return acc;
}

function rel(p) {
  return path.relative(REPO_ROOT, p).replace(/\\/g, '/');
}

// ============================================================================
// PHẦN 1: QUÉT TĨNH TOÀN BỘ DỮ LIỆU ĐỀ, ĐÁP ÁN, GIỚI HẠN TỪ & TÀI NGUYÊN (0.5s)
// ============================================================================

function parseWordLimitFromInstructions(rawHtml) {
  const txt = String(rawHtml || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .toUpperCase();

  if (!txt) return null;

  const allowNumber = /AND\/OR\s+A\s+NUMBER|OR\s+A\s+NUMBER|AND\s+A\s+NUMBER/.test(txt);
  let maxWords = null;

  if (/ONE\s+WORD\s+ONLY|ONE\s+WORD\s+AND\/OR\s+A\s+NUMBER|NO\s+MORE\s+THAN\s+ONE\s+WORD|A\s+SINGLE\s+WORD/.test(txt)) {
    maxWords = 1;
  } else if (/NO\s+MORE\s+THAN\s+TWO\s+WORDS|UP\s+TO\s+TWO\s+WORDS|TWO\s+WORDS\s+ONLY|TWO\s+WORDS\s+AND\/OR\s+A\s+NUMBER/.test(txt)) {
    maxWords = 2;
  } else if (/NO\s+MORE\s+THAN\s+THREE\s+WORDS|UP\s+TO\s+THREE\s+WORDS|THREE\s+WORDS\s+ONLY|THREE\s+WORDS\s+AND\/OR\s+A\s+NUMBER/.test(txt)) {
    maxWords = 3;
  } else if (/ONE\s+NUMBER\s+ONLY/.test(txt)) {
    maxWords = 0;
  }

  if (maxWords === null) return null;
  return { maxWords, allowNumber };
}

function countAnswerWords(ansStr, allowNumber) {
  const clean = String(ansStr || '')
    .replace(/\(.*?\)/g, ' ')
    .replace(/(\d)[,.](\d)/g, '$1$2')
    .replace(/[.,;:?!"""'']/g, ' ')
    .trim();
  if (!clean) return 0;
  const tokens = clean.split(/\s+/).filter(Boolean);
  if (allowNumber) {
    // Trong IELTS, "AND/OR A NUMBER" cho phép 1 cụm số ngoài giới hạn từ (VD: "15 years" với ONE WORD AND/OR A NUMBER -> 1 từ + 1 số)
    let numberTokens = 0;
    let wordTokens = 0;
    for (const t of tokens) {
      if (/^[$£€]?\d+([.,:-]\d+)?(%|am|pm|st|nd|rd|th|km|m|cm|mm|kg|g|s)?$/i.test(t)) {
        numberTokens++;
      } else {
        wordTokens++;
      }
    }
    return numberTokens <= 1 ? wordTokens : tokens.length;
  }
  return tokens.length;
}

function isGapFillGroupType(t) {
  const s = String(t || '').toLowerCase();
  return /note|summary|gap|fill|short|sentence|table|diagram|flow|form|completion/.test(s)
    && !/summary_options|dropdown|box/.test(s);
}

function runStaticAudits() {
  console.log('\n[1/2] Dang quet tinh toan bo kho de JSON, gioi han tu & tai nguyen...');

  // 1. Quét toàn bộ file JSON chính
  const jsonDirs = [
    path.join(REPO_ROOT, 'reading', 'data-r'),
    path.join(REPO_ROOT, 'listening', 'data-l'),
    path.join(REPO_ROOT, 'diagnostic', 'data-diag'),
    path.join(REPO_ROOT, 'writing-task-1', 'data'),
    path.join(REPO_ROOT, 'writing-task-2', 'data'),
    path.join(REPO_ROOT, 'grammar', 'data'),
    path.join(REPO_ROOT, 'vocab', 'data-v')
  ];

  let totalJson = 0;
  let brokenJson = 0;
  let wordLimitIssues = 0;
  let missingInstructions = 0;
  let missingQuestionRefs = 0;

  for (const dir of jsonDirs) {
    const files = walkFiles(dir, (f) => f.endsWith('.json'));
    for (const file of files) {
      totalJson++;
      let data;
      try {
        data = JSON.parse(fs.readFileSync(file, 'utf8'));
      } catch (e) {
        brokenJson++;
        addFinding('FAIL', 'STATIC-JSON', `Lỗi cú pháp JSON: ${rel(file)}`, e.message);
        continue;
      }

      const relPath = rel(file);
      const isReadingOrListening = relPath.startsWith('reading/data-r/') || relPath.startsWith('listening/data-l/');
      if (!isReadingOrListening) continue;

      const groups = data.groups || data.question_groups || [];
      const qMap = data.questions || {};
      const topAnswers = data.answers || {};

      if (Array.isArray(groups) && groups.length > 0) {
        for (const g of groups) {
          const gLabel = g.title || g.id || g.group_id || 'Group?';
          const instr = String(g.instructions || '').trim();
          if (!instr) {
            missingInstructions++;
            addFinding('FAIL', 'STATIC-DE', `Thiếu hướng dẫn (instructions): ${relPath} [${gLabel}]`, 'Học sinh vào sẽ không thấy yêu cầu dạng bài / giới hạn từ.');
          }

          const qIds = Array.isArray(g.questionIds) ? g.questionIds
            : Array.isArray(g.questions) ? g.questions.map(q => q.id || q) : [];

          const limitInfo = isGapFillGroupType(g.type) ? parseWordLimitFromInstructions(instr) : null;

          for (const qid of qIds) {
            if (typeof qid !== 'string') continue;
            const qObj = Array.isArray(qMap) ? qMap.find(x => x.id === qid) : qMap[qid];
            const ansRaw = qObj?.finalAnswer ?? qObj?.answer ?? topAnswers[qid];
            if (!qObj && ansRaw === undefined) {
              missingQuestionRefs++;
              addFinding('FAIL', 'STATIC-DE', `Thiếu câu hỏi "${qid}" trong ${relPath} [${gLabel}]`);
              continue;
            }
            if (limitInfo && typeof ansRaw === 'string' && ansRaw.trim()) {
              const variants = ansRaw.split(/\s*\/\s*/).map(v => v.trim()).filter(Boolean);
              const minVariantWords = Math.min(...variants.map(v => countAnswerWords(v, limitInfo.allowNumber)));
              if (minVariantWords > limitInfo.maxWords) {
                wordLimitIssues++;
                addFinding(
                  'FAIL',
                  'WORD-LIMIT',
                  `Lệch giới hạn từ: ${relPath} [${gLabel} - ${qid}]`,
                  `Đề giới hạn tối đa ${limitInfo.maxWords} từ${limitInfo.allowNumber ? ' (+ số)' : ''}, nhưng đáp án là "${ansRaw}" (${minVariantWords} từ).`
                );
              }
            }
          }
        }
      }
    }
  }

  if (brokenJson === 0) addPass('STATIC-JSON', `Toàn bộ ${totalJson} file JSON đều hợp lệ cú pháp`);
  if (wordLimitIssues === 0) addPass('WORD-LIMIT', `0 lỗi lệch giới hạn từ trên toàn bộ kho đề Reading & Listening`);
  if (missingInstructions === 0) addPass('STATIC-DE', `100% nhóm câu hỏi Reading/Listening đều có hướng dẫn (instructions)`);
  if (missingQuestionRefs === 0) addPass('STATIC-DE', `Không có mã câu hỏi mồ côi trong các nhóm đề`);

  // 2. Kiểm tra file cấu hình Audio & Boost Packs của Diagnostic có tồn tại thật trên đĩa không
  const boostPath = path.join(REPO_ROOT, 'diagnostic', 'data-diag', 'boost-packs.json');
  if (fs.existsSync(boostPath)) {
    try {
      const boost = JSON.parse(fs.readFileSync(boostPath, 'utf8'));
      const checkRelFile = (label, p) => {
        if (!p || /^https?:\/\//i.test(p)) return;
        const clean = p.replace(/^\.\.\//, '').replace(/^\.\//, '');
        const full = path.join(REPO_ROOT, clean);
        const fullDiag = path.join(REPO_ROOT, 'diagnostic', clean);
        if (!fs.existsSync(full) && !fs.existsSync(fullDiag)) {
          addFinding('FAIL', 'STATIC-ASSET', `Boost pack trỏ tới file không tồn tại: ${p}`, label);
        }
      };
      for (const [k, pack] of Object.entries(boost)) {
        if (pack && typeof pack === 'object') {
          checkRelFile(`boost.${k}.sourceReadingPath`, pack.sourceReadingPath);
          checkRelFile(`boost.${k}.twinReadingPath`, pack.twinReadingPath);
        }
      }
      addPass('STATIC-ASSET', 'Đã kiểm tra đường dẫn đề trong boost-packs.json');
    } catch (e) {
      addFinding('FAIL', 'STATIC-JSON', 'Lỗi đọc boost-packs.json', e.message);
    }
  }

  // 3. Kiểm tra 4 file audio Trial cắt mới có tồn tại thật không
  for (const mp3 of ['trial-l1.mp3', 'trial-l2.mp3', 'trial-l3.mp3', 'trial-l4.mp3']) {
    const p = path.join(REPO_ROOT, 'diagnostic', 'audio-diag', mp3);
    if (!fs.existsSync(p) || fs.statSync(p).size < 10000) {
      addFinding('FAIL', 'STATIC-ASSET', `Thiếu hoặc hỏng file audio Trial: diagnostic/audio-diag/${mp3}`);
    }
  }
  addPass('STATIC-ASSET', 'Đủ 4 file audio Trial (trial-l1..4.mp3)');

  // 4. Kiểm tra cụm tiện ích nổi (bug-system + theme-manager) không dùng emoji & không tạo nút tròn riêng
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const bugDir = path.join(REPO_ROOT, 'js', 'bug-system');
  let foundEmoji = false;
  if (fs.existsSync(bugDir)) {
    for (const f of fs.readdirSync(bugDir)) {
      const txt = fs.readFileSync(path.join(bugDir, f), 'utf8');
      const m = txt.match(emojiRe);
      if (m) {
        foundEmoji = true;
        addFinding('FAIL', 'UI-HYGIENE', `Phát hiện emoji trong js/bug-system/${f}`, `Ký tự: ${m[0]}`);
      }
    }
  }
  if (!foundEmoji) addPass('UI-HYGIENE', 'Cụm tiện ích Báo lỗi / Chế độ tối thuần chữ (0 emoji)');

  // 5. Kiểm tra ảnh Writing Task 1
  const wt1ImgDir = path.join(REPO_ROOT, 'writing-task-1', 'images_task1');
  const wt1DataDir = path.join(REPO_ROOT, 'writing-task-1', 'data');
  if (fs.existsSync(wt1DataDir)) {
    const wt1Files = walkFiles(wt1DataDir, f => f.endsWith('.json') || f.endsWith('.js'));
    let missingWt1Imgs = 0;
    for (const wf of wt1Files) {
      const raw = fs.readFileSync(wf, 'utf8');
      const matches = [...raw.matchAll(/images_task1\/([a-zA-Z0-9._-]+\.(?:png|jpg|jpeg|webp))/gi)];
      for (const m of matches) {
        const imgPath = path.join(wt1ImgDir, m[1]);
        if (!fs.existsSync(imgPath)) {
          missingWt1Imgs++;
          addFinding('FAIL', 'STATIC-ASSET', `Thiếu ảnh biểu đồ Writing Task 1: images_task1/${m[1]}`, `Tham chiếu từ ${rel(wf)}`);
        }
      }
    }
    if (missingWt1Imgs === 0) addPass('STATIC-ASSET', 'Toàn bộ ảnh biểu đồ Writing Task 1 tham chiếu đều tồn tại trên đĩa');
  }
}

// ============================================================================
// PHẦN 2: STATIC HTTP SERVER + CHROME CDP CLIENT (0 DEPENDENCIES)
// ============================================================================

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
};

function startLocalServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const reqUrl = new URL(req.url, 'http://127.0.0.1');
        let pathname = decodeURIComponent(reqUrl.pathname);
        if (pathname.endsWith('/')) pathname += 'index.html';
        const fullPath = path.normalize(path.join(rootDir, pathname));
        if (!fullPath.startsWith(rootDir)) {
          res.writeHead(403);
          return res.end('Forbidden');
        }
        if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          return res.end('Not Found: ' + pathname);
        }
        const ext = path.extname(fullPath).toLowerCase();
        const stat = fs.statSync(fullPath);

        // Hỗ trợ Range request cho file audio mp3 để thẻ <audio> load chuẩn như production
        if (req.headers.range && (ext === '.mp3' || ext === '.wav')) {
          const parts = req.headers.range.replace(/bytes=/, '').split('-');
          const start = parseInt(parts[0], 10);
          const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
          res.writeHead(206, {
            'Content-Range': `bytes ${start}-${end}/${stat.size}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': (end - start) + 1,
            'Content-Type': MIME_TYPES[ext] || 'application/octet-stream'
          });
          fs.createReadStream(fullPath, { start, end }).pipe(res);
          return;
        }

        res.writeHead(200, {
          'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
          'Content-Length': stat.size,
          'Cache-Control': 'no-store'
        });
        fs.createReadStream(fullPath).pipe(res);
      } catch (e) {
        res.writeHead(500);
        res.end(String(e));
      }
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function findChromeBinary() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
  ].filter(Boolean);

  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

async function launchHeadlessBrowser() {
  const bin = findChromeBinary();
  if (!bin) throw new Error('Không tìm thấy Chrome hoặc Edge trên máy.');

  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tram-qa-chrome-'));
  const proc = spawn(bin, [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--mute-audio',
    '--window-size=1366,900',
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    'about:blank'
  ], { stdio: ['ignore', 'pipe', 'pipe'] });

  const wsUrl = await new Promise((resolve, reject) => {
    let stderrBuf = '';
    const timer = setTimeout(() => reject(new Error('Hết thời gian chờ Chrome khởi động:\n' + stderrBuf)), 15000);
    proc.stderr.on('data', (chunk) => {
      stderrBuf += chunk.toString();
      const m = stderrBuf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
    proc.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Chrome thoát sớm (code ${code}): ${stderrBuf}`));
    });
  });

  // Lấy target page đầu tiên
  const u = new URL(wsUrl);
  const listRes = await fetch(`http://${u.host}/json/list`);
  const targets = await listRes.json();
  const pageTarget = targets.find(t => t.type === 'page') || targets[0];
  if (!pageTarget?.webSocketDebuggerUrl) {
    throw new Error('Không lấy được webSocketDebuggerUrl của tab Chrome.');
  }

  const cdp = await connectCDP(pageTarget.webSocketDebuggerUrl);
  return {
    cdp,
    async close() {
      try { cdp.close(); } catch {}
      try { proc.kill('SIGTERM'); } catch {}
      await sleep(300);
      try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
    }
  };
}

function connectCDP(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let nextId = 1;
    const pending = new Map();
    const listeners = new Map();

    ws.addEventListener('open', () => {
      resolve({
        send(method, params = {}) {
          return new Promise((res, rej) => {
            const id = nextId++;
            const timer = setTimeout(() => {
              pending.delete(id);
              rej(new Error(`CDP timeout: ${method}`));
            }, 20000);
            pending.set(id, {
              resolve(val) { clearTimeout(timer); res(val); },
              reject(err) { clearTimeout(timer); rej(err); }
            });
            ws.send(JSON.stringify({ id, method, params }));
          });
        },
        on(event, fn) {
          if (!listeners.has(event)) listeners.set(event, new Set());
          listeners.get(event).add(fn);
        },
        off(event, fn) {
          listeners.get(event)?.delete(fn);
        },
        close() {
          ws.close();
        }
      });
    });

    ws.addEventListener('error', (err) => reject(new Error('WebSocket error: ' + err.message)));
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && pending.has(msg.id)) {
        const p = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) p.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else p.resolve(msg.result);
      } else if (msg.method && listeners.has(msg.method)) {
        for (const fn of listeners.get(msg.method)) {
          try { fn(msg.params); } catch {}
        }
      }
    });
  });
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

// ============================================================================
// PHẦN 3: CÁC BỘ LUẬT KIỂM TRA DƯỚI GÓC NHÌN HỌC SINH TRÊN TRÌNH DUYỆT THẬT
// ============================================================================

async function evalJS(cdp, expression) {
  const res = await cdp.send('Runtime.evaluate', {
    expression: `(async () => { ${expression} })()`,
    awaitPromise: true,
    returnByValue: true
  });
  if (res.exceptionDetails) {
    throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'JS Eval Error');
  }
  return res.result?.value;
}

async function runBrowserAudits(baseUrl) {
  console.log(`\n[2/2] Dang mo Chrome ngam quet giao dien that tai: ${baseUrl}`);
  const browser = await launchHeadlessBrowser();
  const { cdp } = browser;

  try {
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1366,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false
    });

    // Chặn dialog alert/confirm làm treo Chrome ngầm
    cdp.on('Page.javascriptDialogOpening', () => {
      cdp.send('Page.handleJavaScriptDialog', { accept: true }).catch(() => {});
    });

    // Cài sẵn thông tin học viên đã đăng nhập (chỉ áp dụng khi localStorage chưa có)
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `
        try {
          if (!localStorage.getItem('ielts_student_name')) localStorage.setItem('ielts_student_name', 'Học Sinh QA');
          if (!localStorage.getItem('ielts_student_email')) localStorage.setItem('ielts_student_email', 'tramielts9@gmail.com');
          localStorage.setItem('tram_access_status', 'active');
          localStorage.setItem('ielts_theme_mode', 'light');
          if (!localStorage.getItem('ielts_student_intake_profile')) {
            localStorage.setItem('ielts_student_intake_profile', JSON.stringify({
              studentRole: 'Học sinh Cấp 3',
              schoolType: 'Trường Công lập thường',
              schoolEnglishGpa: '6.5 - 7.9',
              targetBand: '6.5',
              dailyStudyHours: 1.5,
              completedAt: new Date().toISOString()
            }));
          }
        } catch (e) {}
      `
    });

    const pagesToAudit = [
      {
        name: 'Trang chủ Portal (index.html)',
        path: '/index.html',
        waitMs: 1800,
        checkDarkContrast: true,
        checkButtons: ['Tiện ích']
      },
      {
        name: 'Cổng Kiểm Tra Đầu Vào (diagnostic/index-diag.html)',
        path: '/diagnostic/index-diag.html',
        waitMs: 1800,
        checkDarkContrast: true,
        customCheck: async () => {
          return await evalJS(cdp, `
            const text = document.body.innerText || '';
            const hasOldScreenerBtn = text.includes('PHÂN LUỒNG NHANH 4 CÂU');
            const hasTrialBtn = text.includes('TRIAL');
            return { hasOldScreenerBtn, hasTrialBtn };
          `);
        },
        validateCustom(res, pageName) {
          if (res.hasOldScreenerBtn) addFinding('FAIL', pageName, 'Vẫn còn nút "Phân luồng nhanh 4 câu" đã yêu cầu bỏ');
          if (!res.hasTrialBtn) addFinding('FAIL', pageName, 'Không thấy nút vào chế độ Trial trên Cổng Đầu Vào');
          else addPass(pageName, 'Có nút Trial & đã bỏ nút phân luồng cũ bị trùng');
        }
      },
      {
        name: 'Chế độ Trial 4 Kỹ năng (diagnostic/trial-tour.html)',
        path: '/diagnostic/trial-tour.html',
        waitMs: 2200,
        customCheck: async () => {
          return await evalJS(cdp, `
            const sleep = ms => new Promise(r => setTimeout(r, ms));
            const issues = [];
            // Tab 1: Reading
            const t1Text = document.body.innerText || '';
            const hasReadingInstr = /Questions\\s+1|TRUE|FALSE|Complete the notes|NO MORE THAN/i.test(t1Text);
            if (!hasReadingInstr) issues.push('Tab 1 Reading của Trial thiếu đề/hướng dẫn (instructions)');

            const decisionBox = document.getElementById('trialDecisionSection') || document.querySelector('[id*="decision" i], .trial-decision-section');
            const decisionVisibleOnTab1 = decisionBox ? getComputedStyle(decisionBox).display !== 'none' : false;
            if (decisionVisibleOnTab1) issues.push('Khung Chọn mức thi bị lộ sớm ngay ở Tab 1 Reading (đáng lẽ chỉ hiện ở Tab 4 Speaking)');

            // Chuyển qua Tab 2 Listening
            const tabBtns = Array.from(document.querySelectorAll('[data-tab], .trial-tab-btn, button'));
            const findTab = (kw) => tabBtns.find(b => (b.dataset?.tab || b.innerText || '').toLowerCase().includes(kw));
            const b2 = findTab('listening');
            if (b2) { b2.click(); await sleep(600); }
            const hasAudioEl = !!document.querySelector('audio');

            // Chuyển qua Tab 3 Writing
            const b3 = findTab('writing');
            if (b3) { b3.click(); await sleep(600); }
            const wt1Imgs = Array.from(document.querySelectorAll('img')).filter(im => getComputedStyle(im).display !== 'none' && im.offsetWidth > 50);
            const brokenWt1 = wt1Imgs.filter(im => !im.complete || im.naturalWidth === 0).length;
            if (brokenWt1 > 0) issues.push('Ảnh biểu đồ Writing trong Trial bị vỡ (naturalWidth=0)');

            // Chuyển qua Tab 4 Speaking
            const b4 = findTab('speaking');
            if (b4) { b4.click(); await sleep(600); }
            const decisionVisibleOnTab4 = decisionBox ? getComputedStyle(decisionBox).display !== 'none' : true;
            if (decisionBox && !decisionVisibleOnTab4) issues.push('Tới Tab 4 Speaking rồi nhưng khung Chọn mức thi vẫn không hiện');

            return { issues, hasAudioEl, decisionVisibleOnTab1, decisionVisibleOnTab4 };
          `);
        },
        validateCustom(res, pageName) {
          if (res.issues.length) {
            for (const i of res.issues) addFinding('FAIL', pageName, i);
          } else {
            addPass(pageName, 'Đủ 4 tab Trial, Reading có đề chuẩn, khung Chọn mức thi chỉ mở từ Tab 4 Speaking');
          }
        }
      },
      {
        name: 'Phòng thi Đầu vào Test 1 — Đủ 5 tab (runner-diag.html?testId=test_01&set=1)',
        path: '/diagnostic/runner-diag.html?testId=test_01&set=1',
        waitMs: 2500,
        customCheck: async () => {
          return await evalJS(cdp, `
            const sleep = ms => new Promise(r => setTimeout(r, ms));
            const issues = [];
            const notes = [];

            // Đóng modal khảo sát Intake nếu đang mở để vào thẳng 5 tab phòng thi
            const intakeModal = document.getElementById('diagOnboardingIntakeModal');
            if (intakeModal && getComputedStyle(intakeModal).display !== 'none') {
              intakeModal.style.display = 'none';
              await sleep(250);
            }

            // Chuyển sang Tab 3 Reading
            const tabs = Array.from(document.querySelectorAll('.skill-tab-pill, .diag-tab, [data-section], button'));
            const clickTab = (kw) => {
              const btn = tabs.find(b => (b.innerText || '').toLowerCase().includes(kw) && b.offsetParent !== null);
              if (btn) btn.click();
              return !!btn;
            };

            if (clickTab('reading')) {
              await sleep(1000);
              const sub = document.getElementById('diagReadingSubTitle')?.innerText || '';
              if (sub.includes('Two-Tier')) issues.push('Tab Reading vẫn hiện dòng chữ cũ sai ngữ cảnh: "' + sub + '"');

              const rPane = document.getElementById('diagReadingQuestions') || document.getElementById('sec-reading') || document.body;
              const rText = rPane.innerText || '';
              if (!/ONE WORD|NO MORE THAN|TRUE|FALSE|Complete the notes/i.test(rText)) {
                issues.push('Tab Reading Test 1 không hiển thị dòng hướng dẫn làm bài (instructions)');
              }

              // Kiểm tra các câu TFNG (câu 7-13 Beatrix Potter) phải có nút TRUE/FALSE/NOT GIVEN, KHÔNG phải ô input text
              const hasTfngPills = /TRUE/.test(rText) && /FALSE/.test(rText) && /NOT GIVEN/.test(rText);
              const tfngButtons = Array.from(rPane.querySelectorAll('button, label')).filter(el => /^(TRUE|FALSE|NOT GIVEN)$/i.test((el.innerText || '').trim()));
              if (!hasTfngPills || tfngButtons.length < 3) {
                issues.push('Các câu TRUE/FALSE/NOT GIVEN trong Reading Test 1 không hiển thị thành nút chọn chuẩn');
              } else {
                notes.push('TFNG có ' + tfngButtons.length + ' nút chọn chuẩn');
              }

              // Test gõ 2 từ có dấu cách vào ô điền từ Reading Test 1
              const gapInp = rPane.querySelector('input[type="text"], input:not([type])');
              if (gapInp) {
                gapInp.focus();
                gapInp.value = 'cow ';
                gapInp.dispatchEvent(new Event('input', { bubbles: true }));
                gapInp.value = 'cow dung';
                gapInp.dispatchEvent(new Event('input', { bubbles: true }));
                if (gapInp.value !== 'cow dung') {
                  issues.push('Ô điền từ Reading Test 1 bị lỗi nuốt dấu cách (gõ "cow dung" ra "' + gapInp.value + '")');
                }
              }
            } else {
              issues.push('Không bấm được sang Tab 3 Reading');
            }

            // Chuyển sang Tab 4 Writing kiểm tra ảnh biểu đồ đang hiển thị
            if (clickTab('writing')) {
              await sleep(1000);
              const wSec = document.getElementById('sec-writing') || document.body;
              const imgs = Array.from(wSec.querySelectorAll('img')).filter(im => im.offsetParent !== null && getComputedStyle(im).display !== 'none');
              const broken = imgs.filter(im => !im.complete || im.naturalWidth === 0).map(im => im.getAttribute('src') || im.src);
              if (broken.length > 0) issues.push('Ảnh biểu đồ Writing Test 1 không tải được: ' + broken.join(', '));
            }

            // Chuyển sang Tab 5 Speaking kiểm tra giao diện Studio
            if (clickTab('speaking')) {
              await sleep(800);
              const sSec = document.getElementById('sec-speaking') || document.body;
              const sText = sSec.innerText || '';
              if (!/Giám khảo|Micro|Thu âm|Ghi âm|Nghe|Part/i.test(sText)) {
                issues.push('Tab 5 Speaking Test 1 không hiển thị giao diện Phòng thi Studio');
              }
            }

            return { issues, notes };
          `);
        },
        validateCustom(res, pageName) {
          if (res.issues.length) {
            for (const i of res.issues) addFinding('FAIL', pageName, i);
          } else {
            addPass(pageName, `Reading VOL Beatrix Potter chuẩn CAM (${res.notes.join('; ')}), gõ Space OK, Writing & Speaking OK`);
          }
        }
      },
      {
        name: 'Reading CAM 21 Test 4 P1 (runner-reading.html)',
        path: '/reading/runner-reading.html?test=data-r/cam21-test4/cam21-test4-p1.json',
        waitMs: 2200,
        checkDarkContrast: true,
        checkButtons: ['NỘP PASSAGE NÀY', 'NỘP TỔNG 3 PASSAGES', 'LƯU NHÁP'],
        customCheck: async () => {
          return await evalJS(cdp, `
            const issues = [];
            const txt = document.body.innerText || '';
            if (!txt.includes('NO MORE THAN TWO WORDS')) {
              issues.push('CAM 21 Test 4 P1 không hiện đúng dòng "NO MORE THAN TWO WORDS" cho nhóm câu 8-13');
            }
            const qPaper = document.querySelector('.rd-questions-col, #questionBox');
            if (qPaper && qPaper.getBoundingClientRect().width < 260) {
              issues.push('Cột câu hỏi Reading bị ép quá hẹp (' + Math.round(qPaper.getBoundingClientRect().width) + 'px) — cần thu gọn cột phụ mặc định');
            }
            const inp = document.querySelector('#questionBox input[type="text"], #q-container input[type="text"], .inline-gap-input');
            if (!inp) {
              issues.push('Không tìm thấy ô điền từ trong CAM 21 Test 4 P1');
            } else {
              inp.focus();
              inp.value = 'cow ';
              inp.dispatchEvent(new Event('input', { bubbles: true }));
              const afterSpace = inp.value;
              inp.value = 'cow dung';
              inp.dispatchEvent(new Event('input', { bubbles: true }));
              if (afterSpace !== 'cow ' || inp.value !== 'cow dung') {
                issues.push('Lỗi nuốt dấu cách khi gõ 2 từ: sau dấu cách="' + afterSpace + '", cuối="' + inp.value + '"');
              }
            }
            return { issues };
          `);
        },
        validateCustom(res, pageName) {
          if (res.issues.length) res.issues.forEach(i => addFinding('FAIL', pageName, i));
          else addPass(pageName, 'Hiện đúng NO MORE THAN TWO WORDS & gõ "cow dung" không bị dính chữ');
        }
      },
      {
        name: 'Reading VOL 10 Test 9 P1 (runner-reading.html)',
        path: '/reading/runner-reading.html?test=data-r/vol10-test9/vol10-test9-p1.json',
        waitMs: 2200,
        customCheck: async () => {
          return await evalJS(cdp, `
            const issues = [];
            const qBox = document.getElementById('questions-container') || document.getElementById('q-container') || document.body;
            const txt = qBox.innerText || '';
            if (!/ONE WORD|NO MORE THAN/i.test(txt)) issues.push('VOL 10 Test 9 P1 thiếu dòng instructions giới hạn từ');
            const tfngRadios = qBox.querySelectorAll('input[type="radio"][value="TRUE"], input[type="radio"][value="FALSE"], input[type="radio"][value="NOT GIVEN"], button[data-val="TRUE"]');
            if (tfngRadios.length < 3) issues.push('VOL 10 Test 9 P1 câu TFNG chưa render thành nút chọn TRUE/FALSE/NOT GIVEN');

            const inp = qBox.querySelector('input[type="text"], .inline-gap-input');
            if (inp) {
              inp.focus();
              inp.value = 'natural ';
              inp.dispatchEvent(new Event('input', { bubbles: true }));
              inp.value = 'natural history';
              inp.dispatchEvent(new Event('input', { bubbles: true }));
              if (inp.value !== 'natural history') issues.push('VOL 10 P1 bị nuốt dấu cách: "' + inp.value + '"');
            }
            return { issues, tfngCount: tfngRadios.length };
          `);
        },
        validateCustom(res, pageName) {
          if (res.issues.length) res.issues.forEach(i => addFinding('FAIL', pageName, i));
          else addPass(pageName, `VOL 10 đồng bộ chuẩn CAM (${res.tfngCount} nút TFNG, đủ instructions, gõ Space OK)`);
        }
      },
      {
        name: 'Reading VOL 7 Test 1 P2 — MCQ & Matching object options',
        path: '/reading/runner-reading.html?test=data-r/vol7-test1/vol7-test1-p2.json',
        waitMs: 2200,
        customCheck: async () => {
          return await evalJS(cdp, `
            const issues = [];
            const txt = document.body.innerText || '';
            if (!txt.includes('Questions 14')) issues.push('VOL 7 P2 không render tiêu đề nhóm Questions 14-16');
            const radios = document.querySelectorAll('input[type="radio"]');
            if (radios.length < 12) issues.push('VOL 7 P2 options dạng object chưa render đủ phương án trắc nghiệm/matching (chỉ có ' + radios.length + ' radio)');
            return { issues, radioCount: radios.length };
          `);
        },
        validateCustom(res, pageName) {
          if (res.issues.length) res.issues.forEach(i => addFinding('FAIL', pageName, i));
          else addPass(pageName, `VOL 7 P2 render đủ ${res.radioCount} lựa chọn từ object options`);
        }
      },
      {
        name: 'Reading VOL 7 Test 1 P3 — Matching Headings & Names',
        path: '/reading/runner-reading.html?test=data-r/vol7-test1/vol7-test1-p3.json',
        waitMs: 2200,
        customCheck: async () => {
          return await evalJS(cdp, `
            const issues = [];
            const radios = document.querySelectorAll('input[type="radio"]');
            if (radios.length < 15) issues.push('VOL 7 P3 matching_headings / matching_names chưa render đủ bảng chọn (chỉ có ' + radios.length + ' radio)');
            return { issues, radioCount: radios.length };
          `);
        },
        validateCustom(res, pageName) {
          if (res.issues.length) res.issues.forEach(i => addFinding('FAIL', pageName, i));
          else addPass(pageName, `VOL 7 P3 render đủ ${res.radioCount} ô chọn Matching Headings & Names`);
        }
      },
      {
        name: 'Listening CAM 21 Test 1 P1 (runner-listening.html)',
        path: '/listening/runner-listening.html?test=data-l/cam21-lis-test1/cam21-lis-test1-p1.json',
        waitMs: 2200,
        customCheck: async () => {
          return await evalJS(cdp, `
            const issues = [];
            const inp = document.querySelector('input.gap-input, input[type="text"].inline-gap-input, #questions-container input[type="text"]');
            if (inp) {
              inp.focus();
              inp.value = 'blue ';
              inp.dispatchEvent(new Event('input', { bubbles: true }));
              const mid = inp.value;
              inp.value = 'blue sky';
              inp.dispatchEvent(new Event('input', { bubbles: true }));
              if (mid !== 'blue ' || inp.value !== 'blue sky') {
                issues.push('Listening bị nuốt dấu cách khi gõ 2 từ: mid="' + mid + '", final="' + inp.value + '"');
              }
            }
            return { issues, testedInput: !!inp };
          `);
        },
        validateCustom(res, pageName) {
          if (res.issues.length) res.issues.forEach(i => addFinding('FAIL', pageName, i));
          else addPass(pageName, res.testedInput ? 'Listening gõ 2 từ có dấu cách mượt, không bị dính chữ' : 'Listening tải sạch');
        }
      },
      {
        name: 'Full Mock Test (diagnostic/runner-fulltest.html)',
        path: '/diagnostic/runner-fulltest.html',
        waitMs: 2000
      },
      {
        name: 'Writing Task 1 (writing-task-1/index-t1.html)',
        path: '/writing-task-1/index-t1.html',
        waitMs: 1800
      },
      {
        name: 'Writing Task 2 (writing-task-2/index-t2.html)',
        path: '/writing-task-2/index-t2.html',
        waitMs: 1800
      },
      {
        name: 'Speaking Studio (speaking/index-s.html)',
        path: '/speaking/index-s.html',
        waitMs: 1800
      },
      {
        name: 'Thư viện tài liệu (docs-library.html)',
        path: '/docs-library.html',
        waitMs: 1800
      },
      {
        name: 'Báo cáo phụ huynh (parent-report.html)',
        path: '/parent-report.html?student=tramielts9@gmail.com&mode=parent',
        waitMs: 2000
      },
      {
        name: 'Trang quản trị Admin (admin.html)',
        path: '/admin.html',
        waitMs: 2000,
        checkDarkContrast: true
      }
    ];

    for (const p of pagesToAudit) {
      const targetUrl = `${baseUrl}${p.path}`;
      const consoleErrors = [];
      const local404s = [];

      const onException = (ev) => {
        const desc = ev.exceptionDetails?.exception?.description || ev.exceptionDetails?.text || 'Uncaught exception';
        // Bỏ qua lỗi mạng Firebase/Google nếu chạy offline hoặc chưa có token
        if (/firestore|googleapis|firebase|Failed to fetch/i.test(desc)) return;
        consoleErrors.push(desc.split('\n')[0]);
      };
      const onConsole = (ev) => {
        if (ev.type === 'error') {
          const msg = (ev.args || []).map(a => a.value ?? a.description ?? '').join(' ');
          if (/firestore|googleapis|firebase|ERR_NAME_NOT_RESOLVED|favicon\.ico/i.test(msg)) return;
          consoleErrors.push(msg.slice(0, 220));
        }
      };
      const onResponse = (ev) => {
        const status = ev.response?.status || 0;
        const rUrl = ev.response?.url || '';
        if (status >= 400 && rUrl.startsWith(baseUrl) && !rUrl.endsWith('/favicon.ico')) {
          local404s.push(`${status} ${rUrl.replace(baseUrl, '')}`);
        }
      };

      cdp.on('Runtime.exceptionThrown', onException);
      cdp.on('Runtime.consoleAPICalled', onConsole);
      cdp.on('Network.responseReceived', onResponse);

      try {
        process.stdout.write(`  -> Dang quet: ${p.name}... `);
        await cdp.send('Page.navigate', { url: targetUrl });
        await sleep(p.waitMs || 1800);

        // Chạy kiểm tra chung trên mọi trang
        const common = await evalJS(cdp, `
          const issues = [];
          const warns = [];

          // 1. Không còn nút Chế độ tối rời góc dưới-trái
          if (document.getElementById('ieltsGlobalThemeToggleBtn')) {
            issues.push('Vẫn còn nút #ieltsGlobalThemeToggleBtn rời ở góc dưới-trái (chưa gộp sạch)');
          }

          // 2. Không bị tràn ngang gây thanh cuộn ngang khó chịu
          const overflowX = document.documentElement.scrollWidth - window.innerWidth;
          if (overflowX > 12) {
            warns.push('Trang bị tràn chiều ngang +' + overflowX + 'px ở màn hình 1366px');
          }

          // 3. Ảnh đang hiển thị không được vỡ
          const brokenImgs = Array.from(document.querySelectorAll('img')).filter(im => {
            const st = getComputedStyle(im);
            if (st.display === 'none' || st.visibility === 'hidden' || im.offsetWidth === 0) return false;
            return !im.complete || im.naturalWidth === 0;
          }).map(im => im.getAttribute('src') || im.src);
          if (brokenImgs.length > 0) {
            issues.push('Có ' + brokenImgs.length + ' ảnh bị vỡ: ' + brokenImgs.slice(0, 3).join(', '));
          }

          // 4. Kiểm tra các nút quan trọng có bị phần tử khác che mất không (elementFromPoint)
          const btnKeywords = ${JSON.stringify(p.checkButtons || [])};
          const allBtns = Array.from(document.querySelectorAll('button, a.btn, .duo-btn'));
          for (const kw of btnKeywords) {
            const btn = allBtns.find(b => (b.innerText || '').trim().toLowerCase().includes(kw.toLowerCase()) && b.offsetParent !== null);
            if (!btn) continue;
            const rect = btn.getBoundingClientRect();
            if (rect.width < 4 || rect.height < 4) continue;
            if (rect.bottom < 0 || rect.top > window.innerHeight) continue;
            const cx = rect.left + rect.width / 2;
            const cy = rect.top + rect.height / 2;
            const topEl = document.elementFromPoint(cx, cy);
            if (topEl && !btn.contains(topEl) && !topEl.contains(btn)) {
              issues.push('Nút "' + kw + '" bị che khuất bởi <' + topEl.tagName.toLowerCase() + (topEl.id ? '#' + topEl.id : '') + (topEl.className ? '.' + String(topEl.className).trim().split(/\\s+/)[0] : '') + '>');
            }
          }

          // 5. Kiểm tra cụm tiện ích nổi hợp nhất (mặc định thu gọn thành 'Tiện ích' để không che nút làm bài)
          const wrap = document.getElementById('bugReporterWidgetWrap');
          const hasUnifiedWidget = !!wrap;
          if (wrap) {
            const wText = wrap.innerText || '';
            if (!wrap.classList.contains('is-collapsed') && (!wText.includes('Báo lỗi') || !wText.includes('Thu gọn'))) {
              issues.push('Cụm tiện ích nổi khi mở thiếu nút Báo lỗi / Thu gọn');
            }
            if (wrap.classList.contains('is-collapsed') && !wText.includes('Tiện ích')) {
              issues.push('Cụm tiện ích nổi khi thu gọn thiếu nhãn Tiện ích');
            }
          }

          return { issues, warns, hasUnifiedWidget };
        `);

        for (const err of consoleErrors) addFinding('FAIL', p.name, 'Lỗi JS Console', err);
        for (const nf of local404s) addFinding('FAIL', p.name, 'Thiếu file nội bộ (404/500)', nf);
        for (const iss of common.issues) addFinding('FAIL', p.name, iss);
        for (const w of common.warns) addFinding('WARN', p.name, w);

        // Chạy kiểm tra riêng của trang (nếu có)
        if (p.customCheck) {
          const customRes = await p.customCheck();
          p.validateCustom(customRes, p.name);
        }

        // Kiểm tra tương phản màu Chế độ tối trên các trang trọng điểm
        if (p.checkDarkContrast) {
          const darkRes = await evalJS(cdp, `
            const sleep = ms => new Promise(r => setTimeout(r, ms));
            const themeBtn = document.getElementById('bugThemeToggleBtn');
            if (themeBtn) themeBtn.click();
            else document.body.classList.add('dark-theme');
            await sleep(500);

            function parseRgb(str) {
              const m = String(str || '').match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([0-9.]+))?\\)/i);
              if (!m) return null;
              return { r: +m[1], g: +m[2], b: +m[3], a: m[4] !== undefined ? +m[4] : 1 };
            }
            function relLum({ r, g, b }) {
              const f = c => {
                c /= 255;
                return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
              };
              return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
            }
            function contrast(c1, c2) {
              const l1 = relLum(c1), l2 = relLum(c2);
              return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
            }
            function effectiveBg(el) {
              let cur = el;
              while (cur && cur.nodeType === 1) {
                const bg = parseRgb(getComputedStyle(cur).backgroundColor);
                if (bg && bg.a >= 0.85) return bg;
                cur = cur.parentElement;
              }
              return { r: 19, g: 31, b: 36, a: 1 };
            }

            const lowContrast = [];
            const candidates = document.querySelectorAll('a, button, h1, h2, h3, .duo-nav-item');
            for (const el of candidates) {
              if (el.offsetParent === null) continue;
              // Bỏ qua các nút nhấn màu Duolingo sáng đặc trưng (xanh lá/xanh dương/cam) vốn giống nhau ở cả Sáng & Tối
              if (
                el.classList.contains('duo-btn-green') ||
                el.classList.contains('duo-btn-blue') ||
                el.classList.contains('duo-btn-red') ||
                el.classList.contains('btn-start') ||
                el.classList.contains('btn-pause') ||
                el.classList.contains('btn-3d-red') ||
                el.classList.contains('btn-3d-blue') ||
                el.classList.contains('btn-submit-bar') ||
                el.classList.contains('btn-full-submit-bar') ||
                el.closest('#bugReporterWidgetWrap')
              ) continue;
              const txt = (el.innerText || '').trim();
              if (!txt || txt.length > 80) continue;
              const cs = getComputedStyle(el);
              if (parseFloat(cs.opacity) < 0.5 || el.disabled) continue;
              const fg = parseRgb(cs.color);
              const bg = effectiveBg(el);
              if (!fg || !bg) continue;
              // Chỉ bắt lỗi chữ tối chìm vào nền tối hoặc nút có nền sáng/xám sai màu (bỏ qua nút xanh lá/xanh dương nổi inline)
              const isVividAccentBg = (bg.g > 150 && bg.r < 120) || (bg.b > 200 && bg.r < 80) || (bg.r > 200 && bg.g > 140 && bg.b < 60);
              if (isVividAccentBg) continue;
              const cr = contrast(fg, bg);
              if (cr < 3.0) {
                lowContrast.push({ text: txt.slice(0, 35), ratio: Number(cr.toFixed(2)) });
              }
            }

            // Bật lại Light mode cho trang kế tiếp
            if (themeBtn) themeBtn.click();
            else document.body.classList.remove('dark-theme');
            localStorage.setItem('ielts_theme_mode', 'light');

            return { lowContrast: lowContrast.slice(0, 5), totalBad: lowContrast.length };
          `);

          if (darkRes.totalBad > 0) {
            const sample = darkRes.lowContrast.map(x => `"${x.text}" (${x.ratio}:1)`).join(', ');
            addFinding('WARN', `${p.name} [Dark Mode]`, `Có ${darkRes.totalBad} chữ/nút bị độ tương phản thấp ở Chế độ tối`, sample);
          } else {
            addPass(`${p.name} [Dark Mode]`, 'Độ tương phản chữ & nút ở Chế độ tối đạt chuẩn dễ đọc');
          }
        }

        const pageFailCount = findings.filter(f => f.scope === p.name && f.severity === 'FAIL').length;
        console.log(pageFailCount === 0 ? 'OK' : `CO ${pageFailCount} LOI!`);
      } catch (e) {
        console.log('LOI TRINH DUYET');
        addFinding('FAIL', p.name, 'Lỗi khi mở/kiểm tra trang trên Chrome ngầm', e.message);
      } finally {
        cdp.off('Runtime.exceptionThrown', onException);
        cdp.off('Runtime.consoleAPICalled', onConsole);
        cdp.off('Network.responseReceived', onResponse);
      }
    }
  } finally {
    await browser.close();
  }
}

// ============================================================================
// CHẠY TỔNG HỢP & XUẤT BÁO CÁO GỌN (TIẾT KIỆM TOKEN)
// ============================================================================

async function main() {
  console.log('==============================================================');
  console.log('   TRAM IELTS — BO QUET TU DONG TANG 1 (0 TOKEN AI)');
  console.log('==============================================================');

  runStaticAudits();

  let localSrv = null;
  if (!STATIC_ONLY) {
    try {
      let targetBase = REMOTE_URL;
      if (!targetBase) {
        localSrv = await startLocalServer(REPO_ROOT);
        targetBase = localSrv.baseUrl;
      }
      await runBrowserAudits(targetBase);
    } catch (e) {
      addFinding('FAIL', 'BROWSER-RUNNER', 'Không khởi chạy được bộ quét Chrome ngầm', e.message);
    } finally {
      if (localSrv?.server) localSrv.server.close();
    }
  }

  const elapsedSec = ((Date.now() - startTime) / 1000).toFixed(1);
  const fails = findings.filter(f => f.severity === 'FAIL');
  const warns = findings.filter(f => f.severity === 'WARN');

  const lines = [];
  lines.push('==============================================================');
  lines.push(`BAO CAO QUET TU DONG TANG 1 — ${new Date().toLocaleString('vi-VN')}`);
  lines.push(`Nguon quet: ${REMOTE_URL || 'Code cuc bo ban (5)'} | Thoi gian: ${elapsedSec}s`);
  lines.push(`Ket qua: ${fails.length} LOI NGHIEM TRONG (FAIL) | ${warns.length} CANH BAO (WARN) | ${passedChecks.length} HANG MUC DAT (PASS)`);
  lines.push('==============================================================');

  if (fails.length > 0) {
    lines.push('\n[DANH SACH LOI CAN SUA NGAY — COPY GUI AI]');
    fails.forEach((f, idx) => {
      lines.push(`${idx + 1}. [FAIL] [${f.scope}] ${f.title}${f.detail ? '\n   -> ' + f.detail : ''}`);
    });
  } else {
    lines.push('\n[TUYET VOI] 0 LOI NGHIEM TRONG! Web san sang deploy hoac chuyen sang quet Tang 2.');
  }

  if (warns.length > 0) {
    lines.push('\n[CANH BAO NHE (NEN XEM QUA)]');
    warns.forEach((w, idx) => {
      lines.push(`${idx + 1}. [WARN] [${w.scope}] ${w.title}${w.detail ? '\n   -> ' + w.detail : ''}`);
    });
  }

  if (VERBOSE || fails.length === 0) {
    lines.push('\n[CAC HANG MUC DA DAT]');
    passedChecks.forEach(p => lines.push(`- [PASS] [${p.scope}] ${p.title}`));
  }

  const reportText = lines.join('\n') + '\n';
  fs.writeFileSync(REPORT_PATH, reportText, 'utf8');

  console.log('\n' + reportText);
  console.log(`Da luu bao cao tai: ${REPORT_PATH}`);
  process.exit(fails.length > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error('Loi he thong bo quet:', err);
  process.exit(1);
});
