(function () {
  // Homepage category filter & search
  const pills = document.querySelectorAll('[data-filter-category]');
  const searchInput = document.getElementById('guide-search');
  const cards = document.querySelectorAll('.guide-card');

  let activeCategory = 'all';

  function applyFilters() {
    const query = (searchInput ? searchInput.value : '').trim().toLowerCase();
    cards.forEach((card) => {
      const cat = card.getAttribute('data-category') || '';
      const text = card.textContent.toLowerCase();
      const matchesCat = activeCategory === 'all' || cat === activeCategory;
      const matchesQuery = !query || text.includes(query);
      card.style.display = matchesCat && matchesQuery ? '' : 'none';
    });
  }

  pills.forEach((pill) => {
    pill.addEventListener('click', () => {
      pills.forEach((p) => p.classList.remove('active'));
      pill.classList.add('active');
      activeCategory = pill.getAttribute('data-filter-category') || 'all';
      applyFilters();
    });
  });

  if (searchInput) {
    searchInput.addEventListener('input', applyFilters);
  }

  // Homepage sort toggle (Popular vs Newest)
  const sortSelect = document.getElementById('guide-sort');
  const grid = document.querySelector('.guides-grid');
  if (sortSelect && grid) {
    sortSelect.addEventListener('change', () => {
      const mode = sortSelect.value;
      const items = Array.from(grid.querySelectorAll('.guide-card'));
      items.sort((a, b) => {
        const popA = Number(a.getAttribute('data-pop') || 0);
        const popB = Number(b.getAttribute('data-pop') || 0);
        const dateA = a.getAttribute('data-date') || '';
        const dateB = b.getAttribute('data-date') || '';
        if (mode === 'newest') {
          if (dateB !== dateA) return dateB.localeCompare(dateA);
          return popB - popA;
        }
        if (popB !== popA) return popB - popA;
        return dateB.localeCompare(dateA);
      });
      items.forEach((el) => grid.appendChild(el));
    });
  }

  // Language switcher navigation
  const langSelect = document.getElementById('lang-select');
  if (langSelect) {
    langSelect.addEventListener('change', (e) => {
      const targetUrl = e.target.value;
      if (targetUrl) {
        try {
          localStorage.setItem('trl_lang', e.target.selectedOptions[0].getAttribute('data-lang') || 'en');
        } catch (_) {}
        window.location.href = targetUrl;
      }
    });
  }

  // Track outbound affiliate link clicks (GA4 + local diagnostics)
  document.addEventListener('click', (e) => {
    const link = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!link) return;
    const href = link.getAttribute('href') || '';
    const rel = (link.getAttribute('rel') || '').toLowerCase();
    const isAffiliate =
      rel.includes('sponsored') ||
      /amazon\.|amzn\.to|appsumo\.com|bandwagonhost\.com|bwh81\.net|sjv\.io|pxf\.io|impact\.com/i.test(href);
    if (!isAffiliate) return;

    if (typeof window.gtag === 'function') {
      window.gtag('event', 'affiliate_outbound_click', {
        link_url: href,
        link_text: (link.textContent || '').trim().slice(0, 80),
        page_path: window.location.pathname,
      });
    }
    try {
      const key = 'trl_outbound_clicks';
      const raw = localStorage.getItem(key);
      const count = (raw ? parseInt(raw, 10) : 0) + 1;
      localStorage.setItem(key, String(count));
    } catch (_) {}
  });

  // Append source attribution when copying > 100 chars of article text
  document.addEventListener('copy', (e) => {
    const sel = window.getSelection();
    if (!sel) return;
    const text = sel.toString();
    if (text.length > 100 && e.clipboardData) {
      e.preventDefault();
      e.clipboardData.setData(
        'text/plain',
        `${text}\n\nSource: TestedRigLab (${window.location.href})`
      );
    }
  });
})();
