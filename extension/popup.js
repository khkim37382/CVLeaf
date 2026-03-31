const backendUrlInput = document.getElementById('backendUrl');
const defaultTone = document.getElementById('defaultTone');
const saveBtn = document.getElementById('saveBtn');
const status = document.getElementById('status');

chrome.storage.sync.get(['resumeleaf_backend_url', 'resumeleaf_default_mode'], (data) => {
  backendUrlInput.value = data.resumeleaf_backend_url || 'http://localhost:8787';
  defaultTone.value = data.resumeleaf_default_mode || 'shorten';
});

saveBtn.addEventListener('click', () => {
  chrome.storage.sync.set(
    {
      resumeleaf_backend_url: backendUrlInput.value.trim() || 'http://localhost:8787',
      resumeleaf_default_mode: defaultTone.value,
    },
    () => {
      status.textContent = 'Saved.';
      setTimeout(() => {
        status.textContent = '';
      }, 1500);
    }
  );
});
