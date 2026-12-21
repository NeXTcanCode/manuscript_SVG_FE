const input = document.querySelector('#fileInput');
const dropzone = document.querySelector('#dropzone');
const stage = document.querySelector('#previewStage');
const fileName = document.querySelector('#fileName');
const processBtn = document.querySelector('#processBtn');

function showPreview(file) {
  if (!file || !file.type.startsWith('image/')) return;
  const url = URL.createObjectURL(file);
  stage.innerHTML = `<img src="${url}" alt="Uploaded manuscript symbol" />`;
  fileName.textContent = file.name.toUpperCase().slice(0, 22);
  processBtn.disabled = false;
}
input.addEventListener('change', e => showPreview(e.target.files[0]));
['dragenter','dragover'].forEach(event => dropzone.addEventListener(event, e => { e.preventDefault(); dropzone.style.borderColor = 'var(--accent)'; }));
['dragleave','drop'].forEach(event => dropzone.addEventListener(event, e => { e.preventDefault(); dropzone.style.borderColor = ''; }));
dropzone.addEventListener('drop', e => showPreview(e.dataTransfer.files[0]));
processBtn.addEventListener('click', () => { processBtn.innerHTML = '<span>Tracing symbol…</span><span>✦</span>'; setTimeout(() => { processBtn.innerHTML = '<span>Trace complete</span><span>✓</span>'; }, 1200); });
document.querySelector('#themeBtn').addEventListener('click', () => document.body.classList.toggle('dark'));
