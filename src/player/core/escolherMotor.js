/**
 * Escolhe o motor de vídeo pelo arquivo.
 *
 * O `<video>` do navegador é leve e usa a placa de vídeo, mas só abre certos
 * formatos. O Movi (~9 MB de download) abre os demais, como MKV, e poupa o
 * servidor de converter.
 *
 * @param {Object|null} item - Item do Jellyfin com `MediaSources`
 * @param {string|null} [versaoId] - Versão escolhida, se houver mais de uma
 * @param {(tipo: string) => string} [podeTocar] - `canPlayType` do navegador
 * @returns {'html5'|null} `null` mantém o motor recomendado
 */
export function escolherMotor(item, versaoId = null, podeTocar = (tipo) => document.createElement('video').canPlayType(tipo)) {
    const versoes = item?.MediaSources || [];
    const versao = versoes.find((v) => v.Id === versaoId) || versoes[0];
    if (!versao) return null;

    const recipientes = String(versao.Container || '').toLowerCase().split(',');
    if (!recipientes.some((r) => r === 'mp4' || r === 'm4v')) return null;

    const faixas = versao.MediaStreams || [];
    const video = faixas.find((f) => f.Type === 'Video');
    const audios = faixas.filter((f) => f.Type === 'Audio');
    // 8 bits 4:2:0: é o H.264 que todo navegador decodifica
    if (video?.Codec !== 'h264' || (video.BitDepth && video.BitDepth > 8)) return null;
    // O <video> não troca de faixa de áudio dentro do arquivo
    if (audios.length > 1) return null;
    if (audios.some((a) => a.Codec !== 'aac' && a.Codec !== 'mp3')) return null;
    return podeTocar('video/mp4; codecs="avc1.640028, mp4a.40.2"') ? 'html5' : null;
}
