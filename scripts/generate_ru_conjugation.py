#!/usr/bin/env python3
"""Regenerate the Russian conjugation dataset (COSYtools).

Maintenance tool (not run in CI). Requires:
    pip install pymorphy3 pymorphy3-dicts-ru ruaccent

The vocabulary lemmas and their metadata come from COSYdictionary; this script only
rebuilds the generated conjugation tables. Output is monolingual Russian.
"""
import json
import os
import re

import pymorphy3
from ruaccent import RUAccent

SRC = 'tools/ru/spryazhenie/data/verbs.json'
OUT = SRC

ACCENTS = ('\u0300', '\u0301')
VOWELS = set('аеёиоуыэюя')
RENAME = {
    'поити': 'пойти', 'выити': 'выйти', 'наити': 'найти', 'приити': 'прийти',
    'кататься на лыжах': 'кататься',
    'покататься на лыжах': 'покататься',
    'провести переговоры': 'провести',
}
# Phrase-like entries are not separate vocabulary units; the head verb is kept.
DROP = {'вести переговоры', 'чувствовать себя', 'работать над'}
MIXED = {'хотеть', 'захотеть', 'бежать', 'побежать'}
SPECIAL = {'есть', 'съесть', 'дать', 'отдать', 'продать', 'быть'}
CONJ_LABEL = {
    '1-е': '1-е спряжение',
    '2-е': '2-е спряжение',
    'разноспрягаемое': 'Разноспрягаемое',
    'особое': 'Особое спряжение',
}
META_OVERRIDE = {
    'кататься': {
        'definition': 'Двигаться на лыжах, коньках или санках.',
        'usage_hint': 'на + предложный падеж (на чём?)',
    },
    'покататься': {
        'definition': 'Провести некоторое время, катаясь.',
        'usage_hint': 'на + предложный падеж (на чём?)',
    },
    'провести': {
        'definition': 'Осуществить, выполнить; провести время.',
        'usage_hint': '+ винительный падеж (что?)',
    },
}

# Past-tense stress that the general infinitive-anchor rule cannot predict.
FULL_PAST_OVERRIDE = {
    'начать': ['на́чал', 'начала́', 'на́чало', 'на́чали'],
    'понять': ['по́нял', 'поняла́', 'по́няло', 'по́няли'],
    'продать': ['про́дал', 'продала́', 'про́дало', 'про́дали'],
    'создать': ['со́здал', 'создала́', 'со́здало', 'со́здали'],
    'нанять': ['на́нял', 'наняла́', 'на́няло', 'на́няли'],
}
# Feminine singular takes ending stress, the rest follow the infinitive.
MOBILE_FEM = {
    'быть', 'жить', 'брать', 'дать', 'пить', 'плыть', 'взять', 'собрать', 'убрать',
    'отдать', 'позвать', 'гнать', 'погнать', 'поплыть', 'пожить', 'побыть',
}
# Feminine, neuter and plural take ending stress; masculine keeps stem stress.
ENDING_STRESS = {
    'лечь', 'мочь', 'печь', 'нести', 'везти', 'вести', 'грести', 'расти',
    'цвести', 'беречь', 'стеречь', 'понести', 'повезти', 'повести', 'погрести',
    'расцвести', 'испечь', 'постеречь', 'сберечь', 'запрячь', 'помочь', 'смочь',
}

# Imperative stress that neither the infinitive anchor nor the accent dictionary
# resolves reliably (homographs such as по́беги / побеги́).
IMPERATIVE_OVERRIDE = {
    'догнать': ('догони́', 'догони́те'),
    'класть': ('клади́', 'клади́те'),
    'печь': ('пеки́', 'пеки́те'),
    'беречь': ('береги́', 'береги́те'),
    'стеречь': ('стереги́', 'стереги́те'),
    'запрячь': ('запряги́', 'запряги́те'),
    'испечь': ('испеки́', 'испеки́те'),
    'постеречь': ('постереги́', 'постереги́те'),
    'сберечь': ('сбереги́', 'сбереги́те'),
    'помочь': ('помоги́', 'помоги́те'),
    'смочь': ('смоги́', 'смоги́те'),
    'упомянуть': ('упомяни́', 'упомяни́те'),
    'жить': ('живи́', 'живи́те'),
    'плыть': ('плыви́', 'плыви́те'),
    'поплыть': ('поплыви́', 'поплыви́те'),
    'звать': ('зови́', 'зови́те'),
    'позвать': ('позови́', 'позови́те'),
    'брать': ('бери́', 'бери́те'),
    'взять': ('возьми́', 'возьми́те'),
    'собрать': ('собери́', 'собери́те'),
    'убрать': ('убери́', 'убери́те'),
    'нанять': ('найми́', 'найми́те'),
    'гнать': ('гони́', 'гони́те'),
    'погнать': ('погони́', 'погони́те'),
    'бояться': ('бо́йся', 'бо́йтесь'),
    'побояться': ('побо́йся', 'побо́йтесь'),
    'смеяться': ('сме́йся', 'сме́йтесь'),
    'посмеяться': ('посме́йся', 'посме́йтесь'),
    'ехать': ('поезжа́й', 'поезжа́йте'),
}

