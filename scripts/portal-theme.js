// Use the same preference as the Teacher Giu home page, before the first paint.
(() => {
    const root = document.documentElement;
    function apply(value) {
        const dark = value === 'dark';
        root.dataset.theme = dark ? 'dark' : 'light';
        for (const button of document.querySelectorAll('.theme-toggle')) {
            button.setAttribute('aria-pressed', String(dark));
            button.title = dark ? 'Switch to light mode' : 'Switch to dark mode';
        }
    }
    function restore() {
        try { apply(localStorage.getItem('theme')); }
        catch { apply(root.dataset.theme); }
    }
    restore();
    document.addEventListener('DOMContentLoaded', () => {
        for (const host of document.querySelectorAll('.login-card, .sidebar-brand')) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'theme-toggle';
            button.setAttribute('aria-label', 'Dark mode');
            button.innerHTML = `<svg viewBox="0 0 24 24" width="21" height="21" fill="none"
                stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path class="moon" d="M20.7 14A9 9 0 0 1 10 3.3 9 9 0 1 0 20.7 14Z"/>
                <g class="sun"><circle cx="12" cy="12" r="4"/>
                <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></g>
            </svg>`;
            button.onclick = () => {
                apply(root.dataset.theme === 'dark' ? 'light' : 'dark');
                try { localStorage.setItem('theme', root.dataset.theme); }
                catch { /* The current page still supports switching with storage disabled. */ }
            };
            host.append(button);
        }
        apply(root.dataset.theme);
    });
    window.addEventListener('storage', event => {
        if (event.key === 'theme' || event.key === null) restore();
    });
    window.addEventListener('pageshow', restore);
})();
