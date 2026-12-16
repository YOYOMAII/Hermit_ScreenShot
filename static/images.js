{
  const { plural, postForm, errorBox, wireDropTarget, fileList, checkUpload, busyButton, skippedMessage } = Hermit;
  const $ = selector => document.querySelector(selector);

  const form = $('#images-form');
  const codeInput = $('#code-files');
  const themeSelect = $('#theme');
  const sample = $('.code-sample');
  const showError = errorBox($('#form-error'));
  const setBusy = busyButton($('#build-button'), 'Generating…');
  const loading = $('#loading');
  const empty = $('#empty');
  const viewer = $('#viewer');
  const image = $('#preview-image');
  const viewerBar = $('#viewer-bar');
  const thumbs = $('#thumbs');
  const summary = $('#summary');
  const actions = $('#actions');
  const position = $('#position');
  const imageName = $('#image-name');
  const previous = $('#previous');
  const next = $('#next');
  const zoomOut = $('#zoom-out');
  const zoomIn = $('#zoom-in');
  const zoomLevel = $('#zoom-level');
  const downloadCurrent = $('#download-current');
  const downloadAll = $('#download-all');

  const FIT_STEPS = [1, 1.5, 2, 3, 4];
  let images = [];
  let active = 0;
  let zoomStep = 0;

  const code = fileList({ list: $('#code-list'), clearButton: $('#code-clear') });

  function addFiles(files) {
    showError(skippedMessage(code.add(files)));
  }
  codeInput.addEventListener('change', () => {
    addFiles([...codeInput.files]);
    codeInput.value = '';
  });
  wireDropTarget($('#code-drop'), addFiles);

  function applySampleTheme() {
    sample.className = `code-sample ${themeSelect.value}`;
  }
  themeSelect.addEventListener('change', applySampleTheme);
  applySampleTheme();

  function showImage(index) {
    active = index;
    const current = images[index];
    image.src = current.url;
    image.alt = current.name;
    position.textContent = `${index + 1} / ${images.length}`;
    imageName.textContent = current.name;
    downloadCurrent.href = current.url;
    downloadCurrent.download = current.name;
    previous.disabled = index === 0;
    next.disabled = index === images.length - 1;
    [...thumbs.children].forEach((thumb, thumbIndex) => {
      thumb.setAttribute('aria-current', String(thumbIndex === index));
      if (thumbIndex === index) thumb.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
  }
  previous.addEventListener('click', () => showImage(Math.max(0, active - 1)));
  next.addEventListener('click', () => showImage(Math.min(images.length - 1, active + 1)));

  document.addEventListener('keydown', event => {
    if (!images.length || event.target.closest('input, select, textarea')) return;
    if (event.key === 'ArrowLeft' && active > 0) showImage(active - 1);
    if (event.key === 'ArrowRight' && active < images.length - 1) showImage(active + 1);
  });

  function fitScale() {
    if (!image.naturalWidth) return 0;
    return Math.min(
      (viewer.clientWidth - 32) / image.naturalWidth,
      (viewer.clientHeight - 32) / image.naturalHeight,
    );
  }

  // Steps are relative to the size that fits the stage. 100% (actual pixels) is
  // slotted in by size, so zooming in never makes the image smaller.
  function zoomSteps() {
    const steps = FIT_STEPS.map(scale => ({ scale, label: scale === 1 ? 'Fit' : `${scale}×` }));
    const fit = fitScale();
    if (fit <= 0 || fit >= 0.95) return steps;
    const actual = 1 / fit;
    return [
      ...steps.filter(step => step.scale === 1 || Math.abs(step.scale - actual) / actual > 0.05),
      { scale: actual, label: '100%' },
    ].sort((a, b) => a.scale - b.scale);
  }

  function applyZoom(scrollToStart = false) {
    const steps = zoomSteps();
    zoomStep = Math.min(zoomStep, steps.length - 1);
    zoomLevel.textContent = steps[zoomStep].label;
    zoomOut.disabled = zoomStep === 0;
    zoomIn.disabled = zoomStep === steps.length - 1;
    viewer.classList.toggle('zoomed', zoomStep !== 0);
    if (zoomStep === 0 || !image.naturalWidth) {
      image.style.width = '';
      return;
    }
    image.style.width = `${Math.round(image.naturalWidth * fitScale() * steps[zoomStep].scale)}px`;
    if (scrollToStart) {
      viewer.scrollLeft = 0;
      viewer.scrollTop = 0;
    }
  }

  function setZoom(step) {
    viewer.classList.remove('zoomed');
    image.style.width = '';
    zoomStep = Math.max(0, Math.min(zoomSteps().length - 1, step));
    applyZoom(true);
  }
  zoomOut.addEventListener('click', () => setZoom(zoomStep - 1));
  zoomIn.addEventListener('click', () => setZoom(zoomStep + 1));
  image.addEventListener('click', () => setZoom(zoomStep ? 0 : Infinity));
  image.addEventListener('load', () => applyZoom(true));
  window.addEventListener('resize', () => applyZoom());

  function showResults(visible) {
    empty.hidden = visible;
    viewer.hidden = !visible;
    viewerBar.hidden = !visible;
    thumbs.hidden = !visible || images.length < 2;
    actions.hidden = !visible;
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const problem = checkUpload(code.files);
    if (problem) {
      showError(problem);
      return;
    }
    showError('');
    setBusy(true);
    loading.hidden = false;
    const data = new FormData(form);
    for (const file of code.files) data.append('files', file, file.name);
    try {
      const result = await postForm('/api/render', data, "Couldn't render these files.");
      images = result.images;
      thumbs.replaceChildren(...images.map((item, index) => {
        const thumb = document.createElement('button');
        thumb.type = 'button';
        thumb.setAttribute('aria-label', item.name);
        thumb.title = item.name;
        const picture = document.createElement('img');
        picture.src = item.url;
        picture.alt = '';
        picture.loading = 'lazy';
        thumb.append(picture);
        thumb.addEventListener('click', () => showImage(index));
        return thumb;
      }));
      downloadAll.href = result.zip_url;
      summary.textContent = plural(images.length, 'image');
      zoomStep = 0;
      showResults(true);
      showImage(0);
    } catch (failure) {
      showError(failure.message);
      showResults(images.length > 0);
    } finally {
      setBusy(false);
      loading.hidden = true;
    }
  });

  window.wireHermitDownloadLink?.(downloadCurrent);
  window.wireHermitDownloadLink?.(downloadAll);
}
