'use strict';

// Hand-curated families for languages whose derivation is not a simple
// concatenative prefix, or whose dataset is too small for the automatic
// detector. Every member must exist in the canonical verb dataset; the
// builder rejects a seed that points at a missing key.
module.exports = {
  ba: [
    {
      base: 'булыу',
      members: [
        { verb: 'булыу' },
        { verb: 'эйә булыу', relation: 'compound', affix: 'эйә +' },
        { verb: 'кәрәк булыу', relation: 'compound', affix: 'кәрәк +' },
        { verb: 'тиеш булыу', relation: 'compound', affix: 'тиеш +' },
        { verb: 'мәжбүр булыу', relation: 'compound', affix: 'мәжбүр +' },
        { verb: 'булдырыу', relation: 'suffix', affix: '-дыр' }
      ]
    },
    {
      base: 'итеү',
      members: [
        { verb: 'итеү' },
        { verb: 'хис итеү', relation: 'compound', affix: 'хис +' },
        { verb: 'ҡарар итеү', relation: 'compound', affix: 'ҡарар +' },
        { verb: 'сарф итеү', relation: 'compound', affix: 'сарф +' },
        { verb: 'әрәм итеү', relation: 'compound', affix: 'әрәм +' },
        { verb: 'ярҙам итеү', relation: 'compound', affix: 'ярҙам +' }
      ]
    },
    {
      base: 'биреү',
      members: [
        { verb: 'биреү' },
        { verb: 'һөйләп биреү', relation: 'compound', affix: 'һөйләп +' },
        { verb: 'яуап биреү', relation: 'compound', affix: 'яуап +' }
      ]
    },
    {
      base: 'алыу',
      members: [
        { verb: 'алыу' },
        { verb: 'һатып алыу', relation: 'compound', affix: 'һатып +' }
      ]
    },
    {
      base: 'һөйләү',
      members: [
        { verb: 'һөйләү' },
        { verb: 'һөйләшеү', relation: 'suffix', affix: '-ш' }
      ]
    },
    {
      base: 'яратыу',
      members: [
        { verb: 'яратыу' },
        { verb: 'яратмау', relation: 'negative', affix: '-ма' }
      ]
    },
    {
      base: 'килешеү',
      members: [
        { verb: 'килешеү' },
        { verb: 'килешмәү', relation: 'negative', affix: '-мә' }
      ]
    }
  ],
  tt: [
    {
      base: 'булу',
      members: [
        { verb: 'булу' },
        { verb: 'ия булу', relation: 'compound', affix: 'ия +' },
        { verb: 'кирәк булу', relation: 'compound', affix: 'кирәк +' },
        { verb: 'тиеш булу', relation: 'compound', affix: 'тиеш +' },
        { verb: 'мәҗбүр булу', relation: 'compound', affix: 'мәҗбүр +' },
        { verb: 'булдыру', relation: 'suffix', affix: '-дыр' }
      ]
    },
    {
      base: 'итеү',
      members: [
        { verb: 'итеү' },
        { verb: 'хис итү', relation: 'compound', affix: 'хис +' },
        { verb: 'карар итү', relation: 'compound', affix: 'карар +' },
        { verb: 'сарф итү', relation: 'compound', affix: 'сарф +' }
      ]
    },
    {
      base: 'бирү',
      members: [
        { verb: 'бирү' },
        { verb: 'сөйләп бирү', relation: 'compound', affix: 'сөйләп +' },
        { verb: 'җавап бирү', relation: 'compound', affix: 'җавап +' }
      ]
    },
    {
      base: 'алу',
      members: [
        { verb: 'алу' },
        { verb: 'сатып алу', relation: 'compound', affix: 'сатып +' }
      ]
    },
    {
      base: 'сөйләү',
      members: [
        { verb: 'сөйләү' },
        { verb: 'сөйләшү', relation: 'suffix', affix: '-ш' }
      ]
    },
    {
      base: 'ярату',
      members: [
        { verb: 'ярату' },
        { verb: 'яратмау', relation: 'negative', affix: '-ма' }
      ]
    },
    {
      base: 'килешү',
      members: [
        { verb: 'килешү' },
        { verb: 'килешмәү', relation: 'negative', affix: '-мә' }
      ]
    }
  ],
  cv: [
    {
      base: 'пулни',
      members: [
        { verb: 'пулни' },
        { verb: 'кирлĕ пулни', relation: 'compound', affix: 'кирлĕ +' },
        { verb: 'тивĕç пулни', relation: 'compound', affix: 'тивĕç +' },
        { verb: 'уласси пулни', relation: 'compound', affix: 'уласси +' }
      ]
    },
    {
      base: 'туни',
      members: [
        { verb: 'туни' },
        { verb: 'туса кăларни', relation: 'compound', affix: 'туса +' }
      ]
    },
    {
      base: 'кални',
      members: [
        { verb: 'кални' },
        { verb: 'калав', relation: 'variant' },
        { verb: 'калаçни', relation: 'suffix', affix: '-ç' },
        { verb: 'каласа парни', relation: 'compound', affix: 'каласа +' }
      ]
    },
    {
      base: 'кăмăллани',
      members: [
        { verb: 'кăмăллани' },
        { verb: 'кăмăлламанни', relation: 'negative', affix: '-манни' }
      ]
    },
    {
      base: 'килĕшни',
      members: [
        { verb: 'килĕшни' },
        { verb: 'килĕшменни', relation: 'negative', affix: '-менни' }
      ]
    },
    {
      base: 'тăкаклани',
      members: [
        { verb: 'тăкаклани' },
        { verb: 'ахаль тăкаклани', relation: 'compound', affix: 'ахаль +' }
      ]
    }
  ],
  hy: [
    {
      base: 'սիրել',
      members: [
        { verb: 'սիրել' },
        { verb: 'չսիրել', relation: 'negative', affix: 'չ-' }
      ]
    },
    {
      base: 'համաձայնել',
      members: [
        { verb: 'համաձայնել' },
        { verb: 'չհամաձայնել', relation: 'negative', affix: 'չ-' }
      ]
    },
    {
      base: 'իմանալ',
      members: [
        { verb: 'իմանալ' },
        { verb: 'իմացվել', relation: 'passive', affix: '-վել' }
      ]
    },
    {
      base: 'ունենալ',
      members: [
        { verb: 'ունենալ' },
        { verb: 'կարիք ունենալ', relation: 'compound', affix: 'կարիք +' }
      ]
    },
    {
      base: 'լինել',
      members: [
        { verb: 'լինել' },
        { verb: 'ստիպված լինել', relation: 'compound', affix: 'ստիպված +' }
      ]
    },
    {
      base: 'գալ',
      members: [
        { verb: 'գալ' },
        { verb: 'դուր գալ', relation: 'compound', affix: 'դուր +' }
      ]
    }
  ],
  br: [
    {
      base: 'bezañ',
      members: [
        { verb: 'bezañ' },
        { verb: 'bout', relation: 'variant' },
        { verb: 'a-du bezañ', relation: 'compound', affix: 'a-du +' },
        { verb: 'enep bezañ', relation: 'compound', affix: 'enep +' }
      ]
    },
    {
      base: 'kaout',
      members: [
        { verb: 'kaout' },
        { verb: 'ezhomm kaout', relation: 'compound', affix: 'ezhomm +' }
      ]
    },
    {
      base: 'plijout',
      members: [
        { verb: 'plijout' },
        { verb: 'fallplijout', relation: 'prefix', affix: 'fall-' }
      ]
    },
    {
      base: 'dispign',
      members: [
        { verb: 'dispign' },
        { verb: 'dispignout', relation: 'variant' },
        { verb: 'gwallzispign', relation: 'prefix', affix: 'gwall-' }
      ]
    },
    {
      base: 'karet',
      members: [
        { verb: 'karet' },
        { verb: 'karout', relation: 'variant' }
      ]
    },
    {
      base: 'laret',
      members: [
        { verb: 'laret' },
        { verb: 'lavaret', relation: 'variant' }
      ]
    },
    {
      base: 'fellout',
      members: [
        { verb: 'fellout' },
        { verb: 'follout', relation: 'variant' }
      ]
    },
    {
      base: 'komz',
      members: [
        { verb: 'komz' },
        { verb: 'kaozeal', relation: 'variant' }
      ]
    },
    {
      base: 'sellout',
      members: [
        { verb: 'sellout' },
        { verb: 'sellet', relation: 'variant' }
      ]
    },
    {
      base: 'brenañ',
      members: [
        { verb: 'brenañ' },
        { verb: 'prenañ', relation: 'variant' }
      ]
    }
  ],
  el: [
    {
      base: 'κουράζομαι',
      members: [
        { verb: 'κουράζομαι' },
        { verb: 'ξεκουράζομαι', relation: 'prefix', affix: 'ξε-' }
      ]
    },
    {
      base: 'πλένω',
      members: [
        { verb: 'πλένω' },
        { verb: 'πλένομαι', relation: 'passive', affix: '-μαι' }
      ]
    },
    {
      base: 'ντύνω',
      members: [
        { verb: 'ντύνω' },
        { verb: 'ντύνομαι', relation: 'passive', affix: '-μαι' }
      ]
    },
    {
      base: 'ακούω',
      members: [
        { verb: 'ακούω' },
        { verb: 'ακούγομαι', relation: 'passive', affix: '-γομαι' }
      ]
    },
    {
      base: 'βλέπω',
      members: [
        { verb: 'βλέπω' },
        { verb: 'βλέπομαι', relation: 'passive', affix: '-ομαι' }
      ]
    },
    {
      base: 'αγαπάω',
      members: [
        { verb: 'αγαπάω' },
        { verb: 'αγαπώ', relation: 'variant' }
      ]
    },
    {
      base: 'απαντάω',
      members: [
        { verb: 'απαντάω' },
        { verb: 'απαντώ', relation: 'variant' }
      ]
    },
    {
      base: 'περπατάω',
      members: [
        { verb: 'περπατάω' },
        { verb: 'περπατώ', relation: 'variant' }
      ]
    },
    {
      base: 'ξεχνάω',
      members: [
        { verb: 'ξεχνάω' },
        { verb: 'ξεχνώ', relation: 'variant' }
      ]
    }
  ],
  pt: [
    {
      base: 'concordar',
      members: [
        { verb: 'concordar' },
        { verb: 'discordar', relation: 'opposite', affix: 'dis-' }
      ]
    }
  ],
  ru: [
    {
      base: 'считать',
      members: [
        { verb: 'считать' },
        { verb: 'посчитать', relation: 'prefix', affix: 'по-' }
      ]
    },
    {
      base: 'есть',
      members: [
        { verb: 'есть' },
        { verb: 'съесть', relation: 'prefix', affix: 'съ-' }
      ]
    },
    {
      base: 'говорить',
      members: [
        { verb: 'говорить' },
        { verb: 'разговаривать', relation: 'related', affix: 'раз-' }
      ]
    }
  ],
  ka: [
    { base: 'წერს', members: [{ verb: 'წერს' }, { verb: 'წერა', relation: 'noun', affix: 'სახელზმნა', clickable: false }] },
    { base: 'ლაპარაკობს', members: [{ verb: 'ლაპარაკობს' }, { verb: 'ლაპარაკი', relation: 'noun', affix: 'სახელზმნა', clickable: false }] },
    { base: 'ფიქრობს', members: [{ verb: 'ფიქრობს' }, { verb: 'ფიქრი', relation: 'noun', affix: 'სახელზმნა', clickable: false }] },
    { base: 'იცის', members: [{ verb: 'იცის' }, { verb: 'ცოდნა', relation: 'noun', affix: 'სახელზმნა', clickable: false }] },
    { base: 'უყვარს', members: [{ verb: 'უყვარს' }, { verb: 'ყვარება', relation: 'noun', affix: 'სახელზმნა', clickable: false }] },
    { base: 'უნდა', members: [{ verb: 'უნდა' }, { verb: 'ნდომა', relation: 'noun', affix: 'სახელზმნა', clickable: false }] },
    { base: 'მიდის', members: [{ verb: 'მიდის' }, { verb: 'სვლა', relation: 'noun', affix: 'სახელზმნა', clickable: false }] },
    { base: 'შეუძლია', members: [{ verb: 'შეუძლია' }, { verb: 'შეძლება', relation: 'noun', affix: 'სახელზმნა', clickable: false }] },
    { base: 'აკეთებს', members: [{ verb: 'აკეთებს' }, { verb: 'კეთება', relation: 'noun', affix: 'სახელზმნა', clickable: false }] },
    { base: 'ესმის', members: [{ verb: 'ესმის' }, { verb: 'გაგება', relation: 'noun', affix: 'სახელზმნა', clickable: false }] },
    { base: 'ამბობს', members: [{ verb: 'ამბობს' }, { verb: 'თქმა', relation: 'noun', affix: 'სახელზმნა', clickable: false }] },
    { base: 'უყურებს', members: [{ verb: 'უყურებს' }, { verb: 'ყურება', relation: 'noun', affix: 'სახელზმნა', clickable: false }] },
    { base: 'ეკითხება', members: [{ verb: 'ეკითხება' }, { verb: 'კითხვა', relation: 'noun', affix: 'სახელზმნა', clickable: false }] },
    { base: 'პასუხობს', members: [{ verb: 'პასუხობს' }, { verb: 'პასუხი', relation: 'noun', affix: 'სახელზმნა', clickable: false }] },
    { base: 'იღებს', members: [{ verb: 'იღებს' }, { verb: 'აღება', relation: 'noun', affix: 'სახელზმნა', clickable: false }] },
    { base: 'აძლევს', members: [{ verb: 'აძლევს' }, { verb: 'მიცემა', relation: 'noun', affix: 'სახელზმნა', clickable: false }] },
    { base: 'ცხოვრობს', members: [{ verb: 'ცხოვრობს' }, { verb: 'ცხოვრება', relation: 'noun', affix: 'სახელზმნა', clickable: false }] },
    { base: 'უსმენს', members: [{ verb: 'უსმენს' }, { verb: 'სმენა', relation: 'noun', affix: 'სახელზმნა', clickable: false }] },
    { base: 'ხარჯავს', members: [{ verb: 'ხარჯავს' }, { verb: 'ხარჯვა', relation: 'noun', affix: 'სახელზმნა', clickable: false }] },
    { base: 'ფლანგავს', members: [{ verb: 'ფლანგავს' }, { verb: 'ფლანგვა', relation: 'noun', affix: 'სახელზმნა', clickable: false }] },
    { base: 'მუშაობს', members: [{ verb: 'მუშაობს' }, { verb: 'მუშაობა', relation: 'noun', affix: 'სახელზმნა', clickable: false }] },
    { base: 'სწავლობს', members: [{ verb: 'სწავლობს' }, { verb: 'სწავლა', relation: 'noun', affix: 'სახელზმნა', clickable: false }] },
    { base: 'იხდის', members: [{ verb: 'იხდის' }, { verb: 'გადახდა', relation: 'noun', affix: 'სახელზმნა', clickable: false }] },
    { base: 'ყიდულობს', members: [{ verb: 'ყიდულობს' }, { verb: 'ყიდვა', relation: 'noun', affix: 'სახელზმნა', clickable: false }] },
    { base: 'ახსოვს', members: [{ verb: 'ახსოვს' }, { verb: 'ხსოვნა', relation: 'noun', affix: 'სახელზმნა', clickable: false }] },
    { base: 'ივიწყებს', members: [{ verb: 'ივიწყებს' }, { verb: 'დავიწყება', relation: 'noun', affix: 'სახელზმნა', clickable: false }] },
    { base: 'გრძნობს', members: [{ verb: 'გრძნობს' }, { verb: 'გრძნობა', relation: 'noun', affix: 'სახელზმნა', clickable: false }] },
    { base: 'ეთანხმება', members: [{ verb: 'ეთანხმება' }, { verb: 'დათანხმება', relation: 'noun', affix: 'სახელზმნა', clickable: false }] }
  ],
};
