(function() {
    'use strict';

    /**
     * COSYlanguages ecosystem Cross-Domain Single Sign-On (SSO) Handler
     * Restores user session from URL hash parameters (#access_token=...&refresh_token=...)
     * and appends token transfers when navigating ecosystem subdomains.
     */

    /**
     * Origins that may receive the user's session tokens when a link is clicked.
     * Matching is by exact origin (scheme + host + port) — never by substring — because a URL that merely
     * *contains* "cosylanguages" (e.g. https://evil.example/cosylanguages) must not get a refresh token.
     * Extend with window.COSY_SSO_ALLOWED_ORIGINS = ['https://learn.example.org'] (set before this script).
     */
    const DEFAULT_ALLOWED_ORIGINS = ['https://cosylanguages.github.io'];

    function isAllowedTarget(href) {
        let url;
        try {
            url = new URL(href, window.location.href);
        } catch (e) {
            return false;
        }
        if (url.username || url.password) return false;
        const extra = Array.isArray(window.COSY_SSO_ALLOWED_ORIGINS) ? window.COSY_SSO_ALLOWED_ORIGINS : [];
        if (DEFAULT_ALLOWED_ORIGINS.concat(extra).indexOf(url.origin) !== -1) return true;
        // Local development only: same-origin localhost links.
        const isLocal = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
        return isLocal && url.origin === window.location.origin;
    }

    /**
     * Resolves and caches a singleton Supabase client instance.
     * @returns {Object|null} Supabase client instance or null.
     */
    function getSupabaseClient() {
        if (window.supabaseClient && window.supabaseClient.auth) {
            return window.supabaseClient;
        }
        if (window.supabase && window.supabase.auth && typeof window.supabase.auth.getSession === 'function') {
            window.supabaseClient = window.supabase;
            return window.supabaseClient;
        }
        if (window.supabase && typeof window.supabase.createClient === 'function') {
            const url = window.COSY_SUPABASE_URL;
            const anonKey = window.COSY_SUPABASE_ANON_KEY;
            if (url && anonKey) {
                try {
                    window.supabaseClient = window.supabase.createClient(url, anonKey, {
                        auth: { storageKey: 'cosy-auth', persistSession: true, autoRefreshToken: true }
                    });
                    return window.supabaseClient;
                } catch (e) {
                    console.warn('COSY SSO: Could not create Supabase client', e);
                }
            }
        }
        return null;
    }

    /**
     * Handles restoring user session from URL hash tokens (#access_token=...&refresh_token=...).
     * @returns {Promise<void>}
     */
    async function handleSSOHash() {
        if (!window.location.hash || !window.location.hash.includes('access_token')) {
            return;
        }

        const client = getSupabaseClient();
        if (!client || !client.auth) return;

        try {
            const hashStr = window.location.hash.replace(/^#/, '');
            const params = new URLSearchParams(hashStr);
            const accessToken = params.get('access_token');
            const refreshToken = params.get('refresh_token');

            if (accessToken && refreshToken) {
                const { data, error } = await client.auth.setSession({
                    access_token: accessToken,
                    refresh_token: refreshToken
                });

                if (error) {
                    console.warn('COSY SSO: Failed to restore session via setSession:', error.message || error);
                } else {
                    console.log('COSY SSO: Session successfully restored from hash tokens.');
                    window.dispatchEvent(new CustomEvent('cosy:auth:changed', { detail: { session: data?.session } }));
                }

                // Seamlessly clean hash fragment from URL bar
                if (window.history && window.history.replaceState) {
                    const cleanUrl = window.location.pathname + window.location.search;
                    window.history.replaceState(null, document.title, cleanUrl);
                } else {
                    window.location.hash = '';
                }
            }
        } catch (err) {
            console.error('COSY SSO: Error handling SSO hash fragment:', err);
        }
    }

    function setupEcosystemLinkInterception() {
        document.addEventListener('click', async function(e) {
            const link = e.target.closest && e.target.closest('a[href]');
            if (!link || !link.href || !isAllowedTarget(link.href)) return;

            const client = getSupabaseClient();
            if (!client || !client.auth) return;

            try {
                let session = null;
                if (typeof client.auth.getSession === 'function') {
                    const { data } = await client.auth.getSession();
                    session = data?.session;
                } else if (typeof client.auth.session === 'function') {
                    session = client.auth.session();
                }

                if (session && session.access_token && session.refresh_token) {
                    const targetUrl = new URL(link.href, window.location.origin);
                    const hashParams = new URLSearchParams(targetUrl.hash.replace(/^#/, ''));
                    hashParams.set('access_token', session.access_token);
                    hashParams.set('refresh_token', session.refresh_token);
                    targetUrl.hash = hashParams.toString();

                    link.href = targetUrl.toString();
                }
            } catch (err) {
                console.warn('COSY SSO: Link interception notice:', err);
            }
        }, true);
    }

    function init() {
        handleSSOHash();
        setupEcosystemLinkInterception();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    window.COSY_SSO = {
        getSupabaseClient: getSupabaseClient,
        handleSSOHash: handleSSOHash,
        isAllowedTarget: isAllowedTarget
    };

})();
