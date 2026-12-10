(function () {
    function clean(text) {
        return String(text || '')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/\s*\/\s*.*$/, '')
            .trim();
    }

    function speak(text, lang) {
        const phrase = clean(text);
        if (!phrase || !('speechSynthesis' in window) || typeof window.SpeechSynthesisUtterance === 'undefined') {
            return false;
        }
        const utterance = new window.SpeechSynthesisUtterance(phrase);
        utterance.lang = lang || 'ru-RU';
        utterance.rate = 0.9;
        const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
        const voice = voices.find((item) => item.lang && item.lang.toLowerCase().startsWith('ru'));
        if (voice) utterance.voice = voice;
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(utterance);
        return true;
    }

    document.addEventListener('click', (event) => {
        const button = event.target && typeof event.target.closest === 'function' ? event.target.closest('[data-speak]') : null;
        if (!button) return;
        speak(button.dataset.speak, button.dataset.speakLang);
    });

    window.COSYSpeech = { speak };
})();
