import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const html = await readFile(path.join(root,'index.html'),'utf8');
const assets = JSON.parse(await readFile(path.join(root,'asset-manifest.json'),'utf8'));

test('15 worksheet formats, with a gameboard inside the stack',()=>{
  const formats=[...html.matchAll(/data-resource-format="([^"]+)"/g)].map(x=>x[1]);
  assert.equal(formats.length,15);
  assert.equal(new Set(formats).size,15);
  const gameboard=formats.findIndex(x=>x.includes('game-board'));
  assert.ok(gameboard>0&&gameboard<14);
});
test('SEO points at the production domain',()=>{
  assert.ok(html.includes('<link rel="canonical" href="https://nickhu.info/">'));
  assert.match(html,/<meta name="robots" content="index, follow/);
  assert.ok(!html.includes('cdn-cgi/challenge-platform'));
  assert.ok(!html.includes('width="1" height="1"'));
});
test('JavaScript syntax and complete media manifest',()=>{
  for(const f of ['project-browser.js','kurb-explorer.js','worksheet-stack.js','main.js','bot-gallery.js','oil-surface.js']) {
    execFileSync(process.execPath,['--check',path.join(root,f)]);
  }
  assert.equal(assets.length,41);
  assert.equal(new Set(assets).size,41);
  assert.equal(assets.filter(p=>p.endsWith('.gif')).length,10);
  assert.ok(assets.some(p=>p.endsWith('.woff2')));
});

test('project tabs and preview controls identify their panels and initial selections', () => {
  const tabs = [...html.matchAll(/<a [^>]*data-project-tab="([^"]+)"[^>]*>/g)];
  const panels = [...html.matchAll(/<article [^>]*id="([^"]+)" data-project-panel[^>]*>/g)];
  assert.equal(tabs.filter(([tab]) => tab.includes('aria-selected="true"')).length, 1);
  assert.deepEqual(tabs.map(t => t[1]), panels.map(p => p[1]));
  for (const [i, [tab, id]] of tabs.entries()) {
    assert.ok(tab.includes(`aria-controls="${id}"`) && tab.includes(`href="#${id}"`));
    assert.equal(tab.includes('aria-selected="true"'), !panels[i][0].includes('hidden'));
  }
  const kurb = html.match(/<article [^>]*id="kurb"[^>]*data-kurb-view="([^"]+)"[^>]*>([\s\S]*?)<\/article>/);
  const buttons = [...kurb[2].matchAll(/<button [^>]*data-kurb-view="([^"]+)"[^>]*>([^<]+)<\/button>/g)];
  assert.ok(buttons.length > 1);
  assert.deepEqual(buttons.filter(([tag]) => tag.includes('aria-pressed="true"')).map(b => b[1]), [kurb[1]]);
  assert.equal(new Set(buttons.map(b => b[2].trim())).size, buttons.length);
  for (const [button] of buttons) {
    const target = button.match(/aria-controls="([^"]+)"/)[1];
    assert.ok(kurb[2].includes(`id="${target}"`));
  }
  assert.match(kurb[2], /data-kurb-caption="" aria-live="polite" aria-atomic="true"/);
});

test('sliding selection follows the existing accessible navigation state', async () => {
  const styles = await readFile(path.join(root, 'portfolio.css'), 'utf8');
  assert.match(styles, /\.project-tabs:has\(> :nth-child\(2\)\[aria-selected="true"\]\)/);
  assert.match(styles, /\.view-switch:has\(> :nth-child\(3\)\[aria-pressed="true"\]\)/);
  assert.match(styles, /transition: transform 280ms/);
  assert.match(styles, /translateX\(calc\(var\(--active-index\)/);
  assert.match(styles, /translateY\(calc\(var\(--active-index\)/);
  assert.match(styles, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.view-switch::before,[\s\S]*?transition: none/);
});


test('micro-interactions preserve the static heading, final statistics and reduced motion', async () => {
  const css = await readFile(path.join(root, 'portfolio.css'), 'utf8');
  const browser = await readFile(path.join(root, 'project-browser.js'), 'utf8');
  const main = await readFile(path.join(root, 'main.js'), 'utf8');
  assert.match(html, /<h1 [^>]*id="intro-title"[^>]*>\s*<span class="hero-line">[^<]+<\/span>\s*<span class="hero-line">[^<]+<\/span>\s*<\/h1>/);
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\) \{\s*\.hero-line/);
  assert.doesNotMatch(css, /\.portrait-frame:(hover|active) img/);
  assert.match(browser, /revealProject\(next, direction, animate\)/);
  assert.match(browser, /if \(!animate \|\| reduced\.matches \|\| !panel\.animate\) return;/);
  assert.match(main, /node\.textContent = finalValue/);
  assert.match(main, /reducedMotion\.addEventListener\('change', onMotionChange\)/);
  for (const target of [46,1000,4,100]) {
    assert.ok(html.includes(`data-count-to="${target}"`));
  }
});


test('scroll reveals and accessible bot reactions without extra project or contact effects', async () => {
  const css = await readFile(path.join(root, 'portfolio.css'), 'utf8');
  const main = await readFile(path.join(root, 'main.js'), 'utf8');
  const bots = await readFile(path.join(root, 'bot-gallery.js'), 'utf8');
  assert.equal((html.match(/class="bot-trigger"/g) || []).length, 10);
  assert.equal((html.match(/aria-label="Animate [^"]+"/g) || []).length, 10);
  assert.match(bots, /button\.addEventListener\('click', \(\) => react\(button\)\)/);
  assert.match(bots, /if \(preference\.matches \|\| !sprite\.animate\) return;/);
  assert.match(main, /observer\.unobserve\(entry\.target\)/);
  assert.match(main, /target\.getBoundingClientRect\(\)\.top >= innerHeight/);
  assert.doesNotMatch(css, /--project-accent:/);
  assert.doesNotMatch(css, /@keyframes contact-spectrum/);
  assert.match(css, /\.bot-trigger\.bot-reacting/);
});


test('project and disclosure resize animations retain native state and motion preferences', async () => {
  const browser = await readFile(path.join(root, 'project-browser.js'), 'utf8');
  assert.match(browser, /function resizeBrowser\(update, animate = true\)/);
  assert.match(browser, /heightAnimation\?\.cancel\(\)/);
  assert.match(browser, /details\.open = state\.open/);
  assert.match(browser, /settleDisclosures\(\)/);
  assert.equal((html.match(/<details class="project-details">/g) || []).length, 3);
});

test('KURB has separate mobile compositions, with all vendor labels and animation hooks', async () => {
  const css = await readFile(path.join(root, 'portfolio.css'), 'utf8');
  const explorer = await readFile(path.join(root, 'kurb-explorer.js'), 'utf8');
  const mobile = html.match(/<g class="kurb-mobile-collection"[\s\S]*?<g class="kurb-mobile-vectors"/)?.[0] || '';
  for (const vendor of ['eBay','Depop','Mercari (JP)','Kindal','HULA','Tradera','Grailed','Vestiaire','Bunjang','Rakuten','ALLU','Feelway']) assert.ok(mobile.includes('>'+vendor+'</text>'));
  assert.equal((html.match(/data-mobile-garment="/g) || []).length, 4);
  assert.equal((html.match(/data-mobile-match="/g) || []).length, 2);
  assert.match(explorer, /mobile \? '0 0 480 600' : '0 0 1100 720'/);
  assert.match(explorer, /renderMobileCollection\(elapsed, still\)/);
  assert.match(explorer, /renderMobileSimilarity\(elapsed, still\)/);
  assert.match(css, /aspect-ratio: 480 \/ 600/);
});
