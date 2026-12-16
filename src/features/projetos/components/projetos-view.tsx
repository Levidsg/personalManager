'use client';

import { useState, type ReactNode } from 'react';
import { SegmentedControl } from '@/components/ui/segmented-control';
import type { OpcoesDeProjeto, ProjetoComRelacoes } from '../queries';
import { ProjetosKanban } from './projetos-kanban';
import { ProjetosLista } from './projetos-lista';

type ModoVisao = 'quadro' | 'lista';

export function ProjetosView({
  projetos,
  opcoes,
  acao,
}: {
  projetos: ProjetoComRelacoes[];
  opcoes: OpcoesDeProjeto;
  /** Ação principal da tela (ex.: "Novo projeto"), na mesma linha da troca de visão. */
  acao?: ReactNode;
}) {
  // O quadro é a visão principal; a lista fica como alternativa compacta.
  const [modo, setModo] = useState<ModoVisao>('quadro');

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <SegmentedControl
          itens={[
            { valor: 'quadro', rotulo: 'Quadro' },
            { valor: 'lista', rotulo: 'Lista' },
          ]}
          valor={modo}
          onChange={(novo) => setModo(novo as ModoVisao)}
          rotuloAcessivel="Visualização dos projetos"
        />
        {acao}
      </div>

      {modo === 'quadro' ? (
        <ProjetosKanban projetos={projetos} opcoes={opcoes} />
      ) : (
        <ProjetosLista projetos={projetos} />
      )}
    </div>
  );
}
