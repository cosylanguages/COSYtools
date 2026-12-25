/**
 * ConjugatorEngineBase — behaviour shared by the verb-conjugator tools.
 *
 * Subclasses provide only what is language-specific: rendering a verb, colour-coding
 * endings, searching, and the practice questions. Everything else (data loading,
 * deep-link handling, the search box, suggestions, practice-mode toggle) lives here.
 *
 *   class ItalianConjugationEngine extends ConjugatorEngineBase {
 *     constructor() { super({ storeKey: 'cosy-it-coniugatore' }); }
 *     ...
 *   }
 *
 * Classic <script>: load after srs-store.js, practice-engine.js and escape.js,
 * and before the tool's own js/engine.js.
 */
/* global SpacedRepetitionStore, PracticeEngine, COSYEscape */
class ConjugatorEngineBase {
  /**
   * @param {{storeKey: string, dataUrl?: string, practiceModes?: string[], practiceOptions?: object}} options
   */
  constructor({ storeKey, dataUrl = 'data/verbs.json', practiceModes = ['conjugate'], practiceOptions = {} }) {
    this.verbDb = {};
    this.isGameActive = false;
    this.practiceGroup = 'all';
    this.practiceRegularity = 'all';
    this.emptyFilterMessage = 'No verbs match the selected filter.';
    this.dataUrl = dataUrl;
    this.storeKey = storeKey;
    this.srsStore = typeof SpacedRepetitionStore !== 'undefined' ? new SpacedRepetitionStore(storeKey) : null;
    this.practice =
      typeof PracticeEngine !== 'undefined'
        ? new PracticeEngine({
            engine: this,
            srsStore: this.srsStore,
            containerId: 'practice-card-content',
            practiceModes,
            ...practiceOptions,
          })
        : null;
    this.init();
  }

  async init() {
    try {
      const res = await fetch(this.dataUrl);
      this.verbDb = await res.json();
      if (typeof COSYDictionaryLexicon !== 'undefined') {
        this.verbDb = await COSYDictionaryLexicon.apply(this.verbDb, this.storeKey, ['conjugate']);
      }
      if (typeof this.afterDataLoad === 'function') this.afterDataLoad();
      this.populateGroupFilter();
      this.bindEvents();
      this.handleInitialQueryParams();
    } catch (e) {
      console.error(e);
    }
  }

  /**
   * Hook for tools that support ?preset=… deep links.
   * @param {URLSearchParams} _params
   * @returns {boolean} true when the preset handled the page load
   */
  handlePreset(_params) {
    return false;
  }

  handleInitialQueryParams() {
    const params = new URLSearchParams(window.location.search);
    if (this.handlePreset(params)) return;
    const target =
      params.get('verb') || params.get('infinitive') || params.get('word') || params.get('q') || params.get('search');
    if (target) {
      const input = document.getElementById('verb-search-input');
      if (input) input.value = target;
      this.searchVerb(target);
    }
  }

