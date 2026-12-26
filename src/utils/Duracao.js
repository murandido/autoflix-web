const TICKS_POR_MINUTO = 600000000;

/**
 * Duração curta: "4 min", "1h", "2h05".
 * @param {number} ticks
 * @returns {string}
 */
export function duracao(ticks) {
    const total = Math.max(1, Math.round((ticks || 0) / TICKS_POR_MINUTO));
    const horas = Math.floor(total / 60);
    const minutos = total % 60;
    if (!horas) return `${minutos} min`;
    return minutos ? `${horas}h${String(minutos).padStart(2, '0')}` : `${horas}h`;
}