# These verbs really do stress the 2nd person plural differently from the 2nd singular.
SECOND_PLURAL_STRESS_EXCEPTIONS = {'дать', 'есть', 'съесть', 'продать', 'отдать', 'хотеть', 'захотеть'}


def align_second_plural(forms, lemma):
    """Use the 2sg stress for the 2pl finite form; the accent dictionary resolves
    homographs such as посмотри́те (imperative) instead of посмо́трите (future)."""
    if lemma in SECOND_PLURAL_STRESS_EXCEPTIONS or not forms or len(forms) < 5:
        return forms
    second, plural = strip_pronoun(forms[1]), strip_pronoun(forms[4])
    if not second or not plural or 'ё' in plural.lower():
        return forms
    got = transfer(second, plural)
    if got:
        forms[4] = 'вы ' + got
    return forms


# Past gerunds whose stress does not follow the past tense stem.
GERUND_OVERRIDE = {
    'умереть': ['', 'умере́в'],
    'принять': ['', 'приня́в'],
}

# Perfective futures whose pymorphy3 paradigm is non-standard (стелить is I).
FUTURE_OVERRIDE = {
    'постелить': ['я постелю́', 'ты посте́лешь', 'он/она посте́лет',
                  'мы посте́лем', 'вы посте́лете', 'они посте́лют'],
    'узнать': ['я узна́ю', 'ты узна́ешь', 'он/она узна́ет',
               'мы узна́ем', 'вы узна́ете', 'они узна́ют'],
    'погнать': ['я погоню́', 'ты пого́нишь', 'он/она пого́нит',
                'мы пого́ним', 'вы пого́ните', 'они пого́нят'],
}

m = pymorphy3.MorphAnalyzer()
accentor = RUAccent()
accentor.load(omograph_model_size='tiny', use_dictionary=True)


def strip_accents(s):
    return ''.join(ch for ch in s if ch not in ACCENTS)


def has_stress(s):
    return '\u0301' in s or 'ё' in s.lower()


def stress_ordinal(stressed):
    vi = -1
    for ch in stressed:
        if ch == '\u0301':
            return vi
        if ch in ACCENTS:
            continue
        if ch.lower() in VOWELS:
            vi += 1
    return None


def apply_ordinal(word, k):
    if k is None:
        return None
    out = []
    vi = -1
    for ch in word:
        if ch in ACCENTS:
            continue
        out.append(ch)
        if ch.lower() in VOWELS:
            vi += 1
            if vi == k and ch.lower() != 'ё':
                out.append('\u0301')
    return ''.join(out)


def ru_accent_word(word):
    """Add one acute accent, preserving the original letters (е stays е, never ё)."""
    base = strip_accents(word)
    if not base or 'ё' in base.lower():
        return base
    try:
        out = accentor.process_all(base)
    except Exception:
        return base
    if '+' not in out:
        return base
    idx = out.index('+')
    prefix = out[:idx].replace('+', '')
    ordinal = sum(1 for c in prefix if c.lower() in VOWELS)
    return apply_ordinal(base, ordinal) or base


def ru_accent(text):
    if not text:
        return text
    return ' '.join(ru_accent_word(w) for w in text.split(' '))


def ensure_stress(text):
    if not text:
        return text
    if has_stress(text):
        return text
    return ru_accent(text)