  bindEvents() {
    const input = document.getElementById('verb-search-input');
    if (input) {
      input.addEventListener('input', (e) => this.handleInput(e.target.value));
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') this.searchVerb(input.value);
      });
    }
    const gInput = document.getElementById('game-answer-input');
    if (gInput) {
      gInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') this.checkGameAnswer();
      });
    }
    const box = document.getElementById('search-suggestions');
    if (box) {
      box.addEventListener('click', (e) => {
        const item = e.target.closest('[data-key]');
        if (item) this.searchVerb(item.dataset.key);
      });
    }
    const groupFilter = document.getElementById('game-group-filter');
    if (groupFilter) {
      groupFilter.addEventListener('change', () => {
        this.practiceGroup = groupFilter.value;
        if (this.isGameActive && this.practice) this.practice.startSession();
      });
    }
    const regularityFilter = document.getElementById('game-regularity-filter');
    if (regularityFilter) {
      regularityFilter.addEventListener('change', () => {
        this.practiceRegularity = regularityFilter.value;
        if (this.isGameActive && this.practice) this.practice.startSession();
      });
    }
  }

  populateGroupFilter() {
    const select = document.getElementById('game-group-filter');
    if (!select) return;
    const current = select.value || 'all';
    const groups = [...new Set(Object.values(this.verbDb).map((entry) => entry.group).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it'));
    select.innerHTML = '<option value="all">Tutti i gruppi</option>' + groups.map((group) => `<option value="${COSYEscape.escapeHtml(group)}">${COSYEscape.escapeHtml(group)}</option>`).join('');
    select.value = groups.includes(current) ? current : 'all';
  }

  regularityLabel(value) {
    return value === 'irregular' ? 'Irregular' : 'Regular';
  }

  matchesPracticeFilter(entry) {
    if (!entry) return false;
    if (this.practiceGroup !== 'all' && entry.group !== this.practiceGroup) return false;
    if (this.practiceRegularity !== 'all') {
      const irregular = entry.regularity ? entry.regularity === 'irregular' : entry.irregular === true;
      if ((this.practiceRegularity === 'irregular') !== irregular) return false;
    }
    return true;
  }

  /**
   * Render optional verb-family/derivative metadata on a card.  A family lives on
   * the base entry as {root, note, members:[{verb,prefix,meaning}]} and members
   * point back with family_root/family_prefix.
   */
  renderVerbFamily(verb, data) {
    const existing = document.getElementById('verb-family-container');
    const familyData = (data && data.family) || (data && data.family_root && this.verbDb[data.family_root] && this.verbDb[data.family_root].family);
    if (!familyData || !Array.isArray(familyData.members) || !familyData.members.length) {
      if (existing) existing.remove();
      return;
    }
    const rootKey = familyData.root || data.family_root || verb;
    const root = this.verbDb[rootKey] || data;
    let box = existing;
    if (!box) {
      box = document.createElement('div');
      box.id = 'verb-family-container';
      box.className = 'verb-family-card';
      const anchor = document.querySelector('.lexical-box') || document.getElementById('verb-infinitive');
      if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(box, anchor.nextSibling);
      else if (anchor) anchor.appendChild(box);
      box.addEventListener('click', (event) => {
        const target = event.target.closest('[data-family-verb]');
        if (target && target.dataset.familyVerb) this.searchVerb(target.dataset.familyVerb);
      });
    }
    const esc = typeof COSYEscape !== 'undefined' ? COSYEscape.escapeHtml : (v) => String(v);
    const memberList = familyData.members.filter((m) => m && (typeof m === 'string' ? m : m.verb));
    const members = [{ verb: rootKey, prefix: '', meaning: '' }].concat(memberList.filter((m) => (typeof m === 'string' ? m : m.verb) !== rootKey));
    const memberButtons = members.map((m) => {
      const key = typeof m === 'string' ? m : m.verb;
      const entry = this.verbDb[key];
      const prefix = typeof m === 'object' && m.prefix ? esc(m.prefix) : (entry && entry.family_prefix ? esc(entry.family_prefix) : '');
      const meaning = typeof m === 'object' && m.meaning ? esc(m.meaning) : (entry && entry.family_meaning ? esc(entry.family_meaning) : '');
      const current = key === verb ? ' is-current' : '';
      return `<button type="button" class="verb-family-pill${current}" data-family-verb="${esc(key)}"${key === verb ? ' aria-current="true"' : ''}>` +
        `<strong>${esc(key)}</strong>${prefix ? `<small>${prefix}</small>` : ''}${meaning ? `<span>${meaning}</span>` : ''}</button>`;
    }).join('');
    const sample = root && root.tenses && Array.isArray(root.tenses.pres) ? root.tenses.pres.slice(0, 3) : [];
    const currentTense = data && data.aspect === 'совершенный' ? 'fut' : 'pres';
    const currentForms = data && data.tenses && Array.isArray(data.tenses[currentTense]) ? data.tenses[currentTense].slice(0, 3) : [];
    const compareLabel = familyData.compareLabel || (data && data.aspect === 'совершенный' ? 'Base present → derivative future:' : 'Same endings:');
    const compare = sample.length && currentForms.length
      ? `<div class="verb-family-compare"><span class="family-compare-label">${esc(compareLabel)}</span>${sample.map((f, i) => `<span><b>${esc(f)}</b>${currentForms[i] && currentForms[i] !== f ? ` → <b>${esc(currentForms[i])}</b>` : ''}</span>`).join('')}</div>`
      : '';
    const familyLabel = familyData.label || '🌱 Verb family / derivatives:';
    box.innerHTML = `<div class="verb-family-heading"><span class="lexical-label">${esc(familyLabel)}</span> <strong>${esc(rootKey)}</strong></div>` +
      (familyData.note ? `<p class="verb-family-note">${esc(familyData.note)}</p>` : '') +
      `<div class="verb-family-pills">${memberButtons}</div>${compare}`;
    box.style.display = 'block';
  }

  handleInput(query) {
    const norm = (value) => value.trim().toLowerCase().replace(/[\u0300-\u036f]/g, '').replace(/ё/g, 'е');
    const q = norm(query);
    const box = document.getElementById('search-suggestions');
    if (!q) {
      box.innerHTML = '';
      box.style.display = 'none';
      return;
    }
    const esc = COSYEscape.escapeHtml;
    const matches = Object.keys(this.verbDb).filter((v) => norm(v).startsWith(q));
    if (matches.length > 0) {
      box.innerHTML = matches
        .slice(0, 6)
        .map(
          (v) => `
                <button type="button" class="suggestion-item" data-key="${esc(v)}">
                    <span><strong>${esc(v)}</strong></span>
                    <span>${esc(this.verbDb[v].group)}</span>
                </button>
            `
        )
        .join('');
      box.style.display = 'block';
    } else {
      box.innerHTML = '';
      box.style.display = 'none';
    }
  }

  toggleGameMode() {
    this.isGameActive = !this.isGameActive;
    document.getElementById('game-container').style.display = this.isGameActive ? 'block' : 'none';
    document.getElementById('search-section-container').style.display = this.isGameActive ? 'none' : 'block';
    document.getElementById('verb-result-container').style.display = 'none';
    document.getElementById('empty-state').style.display = this.isGameActive ? 'none' : 'block';
    if (this.isGameActive && this.practice) this.practice.startSession();
  }
}

if (typeof window !== 'undefined') window.ConjugatorEngineBase = ConjugatorEngineBase;
if (typeof module === 'object' && module.exports) module.exports = ConjugatorEngineBase;
