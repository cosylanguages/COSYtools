<!DOCTYPE html>
<html lang="{{LANG}}">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{{TITLE}}</title>
    <meta name="description" content="{{DESCRIPTION}}">
    <link rel="canonical" href="https://cosylanguages.github.io/COSYtools/tools/{{LANG}}/index.html">
    <meta property="og:title" content="{{TITLE}}">
    <meta property="og:description" content="{{DESCRIPTION}}">
    <meta property="og:url" content="https://cosylanguages.github.io/COSYtools/tools/{{LANG}}/index.html">
    <meta property="og:type" content="website">
    <meta property="og:locale" content="{{OG_LOCALE}}">
    <meta name="twitter:card" content="summary">
    <meta name="twitter:title" content="{{TITLE}}">
    <meta name="twitter:description" content="{{DESCRIPTION}}">
    <link rel="icon" href="../../shared/images/cosylanguages-192.png" type="image/png" sizes="192x192">
    <link rel="manifest" href="manifest.json">
    <link rel="apple-touch-icon" href="../../shared/images/pwa/apple-touch-icon.png">
    <meta name="theme-color" content="#0ABBB5">

    <script src="../../shared/js/cosy-theme.js"></script>
    <link rel="stylesheet" href="../../shared/css/fonts.css">
    <link rel="stylesheet" href="../../shared/css/cosy-tokens.css">
    <link rel="stylesheet" href="../../shared/css/tokens.css">
    <link rel="stylesheet" href="../../shared/css/base.css">
    <link rel="stylesheet" href="../../shared/css/components.css">
    <link rel="stylesheet" href="../../shared/css/language-app.css">
    <link rel="stylesheet" href="../../shared/vendor/ecosystem-strip.css?v=20261202-3">
    <script src="../../shared/vendor/ecosystem-strip.js" defer></script>
    <script src="../../shared/js/sw-register.js" defer></script>
</head>
<body data-product="professional" data-language-app="{{LANG}}">
    {{STRIP}}

    <header class="la-header">
        <div class="la-header-inner">
            <a class="la-brand" href="./">
                <img class="la-brand-mark" src="../../shared/images/cosylanguages-192.png" alt="" width="38" height="38">
                <span class="la-brand-text">
                    <strong>COSY {{NATIVE}}</strong>
                    <small>{{NATIVE}} · Wörterbuch &amp; Grammatik</small>
                </span>
            </a>
            <nav class="la-header-actions" aria-label="App-Aktionen">
                <button type="button" class="la-btn la-btn-ghost" id="la-install" hidden>App installieren</button>
                <a class="la-btn la-btn-ghost" href="../../index.html?lang={{LANG}}">Alle Tools</a>
            </nav>
        </div>
    </header>

    <main class="la-main">
        <section class="la-hero" aria-labelledby="la-hero-title">
            <p class="la-kicker">Wörterbuch · Grammatik · Übung</p>
            <h1 id="la-hero-title">Ein Wort eintippen.<br>Die ganze Karte sehen.</h1>
            <p class="la-lede">Suche ein Wort, eine Form oder einen Anfang. Die Karte verbindet Bedeutung, Beispiele und die passenden Grammatikwerkzeuge.</p>

            <div class="la-search-wrap">
                <label class="la-sr-only" for="la-search">Wort suchen</label>
                <input id="la-search" class="la-search" type="search" inputmode="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Haus, Häuser, ging …" aria-describedby="la-status" autofocus>
                <p id="la-status" class="la-status" role="status" aria-live="polite">Wörterbuch wird geladen …</p>
            </div>

            <ul id="la-results" class="la-results" aria-label="Suchergebnisse"></ul>

            <div class="la-shortcuts" aria-label="Schnellzugriff">
                <span class="la-shortcut-label">Schnell:</span>
                <button type="button" class="la-chip" data-la-query="Haus">Haus</button>
                <button type="button" class="la-chip" data-la-query="gehen">gehen</button>
                <button type="button" class="la-chip" data-la-query="sein">sein</button>
                <button type="button" class="la-chip" data-la-query="Häuser">Häuser</button>
            </div>

            <div class="la-recent" id="la-recent-wrap" hidden>
                <p class="la-shortcut-label">Zuletzt angesehen</p>
                <ul class="la-results" id="la-recent"></ul>
            </div>
        </section>

        <section id="la-card" class="la-card" hidden tabindex="-1" aria-labelledby="la-card-word">
            <div class="la-card-head">
                <div>
                    <p class="la-card-kicker" id="la-card-kicker"></p>
                    <h2 class="la-card-word" id="la-card-word"></h2>
                    <p class="la-card-meta" id="la-card-meta"></p>
                </div>
                <button type="button" class="la-save" id="la-save" aria-pressed="false" aria-label="Wort merken">☆</button>
            </div>
            <p class="la-transcription" id="la-transcription"></p>
            <div class="la-card-body">
                <section class="la-card-section" aria-labelledby="la-definitions-title">
                    <h3 id="la-definitions-title">Bedeutung</h3>
                    <div id="la-definitions"></div>
                </section>
                <section class="la-card-section" aria-labelledby="la-examples-title">
                    <h3 id="la-examples-title">Beispiele</h3>
                    <div id="la-examples"></div>
                </section>
                <section class="la-card-section" id="la-grammar-section" aria-labelledby="la-grammar-title">
                    <h3 id="la-grammar-title">Grammatik</h3>
                    <div id="la-grammar"></div>
                </section>
                <section class="la-card-section" id="la-related-section" aria-labelledby="la-related-title">
                    <h3 id="la-related-title">Verwandt</h3>
                    <div id="la-related"></div>
                </section>
            </div>
            <div class="la-card-actions" id="la-card-actions"></div>
        </section>

        <section class="la-section" aria-labelledby="la-tools-title">
            <div class="la-section-head">
                <div>
                    <p class="la-kicker">Werkzeuge</p>
                    <h2 id="la-tools-title">Grammatik für Deutsch</h2>
                </div>
                <a class="la-text-link" href="../../index.html?lang={{LANG}}">Alle Werkzeuge ansehen →</a>
            </div>
            <div class="la-tool-grid">
{{TOOLS}}
            </div>
        </section>

        <section class="la-section" aria-labelledby="la-practice-title">
            <div class="la-practice-card">
                <div>
                    <p class="la-kicker">Übung</p>
                    <h2 id="la-practice-title">Fünf Minuten Deutsch</h2>
                    <p>Öffne eine Karte und übe die Formen, die du gerade siehst. Die vollständigen Übungen bleiben in den Werkzeugen.</p>
                </div>
                <div class="la-practice-actions">
                    <a class="la-btn la-btn-primary" href="konjugation/">Konjugation üben</a>
                    <a class="la-btn la-btn-ghost" href="../../practice/index.html">Übungsbereich</a>
                </div>
            </div>
        </section>

        <section class="la-section la-meta" aria-label="Datenstand">
            <p>{{COUNT}} Einträge · Stand {{GENERATED}} · Quelle: COSYdata {{SOURCE_COMMIT}}</p>
        </section>
    </main>

    {{FOOTER}}

    <script src="../../shared/js/shell.js" defer></script>
    <script src="../../shared/js/language-app.js" defer></script>
</body>
</html>
