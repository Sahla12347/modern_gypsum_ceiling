/* utils.js - shared utilities used by both planner and dashboard */

/**
 * UUID generator (not cryptographically secure but fine for identifiers)
 */
function generateUUID() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * downloadImage(rootElement, filename)
 * Uses html2canvas to capture a DOM node and download as PNG.
 */
function downloadImage(rootElement = document.body, filename = 'modern-gypsum.png') {
  if (typeof html2canvas === 'undefined') {
    alert('html2canvas lib not loaded.');
    return;
  }
  return html2canvas(rootElement, { scrollY: -window.scrollY, scale: 1.4 }).then(canvas => {
    canvas.toBlob((blob) => {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
    }, 'image/png');
  }).catch(err => {
    console.error(err);
    alert('Failed to capture. See console.');
  });
}

/**
 * Date helpers
 * - parseDDMMYYYY -> returns Date or null
 * - isoFromDDMMYYYY -> returns yyyy-mm-dd (ISO) or ''
 * - ddmmFromISO -> converts 'yyyy-mm-dd' or Date -> 'dd/mm/yyyy'
 */
function parseDDMMYYYY(s) {
  if (!s) return null;
  const parts = String(s).trim().split('/');
  if (parts.length !== 3) return null;
  const d = parseInt(parts[0],10);
  const m = parseInt(parts[1],10);
  const y = parseInt(parts[2],10);
  if (isNaN(d)||isNaN(m)||isNaN(y)) return null;
  const date = new Date(y, m-1, d);
  if (date.getFullYear() !== y || date.getMonth() !== (m-1) || date.getDate() !== d) return null;
  return date;
}

function isoFromDDMMYYYY(s) {
  const dt = parseDDMMYYYY(s);
  if (!dt) return '';
  const y = dt.getFullYear();
  const mm = String(dt.getMonth()+1).padStart(2,'0');
  const dd = String(dt.getDate()).padStart(2,'0');
  return `${y}-${mm}-${dd}`;
}

function ddmmFromISO(isoOrDate) {
  if (!isoOrDate) return '';
  const dt = (typeof isoOrDate === 'string') ? new Date(isoOrDate) : isoOrDate;
  if (isNaN(dt)) return '';
  const dd = String(dt.getDate()).padStart(2,'0');
  const mm = String(dt.getMonth()+1).padStart(2,'0');
  const yyyy = dt.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

/**
 * deterministicColorFromString: produces a hex color for a string
 */
function deterministicColorFromString(s) {
  if (!s) return '#999999';
  let hash = 0;
  for (let i = 0; i < s.length; i++) {
    hash = s.charCodeAt(i) + ((hash << 5) - hash);
    hash = hash & hash;
  }
  let color = '#';
  for (let i = 0; i < 3; i++) {
    const value = (hash >> (i * 8)) & 0xFF;
    color += ('00' + value.toString(16)).slice(-2);
  }
  return color;
}

/* expose utilities */
window.UUID = generateUUID;
window.downloadImage = downloadImage;
window.parseDDMMYYYY = parseDDMMYYYY;
window.isoFromDDMMYYYY = isoFromDDMMYYYY;
window.ddmmFromISO = ddmmFromISO;
window.detColor = deterministicColorFromString;
