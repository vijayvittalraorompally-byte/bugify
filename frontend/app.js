// ============ AUTH ============
const TOKEN_KEY = 'access_token';
function getToken() { const t = sessionStorage.getItem(TOKEN_KEY); if (!t) { location.href = '/'; return null; } return t; }
function authH() { return { 'Content-Type': 'application/json', 'Authorization': `Bearer ${getToken()}` }; }

// ============ PANEL SWITCHING ============
const PANEL_TITLES = { 'review-panel': 'Code Review', 'rewrite-panel': 'Rewritten Code', 'generate-panel': 'Code Generator', 'ast-panel': 'AST Analyzer', 'smells-panel': 'Code Smells', 'complexity-panel': 'Complexity Metrics', 'deadcode-panel': 'Dead Code Finder', 'typecov-panel': 'Type Coverage', 'doccov-panel': 'Doc Coverage', 'analytics-panel': 'Analytics', 'history-panel': 'History', 'howto-panel': 'How It Works' };
function switchPanel(btn) {
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
  btn.classList.add('active');
  const pid = btn.dataset.panel;
  document.getElementById(pid).classList.add('active');
  document.getElementById('pageTitle').textContent = PANEL_TITLES[pid] || '';
  if (pid === 'analytics-panel') loadAnalytics();
  if (pid === 'history-panel') loadHistory();
}

// ============ UTILS ============
function getCode() { return document.getElementById('codeInput').value; }
function getLang() { return document.getElementById('language').value; }
function copyEl(id) { navigator.clipboard.writeText(document.getElementById(id).innerText).then(() => { const b = event.target.closest('button'); const o = b.innerHTML; b.innerHTML = '<i class="fas fa-check"></i> Copied!'; setTimeout(() => b.innerHTML = o, 1800); }); }
function spin(id, show) { const el = document.getElementById(id); if (el) el.style.display = show ? 'block' : 'none'; }
function showEl(id, show) { const el = document.getElementById(id); if (el) el.style.display = show ? 'block' : 'none'; }
function sevBadge(s) { const m = { 'critical': 'sev-critical', 'high': 'sev-high', 'medium': 'sev-medium', 'low': 'sev-low' }; return `<span class="badge ${m[s] || 'badge'}">${s}</span>`; }
function gradeColor(g) { return { A: '#4ADE80', B: '#A3E635', C: '#FBBF24', D: '#F97316', F: '#F87171' }[g] || '#94A3B8'; }

// ============ LOGOUT ============
async function handleLogout() {
  try { await fetch('/api/logout', { method: 'POST', headers: authH() }); } catch (e) { }
  sessionStorage.removeItem(TOKEN_KEY);
  location.href = '/';
}

// ============ AUTO DETECT ============
async function autoDetect() {
  const code = getCode(); if (!code.trim()) return;
  try {
    const r = await fetch('/api/detect-language', { method: 'POST', headers: authH(), body: JSON.stringify({ code }) });
    const d = await r.json();
    const sel = document.getElementById('language'); sel.value = d.language;
    sel.style.borderColor = '#7C3AED'; setTimeout(() => sel.style.borderColor = '', 1500);
  } catch (e) { console.error(e); }
}

// ============ FILE UPLOAD ============
function triggerUpload() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.py,.js,.ts,.java,.cpp,.cc,.go,.rs,.php,.rb';
  inp.onchange = e => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = ev => { document.getElementById('codeInput').value = ev.target.result; const ext = f.name.split('.').pop().toLowerCase(); const m = { py: 'Python', js: 'JavaScript', ts: 'TypeScript', java: 'Java', cpp: 'C++', go: 'Go', rs: 'Rust', php: 'PHP', rb: 'Ruby' }; if (m[ext]) document.getElementById('language').value = m[ext]; }; r.readAsText(f); };
  inp.click();
}

