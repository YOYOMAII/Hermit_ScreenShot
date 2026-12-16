const Hermit = (() => {
  const MAX_FILES = 20;
  const MAX_UPLOAD_BYTES = 40 * 1024 * 1024;
  const CODE_FILE = /\.(html|css)$/i;

  const themeToggle = document.querySelector('#theme-toggle');
  themeToggle?.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('hermit-theme', next); } catch { /* storage may be blocked */ }
  });

  function plural(count, word) {
    return `${count} ${word}${count === 1 ? '' : 's'}`;
  }

  function formatSize(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  }

  async function postForm(url, data, fallback) {
    let response;
    try {
      response = await fetch(url, { method: 'POST', body: data });
    } catch {
      throw new Error('Hermit is not running. Restart it and try again.');
    }
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || fallback);
    return payload;
  }

  function errorBox(element) {
    return message => {
      element.textContent = message || '';
      element.hidden = !message;
    };
  }

  // dragleave also fires when the pointer crosses into a child element, so count enters.
  function wireDropTarget(target, onFiles) {
    let depth = 0;
    target.addEventListener('dragenter', event => {
      event.preventDefault();
      depth += 1;
      target.classList.add('dragging');
    });
    target.addEventListener('dragover', event => event.preventDefault());
    target.addEventListener('dragleave', () => {
      depth = Math.max(0, depth - 1);
      if (!depth) target.classList.remove('dragging');
    });
    target.addEventListener('drop', event => {
      event.preventDefault();
      depth = 0;
      target.classList.remove('dragging');
      onFiles([...event.dataTransfer.files]);
    });
  }

  // Dropping a file anywhere outside a drop target must not navigate away from the page.
  for (const name of ['dragover', 'drop']) {
    window.addEventListener(name, event => event.preventDefault());
  }

  function fileList({ list, clearButton, onChange }) {
    let files = [];
    const key = file => `${file.name}|${file.size}|${file.lastModified}`;

    function render() {
      list.replaceChildren(...files.map((file, index) => {
        const item = document.createElement('li');
        const badge = document.createElement('span');
        const isCss = /\.css$/i.test(file.name);
        badge.className = `badge${isCss ? ' badge-css' : ''}`;
        badge.textContent = isCss ? 'CSS' : 'HTML';
        const name = document.createElement('span');
        name.className = 'name';
        name.textContent = file.name;
        name.title = file.name;
        const size = document.createElement('span');
        size.className = 'size';
        size.textContent = formatSize(file.size);
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'icon-button small';
        remove.setAttribute('aria-label', `Remove ${file.name}`);
        remove.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
        remove.addEventListener('click', () => {
          files.splice(index, 1);
          render();
        });
        item.append(badge, name, size, remove);
        return item;
      }));
      if (clearButton) clearButton.hidden = !files.length;
      onChange?.(files);
    }

    clearButton?.addEventListener('click', () => {
      files = [];
      render();
    });

    return {
      get files() { return files; },
      add(incoming) {
        const seen = new Set(files.map(key));
        const code = incoming.filter(file => CODE_FILE.test(file.name));
        for (const file of code) {
          if (!seen.has(key(file))) {
            seen.add(key(file));
            files.push(file);
          }
        }
        render();
        return incoming.length - code.length;
      },
      clear() {
        files = [];
        render();
      },
    };
  }

  function checkUpload(files, extraBytes = 0) {
    if (!files.length) return 'Add at least one HTML or CSS file.';
    if (files.length > MAX_FILES) return `Use up to ${MAX_FILES} files at a time.`;
    const total = files.reduce((sum, file) => sum + file.size, extraBytes);
    if (total > MAX_UPLOAD_BYTES) return 'Files are over 40 MB. Use fewer at a time.';
    return '';
  }

  function busyButton(button, busyLabel) {
    const label = button.querySelector('.label');
    const spinner = button.querySelector('.spinner');
    const idle = label.textContent;
    return busy => {
      button.disabled = busy;
      button.setAttribute('aria-busy', String(busy));
      label.textContent = busy ? busyLabel : idle;
      spinner.hidden = !busy;
    };
  }

  function skippedMessage(count, kinds = 'HTML or CSS') {
    return count ? `Skipped ${plural(count, 'file')} that ${count === 1 ? "isn't" : "aren't"} ${kinds}.` : '';
  }

  return { plural, postForm, errorBox, wireDropTarget, fileList, checkUpload, busyButton, skippedMessage };
})();
