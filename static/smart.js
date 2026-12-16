{
  const { plural, postForm, errorBox, wireDropTarget, fileList, checkUpload, busyButton, skippedMessage } = Hermit;
  const $ = selector => document.querySelector(selector);

  const form = $('#smart-form');
  const docCard = $('#doc-card');
  const docInput = $('#docx');
  const docName = $('#doc-name');
  const docInfo = $('#doc-info');
  const docReset = $('#doc-reset');
  const codeInput = $('#code-files');
  const insertMode = $('#insert-mode');
  const continueOption = insertMode.querySelector('option[value="continue"]');
  const afterPageField = $('#after-page-field');
  const startFigure = $('#start-figure');
  const captionInput = $('#caption-template');
  const captionPreview = $('#caption-preview');
  const showError = errorBox($('#form-error'));
  const setBusy = busyButton($('#build-button'), 'Building…');
  const loading = $('#loading');
  const empty = $('#empty');
  const pages = $('#pages');
  const summary = $('#summary');
  const actions = $('#actions');
  const keepAdding = $('#keep-adding');
  const download = $('#download-docx');

  const BLANK = { pages_estimate: 1, figures: 0, next_figure: 1 };
  // kind: "new" (blank), "file" (uploaded .docx) or "id" (copy Hermit built earlier).
  let doc = { kind: 'new', name: 'New document', info: BLANK };
  let lastBuild = null;

  const code = fileList({
    list: $('#code-list'),
    clearButton: $('#code-clear'),
    onChange: updateCaptionPreview,
  });

  function setDocument(next, note) {
    doc = next;
    const { info } = doc;
    docName.textContent = doc.name;
    docName.title = doc.name;
    const parts = [];
    if (note) parts.push(note);
    else if (doc.kind === 'new') parts.push('Blank');
    else parts.push(plural(info.pages_estimate, 'page'));
    if (info.figures) parts.push(plural(info.figures, 'figure'));
    docInfo.textContent = parts.join(' · ');
    docReset.hidden = doc.kind === 'new';
    continueOption.disabled = !info.figures;
    insertMode.value = info.figures ? 'continue' : 'end';
    startFigure.placeholder = `Auto (${info.next_figure})`;
    updateInsertFields();
    updateCaptionPreview();
  }

  async function openDocument(file) {
    if (!file) return;
    if (!/\.docx$/i.test(file.name)) {
      showError('Only Word .docx files work here.');
      return;
    }
    showError('');
    const pending = { kind: 'file', file, name: file.name, info: BLANK };
    setDocument(pending, 'Reading…');
    const data = new FormData();
    data.append('docx', file, file.name);
    try {
      const info = await postForm('/api/smart/inspect', data, "Couldn't read this document.");
      if (doc === pending) setDocument({ ...pending, info });
    } catch (failure) {
      if (doc !== pending) return;
      setDocument({ kind: 'new', name: 'New document', info: BLANK });
      showError(failure.message);
    }
  }

  function addFiles(files) {
    const docx = files.find(file => /\.docx$/i.test(file.name));
    if (docx) openDocument(docx);
    const others = files.filter(file => file !== docx && !/\.docx$/i.test(file.name));
    const skipped = code.add(others);
    if (!docx || skipped) showError(skippedMessage(skipped));
  }

  docInput.addEventListener('change', () => {
    openDocument(docInput.files[0]);
    docInput.value = '';
  });
  docReset.addEventListener('click', () => {
    showError('');
    setDocument({ kind: 'new', name: 'New document', info: BLANK });
  });
  wireDropTarget(docCard, files => openDocument(files[0]));

  codeInput.addEventListener('change', () => {
    addFiles([...codeInput.files]);
    codeInput.value = '';
  });
  wireDropTarget($('#code-drop'), addFiles);

  function updateInsertFields() {
    afterPageField.hidden = insertMode.value !== 'after_page';
  }
  insertMode.addEventListener('change', updateInsertFields);

  function updateCaptionPreview() {
    const first = code.files[0];
    const name = first ? first.name : 'index.html';
    const dot = name.lastIndexOf('.');
    const stem = dot > 0 ? name.slice(0, dot) : name;
    const ext = dot > 0 ? name.slice(dot) : '';
    const number = Number(startFigure.value) || doc.info.next_figure;
    const values = { n: number, file_no: 1, part: 1, stem, ext, file: name };
    let unknown = false;
    const text = (captionInput.value.trim() || captionInput.defaultValue)
      .replace(/\{\{|\}\}|\{(\w*)\}/g, (match, field) => {
        if (match === '{{') return '{';
        if (match === '}}') return '}';
        if (field in values) return values[field];
        unknown = true;
        return match;
      });
    captionPreview.textContent = unknown ? 'Unknown tag. See Caption tags.' : text;
    captionPreview.style.color = unknown ? 'var(--danger)' : '';
  }
  captionInput.addEventListener('input', updateCaptionPreview);
  startFigure.addEventListener('input', updateCaptionPreview);

  function figureSlot(figure) {
    const slot = document.createElement('figure');
    slot.className = 'doc-slot';
    const image = document.createElement('img');
    image.src = figure.image_url;
    image.alt = figure.caption;
    image.loading = 'lazy';
    const caption = document.createElement('figcaption');
    caption.className = 'doc-caption';
    caption.textContent = figure.caption;
    slot.append(image, caption);
    return slot;
  }

  function renderPages(figures) {
    pages.replaceChildren();
    let page = null;
    for (const figure of figures) {
      if (!page || figure.page_slot === 1) {
        page = document.createElement('div');
        page.className = 'doc-page';
        pages.append(page);
        if (figure.page_slot === 2) {
          const earlier = document.createElement('div');
          earlier.className = 'doc-slot earlier';
          earlier.textContent = 'Earlier figure';
          page.append(earlier);
        }
      }
      page.append(figureSlot(figure));
    }
    pages.scrollTop = 0;
    return pages.children.length;
  }

  function setBuilding(busy) {
    setBusy(busy);
    loading.hidden = !busy;
    if (busy) empty.hidden = true;
    else empty.hidden = !pages.hidden;
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const problem = checkUpload(code.files, doc.kind === 'file' ? doc.file.size : 0);
    if (problem) {
      showError(problem);
      return;
    }
    showError('');
    setBuilding(true);
    const data = new FormData(form);
    if (doc.kind === 'id') data.append('doc_id', doc.id);
    else if (doc.kind === 'file') data.append('docx', doc.file, doc.file.name);
    else data.append('new_document', '1');
    for (const file of code.files) data.append('files', file, file.name);
    try {
      const result = await postForm('/api/smart/build', data, "Couldn't build this document.");
      lastBuild = result;
      const count = renderPages(result.figures);
      const first = result.figures[0].n;
      const last = result.figures[result.figures.length - 1].n;
      pages.hidden = false;
      actions.hidden = false;
      keepAdding.disabled = false;
      summary.textContent = `${first === last ? `Fig ${first}` : `Fig ${first}–${last}`} · ${plural(count, 'page')}`;
      download.href = result.download_url;
      download.download = result.name;
    } catch (failure) {
      showError(failure.message);
    } finally {
      setBuilding(false);
    }
  });

  keepAdding.addEventListener('click', () => {
    if (!lastBuild) return;
    showError('');
    setDocument({
      kind: 'id',
      id: lastBuild.doc_id,
      name: lastBuild.name,
      info: {
        pages_estimate: lastBuild.pages_estimate,
        figures: lastBuild.total_figures,
        next_figure: lastBuild.next_figure,
      },
    });
    code.clear();
    startFigure.value = '';
    updateCaptionPreview();
    keepAdding.disabled = true;
    $('#code-drop').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  setDocument(doc);
  window.wireHermitDownloadLink?.(download);
}
