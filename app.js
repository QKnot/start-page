const $ = (id) => document.getElementById(id);

const input = $('searchInput');
const hint = $('searchHint');
const nav = $('sectionNav');
const sectionsView = $('sections');
const searchView = $('searchView');
const searchStatus = $('searchStatus');
const results = $('results');

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
}

/* ---------- Clock ---------- */

function updateTime() {
    const now = new Date();
    $('clockTime').textContent = now.toLocaleTimeString('en-US', {
        hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit'
    });
    $('clockDate').textContent = now.toLocaleDateString('en-US', {
        weekday: 'short', year: 'numeric', month: 'long', day: 'numeric'
    });
}

/* ---------- Theme: dark by default, choice kept in this browser ---------- */

function setupTheme() {
    const root = document.documentElement;
    const button = $('themeToggle');
    const isLight = () => root.dataset.theme === 'light';
    const label = () => {
        button.title = isLight() ? 'Switch to dark theme' : 'Switch to light theme';
        button.setAttribute('aria-label', button.title);
    };

    button.addEventListener('click', () => {
        root.dataset.theme = isLight() ? 'dark' : 'light';
        label();
        try {
            localStorage.setItem('theme', root.dataset.theme);
        } catch { /* storage blocked: applies until reload */ }
    });
    label();
}

/* ---------- Links: read once from the HTML ---------- */

function siteName(a) {
    if (/\.pdf$/i.test(a.pathname)) return 'PDF';
    return a.hostname.replace(/^www\./, '');
}

const links = [...sectionsView.querySelectorAll('section')].flatMap((section) => {
    const sectionTitle = section.querySelector('h2').textContent.trim();
    return [...section.querySelectorAll('.links a')].map((a) => {
        const title = a.textContent.replace(/\s+/g, ' ').trim();
        const site = siteName(a);
        // A section can be split into groups, each an <h3> followed by its list
        const heading = a.closest('.links').previousElementSibling;
        const group = heading.tagName === 'H3' ? heading.firstChild.textContent.trim() : sectionTitle;
        return {
            title, site, group,
            href: a.getAttribute('href'),
            accent: section.style.getPropertyValue('--accent'),
            lower: title.toLowerCase(),
            initials: (title.toLowerCase().match(/[a-z0-9]+/g) || []).map((w) => w[0]).join(''),
            extra: `${sectionTitle} ${group} ${site}`.toLowerCase()
        };
    });
});

sectionsView.querySelectorAll('.links a').forEach((a, i) => {
    a.append(el('span', 'site', links[i].site));
});

function makeLink(link) {
    const a = el('a');
    a.href = link.href;
    a.target = '_blank';
    return a;
}

/* ---------- Most opened: counts are kept in this browser only ---------- */

const STORE_KEY = 'openCounts';
let openCounts = {};
try {
    openCounts = JSON.parse(localStorage.getItem(STORE_KEY)) || {};
} catch { /* storage blocked or corrupt: start empty */ }

function countOpen(e) {
    if (e.type === 'auxclick' && e.button !== 1) return;
    const a = e.target.closest('main a');
    if (!a) return;
    const href = a.getAttribute('href');
    if (!links.some((link) => link.href === href)) return; // e.g. web searches
    openCounts[href] = (openCounts[href] || 0) + 1;
    try {
        localStorage.setItem(STORE_KEY, JSON.stringify(openCounts));
    } catch { /* storage blocked: skip */ }
}

function showMostOpened() {
    const top = links
        .filter((link) => openCounts[link.href])
        .sort((a, b) => openCounts[b.href] - openCounts[a.href])
        .slice(0, 8);
    if (top.length < 3) return;

    const section = el('section');
    section.id = 'most-opened';
    section.style.setProperty('--accent', '#89ca78');
    const list = el('ul', 'links');
    top.forEach((link) => {
        const a = makeLink(link);
        a.append(link.title, el('span', 'site', link.site));
        const li = el('li');
        li.append(a);
        list.append(li);
    });
    section.append(el('h2', '', 'Most opened'), list);
    sectionsView.prepend(section);
}

