// Render Blueprint pages in Chromium, WebKit and Firefox, at desktop (1440) and phone (390) width, in light and dark,
// and check what CSS alone can get wrong: arrow geometry, overflow, contrast, and the page's small scripts
// (the outline, its scroll-spy and drawer, the tallies).
// usage: [BROWSERS=chromium,webkit,firefox] node tests/browser.mjs [page.html ...]
//   default pages: the template and the fixture record; default browsers: all three (CI); BROWSERS narrows them.
import { chromium, webkit, firefox } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'tests', 'out');
mkdirSync(out, { recursive: true });

// The three pages of the fixture record.
function fixtureRecord() {
  const rec = join(mkdtempSync(join(tmpdir(), 'bp-')), '0001-json-output');
  const fixtures = join(root, 'tests/fixtures/record');
  const pages = ['explore', 'adr', 'build'];
  for (const s of pages) {
    const body = readFileSync(join(fixtures, `${s}.body.html`), 'utf8');
    execFileSync('sh', [join(root, 'skills/blueprint/new.sh'), join(rec, `${s}.html`), 'ADR-0001 JSON output', 'A fixture page'], { input: body });
  }
  return pages.map(s => join(rec, `${s}.html`));
}

const files = process.argv.length > 2 ? process.argv.slice(2).map(f => resolve(f)) : [join(root, 'skills/blueprint/template.html'), ...fixtureRecord()];
const all = { chromium, webkit, firefox };
const browsers = Object.fromEntries((process.env.BROWSERS || 'chromium,webkit,firefox').split(',').map(n => [n.trim(), all[n.trim()]]));
for (const [n, t] of Object.entries(browsers)) if (!t) throw new Error(`unknown browser "${n}" in BROWSERS`);
const viewports = [{ width: 1440, height: 900 }, { width: 390, height: 844 }];
const PAPER = { light: 'rgb(255, 255, 255)', dark: 'rgb(22, 22, 22)' };

