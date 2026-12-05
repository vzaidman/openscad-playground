// The shared build loads this script immediately after the toolbar.
(() => {
  const byId = id => document.getElementById(id);
  const save = byId('save-model'), promote = byId('promote-slot');
  const download = byId('draft-copy'), reload = byId('load-model');
  const links = [...document.querySelectorAll('#studio [data-slot]')];
  const selected = new URLSearchParams(location.search).get('slot');
  const active = links.find(link => link.dataset.slot === selected) ?? links[0];
  const slot = active.dataset.slot, name = active.textContent;
  const endpoint = '/api/model?slot=' + slot;
  const revision = response => response.headers.get('X-Model-Revision') || response.headers.get('ETag');
  let tag, mainTag, baseline, draft, busy = false;

  function update(message) {
    byId('sync-status').textContent = message;
    const blocked = !tag || busy;
    save.disabled = blocked || draft === baseline;
    promote.disabled = blocked || draft !== baseline || !mainTag || tag === mainTag;
    download.disabled = baseline === undefined;
    reload.disabled = busy;
  }

  async function write(promoting) {
    const sent = draft;
    const headers = { 'X-Model-Revision': tag };
    if (promoting) headers['X-Main-Revision'] = mainTag;
    busy = true;
    update(promoting ? 'Updating Main…' : 'Saving…');
    const request = promoting
      ? fetch(endpoint + '&action=promote', { method: 'POST', headers })
      : fetch(endpoint, { method: 'PUT', headers, body: sent });
    const response = await request.catch(() => null);
    const next = response?.ok && revision(response);
    busy = false;
    if (response?.status === 412) {
      // Invalidate only the stale revision. A draft can still be downloaded.
      if (promoting) mainTag = null;
      else tag = null;
      const stale = 'A newer save exists. Download your draft, then load the latest version.';
      update(promoting ? await response.text().catch(() => stale) : stale);
    } else if (!next) {
      update(promoting ? 'Promotion not confirmed. Load latest to check.' : 'Save not confirmed. Your draft is still here.');
    } else if (promoting) {
      mainTag = next;
      update(name + ' promoted to Main.');
    } else {
      tag = next;
      baseline = sent;
      update(draft === sent ? 'Saved to ' + name : 'New changes to save');
    }
  }

  active.setAttribute('aria-current', 'page');
  document.title = name + ' · Shared OpenSCAD editor';
  promote.hidden = slot === 'main';
  byId('slot-hint').textContent = promote.hidden ? 'Shared design' : 'Changes stay in this draft until promoted.';
  for (const link of links) link.onclick = () => !busy && link !== active;
  window.onbeforeunload = () => draft === baseline ? undefined : '';
  save.textContent = 'Save to ' + name;
  save.onclick = () => write(false);
  promote.onclick = () => {
    if (confirm(`Replace the saved Main design with the saved version of ${name}? The draft will stay available.`))
      return write(true);
  };
  reload.onclick = () => location.reload();
  download.onclick = () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([draft], { type: 'text/plain;charset=utf-8' }));
    link.download = slot === 'main' ? 'model.scad' : 'model-' + slot + '.scad';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 2000);
  };

  window.sharedStudio = {
    async open() {
      try {
        const response = await fetch(endpoint, { cache: 'no-store' });
        if (!response.ok || !revision(response)) throw new Error('Shared file unavailable');
        draft = baseline = await response.text();
        tag = revision(response);
        mainTag = response.headers.get('X-Main-Revision');
        update(name + ' loaded');
        return draft;
      } catch (error) {
        update('Could not open the shared file. Check your sign-in, then load latest.');
        throw error;
      }
    },
    track(value) {
      if (typeof value !== 'string' || value === draft) return;
      draft = value;
      if (tag && !busy) update(draft === baseline ? name + ' loaded' : 'Unsaved changes in ' + name);
    },
  };
})();
