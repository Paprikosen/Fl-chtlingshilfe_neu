// Flow: language -> residence status group -> filtered topics.
// All texts come from content/ui.json and content/topics.json.

const LANGS = {
    de: { name: 'Deutsch', dir: 'ltr' },
    uk: { name: 'Українська', dir: 'ltr' },
    en: { name: 'English', dir: 'ltr' },
    ar: { name: 'العربية', dir: 'rtl' }
};
const FALLBACK_LANG = 'de';
const STORAGE_KEY = 'morsbach-guide';

const state = { lang: null, group: null };
let ui = {};
let data = { groups: [], topics: [] };

const $ = id => document.getElementById(id);

// Returns the text for the current language, falling back to German.
function pick(obj) {
    if (!obj) return { text: '', fallback: false };
    if (obj[state.lang] != null) return { text: obj[state.lang], fallback: false };
    return { text: obj[FALLBACK_LANG] ?? '', fallback: true };
}
const tr = key => pick(ui[key]).text;

// --- State persistence (URL first, then localStorage) ---
// The residence status is sensitive, so it stays out of the URL and thus out of server logs:
// the history entry and localStorage keep it. A link with ?group= still works and is cleaned up.

function loadState(useSaved) {
    const params = new URLSearchParams(location.search);
    let saved = {};
    if (useSaved) try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; } catch (e) {}
    const lang = params.get('lang') || saved.lang;
    const group = params.get('group') || history.state?.group || saved.group;
    state.lang = Object.hasOwn(LANGS, lang ?? '') ? lang : null;
    state.group = data.groups.some(g => g.id === group) ? group : null;
}

function saveState(addToHistory) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
    const params = new URLSearchParams();
    if (state.lang) params.set('lang', state.lang);
    history[addToHistory ? 'pushState' : 'replaceState']({ group: state.group }, '', '?' + params.toString());
}

// A new step gets its own history entry, so the phone's back button goes to the previous step.
function go() {
    saveState(true);
    route();
}

// --- Rendering ---

function applyLanguage() {
    document.documentElement.lang = state.lang || FALLBACK_LANG;
    document.documentElement.dir = state.lang ? LANGS[state.lang].dir : 'ltr';
}

// Simple line icons, one per group id (24x24 viewBox, drawn with strokes).
const ICONS = {
    // Round flag; own fills override the line style, the outline follows the text colour.
    ukraine: '<path d="M3 12a9 9 0 0 1 18 0z" fill="#338AF3" stroke="none"/><path d="M3 12a9 9 0 0 0 18 0z" fill="#FFDA44" stroke="none"/><circle cx="12" cy="12" r="9" stroke-width="1"/>',
    asyl: '<path d="M7 3h8l4 4v14H7z"/><path d="M15 3v4h4"/><circle cx="13" cy="15" r="3"/><path d="M13 13.5V15l1 1"/>',
    duldung: '<path d="M7 3h8l4 4v14H7z"/><path d="M15 3v4h4"/><path d="M11 13v5M15 13v5"/>',
    erlaubnis: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M6 16c.6-1.5 2-2 3-2s2.400.5 3 2"/><path d="M15 10h3M15 13h3"/>',
    unsure: '<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.400-1 .900-1 1.700"/><circle cx="12" cy="17" r=".5"/>'
};

function iconEl(id) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'choice-icon');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = ICONS[id] || '';
    return svg;
}

function choice(title, hint, onClick, iconId) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'choice';
    const text = document.createElement('span');
    text.className = 'choice-text';
    const strong = document.createElement('strong');
    strong.textContent = title;
    text.append(strong);
    if (hint) {
        const small = document.createElement('small');
        small.textContent = hint;
        text.append(small);
    }
    if (iconId) b.append(iconEl(iconId));
    b.append(text);
    b.addEventListener('click', onClick);
    return b;
}

// Progress dots for the two selection steps; language neutral "1 / 2".
function showProgress(step) {
    $('progress').hidden = !step;
    if (!step) return;
    $('progress-text').textContent = step + ' / 2';
    $('progress').querySelectorAll('.dot').forEach((d, i) => d.classList.toggle('done', i < step));
}

