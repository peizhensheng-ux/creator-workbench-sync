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
