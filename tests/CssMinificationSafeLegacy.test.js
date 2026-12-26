import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import postcss from 'postcss';
import cssnano from 'cssnano';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');


test('CSS Variables: Details, Library, and Home pages contain required baseline variables', () => {
    const detailsCss = fs.readFileSync(path.resolve(rootDir, 'src/styles/details.css'), 'utf8');
    assert.match(detailsCss, /:root[^{]*\{[^}]*--jf-background-rgb\s*:/, 'details.css must declare --jf-background-rgb on :root');

    const libraryCss = fs.readFileSync(path.resolve(rootDir, 'src/styles/library.css'), 'utf8');
    assert.match(libraryCss, /:root[^{]*\{[^}]*--grid-card-margin\s*:/, 'library.css must declare --grid-card-margin on :root');
    assert.match(libraryCss, /:root[^{]*\{[^}]*--grid-columns\s*:/, 'library.css must declare --grid-columns on :root');

    const homeCss = fs.readFileSync(path.resolve(rootDir, 'src/styles/home.css'), 'utf8');
    assert.match(homeCss, /var\(--card-width,\s*240px\)/, 'home.css must include fallback for --card-width');
    assert.match(homeCss, /var\(--card-height,\s*360px\)/, 'home.css must include fallback for --card-height');
});