function show(stepId) {
    showProgress({ 'step-lang': 1, 'step-group': 2 }[stepId]);
    for (const id of ['step-lang', 'step-group', 'step-content']) $(id).hidden = id !== stepId;
    // Say what is being changed: language (from step 2 on) and residence status (on the content page).
    $('change-lang').hidden = stepId === 'step-lang';
    $('change-lang').textContent = tr('changeLanguage');
    $('change-group').textContent = tr('changeGroup');
    document.title = tr('siteTitle');
    // Every step starts at the top, and screen readers continue at its heading.
    window.scrollTo(0, 0);
    $(stepId).querySelector('h1').focus({ preventScroll: true });
}

function renderLanguageStep() {
    state.lang = null;
    applyLanguage();
    const list = $('lang-list');
    list.className = 'choice-list langs';
    list.replaceChildren(...Object.entries(LANGS).map(([code, l]) => {
        const b = choice(l.name, null, () => { state.lang = code; go(); });
        // Each language name in its own language, for fonts and screen readers
        b.lang = code;
        b.dir = l.dir;
        return b;
    }));
    show('step-lang');
}

function renderGroupStep() {
    applyLanguage();
    $('group-heading').textContent = tr('chooseGroup');
    $('group-explain').textContent = tr('groupExplain');
    $('group-list').replaceChildren(...data.groups.map(g =>
        choice(pick(g.title).text, pick(g.hint).text, () => { state.group = g.id; go(); }, g.id)));
    // Below the cards: general explanations ("section": "explainer"), the same for every status
    const explainers = data.topics.filter(t => t.section === 'explainer');
    $('explainer-label').textContent = tr('explainerLabel');
    $('explainer-label').hidden = !explainers.length;
    $('group-explainer').replaceChildren(...explainers.map(topicEl));
    show('step-group');
}

function isVisible(topic) {
    if (state.group === 'unsure') return true;
    return topic.groups.includes('all') || topic.groups.includes(state.group);
}

function topicEl(topic) {
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    // The title sits in its own span so it can switch to German (dir/lang) without flipping the arrow.
    const title = document.createElement('span');
    title.textContent = pick(topic.title).text;
    summary.append(title);
    const body = document.createElement('div');
    body.className = 'topic-body';
    details.append(summary, body);

    const fill = async () => {
        body.textContent = tr('loading');
        try {
            await fillBody(topic, body, title);
        } catch (e) {
            body.replaceChildren(loadErrorEl(fill));
        }
    };
    let filled = false;
    details.addEventListener('toggle', () => {
        if (!details.open || filled) return;
        filled = true;
        fill();
    });
    return details;
}

// Text of a topic in one language, or null if there is none.
async function loadBody(topic, lang) {
    if (topic.bodyFile) {
        const res = await fetch(topic.bodyFile.replace('{lang}', lang));
        return res.ok ? res.text() : null;
    }
    return topic.body?.[lang] ?? null;
}

// A button that switches a text between the current language and the German original,
// e.g. to show it to the staff at the town hall. Returns a list so callers can spread it:
// empty for German itself. `loadGerman` is only called on the first switch.
// `onToggle(showingGerman)` lets the caller switch related elements (e.g. the title) too.
function germanToggle(el, loadGerman, onToggle) {
    el.classList.remove('translatable', 'is-german');
    el.removeAttribute('dir');
    el.removeAttribute('lang');
    if (state.lang === FALLBACK_LANG) return [];

    const original = el.innerHTML;
    let german = null;
    let showingGerman = false;
    el.classList.add('translatable');

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'link-btn german-toggle';
    button.textContent = tr('showGerman');
    button.addEventListener('click', async () => {
        if (!showingGerman) {
            try {
                german ??= await loadGerman();
            } catch (e) {
                button.textContent = tr('loadError') + ' ' + tr('retry');
                return;
            }
            if (german == null) return;
            el.innerHTML = german;
            el.dir = 'ltr';
            el.lang = FALLBACK_LANG;
        } else {
            el.innerHTML = original;
            el.removeAttribute('dir');
            el.removeAttribute('lang');
        }
        showingGerman = !showingGerman;
        el.classList.toggle('is-german', showingGerman);
        button.textContent = tr(showingGerman ? 'showOriginal' : 'showGerman');
        onToggle?.(showingGerman);
    });
    return [button];
}

// The title (question) follows the text: German together with the German text.
function titleSwitcher(topic, titleEl) {
    const own = pick(topic.title).text;
    const german = topic.title?.[FALLBACK_LANG];
    return showingGerman => {
        if (german == null) return;
        titleEl.textContent = showingGerman ? german : own;
        if (showingGerman) { titleEl.dir = 'ltr'; titleEl.lang = FALLBACK_LANG; }
        else { titleEl.removeAttribute('dir'); titleEl.removeAttribute('lang'); }
    };
}