// Runs inside the page. Returns a list of failure messages.
function inspect({ scheme, wide, paper }) {
  const fails = [];
  const near = (a, b, tol = 2) => Math.abs(a - b) <= tol;
  const docEl = document.documentElement;

  if (docEl.scrollWidth > docEl.clientWidth + 1) fails.push(`page scrolls sideways: ${docEl.scrollWidth} > ${docEl.clientWidth}`);
  const bg = getComputedStyle(document.body).backgroundColor;
  if (bg !== paper) fails.push(`body background ${bg}, expected ${paper}`);

  // Sequence diagrams: every arrow starts and ends on the right lifeline and points the right way.
  document.querySelectorAll('.msg').forEach((m, i) => { if (m.id !== `S${i + 1}`) fails.push(`step ${i + 1} has id ${m.id}`); });
  for (const fig of document.querySelectorAll('.seq')) {
    const body = fig.querySelector('.seq-body');
    const n = +getComputedStyle(fig).getPropertyValue('--n');
    const r = body.getBoundingClientRect();
    const col = i => r.left + (i + 0.5) * r.width / n;
    fig.querySelectorAll('.seq-actors > *').forEach((a, i) => {
      const ar = a.getBoundingClientRect();
      if (!near((ar.left + ar.right) / 2, col(i))) fails.push(`actor ${i} is off its lifeline`);
    });
    for (const m of body.querySelectorAll('.msg')) {
      const cs = getComputedStyle(m);
      const from = +cs.getPropertyValue('--from');
      const mr = m.getBoundingClientRect();
      if (m.classList.contains('self')) {
        if (!near(mr.left, col(from))) fails.push(`${m.id} self-call is off lifeline ${from}`);
        continue;
      }
      const to = +cs.getPropertyValue('--to');
      if (!near(mr.left, col(Math.min(from, to))) || !near(mr.right, col(Math.max(from, to)))) {
        fails.push(`${m.id} line spans ${Math.round(mr.left)}..${Math.round(mr.right)}, lifelines at ${Math.round(col(Math.min(from, to)))}..${Math.round(col(Math.max(from, to)))}`);
      }
      const head = getComputedStyle(m, '::after');
      const tip = mr.left + parseFloat(head.left) + parseFloat(head.width);
      if (!near(tip, col(to))) fails.push(`${m.id} arrowhead at ${Math.round(tip)}, expected ${Math.round(col(to))}`);
      if (Math.sign(parseFloat(head.scale)) !== Math.sign(to - from)) fails.push(`${m.id} arrowhead points the wrong way (scale ${head.scale})`);
    }
    for (const note of body.querySelectorAll('.seq-note')) {
      const cs = getComputedStyle(note);
      const from = +cs.getPropertyValue('--from');
      if (!near(note.getBoundingClientRect().left, r.left + from * r.width / n + 10)) fails.push('note is not over its first column');
    }
  }

  // Block diagrams: nodes in a tier never overlap.
  for (const tier of document.querySelectorAll('.tier')) {
    const boxes = [...tier.querySelectorAll('.node, .hl')].map(e => e.getBoundingClientRect());
    for (let i = 1; i < boxes.length; i++) if (boxes[i].left < boxes[i - 1].right - 1) fails.push(`tier "${tier.dataset.tier}" has overlapping nodes`);
  }

  // Flow diagrams: steps sit on one spine, and no exit runs into a step or another exit.
  for (const fig of document.querySelectorAll('.flow')) {
    const steps = [...fig.querySelectorAll('ol > li')].map(li => li.getBoundingClientRect());
    const spine = steps[0].left + steps[0].width / 2;
    steps.forEach((s, i) => { if (!near(s.left + s.width / 2, spine)) fails.push(`flow step ${i + 1} is off the spine`); });
    const exits = [...fig.querySelectorAll('.exit')];
    const hit = (a, b) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
    // An exit starts at its own step's border (the step's 1.5px border may overlap its first pixels), so judge it against the other steps.
    exits.forEach((e, i) => {
      const r = e.getBoundingClientRect();
      const own = e.closest('li');
      const others = [...fig.querySelectorAll('ol > li')].filter(li => li !== own).map(li => li.getBoundingClientRect());
      if (others.some(s => hit(r, s)) || exits.some((o, j) => j !== i && hit(r, o.getBoundingClientRect()))) fails.push(`flow exit ${i + 1} overlaps another box`);
      if (r.left < own.getBoundingClientRect().right - 3) fails.push(`flow exit ${i + 1} starts inside its own step`);
    });
  }

  // Outline: one numbered entry per section, a sub-entry per h3[id], a key of the band's owners.
  const secs = [...document.querySelectorAll('main > section')].filter(x => x.querySelector(':scope > h2'));
  const entries = [...document.querySelectorAll('.toc > ul > li')];
  if (entries.length !== secs.length) fails.push(`outline has ${entries.length} entries for ${secs.length} sections`);
  entries.forEach((li, i) => {
    const a = li.querySelector(':scope > a');
    const want = String(i).padStart(2, '0');
    if (a?.querySelector('i')?.textContent !== want) fails.push(`outline entry ${i} is numbered "${a?.querySelector('i')?.textContent}", expected ${want}`);
    if (a && a.getAttribute('href') !== '#' + secs[i]?.id) fails.push(`outline entry ${i} points at ${a.getAttribute('href')}, expected #${secs[i]?.id}`);
    const subs = [...li.querySelectorAll(':scope > ul > li > a')].map(x => x.getAttribute('href'));
    const h3s = [...(secs[i]?.querySelectorAll(':scope > h3[id]') || [])].map(h => '#' + h.id);
    if (subs.join() !== h3s.join()) fails.push(`outline entry ${i} sub-entries ${subs.join(' ')} != h3 ids ${h3s.join(' ')}`);
  });
  document.querySelectorAll('.toc a').forEach(a => { if (!document.getElementById(a.hash.slice(1))) fails.push(`outline link ${a.hash} has no target`); });
  const band = document.querySelector('main > header.band');
  const owners = [...(band?.querySelectorAll('.owners > li') || [])];
  const key = [...document.querySelectorAll('.key > li')];
  if (key.length !== owners.length) fails.push(`key has ${key.length} entries for ${owners.length} owners`);
  key.forEach((k, i) => { if (owners[i] && (k.className !== owners[i].className || !k.textContent.trim())) fails.push(`key entry ${i} does not match its owner`); });
  if (!document.querySelector('.side .brand b')?.textContent.trim()) fails.push('outline brand is empty');
  const side = document.getElementById('side').getBoundingClientRect();
  const menuShown = getComputedStyle(document.getElementById('menu')).display !== 'none';
  if (menuShown === wide) fails.push(`menu button ${menuShown ? 'shown' : 'hidden'} at this width`);
  if (wide && !(near(side.left, 0) && side.width > 200)) fails.push(`outline is not pinned at the left at desktop width (left ${side.left}, width ${side.width})`);
  if (!wide && side.right > 1) fails.push('outline is not tucked away at phone width');
  if (document.querySelector('fieldset, input, textarea, nav.pages, #copy-answers')) fails.push('page still has a form control or pages nav');
  if (document.querySelector('link[data-fonts], link[href*="fonts.g"]')) fails.push('page still loads web fonts');
  for (const t of document.querySelectorAll('table.cases, table.matrix')) {
    const tally = (t.closest('.scroll') || t).nextElementSibling;
    const rows = t.tBodies[0].rows.length;
    const pills = t.querySelectorAll('tbody td:last-child .pill').length;
    if (!tally?.classList.contains('tally')) { fails.push('table has no tally line'); continue; }
    const nums = tally.textContent.split(' · ').map(p => parseInt(p, 10));
    if (nums[0] !== rows) fails.push(`tally says ${nums[0]} rows, table has ${rows}`);
    if (nums.slice(1).reduce((a, b) => a + b, 0) !== pills) fails.push(`tally counts don't add up to ${pills} pills`);
  }

  // Contrast of text on the surface behind it (WCAG AA, 4.5:1).
  const rgb = c => (c.match(/[\d.]+/g) || []).map(Number);
  const lum = ([r, g, b]) => [r, g, b].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; })
    .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const surface = el => {
    for (let e = el; e; e = e.parentElement) {
      const c = rgb(getComputedStyle(e).backgroundColor);
      if (c.length === 3 || c[3] > 0.5) return c.slice(0, 3);
    }
    return rgb(getComputedStyle(document.body).backgroundColor);
  };
  const probes = ['main p', '.tldr dt', 'thead th', '.id', '.pill', '.pill.pass', '.pill.fail', '.pill.warn', '.pill.info', '.sev.high', '.sev.med', '.sev.low',
    '.callout > b', '.callout.risk > b', '.callout.assume > b', '.callout.ok > b', '.phases li', '.phases li.now', '.band-no', '.band-sub', '.band-meta dt', '.owners i', '.menu', '.brand b', '.brand span', '.key li',
    '.msg', '.msg.reply', '.node small', '.flow li', '.flow li.dec', '.flow .exit', '.matrix td.y', '.matrix td.n', '.tally', '.seq-note', '.tag', '.toc a', '.toc a.on', '.ledger cite', '.ledger .meta'];
  for (const sel of probes) {
    const el = document.querySelector(sel);
    if (!el || getComputedStyle(el).display === 'none') continue;
    const c = ratio(rgb(getComputedStyle(el).color), surface(el));
    if (c < 4.5) fails.push(`contrast ${c.toFixed(2)} for "${sel}"`);
  }
  for (const node of document.querySelectorAll('.node.new, .node.chg, .node.ext, .node.gone')) {
    const tag = getComputedStyle(node, '::after');
    const c = ratio(rgb(tag.color), rgb(tag.backgroundColor));
    if (c < 4.5) fails.push(`contrast ${c.toFixed(2)} for the ${node.classList[1]} node tag`);
  }
  return fails;
}