def stress_imperative(form, h):
    got = ru_accent(form)
    if got and '\u0301' in got:
        return got
    inf = ru_accent_word(h)
    got = apply_ordinal(strip_accents(form), stress_ordinal(inf))
    if got and '\u0301' in got:
        return got
    return ru_accent(form)


def imperative_pair(h, reflexive, s, pl):
    if h in IMPERATIVE_OVERRIDE:
        return IMPERATIVE_OVERRIDE[h]
    base = h[:-2] if reflexive else h
    if reflexive and base in IMPERATIVE_OVERRIDE:
        bs, bp = IMPERATIVE_OVERRIDE[base]
        return transfer(bs, s), transfer(bp, pl)
    singular = stress_imperative(s, h)
    plural = transfer(singular, pl) or stress_imperative(pl, h)
    return singular, plural


def transfer(template, target):
    target = strip_accents(target)
    if not target:
        return target
    if 'ё' in target.lower():
        return target
    got = apply_ordinal(target, stress_ordinal(template))
    if got and '\u0301' in got:
        return got
    return ru_accent(target)


def head(k):
    return k.split(' ', 1)[0]


def tail(k):
    parts = k.split(' ', 1)
    return parts[1] if len(parts) > 1 else ''


def strip_tail(form, t):
    if t and form.endswith(' ' + t):
        return form[:-(len(t) + 1)]
    return form


def strip_pronoun(form):
    return re.sub(r'^(я|ты|он/она́|он/она|он|она́|она|оно́|оно|мы|вы|они́|они)\s+', '', form.strip())


def normalize_pair(pair):
    if not pair:
        return pair
    return strip_accents(pair.split(' ', 1)[0])


def conjugation_of(lemma, tenses, t, aspect):
    if lemma in MIXED:
        return 'разноспрягаемое'
    if lemma in SPECIAL:
        return 'особое'
    forms = tenses.get('pres') if aspect == 'НСВ' else tenses.get('fut')
    if not forms or len(forms) < 2:
        return 'особое'
    second = strip_pronoun(strip_tail(strip_accents(forms[1]), t)).strip()
    if second.endswith(('ся', 'сь')):
        second = second[:-2]
    if second.endswith('ишь'):
        return '2-е'
    if second.endswith(('ешь', 'ёшь')):
        return '1-е'
    return 'особое'


def verb_parse(lemma, perf):
    cands = [p for p in m.parse(lemma) if 'INFN' in p.tag]
    if not cands:
        return None
    want = 'perf' if perf else 'impf'
    match = [p for p in cands if p.tag.aspect == want]
    return match[0] if match else cands[0]


def present_forms(p):
    d = {}
    for f in p.lexeme:
        t = f.tag
        if t.POS == 'VERB' and t.tense == 'pres' and t.person and t.number:
            d.setdefault((t.person, t.number), []).append(f.word)
    keys = [('1per', 'sing'), ('2per', 'sing'), ('3per', 'sing'),
            ('1per', 'plur'), ('2per', 'plur'), ('3per', 'plur')]
    return [d.get(k, [None])[0] for k in keys]


def past_forms(p):
    d = {}
    for f in p.lexeme:
        t = f.tag
        if t.POS == 'VERB' and t.tense == 'past':
            key = 'plur' if t.number == 'plur' else t.gender
            d.setdefault(key, []).append(f.word)
    return [d.get('masc', [None])[0], d.get('femn', [None])[0],
            d.get('neut', [None])[0], d.get('plur', [None])[0]]


def future_forms(p):
    d = {}
    for f in p.lexeme:
        t = f.tag
        if t.POS == 'VERB' and t.tense == 'futr' and t.person and t.number:
            d.setdefault((t.person, t.number), []).append(f.word)
    keys = [('1per', 'sing'), ('2per', 'sing'), ('3per', 'sing'),
            ('1per', 'plur'), ('2per', 'plur'), ('3per', 'plur')]
    return [d.get(k, [None])[0] for k in keys]