/* ---------- Section navigation ---------- */

let sections = [];
let current = null;
let jumpTarget = null; // keeps a clicked section highlighted until the user scrolls

function setCurrent(section) {
    if (section === current) return;
    current = section;
    for (const a of nav.children) {
        const active = section && a.hash === `#${section.id}`;
        if (active) a.setAttribute('aria-current', 'true');
        else a.removeAttribute('aria-current');
        if (active && nav.scrollWidth > nav.clientWidth) {
            nav.scrollTo({ left: a.offsetLeft - (nav.clientWidth - a.offsetWidth) / 2 });
        }
    }
}

function trackSection() {
    if (sectionsView.hidden) return setCurrent(null);
    if (jumpTarget) return setCurrent(jumpTarget);

    const root = document.documentElement;
    if (window.scrollY > 0 && window.scrollY + window.innerHeight >= root.scrollHeight - 2) {
        return setCurrent(sections[sections.length - 1]);
    }
    const line = window.innerHeight * 0.3;
    let found = sections[0];
    for (const section of sections) {
        if (section.getBoundingClientRect().top > line) break;
        found = section;
    }
    setCurrent(found);
}

function setupNav() {
    sections = [...sectionsView.querySelectorAll('section')];
    sections.forEach((section) => {
        section.tabIndex = -1;
        const a = el('a');
        a.href = `#${section.id}`;
        a.style.setProperty('--accent', section.style.getPropertyValue('--accent'));
        a.append(
            section.querySelector('h2').textContent,
            el('span', 'count', String(section.querySelectorAll('.links a').length))
        );
        a.addEventListener('click', (e) => {
            if (e.ctrlKey || e.metaKey || e.shiftKey) return;
            e.preventDefault();
            clearSearch();
            jumpTarget = section;
            trackSection();
            section.focus({ preventScroll: true });
            section.scrollIntoView();
        });
        nav.append(a);
    });

    ['wheel', 'touchmove', 'keydown', 'pointerdown'].forEach((type) => {
        window.addEventListener(type, () => { jumpTarget = null; }, { passive: true });
    });

    let queued = false;
    const queue = () => {
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => {
            queued = false;
            trackSection();
        });
    };
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    trackSection();
}

/* ---------- Search ---------- */

let selected = -1;

// Every word must match somewhere; matches in the title rank highest.
function score(link, words) {
    let total = 0;
    for (const word of words) {
        const at = link.lower.indexOf(word);
        if (at === 0) total += 100;
        else if (at > 0 && /[^a-z0-9]/.test(link.lower[at - 1])) total += 70;
        else if (word.length > 1 && link.initials.startsWith(word)) total += 50;
        else if (at > 0) total += 40;
        else if (link.extra.includes(word)) total += 10;
        else return 0;
    }
    return total + Math.min(openCounts[link.href] || 0, 20);
}

// Letters in order with gaps, so "gthub" still finds Github
function looseMatch(link, query) {
    let i = 0;
    for (const char of link.lower) if (char === query[i]) i++;
    return i === query.length;
}

function find(query) {
    const words = query.split(/\s+/);
    const hits = links
        .map((link) => ({ link, points: score(link, words) }))
        .filter((hit) => hit.points)
        .sort((a, b) => b.points - a.points)
        .map((hit) => hit.link);
    if (hits.length || query.length < 3) return hits;
    return links.filter((link) => looseMatch(link, query));
}

function highlighted(link, words) {
    const node = el('span');
    const hit = words
        .map((word) => ({ at: link.lower.indexOf(word), length: word.length }))
        .filter((h) => h.at >= 0)
        .sort((a, b) => b.length - a.length)[0];
    if (!hit) {
        node.textContent = link.title;
        return node;
    }
    node.append(
        link.title.slice(0, hit.at),
        el('mark', '', link.title.slice(hit.at, hit.at + hit.length)),
        link.title.slice(hit.at + hit.length)
    );
    return node;
}