let failed = 0;
for (const [name, type] of Object.entries(browsers)) {
  const browser = await type.launch();
  for (const viewport of viewports) {
    for (const scheme of ['light', 'dark']) {
      const context = await browser.newContext({ viewport, colorScheme: scheme });
      for (const file of files) {
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', e => errors.push(`page error: ${e.message}`));
        page.on('console', m => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
        await page.goto(pathToFileURL(file).href, { waitUntil: 'domcontentloaded' });
        const fails = [...errors, ...await page.evaluate(inspect, { scheme, wide: viewport.width > 1000, paper: PAPER[scheme] })];
        fails.push(...await scrollSpy(page));
        if (viewport.width <= 1000) fails.push(...await drawer(page));

        // The viewer's explicit theme choice beats the OS setting in both directions.
        const flip = scheme === 'light' ? 'dark' : 'light';
        const flipped = await page.evaluate(t => { document.documentElement.dataset.theme = t; const c = getComputedStyle(document.body).backgroundColor; delete document.documentElement.dataset.theme; return c; }, flip);
        if (flipped !== PAPER[flip]) fails.push(`data-theme="${flip}" gives background ${flipped}`);

        await page.screenshot({ path: join(out, `${basename(dirname(file))}-${basename(file, '.html')}-${name}-${viewport.width}-${scheme}.png`), fullPage: true });
        const label = `${name.padEnd(8)} ${String(viewport.width).padStart(4)} ${scheme.padEnd(5)} ${basename(dirname(file))}/${basename(file)}`;
        if (fails.length) { failed++; console.log(`✗ ${label}\n    ${fails.join('\n    ')}`); } else console.log(`✓ ${label}`);
        await page.close();
      }
      await context.close();
    }
  }
  await browser.close();
}

// Scroll-spy: the outline marks the section in view with exactly one .toc a.on, and follows the scroll.
async function scrollSpy(page) {
  const fails = [];
  const mark = () => page.evaluate(() => {
    const on = [...document.querySelectorAll('.toc a.on')];
    const entry = on[0]?.closest('.toc > ul > li');
    const idx = entry ? [...document.querySelectorAll('.toc > ul > li')].indexOf(entry) : -1;
    const secs = [...document.querySelectorAll('main > section')];
    let want = 0;
    secs.forEach((s, i) => { if (s.getBoundingClientRect().top <= innerHeight * 0.22) want = i; });
    return { count: on.length, idx, want };
  });
  const count = await page.$$eval('main > section', s => s.length);
  for (const i of new Set([0, 1, Math.floor(count / 2), count - 1])) {
    await page.evaluate(i => {
      const el = document.querySelectorAll('main > section')[i];
      scrollTo({ top: i === 0 ? 0 : el.getBoundingClientRect().top + scrollY - 10, behavior: 'instant' });
    }, i);
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    const m = await mark();
    if (m.count !== 1) fails.push(`scroll-spy marks ${m.count} entries at section ${i}`);
    else if (m.idx !== m.want) fails.push(`scroll-spy marks section ${m.idx} but section ${m.want} is in view`);
  }
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  return fails;
}

// Phone width: the menu opens the outline as a drawer; Escape, the scrim and a link close it.
async function drawer(page) {
  const fails = [];
  const open = () => page.evaluate(() => document.getElementById('side').classList.contains('open'));
  if (await open()) fails.push('drawer starts open');
  await page.click('#menu');
  if (!await open()) fails.push('the menu button does not open the drawer');
  if (await page.getAttribute('#menu', 'aria-expanded') !== 'true') fails.push('aria-expanded is not true on an open drawer');
  // Wait for the slide-in to land rather than a fixed sleep: a cold WebKit context on CI can take longer than 0.2 s.
  await page.waitForFunction(() => document.getElementById('side').getBoundingClientRect().left >= -1, null, { timeout: 3000 }).catch(() => {});
  const settled = await page.$eval('#side', e => e.getBoundingClientRect());
  if (settled.left < -1 || settled.right > 390) fails.push(`open drawer sits at ${Math.round(settled.left)}..${Math.round(settled.right)}`);
  if (await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)) fails.push('open drawer makes the page scroll sideways');
  await page.keyboard.press('Escape');
  if (await open()) fails.push('Escape does not close the drawer');
  if (await page.getAttribute('#menu', 'aria-expanded') !== 'false') fails.push('aria-expanded is not false after Escape');
  await page.click('#menu');
  await page.click('#scrim', { position: { x: 380, y: 400 } });
  if (await open()) fails.push('the scrim does not close the drawer');
  await page.click('#menu');
  await page.evaluate(() => document.querySelector('.toc a').click());
  if (await open()) fails.push('following an outline link does not close the drawer');
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  return fails;
}

console.log(failed ? `\n${failed} page render(s) failed` : '\nall renders passed');
process.exit(failed ? 1 : 0);
