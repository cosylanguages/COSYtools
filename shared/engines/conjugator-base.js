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
    const groupOf = (entry) => entry.group_label || entry.group;
    const groups = [...new Set(Object.values(this.verbDb).map(groupOf).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    const allLabel = select.dataset.allLabel || 'All groups';
    select.innerHTML = `<option value="all">${COSYEscape.escapeHtml(allLabel)}</option>` + groups.map((group) => `<option value="${COSYEscape.escapeHtml(group)}">${COSYEscape.escapeHtml(group)}</option>`).join('');
    select.value = groups.includes(current) ? current : 'all';
  }

  regularityLabel(value) {
    return value === 'irregular' ? 'Irregular' : 'Regular';
  }

  matchesPracticeFilter(entry) {
    if (!entry) return false;
    if (this.practiceGroup !== 'all' && (entry.group_label || entry.group) !== this.practiceGroup) return false;
    if (this.practiceRegularity !== 'all') {
      const irregular = entry.regularity ? entry.regularity === 'irregular' : entry.irregular === true;
      if ((this.practiceRegularity === 'irregular') !== irregular) return false;
    }
    return true;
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