def imperative_forms(p, reflexive):
    sing = [f.word for f in p.lexeme if f.tag.POS == 'VERB' and f.tag.mood == 'impr' and f.tag.number == 'sing']
    one = set(f.word for f in p.lexeme
              if f.tag.POS == 'VERB' and f.tag.tense in ('pres', 'futr')
              and f.tag.number == 'plur' and f.tag.person == '1per')
    sing = [x for x in sing if x not in one]
    if not sing:
        return None, None
    s = sing[0]
    if reflexive:
        exp = s[:-2] + 'тесь' if s.endswith(('ся', 'сь')) else s + 'тесь'
    else:
        exp = s + 'те'
    plur = [f.word for f in p.lexeme if f.tag.POS == 'VERB' and f.tag.mood == 'impr' and f.tag.number == 'plur']
    # drop the 1st-person-plural hortative forms (поедемте, бросимте, ...)
    plur = [x for x in plur if not any(x == o + 'те' or (o.endswith(('ся', 'сь')) and x == o[:-2] + 'тесь') for o in one)]
    return s, (exp if exp in plur else (plur[0] if plur else None))


def participle_forms(p):
    res = {}
    for f in p.lexeme:
        t = f.tag
        if t.POS == 'PRTF' and t.voice == 'actv' and t.case == 'nomn' and t.number == 'sing' and t.gender == 'masc':
            res.setdefault(t.tense, f.word)
    return res


def derive_pres_participle(pres3):
    """Build the present active participle from the (kept) 3rd person plural."""
    if not pres3:
        return ''
    base = strip_accents(pres3)
    stressed = pres3
    refl = ''
    if base.endswith(('ся', 'сь')):
        refl = base[-2:]
        base = base[:-2]
        stressed = stressed[:-2]
    if base.endswith('ут'):
        stem, suf = base[:-2], 'ущий'
    elif base.endswith('ют'):
        stem, suf = base[:-2], 'ющий'
    elif base.endswith('ат'):
        stem, suf = base[:-2], 'ащий'
    elif base.endswith('ят'):
        stem, suf = base[:-2], 'ящий'
    else:
        return ''
    return transfer(stressed, stem + suf + refl)


def gerund_forms(p):
    d = {}
    for f in p.lexeme:
        if f.tag.POS == 'GRND':
            d.setdefault(f.tag.tense, []).append((f.word, str(f.tag)))
    out = {}
    for k, v in d.items():
        plain = [w for w, t in v if 'V-sh' not in t]
        out[k] = plain[0] if plain else v[0][0]
    return out


def best_existing(existing_list, i, t, new_head):
    if not existing_list or i >= len(existing_list):
        return None
    raw = existing_list[i]
    if not raw or raw.strip() in ('—', '-', ''):
        return None
    form = strip_tail(strip_pronoun(raw), t).strip()
    if form.endswith('!'):
        form = form[:-1].strip()
    if strip_accents(form) == new_head:
        return form
    if len(form) - len(new_head) == 1:
        a = strip_accents(form)
        for j in range(1, len(a)):
            if a[j] == a[j - 1] and a[:j] + a[j + 1:] == new_head:
                out = []
                bi = -1
                for ch in form:
                    if ch in ACCENTS:
                        out.append(ch)
                        continue
                    bi += 1
                    if bi == j:
                        continue
                    out.append(ch)
                return ''.join(out)
    return None


def past_stress(lemma_head, forms):
    base = lemma_head[:-2] if lemma_head.endswith(('ся', 'сь')) else lemma_head
    out = []
    for i, form in enumerate(forms):
        if not form:
            out.append('')
            continue
        form = strip_accents(form)
        if 'ё' in form.lower():
            out.append(form)
            continue
        accented = ru_accent_word(form)
        if accented and '\u0301' in accented:
            out.append(accented)
            continue
        if base in FULL_PAST_OVERRIDE:
            ov = FULL_PAST_OVERRIDE[base][i]
            out.append(ov + form[len(strip_accents(ov)):] if form.startswith(strip_accents(ov)) else form)
            continue
        if base in ENDING_STRESS and i != 0:
            out.append(apply_ordinal(form, len([c for c in form if c.lower() in VOWELS]) - 1))
            continue
        if base in MOBILE_FEM and i == 1:
            out.append(apply_ordinal(form, len([c for c in form if c.lower() in VOWELS]) - 1))
            continue
        inf = ru_accent_word(base)
        out.append(apply_ordinal(form, stress_ordinal(inf)) or form)
    return out


def dump_json(path, data):
    os.makedirs(os.path.dirname(path) or '.', exist_ok=True)
    with open(path, 'w', encoding='utf-8') as fh:
        json.dump(data, fh, ensure_ascii=False, indent=2)
        fh.write('\n')


