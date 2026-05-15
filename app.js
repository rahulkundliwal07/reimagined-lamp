import * as pdfjsLib from 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168/pdf.min.mjs';

pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168/pdf.worker.min.mjs';

const input = document.getElementById('pdfInput');
const flipbook = document.getElementById('flipbook');

let sheets = [];
let currentFlipped = 0;

function resetBook() {
  sheets = [];
  currentFlipped = 0;
  flipbook.innerHTML = '<div class="empty">Choose a PDF to start</div>';
}

async function renderPage(pdf, pageNo) {
  const page = await pdf.getPage(pageNo);
  const viewport = page.getViewport({ scale: 1.6 });
  const canvas = document.createElement('canvas');
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  const ctx = canvas.getContext('2d');
  await page.render({ canvasContext: ctx, viewport }).promise;
  return canvas;
}

function createSheet(frontCanvas, backCanvas, index, total) {
  const sheet = document.createElement('article');
  sheet.className = 'sheet';
  sheet.style.zIndex = String(total - index);

  const front = document.createElement('div');
  front.className = 'face front';
  front.appendChild(frontCanvas);

  const back = document.createElement('div');
  back.className = 'face back';
  back.appendChild(backCanvas);

  sheet.append(front, back);

  let dragStartX = 0;
  let dragProgress = 0;
  let dragging = false;

  const onPointerMove = (event) => {
    if (!dragging) return;
    const rect = flipbook.getBoundingClientRect();
    const raw = (dragStartX - event.clientX) / rect.width;
    dragProgress = Math.min(Math.max(raw, -1), 1);
    const angle = -180 * Math.max(dragProgress, 0);
    sheet.style.transform = `rotateY(${angle}deg)`;
  };

  const onPointerUp = () => {
    if (!dragging) return;
    dragging = false;
    sheet.classList.remove('dragging');
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);

    const shouldFlip = dragProgress > 0.25;
    if (shouldFlip) {
      setFlippedCount(Math.max(currentFlipped, index + 1));
    } else {
      setFlippedCount(Math.min(currentFlipped, index));
    }
  };

  sheet.addEventListener('pointerdown', (event) => {
    if (index > currentFlipped) return; // only top visible sheet can be flipped forward
    dragging = true;
    dragStartX = event.clientX;
    dragProgress = 0;
    sheet.classList.add('dragging');
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  });

  return sheet;
}

function setFlippedCount(count) {
  currentFlipped = Math.max(0, Math.min(count, sheets.length));
  sheets.forEach((sheet, idx) => {
    const flipped = idx < currentFlipped;
    sheet.style.transform = flipped ? 'rotateY(-180deg)' : 'rotateY(0deg)';
    sheet.style.zIndex = flipped ? String(idx + 1) : String(sheets.length - idx + 1);
  });
}

function bindScrollFlipping() {
  window.addEventListener('wheel', (event) => {
    if (!sheets.length) return;
    const rect = flipbook.getBoundingClientRect();
    const inside = rect.top < window.innerHeight && rect.bottom > 0;
    if (!inside) return;
    event.preventDefault();
    if (event.deltaY > 0) setFlippedCount(currentFlipped + 1);
    if (event.deltaY < 0) setFlippedCount(currentFlipped - 1);
  }, { passive: false });
}

async function loadPdf(file) {
  const bytes = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: bytes }).promise;
  const pageCount = pdf.numPages;

  if (pageCount < 2) {
    flipbook.innerHTML = '<div class="empty">Please choose a PDF with at least 2 pages.</div>';
    return;
  }

  flipbook.innerHTML = '';
  sheets = [];

  const pages = [];
  for (let i = 1; i <= pageCount; i += 1) {
    pages.push(await renderPage(pdf, i));
  }

  for (let i = 0; i < pageCount - 1; i += 1) {
    const front = pages[i];
    const back = pages[i + 1];
    const sheet = createSheet(front, back, i, pageCount - 1);
    sheets.push(sheet);
    flipbook.appendChild(sheet);
  }

  setFlippedCount(0);
}

input.addEventListener('change', async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  await loadPdf(file);
});

bindScrollFlipping();
resetBook();
