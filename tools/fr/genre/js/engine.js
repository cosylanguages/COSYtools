class NounGenderEngine extends GenderEngineBase {
    constructor() {
        super({ storeKey: 'cosy-fr-genre' });
    }

    searchNoun(query) {
        const q = query.trim().toLowerCase();
        document.getElementById('search-suggestions').style.display = 'none';
        if (this.nounDb[q]) {
            this.renderNoun(q, this.nounDb[q]);
        } else if (q) {
            // Default rule fallback
            const isFem = q.endsWith('e') || q.endsWith('tion') || q.endsWith('té');
            this.renderNoun(q, {
                gender: isFem ? 'Féminin' : 'Masculin',
                article: isFem ? 'la' : 'le',
                definition: `Nom commun (${q}).`,
                antonyms: [],
                plural: q.endsWith('al') ? q.slice(0, -2) + 'aux' : q + 's'
            });
        }
    }

    renderNoun(noun, data) {
        document.getElementById('empty-state').style.display = 'none';
        document.getElementById('noun-result-container').style.display = 'block';
        document.getElementById('noun-title').textContent = noun;

        const badge = document.getElementById('gender-badge');
        const isBothGenders = data.gender === 'Masculin / Féminin';
        if (data.gender === 'Masculin') badge.textContent = '♂️ Masculin (Le / Un)';
        else if (data.gender === 'Féminin') badge.textContent = '♀️ Féminin (La / Une)';
        else badge.textContent = '♂️♀️ Masculin / Féminin (Le / La)';

        let levelBadge = document.getElementById('noun-cefr-badge');
        if (!levelBadge) {
            levelBadge = document.createElement('span');
            levelBadge.id = 'noun-cefr-badge';
            levelBadge.className = 'badge cefr-badge';
            badge.insertAdjacentElement('afterend', levelBadge);
        }
        levelBadge.textContent = `Niveau : ${data.level || 'A1'}`;
        badge.className = `badge ${data.gender === 'Masculin' ? 'gender-masc' : (data.gender === 'Féminin' ? 'gender-fem' : 'gender-both')}`;
        const patternBadge = document.getElementById('gender-pattern-badge');
        if (patternBadge) patternBadge.textContent = this.getEndingClass(noun, data).label;

        let regularityBadge = document.getElementById('noun-regularity-badge');
        if (!regularityBadge) {
            regularityBadge = document.createElement('span');
            regularityBadge.id = 'noun-regularity-badge';
            regularityBadge.className = 'badge';
            if (patternBadge) patternBadge.insertAdjacentElement('afterend', regularityBadge);
        }
        const regularity = data.regularity || (data.irregular ? 'irregular' : 'regular');
        regularityBadge.textContent = regularity === 'irregular' ? '⚠️ Irrégulier' : '✅ Régulier';
        regularityBadge.className = `badge ${regularity === 'irregular' ? 'regularity-irregular' : 'regularity-regular'}`;

        document.getElementById('noun-definition').textContent = data.definition;

        const ruleBox = document.getElementById('grammar-rule-container');
        const ruleTextEl = document.getElementById('grammar-rule-text');
        if (ruleTextEl && ruleBox) {
            if (data.grammar_rule) {
                ruleTextEl.textContent = data.grammar_rule;
                ruleBox.style.display = 'flex';
            } else {
                ruleBox.style.display = 'none';
            }
        }

        const isVowelStart = /^[aeiouyéèêhô]/i.test(noun);
        const defaultArticle = isVowelStart ? "l'" : (data.gender === 'Masculin' ? 'le' : (data.gender === 'Féminin' ? 'la' : 'le / la'));
        let article = data.article || defaultArticle;
        if (isBothGenders && (article === 'le' || article === 'la')) article = 'le / la';
        const indArt = data.indefinite_article ? `<span class="indefinite-art"> (${COSYEscape.escapeHtml(data.indefinite_article)})</span>` : '';
        const articleGap = article.endsWith("'") ? '' : ' ';
        document.getElementById('sing-form').innerHTML = `<span class="article">${COSYEscape.escapeHtml(article)}</span>${articleGap}<span class="stem">${COSYEscape.escapeHtml(noun)}</span>${indArt}`;

        // Plural ending split
        const pluralForm = data.plural || (noun.endsWith('al') ? noun.slice(0, -2) + 'aux' : (noun.endsWith('s') || noun.endsWith('x') ? noun : noun + 's'));
        if (data.irregular) {
            document.getElementById('plur-form').innerHTML = `<span class="article">les</span> <span>${COSYEscape.escapeHtml(pluralForm)}</span>`;
        } else {
            let stem = noun;
            let ending = 's';
            if (pluralForm.endsWith('oux') || pluralForm.endsWith('aux') || pluralForm.endsWith('x')) {
                ending = pluralForm.slice(-1);
                stem = pluralForm.slice(0, -1);
            } else if (pluralForm === noun) {
                stem = noun;
                ending = '';
            } else if (pluralForm.endsWith('s')) {
                stem = pluralForm.slice(0, -1);
                ending = 's';
            } else {
                stem = pluralForm;
                ending = '';
            }
            document.getElementById('plur-form').innerHTML = `<span class="article">les</span> <span class="stem">${COSYEscape.escapeHtml(stem)}</span><span class="ending">${COSYEscape.escapeHtml(ending)}</span>`;
        }

        const antonymsBox = document.getElementById('antonyms-pills');
        if (data.antonyms && data.antonyms.length > 0) {
            document.getElementById('antonyms-container').style.display = 'flex';
            antonymsBox.innerHTML = data.antonyms.map(a => `<button class="antonym-pill" onclick="appEngine.searchNoun('${a}')">↔ ${a}</button>`).join('');
        } else {
            document.getElementById('antonyms-container').style.display = 'none';
        }
    }

    getEndingClass(noun, data) {
        if (data.irregular) return { key: 'exception', label: 'Exception à mémoriser' };
        const endingRules = [
            { key: 'feminine', suffixes: ['tion', 'sion', 'té', 'ité', 'ette', 'ance', 'ence', 'ée', 'ure', 'ie', 'esse', 'aison'], label: 'Terminaison typiquement féminine' },
            { key: 'masculine', suffixes: ['age', 'ment', 'isme', 'oir', 'eau', 'phone', 'scope', 'ème'], label: 'Terminaison typiquement masculine' }
        ];
        const rule = endingRules.find(candidate => candidate.suffixes.some(suffix => noun.endsWith(suffix)));
        return rule || { key: 'ambiguous', label: 'Terminaison ambiguë : apprendre avec l’article' };
    }

}

let appEngine;
document.addEventListener('DOMContentLoaded', () => { appEngine = new NounGenderEngine(); });
