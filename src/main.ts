import '@fontsource-variable/vazirmatn';
import './styles.css';
import { loadDictionary, setupPwa } from './pwa.ts';
import { type RhymeEngine, type LookupResult, type Pronunciation, type RhymeResult } from './engine/index.ts';
import { setupWordmark } from './wordmark.ts';
import { type MeterFilter } from './engine/meter.ts';
import { VOWELS, LETTERS } from './engine/normalization.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const word = $<HTMLInputElement>('word'), track = $('track'), selector = $('selector');
const status = $('status'), results = $('results'), menu = $('menu'), alternatives = $<HTMLButtonElement>('alternatives');
const length = $<HTMLSelectElement>('length'), meter = $<HTMLSelectElement>('meter'), diacritics = $<HTMLInputElement>('diacritics');
const count = $('count'), grid = $('result-grid'), pageSize = 60;
const fa = (n: number) => n.toLocaleString('fa-IR');
let engine: RhymeEngine | undefined, lookup: LookupResult | undefined, selected: Pronunciation | undefined;
let suffixLength = 0, page = 0, total = 0, composing = false;
let boundary: HTMLElement | undefined, menuAnchor: HTMLElement | undefined;
let toastTimer: ReturnType<typeof setTimeout>;
const shortVowels: Record<string, string> = { a: '◌َ', e: '◌ِ', o: '◌ُ' };
const longVowels: Record<string, string> = { A: 'آ', i: 'ی', u: 'و' };

function theme() {
  const dark = document.documentElement.dataset.theme === 'dark';
  $('theme').textContent = dark ? '☀' : '☾';
  $('theme').setAttribute('aria-label', dark ? 'پوستهٔ روشن' : 'پوستهٔ تیره');
}
let preference: string | null = null;
try { preference = localStorage.getItem('jafang-theme'); } catch { /* optional preference */ }
function setTheme(value: string) { document.documentElement.dataset.theme = value; document.querySelector('meta[name=theme-color]')?.setAttribute('content',value==='dark'?'#101713':'#f5faf6'); theme(); }
setTheme(preference === 'light' ? 'light' : 'dark');
setupWordmark($('wordmark'));
$('theme').addEventListener('click', () => {
  preference = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  setTheme(preference);
  try { localStorage.setItem('jafang-theme', preference); } catch { /* storage unavailable */ }
});