// ============ REVIEW ============
async function reviewCode() {
  const code = getCode(); if (!code.trim()) { alert('Paste some code first'); return; }
  const lang = getLang();
  const focus = Array.from(document.querySelectorAll('#focusAreasContainer input:checked')).map(el => el.value);
  const streaming = document.getElementById('streaming').checked;
  document.getElementById('reviewContent').innerHTML = '';
  document.getElementById('reviewSpinner').style.display = 'block';
  ['cnt-critical', 'cnt-high', 'cnt-medium', 'cnt-low'].forEach(id => document.getElementById(id).textContent = '0');
  try {
    if (streaming) {
      let full = '';
      const res = await fetch('/api/review/stream', { method: 'POST', headers: authH(), body: JSON.stringify({ code, language: lang, focus_areas: focus }) });
      const reader = res.body.getReader(); const dec = new TextDecoder();
      document.getElementById('reviewSpinner').style.display = 'none';
      while (true) {
        const { done, value } = await reader.read(); if (done) break;
        for (const line of dec.decode(value).split('\n')) {
          if (!line.startsWith('data: ')) continue; const d = line.slice(6); if (d === '[DONE]') break;
          try { const obj = JSON.parse(d); if (obj.text) { full += obj.text; document.getElementById('reviewContent').innerHTML = marked.parse(full.replace(/^CLEAN_CODE/, '')); } } catch (e) { }
        }
      }
      const isClean = full.trim().startsWith('CLEAN_CODE');
      if (isClean) { showCleanCodeUI(); } else { updateCounters(full); }
    } else {
      const res = await fetch('/api/review', { method: 'POST', headers: authH(), body: JSON.stringify({ code, language: lang, focus_areas: focus }) });
      const d = await res.json();
      document.getElementById('reviewSpinner').style.display = 'none';
      if (d.clean) {
        document.getElementById('reviewContent').innerHTML = marked.parse(d.review || 'Code looks great!');
        showCleanCodeUI();
      } else {
        document.getElementById('reviewContent').innerHTML = marked.parse(d.review);
        document.getElementById('cnt-critical').textContent = d.severity_counts.critical;
        document.getElementById('cnt-high').textContent = d.severity_counts.high;
        document.getElementById('cnt-medium').textContent = d.severity_counts.medium;
        document.getElementById('cnt-low').textContent = d.severity_counts.low;
        // Show Fix & Rewrite button when there are issues
        const rBtn = document.getElementById('rewriteActionBtn');
        if (rBtn) rBtn.style.display = (d.severity_counts.critical + d.severity_counts.high) > 0 ? 'inline-flex' : 'none';
      }
    }
  } catch (e) { document.getElementById('reviewSpinner').style.display = 'none'; document.getElementById('reviewContent').innerHTML = `<span style="color:#F87171">Error: ${e.message}</span>`; }
}

function showCleanCodeUI() {
  // Reset severity counters to 0
  ['cnt-critical', 'cnt-high', 'cnt-medium', 'cnt-low'].forEach(id => document.getElementById(id).textContent = '0');
  // Hide Fix & Rewrite button since code is fine
  const rBtn = document.getElementById('rewriteActionBtn');
  if (rBtn) rBtn.style.display = 'none';
  // Prepend clean badge to review content
  const rc = document.getElementById('reviewContent');
  rc.innerHTML = `
    <div style="text-align:center;padding:24px;background:rgba(74,222,128,0.06);border:1px solid rgba(74,222,128,0.25);border-radius:12px;margin-bottom:16px">
      <div style="font-size:2.5rem;margin-bottom:8px">✅</div>
      <div style="font-size:1.1rem;font-weight:700;color:#4ADE80;margin-bottom:4px">Code Looks Clean!</div>
      <div style="color:#94A3B8;font-size:.85rem">No critical bugs or security issues found. Use the metrics tools below for deeper insights.</div>
    </div>
    <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center">
      <button onclick="document.querySelector('[data-panel=ast-panel]').click()" style="background:rgba(167,139,250,0.15);border:1px solid rgba(167,139,250,0.3);color:#A78BFA;padding:8px 16px;border-radius:8px;cursor:pointer;font-size:.82rem;font-weight:600"><i class="fas fa-sitemap"></i> AST Analyzer</button>
      <button onclick="document.querySelector('[data-panel=smells-panel]').click()" style="background:rgba(251,191,36,0.1);border:1px solid rgba(251,191,36,0.2);color:#FBBF24;padding:8px 16px;border-radius:8px;cursor:pointer;font-size:.82rem;font-weight:600"><i class="fas fa-bug"></i> Code Smells</button>
      <button onclick="document.querySelector('[data-panel=complexity-panel]').click()" style="background:rgba(96,165,250,0.1);border:1px solid rgba(96,165,250,0.2);color:#60A5FA;padding:8px 16px;border-radius:8px;cursor:pointer;font-size:.82rem;font-weight:600"><i class="fas fa-chart-line"></i> Complexity</button>
      <button onclick="document.querySelector('[data-panel=typecov-panel]').click()" style="background:rgba(52,211,153,0.1);border:1px solid rgba(52,211,153,0.2);color:#34D399;padding:8px 16px;border-radius:8px;cursor:pointer;font-size:.82rem;font-weight:600"><i class="fas fa-tag"></i> Type Coverage</button>
      <button onclick="document.querySelector('[data-panel=doccov-panel]').click()" style="background:rgba(96,165,250,0.1);border:1px solid rgba(96,165,250,0.2);color:#60A5FA;padding:8px 16px;border-radius:8px;cursor:pointer;font-size:.82rem;font-weight:600"><i class="fas fa-file-alt"></i> Doc Coverage</button>
    </div>
  ` + rc.innerHTML;
}