async function fillBody(topic, body, titleEl) {
    let text = await loadBody(topic, state.lang);
    let fallback = false;
    // Only show the "not translated" note if a German text exists to fall back to.
    if (text == null && state.lang !== FALLBACK_LANG) {
        text = await loadBody(topic, FALLBACK_LANG);
        fallback = text != null;
    }
    const kids = (topic.children || []).filter(isVisible);
    // Topics that only hold sub-topics have no text of their own.
    if (text == null && !kids.length) throw new Error('No text for ' + topic.id);
    body.replaceChildren();
    if (text != null) {
        if (fallback) {
            const note = document.createElement('p');
            note.className = 'fallback-note';
            note.textContent = tr('notTranslated');
            body.append(note);
        }
        // Content is our own, trusted HTML from the JSON/HTML files.
        const content = document.createElement('div');
        content.innerHTML = text;
        body.append(content);
        // Already German (fallback): nothing to translate, but it needs German direction and hyphenation.
        if (fallback) { content.dir = 'ltr'; content.lang = FALLBACK_LANG; }
        else body.append(...germanToggle(content, () => loadBody(topic, FALLBACK_LANG), titleSwitcher(topic, titleEl)));
    }

    if (kids.length) body.append(...kids.map(topicEl));
}

// Shown in place of a text that could not be loaded (e.g. no network); `retry` starts over.
function loadErrorEl(retry) {
    const p = document.createElement('p');
    p.className = 'error';
    p.textContent = tr('loadError') + ' ';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'link-btn';
    button.textContent = tr('retry');
    button.addEventListener('click', retry);
    p.append(button);
    return p;
}

// Topics with children but no own body open directly into their children.
function renderContentStep() {
    applyLanguage();
    $('site-title').textContent = tr('siteTitle');
    $('welcome').textContent = tr('welcome');
    $('welcome-toggle').replaceChildren(...germanToggle($('welcome'), async () => ui.welcome[FALLBACK_LANG]));
    $('whatsapp-box').open = false;
    $('whatsapp-title').textContent = tr('whatsapp');
    $('whatsapp-note').textContent = tr('whatsappNote');
    $('whatsapp-link').textContent = tr('whatsappJoin');
    $('steps-heading').textContent = tr('stepsHeading');
    $('imprint').textContent = tr('imprint');
    const group = data.groups.find(g => g.id === state.group);
    $('selection').textContent = group ? pick(group.title).text : '';

    // Topics with "section": "info" are general information, shown under their own heading;
// "explainer" topics belong to the status choice (renderGroupStep).
    const topics = data.topics.filter(t => !t.section && isVisible(t));
    if (topics.length) {
        $('topics').replaceChildren(...topics.map(topicEl));
    } else {
        const p = document.createElement('p');
        p.textContent = tr('noTopics');
        $('topics').replaceChildren(p);
    }
    const infos = data.topics.filter(t => t.section === 'info' && isVisible(t));
    $('info-heading').textContent = tr('infoHeading');
    $('info-heading').hidden = !infos.length;
    $('info-topics').replaceChildren(...infos.map(topicEl));
    show('step-content');
}

function route() {
    saveState();
    if (!state.lang) renderLanguageStep();
    else if (!state.group) renderGroupStep();
    else renderContentStep();
}

// Changing the language keeps the chosen residence status, so one click leads straight back to the content.
$('change-lang').addEventListener('click', () => {
    state.lang = null;
    go();
});

$('change-group').addEventListener('click', () => {
    state.group = null;
    go();
});

async function init() {
    try {
        const [u, t] = await Promise.all([
            fetch('content/ui.json').then(r => r.json()),
            fetch('content/topics.json').then(r => r.json())
        ]);
        ui = u;
        data = t;
    } catch (e) {
        $('error').hidden = false;
        return;
    }
    // Steps are rendered from the URL and always start at the top.
    history.scrollRestoration = 'manual';
    window.addEventListener('popstate', () => { loadState(false); route(); });
    loadState(true);
    route();
    // Offline copy of the guide; not available on file:// or plain http.
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('sw.js').catch(() => {});
        // Fonts loaded before the worker started (see sw.js)
        navigator.serviceWorker.ready.then(reg => reg.active?.postMessage({
            cache: performance.getEntriesByType('resource').map(e => e.name).filter(n => n.endsWith('.woff2'))
        }));
    }
}

init();
