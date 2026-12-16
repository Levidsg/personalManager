import 'server-only';

import { cache } from 'react';
import { eq } from 'drizzle-orm';
import { db } from '@/db/client';
import { configuracoes, ID_CONFIGURACOES_UNICA } from '@/db/schema';
import type { Identidade } from './tipos';

export const IDENTIDADE_PADRAO: Identidade = { nomeApp: 'Controle', nomeExibicao: null };

/**
 * Nome do app e nome de exibição definidos em Ajustes.
 * `cache` faz o layout, os metadados e o manifesto dividirem uma única consulta por requisição.
 * Nunca lança: se o banco falhar, usa o padrão para não derrubar o app inteiro.
 */
export const getIdentidade = cache(async (): Promise<Identidade> => {
  try {
    const config = await db.query.configuracoes.findFirst({
      where: eq(configuracoes.id, ID_CONFIGURACOES_UNICA),
      columns: { nomeApp: true, nomeExibicao: true },
    });
    return {
      nomeApp: config?.nomeApp?.trim() || IDENTIDADE_PADRAO.nomeApp,
      nomeExibicao: config?.nomeExibicao?.trim() || null,
    };
  } catch (erro) {
    console.error('[identidade]', erro);
    return IDENTIDADE_PADRAO;
  }
});
