(() => {
  if (window.__resumeLeafInjected) return;
  window.__resumeLeafInjected = true;

  const root = document.createElement('div');
  root.id = 'resumeleaf-root';
  document.documentElement.appendChild(root);

  const fab = document.createElement('button');
  fab.id = 'resumeleaf-fab';
  fab.textContent = 'AI';
  fab.title = 'Open ResumeLeaf AI';

  const panel = document.createElement('div');
  panel.id = 'resumeleaf-panel';
  panel.innerHTML = `
    <div class="resumeleaf-header">
      <div>
        <div class="resumeleaf-title">ResumeLeaf AI</div>
      </div>
      <button class="resumeleaf-close" aria-label="Close">×</button>
    </div>

    <div class="resumeleaf-section">
      <label class="resumeleaf-label">Selected text or bullet</label>
      <textarea id="resumeleaf-source" class="resumeleaf-textarea" placeholder="Highlight a bullet in Overleaf, then click Capture Selection."></textarea>
      <div class="resumeleaf-actions">
        <button id="resumeleaf-capture" class="resumeleaf-btn secondary">Capture Selection</button>
        <button id="resumeleaf-grab-line" class="resumeleaf-btn ghost">Grab Current Line</button>
      </div>
      <div class="resumeleaf-tip">Works best when you first highlight text in the editor.</div>
    </div>

    <div class="resumeleaf-section">
      <div class="resumeleaf-row">
        <div>
          <label class="resumeleaf-label">Mode</label>
          <select id="resumeleaf-mode" class="resumeleaf-select">
            <option value="shorten">Shorten</option>
            <option value="strengthen">Strengthen</option>
            <option value="technical">Technical</option>
            <option value="latex_safe">LaTeX-safe polish</option>
            <option value="tailor">Tailor to job</option>
          </select>
        </div>
        <div>
          <label class="resumeleaf-label">Target role</label>
          <input id="resumeleaf-role" class="resumeleaf-input" placeholder="SWE, hardware, research..." />
        </div>
      </div>
      <div class="resumeleaf-chips">
        <button class="resumeleaf-chip" data-prompt="Make this fit on one line.">One line</button>
        <button class="resumeleaf-chip" data-prompt="Make this stronger without exaggerating.">Stronger</button>
        <button class="resumeleaf-chip" data-prompt="Make this more technical and specific.">More technical</button>
        <button class="resumeleaf-chip" data-prompt="Keep LaTeX intact and tighten wording.">LaTeX-safe</button>
      </div>
    </div>

    <div class="resumeleaf-section">
      <label class="resumeleaf-label">Optional job description or extra instruction</label>
      <textarea id="resumeleaf-job" class="resumeleaf-textarea" placeholder="Paste a job description or ask for a specific change."></textarea>
      <div class="resumeleaf-actions">
        <button id="resumeleaf-generate" class="resumeleaf-btn primary">Generate</button>
        <button id="resumeleaf-variations" class="resumeleaf-btn secondary">Get 3 Variations</button>
      </div>
      <div id="resumeleaf-status" class="resumeleaf-status"></div>
    </div>

    <div class="resumeleaf-section">
      <label class="resumeleaf-label">Result</label>
      <div id="resumeleaf-output" class="resumeleaf-output"></div>
      <div class="resumeleaf-actions">
        <button id="resumeleaf-replace" class="resumeleaf-btn primary">Replace in editor</button>
        <button id="resumeleaf-copy" class="resumeleaf-btn secondary">Copy</button>
        <button id="resumeleaf-use-result" class="resumeleaf-btn ghost">Move result to source</button>
      </div>
      <div class="resumeleaf-tip">If Replace misses, use Copy and paste manually.</div>
    </div>
  `;

  root.appendChild(fab);
  root.appendChild(panel);

  const closeBtn = panel.querySelector('.resumeleaf-close');
  const sourceEl = panel.querySelector('#resumeleaf-source');
  const modeEl = panel.querySelector('#resumeleaf-mode');
  const roleEl = panel.querySelector('#resumeleaf-role');
  const jobEl = panel.querySelector('#resumeleaf-job');
  const outputEl = panel.querySelector('#resumeleaf-output');
  const statusEl = panel.querySelector('#resumeleaf-status');

  let lastCapturedSelection = '';

  chrome.storage.sync.get(['resumeleaf_default_mode'], (data) => {
    if (data.resumeleaf_default_mode) {
      modeEl.value = data.resumeleaf_default_mode;
    }
  });

  fab.addEventListener('click', () => panel.classList.toggle('open'));
  closeBtn.addEventListener('click', () => panel.classList.remove('open'));

  panel.querySelectorAll('.resumeleaf-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      jobEl.value = [jobEl.value.trim(), chip.dataset.prompt].filter(Boolean).join('\n');
    });
  });

  function setStatus(msg) {
    statusEl.textContent = msg;
  }

  function getSelectionTextDeep() {
    const nativeSelection = window.getSelection?.()?.toString().trim();
    if (nativeSelection) return nativeSelection;

    const active = document.activeElement;
    if (active && typeof active.value === 'string') {
      const start = active.selectionStart ?? 0;
      const end = active.selectionEnd ?? 0;
      if (end > start) return active.value.slice(start, end).trim();
    }
    return '';
  }

  function getActiveEditable() {
    const active = document.activeElement;
    if (!active) return null;
    if (active.tagName === 'TEXTAREA' || active.tagName === 'INPUT' || active.isContentEditable) return active;
    return null;
  }

  function getCurrentLineFromInput(el) {
    if (!el || typeof el.value !== 'string') return '';
    const pos = el.selectionStart ?? 0;
    const value = el.value;
    const start = value.lastIndexOf('\n', pos - 1) + 1;
    const nextBreak = value.indexOf('\n', pos);
    const end = nextBreak === -1 ? value.length : nextBreak;
    return value.slice(start, end).trim();
  }

  function captureSelection() {
    const text = getSelectionTextDeep();
    if (text) {
      lastCapturedSelection = text;
      sourceEl.value = text;
      setStatus('Selection captured.');
      return;
    }
    setStatus('No selection found. Highlight a bullet first.');
  }

  function grabCurrentLine() {
    const editable = getActiveEditable();
    const line = getCurrentLineFromInput(editable);
    if (line) {
      lastCapturedSelection = line;
      sourceEl.value = line;
      setStatus('Current line captured.');
      return;
    }
    setStatus('Could not read current line from the active editor.');
  }

  async function getBackendUrl() {
    const data = await chrome.storage.sync.get(['resumeleaf_backend_url']);
    return data.resumeleaf_backend_url || 'http://localhost:8787';
  }

  async function callBackend(variations = false) {
    const source = sourceEl.value.trim();
    if (!source) {
      setStatus('Add or capture some resume text first.');
      return;
    }

    setStatus('Generating...');
    outputEl.textContent = '';

    try {
      const baseUrl = await getBackendUrl();
      const res = await fetch(`${baseUrl}/rewrite`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: source,
          mode: modeEl.value,
          role: roleEl.value.trim(),
          jobDescription: jobEl.value.trim(),
          variations,
          sourceContext: window.location.href.includes('overleaf') ? 'overleaf_latex_resume' : 'generic'
        })
      });

      if (!res.ok) {
        throw new Error(`Backend returned ${res.status}`);
      }

      const data = await res.json();
      if (Array.isArray(data.variations)) {
        outputEl.textContent = data.variations.map((v, i) => `${i + 1}. ${v}`).join('\n\n');
      } else {
        outputEl.textContent = data.result || '';
      }
      setStatus('Done.');
    } catch (err) {
      console.error(err);
      setStatus('Could not reach backend. Check the local server and extension settings.');
    }
  }

  async function copyResult() {
    const text = outputEl.textContent.trim();
    if (!text) {
      setStatus('Nothing to copy yet.');
      return;
    }
    await navigator.clipboard.writeText(text);
    setStatus('Copied to clipboard.');
  }

  function bestSingleResult(output) {
    return output.split(/\n\n+/)[0].replace(/^1\.\s*/, '').trim();
  }

  async function replaceInEditor() {
    const replacement = bestSingleResult(outputEl.textContent.trim());
    if (!replacement) {
      setStatus('Nothing to replace with yet.');
      return;
    }

    const active = getActiveEditable();
    if (!active) {
      await navigator.clipboard.writeText(replacement);
      setStatus('No active editor found. Copied result instead.');
      return;
    }

    try {
      if (typeof active.value === 'string') {
        const start = active.selectionStart ?? 0;
        const end = active.selectionEnd ?? 0;
        const hasSelection = end > start;
        const targetText = hasSelection ? active.value.slice(start, end) : lastCapturedSelection;

        if (hasSelection) {
          active.setRangeText(replacement, start, end, 'end');
        } else if (targetText) {
          const idx = active.value.indexOf(targetText);
          if (idx !== -1) {
            active.setRangeText(replacement, idx, idx + targetText.length, 'end');
          } else {
            active.setRangeText(replacement, start, end, 'end');
          }
        } else {
          active.setRangeText(replacement, start, end, 'end');
        }
        active.dispatchEvent(new Event('input', { bubbles: true }));
        active.dispatchEvent(new Event('change', { bubbles: true }));
        active.focus();
        setStatus('Inserted into editor.');
        return;
      }

      if (active.isContentEditable) {
        active.focus();
        document.execCommand('insertText', false, replacement);
        setStatus('Inserted into editor.');
        return;
      }

      await navigator.clipboard.writeText(replacement);
      setStatus('Fallback: copied to clipboard.');
    } catch (err) {
      console.error(err);
      await navigator.clipboard.writeText(replacement);
      setStatus('Replace failed. Copied to clipboard instead.');
    }
  }

  panel.querySelector('#resumeleaf-capture').addEventListener('click', captureSelection);
  panel.querySelector('#resumeleaf-grab-line').addEventListener('click', grabCurrentLine);
  panel.querySelector('#resumeleaf-generate').addEventListener('click', () => callBackend(false));
  panel.querySelector('#resumeleaf-variations').addEventListener('click', () => callBackend(true));
  panel.querySelector('#resumeleaf-copy').addEventListener('click', copyResult);
  panel.querySelector('#resumeleaf-replace').addEventListener('click', replaceInEditor);
  panel.querySelector('#resumeleaf-use-result').addEventListener('click', () => {
    sourceEl.value = bestSingleResult(outputEl.textContent.trim());
    setStatus('Moved result into source box.');
  });

  document.addEventListener('keydown', (event) => {
    if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === 'l') {
      panel.classList.toggle('open');
    }
  });
})();
