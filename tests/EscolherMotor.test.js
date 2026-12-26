import assert from 'node:assert/strict';
import test from 'node:test';
import { escolherMotor } from '../src/player/core/escolherMotor.js';

const toca = () => 'probably';
const versao = (extra = {}, audios = ['aac']) => ({
    Id: 'a',
    Container: 'mov,mp4,m4a,3gp,3g2,mj2',
    MediaStreams: [
        { Type: 'Video', Codec: 'h264', BitDepth: 8 },
        ...audios.map((Codec) => ({ Type: 'Audio', Codec }))
    ],
    ...extra
});
const motor = (...versoes) => escolherMotor({ MediaSources: versoes }, null, toca);

test('MP4 com H.264 e AAC vai para o vídeo do navegador', () => {
    assert.equal(motor(versao()), 'html5');
});

test('formatos que o navegador não abre ficam com o motor recomendado', () => {
    assert.equal(motor(versao({ Container: 'mkv' })), null);
    assert.equal(motor(versao({}, ['ac3'])), null);
    assert.equal(motor(versao({ MediaStreams: [{ Type: 'Video', Codec: 'hevc' }] })), null);
    assert.equal(motor(versao({ MediaStreams: [{ Type: 'Video', Codec: 'h264', BitDepth: 10 }] })), null);
});

test('dublado e legendado no mesmo arquivo precisa do motor que troca de áudio', () => {
    assert.equal(motor(versao({}, ['aac', 'aac'])), null);
});

test('decide pela versão escolhida', () => {
    const item = { MediaSources: [versao({ Container: 'mkv' }), versao({ Id: 'b' })] };
    assert.equal(escolherMotor(item, null, toca), null);
    assert.equal(escolherMotor(item, 'b', toca), 'html5');
});

test('sem dados do arquivo ou sem suporte, não interfere', () => {
    assert.equal(escolherMotor(null, null, toca), null);
    assert.equal(escolherMotor({ MediaSources: [versao()] }, null, () => ''), null);
});