function updateCounters(txt) {
  const cnt = (pat) => { const m = txt.match(pat); return m ? m[1].split('\n').filter(l => /^[*\-•\d]\s?/.test(l.trim())).length : 0; };
  document.getElementById('cnt-critical').textContent = cnt(/### 🔴(?:.*?)Critical Issues([\s\S]*?)(?=###|$)/i);
  document.getElementById('cnt-high').textContent = cnt(/### 🟠(?:.*?)High Priority([\s\S]*?)(?=###|$)/i);
  document.getElementById('cnt-medium').textContent = cnt(/### 🟡(?:.*?)Medium Priority([\s\S]*?)(?=###|$)/i);
  document.getElementById('cnt-low').textContent = cnt(/### 🟢(?:.*?)Low Priority([\s\S]*?)(?=###|$)/i);
}

// ============ REWRITE ============
async function rewriteCode() {
  const code = getCode(); if (!code.trim()) { alert('Paste some code first'); return; }
  const lang = getLang();
  document.getElementById('reviewSpinner').style.display = 'block';
  try {
    const res = await fetch('/api/rewrite', { method: 'POST', headers: authH(), body: JSON.stringify({ code, language: lang }) });
    const d = await res.json();
    document.getElementById('reviewSpinner').style.display = 'none';
    const oc = document.getElementById('originalCode'); oc.textContent = code; oc.className = `language-${lang.toLowerCase()}`; hljs.highlightElement(oc);
    const rc = document.getElementById('rewrittenCode'); rc.textContent = d.rewritten_code; rc.className = `language-${lang.toLowerCase()}`; hljs.highlightElement(rc);
    document.getElementById('diffViewer').innerHTML = d.diff_lines.map(l => {
      const c = l.type === 'add' ? 'diff-add' : l.type === 'remove' ? 'diff-remove' : 'diff-same';
      const p = l.type === 'add' ? '+' : l.type === 'remove' ? '-' : ' ';
      let html = `<div class="${c}" style="padding:1px 8px">${p} ${l.content.replace(/</g, '&lt;')}</div>`;
      if (l.explanation) {
        html += `<div style="background:rgba(167, 139, 250, 0.1); border-left: 2px solid #A78BFA; color:#A78BFA; font-size:.72rem; padding:4px 8px 4px 16px; font-style:italic; margin-bottom: 2px;"><i class="fas fa-info-circle"></i> ${l.explanation.replace(/</g, '&lt;')}</div>`;
      }
      return html;
    }).join('');
    document.getElementById('explanationText').textContent = d.explanation;
    // switch to rewrite panel
    const rewriteBtn = document.querySelector('[data-panel="rewrite-panel"]'); if (rewriteBtn) switchPanel(rewriteBtn);
  } catch (e) { document.getElementById('reviewSpinner').style.display = 'none'; alert('Rewrite failed: ' + e.message); }
}

// ============ GENERATE (CHAT TO CODE) ============
async function generateCode() {
  const inputEl = document.getElementById('genInput');
  const text = inputEl.value;
  if (!text.trim()) return;

  const lang = document.getElementById('genLanguage').value;
  const historyEl = document.getElementById('chatHistory');
  const btnIcon = document.getElementById('genBtnIcon');

  // Append user bubble
  historyEl.innerHTML += `<div class="chat-bubble user-bubble">${text.replace(/</g, '&lt;')}</div>`;
  inputEl.value = '';

  // Try sending to backend
  btnIcon.className = 'fas fa-spinner fa-spin';

  try {
    const res = await fetch('/api/generate', {
      method: 'POST',
      headers: authH(),
      body: JSON.stringify({ prompt: text, language: lang })
    });

    if (!res.ok) throw new Error(await res.text() || res.statusText);

    // Check if streaming
    if (res.headers.get('content-type')?.includes('text/event-stream')) {
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let full = '';

      const aiBubbleId = 'ai-bubble-' + Date.now();
      historyEl.innerHTML += `<div class="chat-bubble ai-bubble" id="${aiBubbleId}"><span style="display:flex; align-items:center; gap:8px; margin-bottom:4px; font-weight:600; color:#A78BFA"><i class="fas fa-robot"></i> Bugify AI</span><div class="msg-content">...</div></div>`;
      historyEl.scrollTop = historyEl.scrollHeight;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        for (const line of dec.decode(value).split('\n')) {
          if (!line.startsWith('data: ')) continue;
          const d = line.slice(6);
          if (d === '[DONE]') break;
          try {
            const obj = JSON.parse(d);
            if (obj.text) {
              full += obj.text;
              document.querySelector('#' + aiBubbleId + ' .msg-content').innerHTML = marked.parse(full);
              // highlight blocks
              document.querySelectorAll('#' + aiBubbleId + ' pre code').forEach(el => hljs.highlightElement(el));
              historyEl.scrollTop = historyEl.scrollHeight;
            }
          } catch (e) { }
        }
      }
      // Show copy button after streaming done
      const copyRow = document.getElementById('copyBtnRow');
      if (copyRow) copyRow.style.display = 'flex';
      historyEl.scrollTop = historyEl.scrollHeight;
    } else {
      const d = await res.json();
      historyEl.innerHTML += `<div class="chat-bubble ai-bubble"><span style="display:flex; align-items:center; gap:8px; margin-bottom:4px; font-weight:600; color:var(--accent)"><i class="fas fa-robot"></i> Bugify AI</span><div class="msg-content">${marked.parse(d.generated_code || d.text || 'Done.')}</div></div>`;
      document.querySelectorAll('.ai-bubble pre code').forEach(el => {
        if (!el.dataset.highlighted) hljs.highlightElement(el);
      });
      historyEl.scrollTop = historyEl.scrollHeight;
      // Show copy button
      const copyRow2 = document.getElementById('copyBtnRow');
      if (copyRow2) copyRow2.style.display = 'flex';
    }
  } catch (e) {
    historyEl.innerHTML += `<div class="chat-bubble ai-bubble" style="color:#F87171">Error: ${e.message}</div>`;
  } finally {
    btnIcon.className = 'fas fa-paper-plane';
    historyEl.scrollTop = historyEl.scrollHeight;
  }
}

// ============ COPY LATEST CODE ============
function copyLatestCode() {
  // Get all code blocks from AI bubbles, take the last one
  const codeBlocks = document.querySelectorAll('#chatHistory .ai-bubble pre code');
  let text = '';
  if (codeBlocks.length > 0) {
    text = codeBlocks[codeBlocks.length - 1].innerText;
  } else {
    // Fallback: copy all AI bubble text
    const bubbles = document.querySelectorAll('#chatHistory .ai-bubble .msg-content');
    if (bubbles.length > 0) text = bubbles[bubbles.length - 1].innerText;
  }
  if (!text) { alert('No code to copy yet!'); return; }
  navigator.clipboard.writeText(text).then(() => {
    const btn = document.querySelector('.copy-code-btn');
    const orig = btn.innerHTML;
    btn.innerHTML = '<i class="fas fa-check"></i> Copied!';
    btn.style.background = 'var(--green)';
    btn.style.color = '#fff';
    setTimeout(() => { btn.innerHTML = orig; btn.style.background = ''; btn.style.color = ''; }, 1800);
  });
}

// ============ AST ============
async function runAST() {
  const code = getCode(); if (!code.trim()) { alert('Paste code in the Review tab first'); return; }
  spin('astSpinner', true); showEl('astResults', false);
  try {
    const res = await fetch('/api/ast-analyze', { method: 'POST', headers: authH(), body: JSON.stringify({ code, language: getLang() }) });
    const d = await res.json(); spin('astSpinner', false);
    if (d.error) {
      alert('AST Analysis Error: ' + d.error);
      return;
    }
    showEl('astResults', true);
    const m = d.metrics;
    document.getElementById('ast-loc').textContent = m.loc;
    document.getElementById('ast-fns').textContent = m.function_count;
    document.getElementById('ast-cls').textContent = m.class_count;
    document.getElementById('ast-imp').textContent = m.import_count;
    document.getElementById('ast-complexity').textContent = m.complexity_score;
    document.getElementById('fn-count-badge').textContent = m.function_count;
    document.getElementById('cls-count-badge').textContent = m.class_count;
    document.getElementById('imp-count-badge').textContent = m.import_count;
    const maxC = 50; const pct = Math.min((m.complexity_score / maxC) * 100, 100);
    document.getElementById('ast-complexity-bar').style.width = pct + '%';
    const lbl = m.complexity_label;
    const lcls = { 'Low': 'sev-low', 'Medium': 'sev-medium', 'High': 'sev-high' }[lbl] || 'sev-critical';
    document.getElementById('ast-complexity-label').className = `badge ${lcls}`;
    document.getElementById('ast-complexity-label').textContent = lbl;
    document.getElementById('fnTree').innerHTML = d.functions.length ? d.functions.map(f => `<div class="tree-node"><span class="node-name">⚙ ${f.name}</span><span class="node-meta">L${f.line} | cc:${f.complexity} | ${f.has_docstring ? '📄' : '❌'}</span><div style="padding-left:12px;font-size:.72rem;color:#475569">(${f.args.join(', ') || 'no args'})</div></div>`).join('') : '<span style="color:#334155;font-size:.8rem">No functions found</span>';
    document.getElementById('clsTree').innerHTML = d.classes.length ? d.classes.map(c => `<div class="tree-node"><span class="node-name">🔷 ${c.name}</span><span class="node-meta">L${c.line} | ${c.methods.length} methods</span><div style="padding-left:12px;font-size:.72rem;color:#475569">${c.methods.slice(0, 5).join(', ')}</div></div>`).join('') : '<span style="color:#334155;font-size:.8rem">No classes found</span>';
    document.getElementById('impTree').innerHTML = d.imports.length ? d.imports.map(i => `<div class="tree-node"><span class="node-name">📦 ${i.module}</span><span class="node-meta">${i.type}</span></div>`).join('') : '<span style="color:#334155;font-size:.8rem">No imports found</span>';
  } catch (e) { spin('astSpinner', false); alert('AST analysis failed: ' + e.message); }
}

// ============ CODE SMELLS ============
async function runSmells() {
  const code = getCode(); if (!code.trim()) { alert('Paste code in the Review tab first'); return; }
  spin('smellsSpinner', true); showEl('smellsResults', false);
  try {
    const res = await fetch('/api/code-smells', { method: 'POST', headers: authH(), body: JSON.stringify({ code, language: getLang() }) });
    const d = await res.json(); spin('smellsSpinner', false); showEl('smellsResults', true);
    document.getElementById('smell-count').textContent = d.smell_count || d.smells?.length || 0;
    document.getElementById('smell-summary').textContent = d.summary || '';
    const pri = d.refactoring_priority || 'medium';
    const pcls = { 'immediate': 'sev-critical', 'high': 'sev-high', 'medium': 'sev-medium', 'low': 'sev-low' }[pri] || 'sev-medium';
    document.getElementById('smell-priority').className = `badge ${pcls}`;
    document.getElementById('smell-priority').textContent = 'Refactoring Priority: ' + pri.toUpperCase();
    document.getElementById('smellCards').innerHTML = (d.smells || []).map(s => `
      <div class="smell-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
          <span class="smell-name">${s.name}</span>
          ${sevBadge(s.severity || 'medium')}
        </div>
        <div style="color:#94A3B8;font-size:.8rem;margin-bottom:6px">${s.description}</div>
        ${s.line_hint ? `<div style="color:#64748B;font-size:.75rem;margin-bottom:6px"><i class="fas fa-map-marker-alt"></i> ${s.line_hint}</div>` : ''}
        <div class="smell-fix"><i class="fas fa-wrench" style="color:#A78BFA;margin-right:6px"></i>${s.fix_suggestion}</div>
      </div>`).join('') || '<span style="color:#334155">No smells detected — great code!</span>';
  } catch (e) { spin('smellsSpinner', false); alert('Code smells failed: ' + e.message); }
}

// ============ COMPLEXITY ============
async function runComplexity() {
  const code = getCode(); if (!code.trim()) { alert('Paste code in the Review tab first'); return; }
  spin('complexSpinner', true); showEl('complexResults', false);
  try {
    const res = await fetch('/api/complexity', { method: 'POST', headers: authH(), body: JSON.stringify({ code, language: getLang() }) });
    const d = await res.json(); spin('complexSpinner', false); showEl('complexResults', true);
    const ov = d.overall;
    document.getElementById('cx-cyclo').textContent = ov.cyclomatic;
    document.getElementById('cx-vol').textContent = Math.round(ov.halstead_volume);
    document.getElementById('cx-bugs').textContent = ov.estimated_bugs;
    document.getElementById('cx-label').textContent = ov.overall_label;
    const riskColors = { 'low': '#4ADE80', 'medium': '#FBBF24', 'high': '#F97316', 'critical': '#F87171' };
    document.getElementById('complexTable').innerHTML = (d.functions || []).map(f => `
      <tr><td>${f.name}</td><td>${f.line}</td><td>${f.loc}</td>
      <td><span class="badge ${{ Low: 'sev-low', Medium: 'sev-medium', High: 'sev-high', 'Very High': 'sev-critical' }[f.cyclomatic_label] || 'sev-low'}">${f.cyclomatic}</span></td>
      <td>${f.max_nesting}</td><td>${f.params}</td>
      <td><span style="color:${riskColors[f.risk] || '#94A3B8'};font-weight:600">${f.risk}</span></td></tr>`).join('') || '<tr><td colspan="7" style="text-align:center;color:#334155">No functions found</td></tr>';
  } catch (e) { spin('complexSpinner', false); alert('Complexity failed: ' + e.message); }
}

// ============ TIME COMPLEXITY (BIG-O) ============
let complexityChartObj = null;

async function runTimeComplexity() {
  const code = getCode(); if (!code.trim()) { alert('Paste code in the Review tab first'); return; }
  spin('timeSpinner', true); showEl('timeResults', false);
  try {
    const res = await fetch('/api/time-complexity', { method: 'POST', headers: authH(), body: JSON.stringify({ code, language: getLang() }) });
    const d = await res.json(); spin('timeSpinner', false);
    if (d.error) {
      alert('Time Complexity Error: ' + d.error);
      return;
    }
    showEl('timeResults', true);

    const timeVal = typeof d.time_complexity === 'string' ? d.time_complexity : (d.time_complexity?.overall || d.time_complexity?.worst || JSON.stringify(d.time_complexity) || 'O(N)');
    const spaceVal = typeof d.space_complexity === 'string' ? d.space_complexity : (d.space_complexity?.overall || JSON.stringify(d.space_complexity) || 'O(1)');
    document.getElementById('time-val').textContent = timeVal;
    document.getElementById('space-val').textContent = spaceVal;
    document.getElementById('time-explanation').textContent = d.explanation || '';

    renderComplexityGraph(timeVal);
  } catch (e) { spin('timeSpinner', false); alert('Time Complexity failed: ' + e.message); }
}

function renderComplexityGraph(matchedTimeStr) {
  const ctx = document.getElementById('complexityChart').getContext('2d');
  if (complexityChartObj) complexityChartObj.destroy();

  Chart.defaults.color = '#94A3B8';
  Chart.defaults.font.family = 'Outfit';

  const nValues = Array.from({ length: 50 }, (_, i) => i + 1);
  const tc = matchedTimeStr.toUpperCase().replace(/\s/g, '');

  // Highlight configuration based on string matching
  const isMatch = (type) => tc.includes(type);
  const getOp = (type, color) => isMatch(type) ? 1.0 : 0.15;
  const getW = (type) => isMatch(type) ? 4 : 2;

  complexityChartObj = new Chart(ctx, {
    type: 'line',
    data: {
      labels: nValues,
      datasets: [
        {
          label: 'O(1) - Constant',
          data: nValues.map(() => 10),
          borderColor: `rgba(74, 222, 128, ${getOp('O(1)', '')})`,
          borderWidth: getW('O(1)'),
          tension: 0.4,
          pointRadius: 0
        },
        {
          label: 'O(log N) - Logarithmic',
          data: nValues.map(n => Math.log2(n) * 10),
          borderColor: `rgba(96, 165, 250, ${getOp('LOGN', '')})`,
          borderWidth: getW('LOGN'),
          tension: 0.4,
          pointRadius: 0
        },
        {
          label: 'O(N) - Linear',
          data: nValues.map(n => n),
          borderColor: `rgba(167, 139, 250, ${(isMatch('O(N)') && !isMatch('LOGN') && !isMatch('^2') && !isMatch('^3')) ? 1.0 : 0.15})`,
          borderWidth: (isMatch('O(N)') && !isMatch('LOGN') && !isMatch('^2') && !isMatch('^3')) ? 4 : 2,
          tension: 0.4,
          pointRadius: 0
        },
        {
          label: 'O(N log N) - Linearithmic',
          data: nValues.map(n => n * Math.log2(n)),
          borderColor: `rgba(251, 146, 60, ${getOp('NLOGN', '')})`,
          borderWidth: getW('NLOGN'),
          tension: 0.4,
          pointRadius: 0
        },
        {
          label: 'O(N²) - Quadratic',
          data: nValues.map(n => Math.pow(n, 2) / 10),
          borderColor: `rgba(248, 113, 113, ${getOp('^2', '')})`,
          borderWidth: getW('^2'),
          tension: 0.4,
          pointRadius: 0
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'right', labels: { usePointStyle: true, boxWidth: 8 } }
      },
      scales: {
        y: { display: false, max: 250 },
        x: {
          title: { display: true, text: 'Elements (N)', color: '#64748B' },
          grid: { color: '#3C4043' },
          ticks: { maxTicksLimit: 10 }
        }
      }
    }
  });
}

// ============ DEAD CODE ============
async function runDeadCode() {
  const code = getCode(); if (!code.trim()) { alert('Paste code in the Review tab first'); return; }
  spin('deadSpinner', true); showEl('deadResults', false);
  try {
    const res = await fetch('/api/dead-code', { method: 'POST', headers: authH(), body: JSON.stringify({ code, language: getLang() }) });
    const d = await res.json(); spin('deadSpinner', false); showEl('deadResults', true);
    document.getElementById('dead-total').textContent = d.issue_count;
    document.getElementById('dead-fns').textContent = (d.by_type?.['Unused Function'] || []).length;
    document.getElementById('dead-vars').textContent = (d.by_type?.['Unused Variable'] || []).length;
    document.getElementById('dead-imp').textContent = (d.by_type?.['Unused Import'] || []).length;
    document.getElementById('deadTable').innerHTML = (d.issues || []).map(i => `
      <tr><td><span class="badge" style="background:#1E293B;color:#94A3B8">${i.type}</span></td>
      <td style="font-family:monospace;color:#A78BFA">${i.name}</td><td>${i.line || '—'}</td>
      <td>${sevBadge(i.severity)}</td><td style="color:#94A3B8;font-size:.78rem">${i.description}</td>
      <td style="color:#64748B;font-size:.75rem">${i.fix}</td></tr>`).join('') || '<tr><td colspan="6" style="text-align:center;color:#4ADE80">🎉 No dead code found!</td></tr>';
  } catch (e) { spin('deadSpinner', false); alert('Dead code failed: ' + e.message); }
}

// ============ TYPE COVERAGE ============
async function runTypeCov() {
  const code = getCode(); if (!code.trim()) { alert('Paste code in the Review tab first'); return; }
  spin('typeSpinner', true); showEl('typeResults', false);
  try {
    const res = await fetch('/api/type-coverage', { method: 'POST', headers: authH(), body: JSON.stringify({ code, language: getLang() }) });
    const d = await res.json(); spin('typeSpinner', false); showEl('typeResults', true);
    const s = d.summary; const gc = gradeColor(s.grade);
    document.getElementById('type-grade').textContent = s.grade;
    document.getElementById('type-grade-circle').style.borderColor = gc;
    document.getElementById('type-grade-circle').style.color = gc;
    document.getElementById('type-pct').textContent = s.coverage_pct + '%';
    document.getElementById('type-prog').style.width = s.coverage_pct + '%';
    document.getElementById('type-annotated').textContent = s.total_annotations;
    document.getElementById('type-missing').textContent = s.total_possible - s.total_annotations;
    document.getElementById('typeTable').innerHTML = (d.functions || []).map(f => `
      <tr><td style="color:#A78BFA;font-family:monospace">${f.name}</td><td>${f.line}</td>
      <td>${f.total_params}</td><td>${f.annotated_params}</td>
      <td>${f.has_return_annotation ? '<span style="color:#4ADE80">✓</span>' : '<span style="color:#F87171">✗</span>'}</td>
      <td style="color:#F87171;font-size:.75rem">${f.missing_param_annotations.join(', ') || '—'}</td></tr>`).join('') || '<tr><td colspan="6" style="text-align:center;color:#334155">No functions found</td></tr>';
  } catch (e) { spin('typeSpinner', false); alert('Type coverage failed: ' + e.message); }
}

// ============ DOC COVERAGE ============
async function runDocCov() {
  const code = getCode(); if (!code.trim()) { alert('Paste code in the Review tab first'); return; }
  spin('docSpinner', true); showEl('docResults', false);
  try {
    const res = await fetch('/api/doc-coverage', { method: 'POST', headers: authH(), body: JSON.stringify({ code, language: getLang() }) });
    const d = await res.json(); spin('docSpinner', false); showEl('docResults', true);
    const s = d.summary; const gc = gradeColor(s.grade);
    document.getElementById('doc-grade').textContent = s.grade;
    document.getElementById('doc-grade-circle').style.borderColor = gc;
    document.getElementById('doc-grade-circle').style.color = gc;
    document.getElementById('doc-pct').textContent = s.coverage_pct + '%';
    document.getElementById('doc-prog').style.width = s.coverage_pct + '%';
    document.getElementById('doc-documented').textContent = s.documented;
    document.getElementById('doc-undocumented').textContent = s.undocumented;
    const qcls = { none: 'sev-critical', minimal: 'sev-medium', basic: 'sev-low', good: 'sev-low' };
    document.getElementById('docTable').innerHTML = (d.items || []).map(i => `
      <tr><td style="color:#A78BFA;font-family:monospace">${i.name}</td>
      <td><span class="badge" style="background:#1E293B;color:#94A3B8">${i.kind}</span></td>
      <td>${i.line}</td>
      <td>${i.has_docstring ? '<span style="color:#4ADE80">✓</span>' : '<span style="color:#F87171">✗</span>'}</td>
      <td>${i.has_docstring ? `<span class="badge ${qcls[i.quality] || ''}">${i.quality}</span>` : '—'}</td>
      <td style="color:#64748B;font-size:.72rem">${i.docstring_preview || '—'}</td></tr>`).join('') || '<tr><td colspan="6" style="text-align:center;color:#334155">No items found</td></tr>';
    if (d.missing?.length) {
      showEl('docMissingCard', true);
      document.getElementById('docMissingList').innerHTML = d.missing.map(m => `
        <div style="display:flex;justify-content:space-between;align-items:flex-start;padding:8px 0;border-bottom:1px solid #1E293B">
          <div><span style="color:#FBBF24;font-weight:600;font-size:.82rem">${m.kind}: </span><span style="color:#A78BFA;font-family:monospace;font-size:.82rem">${m.name}</span><span style="color:#475569;font-size:.75rem"> L${m.line}</span></div>
          <div style="color:#64748B;font-size:.75rem;max-width:60%;text-align:right">${m.suggestion}</div>
        </div>`).join('');
    }
  } catch (e) { spin('docSpinner', false); alert('Doc coverage failed: ' + e.message); }
}

// ============ ANALYTICS ============
async function loadAnalytics() {
  try {
    const res = await fetch('/api/analytics', { headers: authH() }); const d = await res.json();
    document.getElementById('stat-total').textContent = d.total_reviews;
    document.getElementById('stat-critical').textContent = d.total_issues.critical;
    document.getElementById('stat-high').textContent = d.total_issues.high;
    document.getElementById('stat-langs').textContent = d.by_language.length;
    document.getElementById('langTable').innerHTML = d.by_language.length ? d.by_language.map(l => `<tr><td>${l.language}</td><td>${l.reviews}</td><td style="color:#F87171">${l.critical}</td><td style="color:#FDBA74">${l.high}</td></tr>`).join('') : '<tr><td colspan="4" style="text-align:center;color:#334155">No data yet</td></tr>';
    const is = d.total_issues; const max = Math.max(is.critical, is.high, is.medium, is.low);
    document.getElementById('commonIssue').textContent = max === 0 ? '—' : is.critical === max ? 'Critical' : is.high === max ? 'High' : is.medium === max ? 'Medium' : 'Low';
  } catch (e) { console.error(e); }
}

// ============ HISTORY ============
async function loadHistory() {
  try {
    const res = await fetch('/api/history', { headers: authH() }); const data = await res.json();
    const el = document.getElementById('historyList');
    if (!data.length) { el.innerHTML = '<div style="text-align:center;padding:60px;color:#334155"><i class="fas fa-inbox fa-3x" style="display:block;margin-bottom:12px"></i><span>No reviews yet</span></div>'; return; }
    el.innerHTML = data.map(item => `
      <div style="background:#0F172A;border:1px solid #1E293B;border-radius:10px;padding:14px;margin-bottom:10px;display:flex;justify-content:space-between;align-items:flex-start">
        <div style="flex:1;min-width:0">
          <div style="display:flex;gap:8px;align-items:center;margin-bottom:6px">
            <span class="badge" style="background:rgba(124,58,237,.2);color:#A78BFA">${item.language}</span>
            <span style="color:#475569;font-size:.72rem">${new Date(item.created_at).toLocaleString()}</span>
          </div>
          <div style="font-family:monospace;font-size:.75rem;color:#475569;background:#080D1A;border-radius:6px;padding:6px 10px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">${item.code_snippet}</div>
          <div style="display:flex;gap:10px;margin-top:8px">
            <span style="color:#F87171;font-size:.75rem">🔴 ${item.critical}</span>
            <span style="color:#FDBA74;font-size:.75rem">🟠 ${item.high}</span>
            <span style="color:#FDE68A;font-size:.75rem">🟡 ${item.medium}</span>
            <span style="color:#86EFAC;font-size:.75rem">🟢 ${item.low}</span>
          </div>
        </div>
        <button class="btn-outline btn-sm" style="margin-left:12px;flex-shrink:0" onclick="loadHistoryItem(${item.id})">Load</button>
      </div>`).join('');
    window._historyData = data;
  } catch (e) { console.error(e); }
}

function loadHistoryItem(id) {
  const item = (window._historyData || []).find(r => r.id === id);
  if (item) { document.getElementById('codeInput').value = item.code_snippet; const btn = document.querySelector('[data-panel="review-panel"]'); if (btn) switchPanel(btn); }
}

// ============ INIT ============
window.addEventListener('load', async () => {
  if (!sessionStorage.getItem(TOKEN_KEY)) { location.href = '/'; return; }
  // set user info
  const email = sessionStorage.getItem('user_email') || 'demo@bugify.com';
  const name = sessionStorage.getItem('user_name') || '';
  document.getElementById('userEmail').textContent = email;
  document.getElementById('userAvatar').textContent = (name || email).charAt(0).toUpperCase();
  // health check
  try {
    const r = await fetch('/api/health'); const d = await r.json();
    document.getElementById('apiStatus').innerHTML = d.status === 'ok' ? '<i class="fas fa-check-circle" style="color:#4ADE80"></i> <span style="color:#4ADE80">API Connected</span>' : '<i class="fas fa-times-circle" style="color:#F87171"></i> <span style="color:#F87171">API Error</span>';
  } catch { document.getElementById('apiStatus').innerHTML = '<i class="fas fa-times-circle" style="color:#F87171"></i> <span style="color:#F87171">Offline</span>'; }
  // fetch dynamic options
  try {
    const optsRes = await fetch('/api/config/languages', { headers: authH() });
    if (optsRes.ok) {
      const { languages } = await optsRes.json();
      const langHtml = languages.map(l => `<option value="${l.id}">${l.name}</option>`).join('');
      const elLang = document.getElementById('language');
      const elGenLang = document.getElementById('genLanguage');
      if (elLang) elLang.innerHTML = langHtml;
      if (elGenLang) elGenLang.innerHTML = langHtml + '<option value="html">HTML/CSS</option>';
    } else {
      console.warn("Could not load dynamic languages, using defaults.");
      const d = '<option>Python</option><option>JavaScript</option><option>Go</option><option>Rust</option>';
      if (document.getElementById('language')) document.getElementById('language').innerHTML = d;
      if (document.getElementById('genLanguage')) document.getElementById('genLanguage').innerHTML = d;
    }
  } catch (e) {
    console.error("Failed to fetch languages configuration", e);
  }

  // fetch focus areas
  try {
    const focusRes = await fetch('/api/config/focus-areas');
    if (focusRes.ok) {
      const { focus_areas } = await focusRes.json();
      const focusHtml = focus_areas.map(f => `<label style="display:flex;align-items:center;gap:6px;font-size:.8rem;color:#94A3B8;cursor:pointer"><input value="${f.name}" type="checkbox" checked style="accent-color:#7C3AED"> <i class="${f.icon}" style="color:${f.color}"></i> ${f.name}</label>`).join('');
      const elFocus = document.getElementById('focusAreasContainer');
      if (elFocus) elFocus.innerHTML = focusHtml;
    }
  } catch (e) {
    console.error("Failed to fetch focus areas", e);
  }

  // drag & drop
  const dz = document.getElementById('dropzone');
  if (dz) {
    dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('drag-over'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('drag-over'));
    dz.addEventListener('drop', e => { e.preventDefault(); dz.classList.remove('drag-over'); const f = e.dataTransfer.files[0]; if (f) { const r = new FileReader(); r.onload = ev => { const inp = document.getElementById('codeInput'); if (inp) inp.value = ev.target.result; }; r.readAsText(f); } });
  }
});
