(() => {
  const $ = (sel) => document.querySelector(sel);
  const root = document.documentElement;
  const themeKey = 'yt_theme';

  function setTheme(theme) {
    root.setAttribute('data-theme', theme);
    try { localStorage.setItem(themeKey, theme); } catch {}
  }

  function loadTheme() {
    try {
      const saved = localStorage.getItem(themeKey);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {}
    // System preference fallback
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    return prefersDark ? 'dark' : 'light';
  }

  async function fetchEmbed() {
    const res = await fetch('/api/embed');
    if (!res.ok) throw new Error('加载嵌入失败');
    return res.json();
  }

  async function saveEmbed(html) {
    const res = await fetch('/api/embed', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ html }),
    });
    if (!res.ok) {
      const msg = await res.text();
      throw new Error(msg || '保存失败');
    }
  }

  function renderEmbed(html) {
    const container = $('#embedContainer');
    container.innerHTML = html;
  }

  // No user rendering in reverted version

  function openModal() {
    $('#modal').classList.remove('hidden');
    $('#embedInput').focus();
  }
  function closeModal() {
    $('#modal').classList.add('hidden');
  }

  // Init
  setTheme(loadTheme());
  fetchEmbed()
    .then((data) => renderEmbed(data.html))
    .catch((e) => {
      console.error(e);
      renderEmbed('<p style="padding:16px;color:#f00">加载嵌入失败</p>');
    });

  // Events
  $('#themeToggle').addEventListener('click', () => {
    const now = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    setTheme(now);
  });

  $('#editEmbed').addEventListener('click', async () => {
    try {
      const data = await fetchEmbed();
      $('#embedInput').value = data.html || '';
    } catch { $('#embedInput').value = ''; }
    openModal();
  });
  $('#modalClose').addEventListener('click', closeModal);
  $('#cancelEmbed').addEventListener('click', closeModal);
  $('#modal').addEventListener('click', (e) => {
    if (e.target.id === 'modal') closeModal();
  });
  $('#saveEmbed').addEventListener('click', async () => {
    const html = $('#embedInput').value.trim();
    try {
      await saveEmbed(html);
      renderEmbed(html);
      closeModal();
    } catch (e) {
      alert(e.message || '保存失败');
    }
  });
})();