def write_derived(data):
    base = os.path.dirname(OUT)
    irr = {k: v for k, v in data.items() if v.get('irregular')}
    second = {k: v for k, v in data.items() if k not in irr and v.get('conjugation') == '2-е'}
    first = {k: v for k, v in data.items() if k not in irr and k not in second}
    dump_json(os.path.join(base, 'by-group', 'irregular.json'), irr)
    dump_json(os.path.join(base, 'by-group', '2nd_conjugation.json'), second)
    dump_json(os.path.join(base, 'by-group', '1st_conjugation.json'), first)
    dump_json('shared/data/verbs-ru.json', data)
    print('derived:', len(first), '1st,', len(second), '2nd,', len(irr), 'irregular')


def main():
    src = json.load(open(SRC, encoding='utf-8'))
    out = {}
    issues = []
    for key, data in src.items():
        if key in DROP:
            continue
        lemma = RENAME.get(key, key)
        h = head(lemma)
        t = tail(lemma)
        old_tail = tail(key)
        if old_tail:
            for tense_key, forms in data.get('tenses', {}).items():
                if isinstance(forms, list):
                    data['tenses'][tense_key] = [
                        strip_tail(form, old_tail) if isinstance(form, str) else form
                        for form in forms
                    ]
        reflexive = h.endswith(('ся', 'сь'))
        aspect = data.get('aspect')
        if not aspect:
            aspect = 'СВ' if (data.get('group', '').startswith('Совершенный') or '(СВ)' in data.get('group', '')) else 'НСВ'
        perf = aspect == 'СВ'
        p = verb_parse(h, perf)
        if p is None:
            issues.append((lemma, 'no parse'))
            out[lemma] = data
            continue

        tenses = {}
        pres_new = present_forms(p)
        past_new = past_forms(p)
        fut_new = future_forms(p)
        if perf and not any(fut_new):
            # perfectives whose non-past forms are tagged as present by the analyser
            fut_new = present_forms(p)

        # ---- present (keep the human-verified COSYdictionary forms) ----
        if not perf:
            if lemma == 'быть':
                tenses['pres'] = []
            else:
                ex = data.get('tenses', {}).get('pres', [])
                pres = []
                pronouns = ['я', 'ты', 'он/она', 'мы', 'вы', 'они']
                for i in range(6):
                    raw = ex[i] if i < len(ex) else None
                    if raw:
                        form = strip_tail(raw, t)
                    else:
                        form = pres_new[i] or ''
                    form = re.sub(r'^(я|ты|он/она|он|она|мы|вы|они)\s+', '', form or '')
                    if form:
                        form = pronouns[i] + ' ' + ensure_stress(form)
                    pres.append(form)
                tenses['pres'] = [(x + (' ' + t if t and x else '')) for x in pres]
        align_second_plural(tenses.get('pres', []), lemma)

        # ---- past ----
        ex_past = data.get('tenses', {}).get('past', [])
        past_base = h[:-2] if h.endswith(('ся', 'сь')) else h
        special_past = past_base in FULL_PAST_OVERRIDE or past_base in MOBILE_FEM or past_base in ENDING_STRESS
        past_plain = []
        for i, f in enumerate(past_new):
            if not f:
                past_plain.append('')
                continue
            got = best_existing(ex_past, i, t, f)
            past_plain.append(got if got and has_stress(got) else '')
        stressed = past_stress(h, past_new)
        past = []
        for i, f in enumerate(past_new):
            if special_past:
                form = stressed[i] if i < len(stressed) and stressed[i] else ensure_stress(f or '')
            else:
                form = past_plain[i] or (stressed[i] if i < len(stressed) and stressed[i] else ensure_stress(f or ''))
            past.append(form + (' ' + t if t and form else ''))
        tenses['past'] = [
            ('он ' + past[0]).strip(), ('она ' + past[1]).strip(),
            ('оно ' + past[2]).strip(), ('они ' + past[3]).strip(),
        ]

        # ---- future ----
        if perf:
            if lemma in FUTURE_OVERRIDE:
                tenses['fut'] = list(FUTURE_OVERRIDE[lemma])
            else:
                fut = [ensure_stress(f) if f else '' for f in fut_new]
                fut = [x + (' ' + t if t and x else '') for x in fut]
                pronouns = ['я', 'ты', 'он/она', 'мы', 'вы', 'они']
                tenses['fut'] = [f'{pronouns[i]} {fut[i]}'.strip() for i in range(6)]
                align_second_plural(tenses['fut'], lemma)
        elif lemma == 'быть':
            tenses['fut'] = ['я бу́ду', 'ты бу́дешь', 'он/она бу́дет', 'мы бу́дем', 'вы бу́дете', 'они бу́дут']
        else:
            be = ['я бу́ду', 'ты бу́дешь', 'он/она бу́дет', 'мы бу́дем', 'вы бу́дете', 'они бу́дут']
            inf = ensure_stress(h) + (' ' + t if t else '')
            tenses['fut'] = [f'{b} {inf}' for b in be]

        # ---- conditional ----
        ph = [strip_pronoun(x) for x in tenses['past']]
        tenses['cond'] = [
            f'я бы {ph[0]}',
            f'ты бы {ph[0]}',
            f'он бы {ph[0]} / она бы {ph[1]}',
            f'мы бы {ph[3]}',
            f'вы бы {ph[3]}',
            f'они бы {ph[3]}',
        ]

        # ---- imperative ----
        if lemma in ('мочь', 'хотеть', 'ехать'):
            tenses['impv'] = ['—']
        else:
            s, pl = imperative_forms(p, reflexive)
            if s and pl:
                sf, pf = imperative_pair(h, reflexive, s, pl)
                tenses['impv'] = [f'{sf}' + (f' {t}' if t else '') + '!',
                                  f'{pf}' + (f' {t}' if t else '') + '!']
            else:
                tenses['impv'] = ['—']

        # ---- participles / gerunds ----
        prt = participle_forms(p)
        grd = gerund_forms(p)
        present_ref = strip_pronoun(tenses['pres'][5]) if not perf and tenses.get('pres') else None
        past_ref = strip_tail(strip_pronoun(tenses['past'][0]), t)
        part_pres = derive_pres_participle(present_ref) if present_ref else ''
        if lemma == 'мочь':
            part_pres = 'могу́щий'
        part_past = transfer(past_ref, prt['past']) if prt.get('past') and past_ref else ''
        ger_pres = ru_accent(grd['pres']) if (not perf and grd.get('pres')) else ''
        if h in GERUND_OVERRIDE:
            ger_past = GERUND_OVERRIDE[h][1]
        else:
            ger_past = transfer(past_ref, grd['past']) if grd.get('past') and past_ref else ''
        suffixes = (' ' + t) if t else ''
        tenses['part'] = [part_pres + suffixes if part_pres else '', part_past + suffixes if part_past else '']
        tenses['ger'] = [ger_pres + suffixes if ger_pres else '', ger_past + suffixes if ger_past else '']

        # ---- group label ----
        conjugation = conjugation_of(lemma, tenses, t, aspect)
        group = f'{CONJ_LABEL[conjugation]} ({aspect})'

        override = META_OVERRIDE.get(lemma, {})
        raw_pair = data.get('pair_infinitive') or data.get('pair')
        new = {
            'aspect': aspect,
            'conjugation': conjugation,
            'group': group,
            'pair': normalize_pair(data.get('pair')),
            'level': data.get('level', 'A1'),
            'definition': override.get('definition', data.get('definition', '')),
            'antonyms': data.get('antonyms', []),
            'tenses': tenses,
        }
        if raw_pair and raw_pair != '—':
            new['pair_infinitive'] = ensure_stress(raw_pair.split(' ', 1)[0])
        usage_hint = override.get('usage_hint', data.get('usage_hint'))
        if usage_hint:
            new['usage_hint'] = usage_hint
        if lemma == 'быть':
            new['grammar_rule'] = 'У глагола быть нет форм настоящего времени; в настоящем времени употребляется форма «есть».'
        elif data.get('grammar_rule'):
            new['grammar_rule'] = data['grammar_rule'].replace('REMEMBER:', 'ЗАПОМНИТЕ:')
        new['infinitive'] = ensure_stress(lemma)
        new['irregular'] = bool(conjugation in ('разноспрягаемое', 'особое') or data.get('irregular', False))
        out[lemma] = new

    dump_json(OUT, out)
    write_derived(out)
    print('wrote', OUT, 'entries', len(out), 'issues', len(issues))
    for x in issues[:20]:
        print(' ', x)


if __name__ == '__main__':
    main()