function select(index) {
    const options = results.querySelectorAll('a');
    options[selected]?.setAttribute('aria-selected', 'false');
    selected = options.length ? (index + options.length) % options.length : -1;
    const option = options[selected];
    if (!option) return input.removeAttribute('aria-activedescendant');
    option.setAttribute('aria-selected', 'true');
    input.setAttribute('aria-activedescendant', option.id);
    option.scrollIntoView({ block: 'nearest', behavior: 'instant' });
}

function addResult(a, accent) {
    a.id = `result-${results.children.length}`;
    a.setAttribute('role', 'option');
    a.setAttribute('aria-selected', 'false');
    a.style.setProperty('--accent', accent);
    const li = el('li');
    li.setAttribute('role', 'presentation');
    li.append(a);
    results.append(li);
}

function runSearch() {
    const query = input.value.trim().toLowerCase();
    const searching = query !== '';

    sectionsView.hidden = searching;
    searchView.hidden = !searching;
    input.setAttribute('aria-expanded', String(searching));
    hint.textContent = searching ? 'Esc' : '/';
    results.replaceChildren();
    selected = -1;
    jumpTarget = null;

    if (searching) {
        const words = query.split(/\s+/);
        const hits = find(query);
        hits.forEach((link) => {
            const a = makeLink(link);
            a.append(
                highlighted(link, words),
                el('span', 'in', link.group),
                el('span', 'site', link.site)
            );
            addResult(a, link.accent);
        });

        if (hits.length) {
            searchStatus.textContent =
                `${hits.length} ${hits.length === 1 ? 'match' : 'matches'}. Enter opens the selected link, ↑ ↓ to move.`;
        } else {
            searchStatus.textContent = 'No saved link matches. Enter searches the web instead.';
            const a = el('a', '', `Search Google for “${input.value.trim()}”`);
            a.href = `https://www.google.com/search?q=${encodeURIComponent(input.value.trim())}`;
            a.target = '_blank';
            addResult(a, '#82aaff');
        }
        window.scrollTo({ top: 0, behavior: 'instant' });
    }
    select(0);
    trackSection();
}

function clearSearch() {
    if (!input.value) return;
    input.value = '';
    runSearch();
}

function setupSearch() {
    input.addEventListener('input', runSearch);

    input.addEventListener('keydown', (e) => {
        if (e.isComposing) return;
        if (e.key === 'Escape') {
            clearSearch();
        } else if (selected >= 0 && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault();
            select(selected + (e.key === 'ArrowDown' ? 1 : -1));
        } else if (selected >= 0 && e.key === 'Enter') {
            e.preventDefault();
            results.querySelectorAll('a')[selected].click();
            input.select(); // next search can be typed straight over this one
        }
    });

    // Start typing anywhere on the page to search
    document.addEventListener('keydown', (e) => {
        if (e.target === input || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === '/') {
            e.preventDefault();
            input.focus({ preventScroll: true });
        } else if (e.key === 'Escape') {
            clearSearch();
        } else if (e.key.length === 1 && e.key !== ' ') {
            input.focus({ preventScroll: true });
        }
    });

    // Skip on touch devices, where focusing would open the keyboard
    if (window.matchMedia('(pointer: fine)').matches) {
        input.focus({ preventScroll: true });
    }
    // The browser may restore typed text after a reload
    if (input.value) runSearch();
}

/* ---------- Start ---------- */

updateTime();
setInterval(updateTime, 1000);
setupTheme();
showMostOpened();
setupNav();
setupSearch();
document.addEventListener('click', countOpen);
document.addEventListener('auxclick', countOpen);
document.addEventListener('click', (e) => {
    const a = e.target.closest('a[target="_blank"]');
    if (a) a.rel = 'noopener noreferrer';
}, true);
