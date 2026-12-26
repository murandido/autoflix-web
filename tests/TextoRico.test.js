import test from 'node:test';
import assert from 'node:assert/strict';
import { textoRico } from '../src/utils/TextoRico.js';

test('mantém a formatação simples', () => {
    assert.equal(textoRico('Um<br/>dois <b>três</b>'), 'Um<br>dois <b>três</b>');
    assert.equal(textoRico('Tom &amp; Jerry'), 'Tom &amp; Jerry');
    assert.equal(textoRico('5 < 6 & 7'), '5 &lt; 6 &amp; 7');
    assert.equal(textoRico(null), '');
});

test('tira links, imagens, scripts e atributos', () => {
    assert.equal(textoRico('<a href="x">site</a>'), 'site');
    assert.equal(textoRico('<script>alert(1)</script>oi'), 'oi');
    assert.equal(textoRico('<img src=x onerror=alert(1)>oi'), 'oi');
    assert.equal(textoRico('<b onclick="alert(1)">oi</b>'), '<b>oi</b>');
    for (const t of ['<scr<script></script>ipt>alert(1)</script>', '<img src=x onerror=alert(1)', '<svg/onload=alert(1)>', '&lt;img src=x&gt;'])
        assert.doesNotMatch(textoRico(t), /<(?!\/?(br|p|b|i|em|strong)>)/);
});