function node(tag: string, text?: string, className?: string): HTMLElement {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}
function notice(text: string) {
  const toast = $('toast'); toast.textContent = text; toast.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { toast.hidden = true; }, 2200);
}
function label(p: Pronunciation, i: number): string {
  const ph = p.phonemes[i]!;
  if (shortVowels[ph]) return shortVowels[ph];
  if (longVowels[ph]) return longVowels[ph];
  if (ph === '?') return 'ء';
  return p.alignment ? [...p.word].filter(c => LETTERS.has(c))[p.alignment[i]!] ?? ph : ph;
}
function closeMenu(restore = false) {
  menu.hidden = true;
  if (menuAnchor) {
    menuAnchor.setAttribute('aria-expanded', 'false');
    if (restore) menuAnchor.focus({preventScroll:true});
  }
  menuAnchor = undefined;
}
function choose(p: Pronunciation) {
  if (!engine) return;
  const display = p.diacritized && engine.lookup(p.diacritized).pronunciations.some(c => c.id === p.id) ? p.diacritized : p.word;
  word.value = display; lookup = engine.lookup(display);
  selected = p; suffixLength = Math.max(1, Math.min(suffixLength || 3, p.phonemes.length));
  closeMenu(); page = 0; render(); word.focus();
}
function openMenu(anchor: HTMLElement, candidates: readonly Pronunciation[]) {
  if (menuAnchor === anchor && !menu.hidden) { closeMenu(true); return; }
  closeMenu(); menuAnchor = anchor; anchor.setAttribute('aria-expanded', 'true');
  menu.replaceChildren();
  for (const p of candidates) {
    const button = node('button', undefined, 'pronunciation-option');
    button.setAttribute('aria-pressed', String(p.id === selected?.id));
    const spelling = node('span', p.diacritized ?? p.word);
    const phonetics = node('bdi', p.phonemes, 'phonetic-code');
    button.append(spelling, phonetics);
    if (!p.alignment) button.append(node('small', 'بدون اعراب مطمئن'));
    activate(button, () => choose(p)); menu.append(button);
  }
  menu.hidden = false;
  positionMenu();
  (menu.querySelector('[aria-pressed="true"]') as HTMLElement | null ?? menu.querySelector('button'))?.focus({preventScroll:true});
}
document.addEventListener('pointerdown', e => {
  if (!menu.hidden && !menu.contains(e.target as Node) && !menuAnchor?.contains(e.target as Node)) closeMenu();
});
document.addEventListener('keydown', e => {
  if (menu.hidden) return;
  if (e.key === 'Escape') { e.preventDefault(); closeMenu(true); }
  if (['ArrowDown','ArrowUp','Home','End'].includes(e.key)) {
    e.preventDefault(); const options = [...menu.querySelectorAll('button')]; const i = options.indexOf(document.activeElement as HTMLButtonElement);
    options[e.key === 'Home' ? 0 : e.key === 'End' ? options.length - 1 : (i + (e.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length]?.focus();
  }
});
window.addEventListener('resize', () => closeMenu());
function positionMenu() {
  if (menu.hidden || !menuAnchor) return;
  const r = menuAnchor.getBoundingClientRect(), m = menu.getBoundingClientRect();
  if (r.bottom < 0 || r.top > innerHeight) { closeMenu(); return; }
  menu.style.left = Math.max(8, Math.min(innerWidth - m.width - 8, r.right - m.width)) + 'px';
  menu.style.top = (r.bottom + m.height + 8 < innerHeight ? r.bottom + 5 : Math.max(8, r.top - m.height - 5)) + 'px';
}
window.addEventListener('scroll', positionMenu, true);
function activate(button: HTMLElement, action: () => void) {
  let touchStart: {x:number;y:number} | undefined;
  let handledAt = -Infinity;
  button.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch') touchStart = {x:e.clientX,y:e.clientY};
  });
  button.addEventListener('pointercancel', () => { touchStart = undefined; });
  button.addEventListener('pointerup', e => {
    if (e.pointerType === 'touch' && touchStart && Math.hypot(e.clientX-touchStart.x,e.clientY-touchStart.y) < 10) {
      handledAt = performance.now(); action();
    }
    touchStart = undefined;
  });
  button.addEventListener('click', e => {
    if (performance.now() - handledAt > 700 || e.detail === 0) action();
  });
}
function vowelCandidates(p: Pronunciation, i: number): Pronunciation[] {
  return (lookup?.availablePronunciations ?? []).filter(q => {
    if (q.id === p.id) return true;
    if (q.word !== p.word) return false;
    if (p.alignment && q.alignment) {
      const anchor = p.alignment[i];
      return !q.phonemes.split('').some((ph, j) => q.alignment![j] === anchor && ph === p.phonemes[i]);
    }
    return q.phonemes.length === p.phonemes.length && q.phonemes[i] !== p.phonemes[i] && q.phonemes.slice(0, i) === p.phonemes.slice(0, i) && q.phonemes.slice(i + 1) === p.phonemes.slice(i + 1) && VOWELS.has(q.phonemes[i]!);
  });
}
function setSuffix(n: number) {
  if (!selected) return;
  n = Math.min(selected.phonemes.length, Math.max(1, n));
  if (n === suffixLength) return;
  suffixLength = n; page = 0; updateBoundary(); renderResults();
}
function updateBoundary() {
  if (!selected || !boundary) return;
  track.style.setProperty('--selected', String(suffixLength));
  for (const [i, el] of [...track.querySelectorAll('.phoneme')].entries()) {
    const active = i >= selected.phonemes.length - suffixLength;
    el.classList.toggle('chosen', active); el.querySelector('button')?.setAttribute('aria-pressed', String(active));
  }
  boundary.setAttribute('aria-valuenow', String(suffixLength));
  boundary.setAttribute('aria-valuetext', fa(suffixLength) + ' آوا، ' + selected.phonemes.slice(-suffixLength));
}
function renderSelector() {
  closeMenu(); track.replaceChildren(); boundary = undefined;
  const candidates = lookup?.availablePronunciations ?? [];
  alternatives.hidden = candidates.length < 2;
  alternatives.onclick = () => openMenu(alternatives, candidates);
  $('pronunciation-heading').hidden = !selected && candidates.length < 2;
  selector.hidden = !selected;
  if (!selected) {
    $('pronunciation').textContent = '—'; $('selector-note').textContent = 'می‌توانید یکی از تلفظ‌های ثبت‌شده را انتخاب کنید.'; return;
  }
  const p = selected; $('pronunciation').textContent = p.phonemes;
  $('selector-note').textContent = (p.alignment ? '' : 'نگاشت حروف نامطمئن است. ') + 'مرز را بکشید یا روی خانه‌ها بزنید.';
  for (let i = 0; i < p.phonemes.length; i++) {
    const cell = node('div', undefined, 'phoneme');
    const button = node('button', label(p, i), 'phoneme-main');
    button.setAttribute('aria-label', 'انتخاب تا آوای ' + p.phonemes[i]);
    activate(button, () => setSuffix(p.phonemes.length - i));
    cell.append(button);
    if (VOWELS.has(p.phonemes[i]!)) {
      const options = vowelCandidates(p, i);
      if (options.length > 1) {
        const caret = node('button', '⌄', 'vowel-menu');
        caret.setAttribute('aria-label', 'تلفظ‌های جایگزین این آوا'); caret.setAttribute('aria-haspopup', 'dialog'); caret.setAttribute('aria-expanded', 'false');
        activate(caret, () => openMenu(caret, options)); cell.append(caret);
      }
    }
    track.append(cell);
  }
  boundary = node('div', undefined, 'boundary'); boundary.tabIndex = 0; boundary.setAttribute('role','slider');
  boundary.setAttribute('aria-label','طول بخش مشترک آوایی'); boundary.setAttribute('aria-valuemin','1');
  boundary.setAttribute('aria-valuemax',String(p.phonemes.length));
  function drag(e: PointerEvent) {
    const rect = track.getBoundingClientRect();
    setSuffix(Math.round((e.clientX - rect.left) / rect.width * p.phonemes.length));
  }
  boundary.addEventListener('pointerdown', e => { e.preventDefault(); closeMenu(); boundary?.focus(); boundary?.setPointerCapture(e.pointerId); drag(e); });
  boundary.addEventListener('pointermove', e => { if (boundary?.hasPointerCapture(e.pointerId)) drag(e); });
  boundary.addEventListener('keydown', e => {
    const target = ({ArrowRight:suffixLength+1,ArrowUp:suffixLength+1,ArrowLeft:suffixLength-1,ArrowDown:suffixLength-1,Home:1,End:p.phonemes.length})[e.key];
    if (target !== undefined) { e.preventDefault(); setSuffix(target); }
  });
  track.append(boundary); updateBoundary();
}
function inputChanged() {
  $('clear').hidden = !word.value;
  if (!engine || composing) return;
  const previous = lookup?.normalizedWord;
  const next = engine.lookup(word.value);
  const old = selected; lookup = next;
  selected = next.pronunciations.find(p => p.id === old?.id) ?? next.pronunciations.find(p => p.alignment) ?? next.pronunciations[0];
  suffixLength = selected ? Math.min(selected.phonemes.length, previous === next.normalizedWord && suffixLength ? suffixLength : 3) : 0;
  page = 0; render();
}
function render() {
  const messages = {empty:'', 'invalid-input':'لطفاً یک واژهٔ فارسی وارد کنید.', 'not-found':'این واژه در واژه‌نامه یافت نشد.', 'unsupported-diacritics':'این ترکیب اعراب در تلفظ‌های ثبت‌شده وجود ندارد.', 'unresolved-diacritics':'برای این اعراب، نگاشت مطمئنی در واژه‌نامه نداریم.', resolved:''};
  status.textContent = lookup ? messages[lookup.status] : '';
  if (selected && !selected.diacritized) status.textContent = 'تلفظ ثبت شده است؛ اعراب دقیق موجود نیست.';
  status.hidden = !status.textContent; $('clear').hidden = !word.value;
  renderSelector(); renderResults();
}
function displayVariants(group: RhymeResult): Map<string, Pronunciation[]> {
  const variants = new Map<string, Pronunciation[]>();
  for (const p of group.pronunciations) {
    const display = diacritics.checked ? p.diacritized ?? p.word : p.word;
    const existing = variants.get(display) ?? []; existing.push(p); variants.set(display, existing);
  }
  return variants;
}
function highlightStart(p: Pronunciation): number | undefined {
  const a = p.alignment, first = p.phonemes.length - suffixLength;
  if (!a || first < 0) return undefined;
  const start = a[first]!;
  return first > 0 && a[first - 1] === start ? start + 1 : start;
}
function highlight(display: string, ps: Pronunciation[]): HTMLElement {
  const span = node('span'); const offsets = ps.map(highlightStart);
  const start = offsets[0];
  if (start === undefined || !offsets.every(x => x === start)) { span.textContent = display; return span; }
  let letters = -1, split = display.length, pos = 0;
  for (const c of display) { if (LETTERS.has(c) && ++letters === start) { split = pos; break; } pos += c.length; }
  span.append(document.createTextNode(display.slice(0, split)), node('span', display.slice(split), 'match'));
  return span;
}
async function copy(text: string) {
  try {
    if (!navigator.clipboard) throw new Error('clipboard unavailable');
    await navigator.clipboard.writeText(text); notice('کپی شد');
  } catch {
    const input = document.createElement('textarea'); input.value = text; input.style.position = 'fixed'; input.style.opacity = '0';
    const focus = document.activeElement as HTMLElement | null;
    document.body.append(input); input.select(); try { notice(document.execCommand('copy') ? 'کپی شد' : 'کپی ممکن نشد'); } catch { notice('کپی ممکن نشد'); } finally { input.remove(); focus?.focus(); }
  }
}
function query(offset: number, limit: number) {
  return engine!.search({pronunciationId:selected!.id, suffixLength, offset, limit, meter:meter.value as MeterFilter, ...(length.value ? {maxWordLength:Number(length.value)} : {})});
}
let lastMinimum = 0;
function updateLengthOptions() {
  if (!selected || !engine) return;
  const start = highlightStart(selected);
  const written = start === undefined
    ? [...selected.phonemes.slice(-suffixLength)].filter(ph => !Object.hasOwn(shortVowels, ph)).length
    : selected.writtenLength - start;
  const minimum = Math.max(1, written + 1);
  if (minimum === lastMinimum) return;
  lastMinimum = minimum;
  const previous = length.value;
  length.replaceChildren(new Option('بدون محدودیت', ''));
  for (let i = minimum; i <= Math.max(minimum, engine.maxWrittenLength); i++) length.add(new Option(fa(i), String(i)));
  if (previous) length.value = String(Math.max(minimum, Number(previous)));
}
function renderResults() {
  results.hidden = !selected || !engine; if (!selected || !engine) { total = 0; grid.replaceChildren(); return; }
  updateLengthOptions();
  const found = query(page * pageSize, pageSize); total = found.total;
  count.replaceChildren(document.createTextNode(fa(total) + ' واژه · بخش مشترک '), node('bdi',found.suffix,'phonetic-code'));
  grid.replaceChildren();
  for (const group of found.results) {
    const card = node('div',undefined,'result-card');
    for (const [display, ps] of displayVariants(group)) {
      const button = node('button',undefined,'result-word');
      button.title = 'کپی ' + display; button.setAttribute('aria-label','کپی ' + display);
      button.append(highlight(display, ps), node('span','⧉','copy-icon'));
      button.addEventListener('click',() => void copy(display)); card.append(button);
    }
    grid.append(card);
  }
  $('empty-results').hidden = total !== 0 || found.meterUnavailable;
  const meterNote = $('meter-note');
  meterNote.textContent = found.meterUnavailable ? 'وزن هجایی این تلفظ با اطمینان قابل تشخیص نیست. برای دیدن نتایج، محدودیت وزن را بردارید.' : found.uncertainPronunciations ? fa(found.uncertainPronunciations) + ' تلفظ با الگوی هجایی نامطمئن بررسی نشد.' : '';
  meterNote.hidden = !meterNote.textContent;
  ($('copy-all') as HTMLButtonElement).disabled = !total;
  $('pagination').hidden = total <= pageSize;
  $('page').textContent = fa(page+1) + ' از ' + fa(Math.max(1,Math.ceil(total/pageSize)));
  ($('previous') as HTMLButtonElement).disabled = page === 0;
  ($('next') as HTMLButtonElement).disabled = (page+1)*pageSize >= total;
}
$('copy-all').addEventListener('click', () => { if (total && selected) void copy(query(0,total).results.flatMap(g => [...displayVariants(g).keys()]).join('\n')); });
$('previous').addEventListener('click', () => { if (page > 0) { page--; renderResults(); } });
$('next').addEventListener('click', () => { if ((page+1)*pageSize < total) { page++; renderResults(); } });
length.addEventListener('change', () => { page = 0; renderResults(); });
meter.addEventListener('change', () => { page = 0; renderResults(); });
diacritics.addEventListener('change', renderResults);
word.addEventListener('input', inputChanged);
word.addEventListener('compositionstart', () => { composing = true; });
word.addEventListener('compositionend', () => { composing = false; inputChanged(); });
$('clear').addEventListener('click', () => { word.value = ''; inputChanged(); word.focus(); });

setupPwa($<HTMLButtonElement>('install'));
async function load() {
  $('retry').hidden = true; $('download').hidden = false; status.hidden = true; status.textContent = '';
  try {
    const loaded = await loadDictionary(); engine = loaded.engine; $('download').hidden = true;
    inputChanged();
  } catch (error) { console.error(error); $('download').hidden = true; status.hidden = false; status.textContent = 'واژه‌نامه بارگیری نشد. اتصال را بررسی کنید و دوباره تلاش کنید.'; $('retry').hidden = false; }
}
$('retry').addEventListener('click', () => void load());
void load();
