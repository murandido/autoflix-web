/** Mostra "Importar" nos dois menus a quem pode usar, e só onde o servidor tem o serviço. */

import { eventBus } from '../core/EventBus.js';
import { state } from '../core/StateManager.js';
import { focusManager } from '../ui/FocusManager.js';
import { podeImportar } from './servico.js';

export function ligarMenuImportar() {
    let vez = 0;
    const conferir = async () => {
        const esta = ++vez;
        const pode = Boolean(state.get('user:authenticated')) && (await podeImportar());
        // Trocaram de perfil enquanto o servidor respondia
        if (esta !== vez) return;
        for (const id of ['sidebar-importar', 'mobile-more-importar']) {
            const botao = document.getElementById(id);
            if (botao) botao.hidden = !pode;
        }
        focusManager.invalidateCache('sidebar');
    };
    for (const evento of ['auth:login', 'auth:logout', 'auth:restored']) eventBus.on(evento, conferir);
    conferir();
}
