(function() {
    /**
     * COSYtools Conjugation Table Generator
     * Renders real UniMorph conjugation tables for template-based conjugators.
     */

    const LABELS = {
        es: {
            // Persons & Numbers
            '1_SG': '1.ª persona singular (yo)',
            '2_SG': '2.ª persona singular (tú)',
            '3_SG': '3.ª persona singular (él/ella/usted)',
            '1_PL': '1.ª persona plural (nosotros)',
            '2_PL': '2.ª persona plural (vosotros)',
            '3_PL': '3.ª persona plural (ellos/ellas/ustedes)',

            // Mood / Tense sections
            'IND PRS': 'Indicativo — Presente',
            'IND PST IPFV': 'Indicativo — Pretérito imperfecto',
            'IND PST PFV': 'Indicativo — Pretérito perfecto simple',
            'IND FUT': 'Indicativo — Futuro simple',
            'COND': 'Condicional simple',
            'SBJV PRS': 'Subjuntivo — Presente',
            'SBJV PST': 'Subjuntivo — Pretérito imperfecto',
            'SBJV PST LGSPEC1': 'Subjuntivo — Pretérito imperfecto (-ra)',
            'SBJV PST LGSPEC2': 'Subjuntivo — Pretérito imperfecto (-se)',
            'SBJV FUT': 'Subjuntivo — Futuro simple',
            'IMP': 'Imperativo',
            'IMP POS': 'Imperativo afirmativo',
            'IMP NEG': 'Imperativo negativo',
            'NFIN': 'Infinitivo',
            'V.PTCP': 'Participio',
            'V.PTCP PST MASC': 'Participio (masculino)',
            'V.PTCP PST FEM': 'Participio (femenino)',
            'V.CVB PRS': 'Gerundio',

            // Qualifiers / Small labels
            'FORM': 'formal',
            'INFM': 'informal',
            'POS': 'afirmativo',
            'NEG': 'negativo',
            'MASC': 'masculino',
            'FEM': 'femenino'
        },
        pt: {
            // Persons & Numbers
            '1_SG': '1.ª pessoa singular (eu)',
            '2_SG': '2.ª pessoa singular (tu)',
            '3_SG': '3.ª pessoa singular (ele/ela)',
            '1_PL': '1.ª pessoa plural (nós)',
            '2_PL': '2.ª pessoa plural (vós)',
            '3_PL': '3.ª pessoa plural (eles/elas)',

            // Mood / Tense sections
            'IND PRS': 'Indicativo — Presente',
            'IND PST IPFV': 'Indicativo — Pretérito imperfeito',
            'IND PST PFV': 'Indicativo — Pretérito perfeito',
            'IND PST PRF': 'Indicativo — Pretérito mais-que-perfeito',
            'IND FUT': 'Indicativo — Futuro do presente',
            'COND': 'Condicional — Futuro do pretérito',
            'SBJV PRS': 'Subjuntivo — Presente',
            'SBJV PST IPFV': 'Subjuntivo — Pretérito imperfeito',
            'SBJV PST': 'Subjuntivo — Pretérito imperfeito',
            'SBJV FUT': 'Subjuntivo — Futuro',
            'IMP': 'Imperativo',
            'IMP POS': 'Imperativo afirmativo',
            'IMP NEG': 'Imperativo negativo',
            'NFIN': 'Infinitivo',
            'PCP': 'Particípio',
            'V.PTCP': 'Particípio',

            // Qualifiers
            'FORM': 'formal',
            'INFM': 'informal',
            'POS': 'afirmativo',
            'NEG': 'negativo'
        },
        de: {
            // Persons & Numbers
            '1_SG': '1. Person Singular (ich)',
            '2_SG': '2. Person Singular (du)',
            '3_SG': '3. Person Singular (er/sie/es)',
            '1_PL': '1. Person Plural (wir)',
            '2_PL': '2. Person Plural (ihr)',
            '3_PL': '3. Person Plural (sie/Sie)',

            // Mood / Tense sections
            'IND PRS': 'Indikativ — Präsens',
            'IND PST': 'Indikativ — Präteritum',
            'SBJV PRS': 'Konjunktiv I (Präsens)',
            'SBJV PST': 'Konjunktiv II (Präteritum)',
            'IMP': 'Imperativ',
            'NFIN': 'Infinitiv',
            'V.PTCP': 'Partizip II',
            'PCP': 'Partizip II',

            // Qualifiers
            'FORM': 'formell',
            'INFM': 'informell',
            'POS': 'positiv',
            'NEG': 'negativ'
        },
        br: {
            '1_SG': '1añ gour unander (me)',
            '2_SG': '2l gour unander (te)',
            '3_SG': '3e gour unander (eñ/hi)',
            '1_PL': '1añ gour liester (ni)',
            '2_PL': '2l gour liester (c\'hwi)',
            '3_PL': '3e gour liester (i)',
            'present': 'Amzer-vremañ',
            'past': 'Amzer-dremenet',
            'future': 'Amzer-da-zont'
        },
        ba: {
            '1_SG': '1-се зат, берлек (мин)',
            '2_SG': '2-се зат, берлек (һин)',
            '3_SG': '3-сө зат, берлек (ул)',
            '1_PL': '1-се зат, күплек (беҙ)',
            '2_PL': '2-се зат, күплек (һеҙ)',
            '3_PL': '3-сө зат, күплек (улар)',
            'present': 'Хәҙерге заман'
        },
        cv: {
            '1_SG': '1-мӗш сăпай, пӗрреллӗ (эпӗ)',
            '2_SG': '2-мӗш сăпай, пӗрреллӗ (эсӗ)',
            '3_SG': '3-мӗш сăпай, пӗрреллӗ (вăл)',
            '1_PL': '1-мӗш сăпай, нумайллă (эпир)',
            '2_PL': '2-мӗш сăпай, нумайллă (эсир)',
            '3_PL': '3-мӗш сăпай, нумайллă (вӗсем)',
            'present': 'Хальхи вăхăт'
        },
        hy: {
            '1_SG': '1-ին դեմ, եզակի (ես)',
            '2_SG': '2-րդ դեմ, եզակի (դու)',
            '3_SG': '3-րդ դեմ, եզակի (նա)',
            '1_PL': '1-ին դեմ, հոգնակի (մենք)',
            '2_PL': '2-րդ դեմ, հոգնակի (դուք)',
            '3_PL': '3-րդ դեմ, հոգնակի (նրանք)',
            'present': 'Ներկա',
            'past': 'Անցյալ',
            'future': 'Ապառնի'
        },
        ka: {
            '1_SG': '1-ლი პირი, მხ. რ. (მე)',
            '2_SG': '2-ე პირი, მხ. რ. (შენ)',
            '3_SG': '3-ე პირი, მხ. რ. (ის)',
            '1_PL': '1-ლი პირი, მრ. რ. (ჩვენ)',
            '2_PL': '2-ე პირი, მრ. რ. (თქვენ)',
            '3_PL': '3-ე პირი, მრ. რ. (ისინი)',
            'present': 'აწმყო',
            'past': 'წარსული',
            'future': 'მომავალი'
        },
        tt: {
            '1_SG': '1-нче зат, берлек (мин)',
            '2_SG': '2-нче зат, берлек (син)',
            '3_SG': '3-нче зат, берлек (ул)',
            '1_PL': '1-нче зат, күплек (без)',
            '2_PL': '2-нче зат, күплек (сез)',
            '3_PL': '3-нче зат, күплек (алар)',
            'present': 'Хәзерге заман'
        }
    };

    const HEADERS = {
        es: { person: 'Persona', form: 'Forma' },
        pt: { person: 'Pessoa', form: 'Forma' },
        de: { person: 'Person', form: 'Form' },
        br: { person: 'Gour', form: 'Stumm' },
        ba: { person: 'Зат', form: 'Форма' },
        cv: { person: 'Сăпай', form: 'Форма' },
        hy: { person: 'Դեմք', form: 'Ձև' },
        ka: { person: 'პირი', form: 'ფორმა' },
        tt: { person: 'Зат', form: 'Форма' }
    };

    function getLabel(lang, key, fallback) {
        if (LABELS[lang] && LABELS[lang][key]) {
            return LABELS[lang][key];
        }
        return fallback !== undefined ? fallback : key;
    }

    function buildTable(unit, lang) {
        if (!unit || !unit.forms || unit.forms.length === 0) {
            return null;
        }

        const vForms = unit.forms.filter(f => typeof f === 'object' && f.form);
        if (vForms.length === 0) return null;

        const sectionsMap = new Map();

        vForms.forEach(item => {
            const feat = item.features || [];
            let pers = feat.find(x => ['1','2','3'].includes(x));
            let num = feat.find(x => ['SG','PL'].includes(x));

            if (!pers && feat.some(x => x.startsWith('ARGNO'))) {
                const arg = feat.find(x => x.startsWith('ARGNO'));
                pers = arg.charAt(5);
                num = arg.length >= 7 && arg.charAt(6) === 'P' ? 'PL' : 'SG';
            }

            const sectionFeatures = feat.filter(x =>
                !['V','POS','NEG','FIN','NFIN','FORM','INFM','LGSPEC1','LGSPEC2','LGSPEC01','1','2','3','SG','PL'].includes(x) &&
                !x.startsWith('ARGNO') && !x.startsWith('ARGAC')
            );

            const sectionKey = sectionFeatures.join(' ') || (feat.includes('NFIN') ? 'NFIN' : 'OTHER');

            if (!sectionsMap.has(sectionKey)) {
                sectionsMap.set(sectionKey, []);
            }

            const qualifiers = feat.filter(x => ['FORM','INFM','POS','NEG','MASC','FEM','LGSPEC1','LGSPEC2'].includes(x));

            sectionsMap.get(sectionKey).push({
                pers,
                num,
                form: item.form,
                qualifiers,
                rawFeatures: feat
            });
        });

        if (sectionsMap.size === 0) return null;

        const personNumbers = [
            { key: '1_SG', pers: '1', num: 'SG' },
            { key: '2_SG', pers: '2', num: 'SG' },
            { key: '3_SG', pers: '3', num: 'SG' },
            { key: '1_PL', pers: '1', num: 'PL' },
            { key: '2_PL', pers: '2', num: 'PL' },
            { key: '3_PL', pers: '3', num: 'PL' }
        ];

        let html = '<div class="conjugation-tables-container" style="margin-top: 1.5rem;">';

        sectionsMap.forEach((forms, secKey) => {
            const sectionTitle = getLabel(lang, secKey, secKey);
            const hasPersonNumberForms = forms.some(f => f.pers && f.num);

            if (hasPersonNumberForms) {
                html += `<div class="conjugation-section" style="margin-bottom: 1.5rem;">`;
                html += `<h3 class="section-title" style="margin-bottom: 0.5rem; border-bottom: 1px solid var(--border-color, #e2e8f0); padding-bottom: 0.25rem;">${sectionTitle}</h3>`;
                const headers = HEADERS[lang] || { person: 'Person', form: 'Form' };
                html += `<table class="conjugation-table" style="width:100%; border-collapse: collapse;"><thead><tr style="text-align:left; background: var(--bg-soft, #f8fafc);"><th style="padding: 0.5rem;">${headers.person}</th><th style="padding: 0.5rem;">${headers.form}</th></tr></thead><tbody>`;

                personNumbers.forEach(pn => {
                    const matchingForms = forms.filter(f => f.pers === pn.pers && f.num === pn.num);
                    if (matchingForms.length === 0) return; // Never fill gaps!

                    const rowLabel = getLabel(lang, pn.key, `${pn.pers} ${pn.num}`);

                    const formMap = new Map();
                    matchingForms.forEach(f => {
                        if (!formMap.has(f.form)) formMap.set(f.form, []);
                        const qualLabels = f.qualifiers.map(q => getLabel(lang, q, q));
                        if (qualLabels.length > 0) {
                            formMap.get(f.form).push(qualLabels.join('/'));
                        }
                    });

                    const cellHtml = Array.from(formMap.entries()).map(([formStr, qualList]) => {
                        const qualStr = qualList.length > 0 ? ` <small class="qualifier" style="color: var(--ink-soft, #64748b);">(${qualList.join(', ')})</small>` : '';
                        return `<span class="cell-form"><strong>${formStr}</strong>${qualStr}</span>`;
                    }).join(' · ');

                    html += `<tr style="border-bottom: 1px solid var(--border-color, #f1f5f9);"><td class="person-label" style="padding: 0.5rem; font-weight: 500;">${rowLabel}</td><td class="form-cell" style="padding: 0.5rem;">${cellHtml}</td></tr>`;
                });

                html += `</tbody></table></div>`;
            } else {
                html += `<div class="conjugation-section non-person-section" style="margin-bottom: 1rem;">`;
                html += `<h3 class="section-title" style="margin-bottom: 0.25rem;">${sectionTitle}</h3>`;

                const formMap = new Map();
                forms.forEach(f => {
                    if (!formMap.has(f.form)) formMap.set(f.form, []);
                    const qualLabels = f.qualifiers.map(q => getLabel(lang, q, q));
                    if (qualLabels.length > 0) formMap.get(f.form).push(qualLabels.join('/'));
                });

                const listHtml = Array.from(formMap.entries()).map(([formStr, qualList]) => {
                    const qualStr = qualList.length > 0 ? ` <small class="qualifier">(${qualList.join(', ')})</small>` : '';
                    return `<strong>${formStr}</strong>${qualStr}`;
                }).join(', ');

                html += `<p class="non-person-forms" style="margin:0.25rem 0 0.75rem;">${listHtml}</p></div>`;
            }
        });

        html += '</div>';
        return html;
    }


    /**
     * Fallback for verbs that have an entry in verbs.json but no imported (UniMorph) lexicon unit:
     * a plain table of the entry's own tenses, in the same markup as buildTable.
     * Returns null when the entry has no usable forms.
     */
    function buildFromEntry(entry, lang) {
        if (!entry || !entry.tenses || typeof entry.tenses !== 'object') return null;
        const esc = v => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const keys = ['1_SG', '2_SG', '3_SG', '1_PL', '2_PL', '3_PL'];
        const sections = Object.entries(entry.tenses).filter(([, forms]) =>
            Array.isArray(forms) && forms.some(f => typeof f === 'string' && f.trim()));
        if (!sections.length) return null;

        let html = '<div class="conjugation-tables-container" style="margin-top: 1.5rem;">';
        sections.forEach(([key, forms]) => {
            const fallbackTitle = (key.charAt(0).toUpperCase() + key.slice(1)).replace(/_/g, ' ');
            const title = getLabel(lang, key, fallbackTitle);
            html += '<div class="conjugation-section" style="margin-bottom: 1.5rem;">';
            html += `<h3 class="section-title" style="margin-bottom: 0.5rem; border-bottom: 1px solid var(--border-color, #e2e8f0); padding-bottom: 0.25rem;">${esc(title)}</h3>`;
            if (forms.length === 6) {
                html += '<table class="conjugation-table" style="width:100%; border-collapse: collapse;"><tbody>';
                forms.forEach((form, i) => {
                    const label = getLabel(lang, keys[i], keys[i].replace('_', ' '));
                    html += `<tr style="border-bottom: 1px solid var(--border-color, #f1f5f9);"><td class="person-label" style="padding: 0.5rem; font-weight: 500;">${esc(label)}</td><td style="padding: 0.5rem;"><span class="cell-form"><strong>${esc(form)}</strong></span></td></tr>`;
                });
                html += '</tbody></table>';
            } else {
                html += `<p class="non-person-forms" style="margin:0.25rem 0 0.75rem;">${forms.filter(f => typeof f === 'string' && f.trim()).map(f => `<strong>${esc(f)}</strong>`).join(', ')}</p>`;
            }
            html += '</div>';
        });
        html += '</div>';
        return html;
    }

    window.COSYConjugationTable = {
        buildTable,
        buildFromEntry,
        getLabel,
        LABELS
    };
})();
