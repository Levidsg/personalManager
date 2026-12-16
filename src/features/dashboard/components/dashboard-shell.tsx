'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Switch } from '@/components/ui/switch';
import { formatarMes, somarMeses } from '@/lib/dates';
import type { getDashboardData } from '../queries';
import { IndicadoresFaixa } from './indicadores-faixa';
import { ProximosDiasAgenda } from './proximos-dias-agenda';
import { DespesasCategoriaBloco } from './despesas-categoria-bloco';

type DashboardData = Awaited<ReturnType<typeof getDashboardData>>;

export function DashboardShell({ dados }: { dados: DashboardData }) {
  const router = useRouter();

  const [visao, setVisao] = useState<'tudo' | 'freela'>(dados.visao);
  const [comparar, setComparar] = useState(true);

  const mesAnterior = somarMeses(dados.competencia, -1);
  const proximoMes = somarMeses(dados.competencia, 1);

  const handleMudarMes = (novoMes: string) => {
    router.push(`/?mes=${novoMes}&visao=${visao}`);
  };

  const handleMudarVisao = (novaVisao: 'tudo' | 'freela') => {
    setVisao(novaVisao);
    router.push(`/?mes=${dados.competencia}&visao=${novaVisao}`);
  };

  return (
    <div className="space-y-6">
      {dados.config.nomeUsuario && (
        <h2 className="text-title1 font-bold tracking-tight text-label">
          Olá, {dados.config.nomeUsuario}
        </h2>
      )}

      {/* Controles Globais do Topo (§9) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {/* Controle Segmentado de Visão */}
        <div className="flex items-center gap-3">
          <SegmentedControl
            itens={[
              { valor: 'tudo', rotulo: 'Tudo' },
              { valor: 'freela', rotulo: 'Freela' },
            ]}
            valor={visao}
            onChange={(v) => handleMudarVisao(v as 'tudo' | 'freela')}
          />
        </div>

        {/* Navegação de Mês & Comparação */}
        <div className="flex items-center gap-4">
          {/* Seletor de Competência */}
          <div className="inline-flex items-center gap-1.5 p-1 rounded-xl bg-card border border-border">
            <button
              type="button"
              onClick={() => handleMudarMes(mesAnterior)}
              className="size-8 rounded-lg flex items-center justify-center text-secondary hover:text-label hover:bg-card-secondary transition-colors cursor-pointer"
              title="Mês anterior"
              aria-label="Mês anterior"
            >
              <ChevronLeft className="size-4" />
            </button>

            <span className="text-subhead font-semibold text-label px-2 capitalize min-w-[130px] text-center">
              {formatarMes(dados.competencia)}
            </span>

            <button
              type="button"
              onClick={() => handleMudarMes(proximoMes)}
              className="size-8 rounded-lg flex items-center justify-center text-secondary hover:text-label hover:bg-card-secondary transition-colors cursor-pointer"
              title="Próximo mês"
              aria-label="Próximo mês"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>

          {/* Interruptor Comparar (§9) */}
          <div className="hidden sm:flex items-center gap-2">
            <span className="text-caption2 text-tertiary">Comparar</span>
            <Switch
              checked={comparar}
              onCheckedChange={setComparar}
              rotulo="Comparar com mês anterior"
            />
          </div>
        </div>
      </div>

      {/* Faixa de Indicadores (§9.1 - grade 2x2 no celular, 4 colunas desktop) */}
      <IndicadoresFaixa
        visao={visao}
        comparar={comparar}
        dadosTudo={dados.indicadores.tudo}
        dadosFreela={dados.indicadores.freela}
      />

      {/* Despesas por categoria + agenda dos próximos 14 dias */}
      <div
        className={
          visao === 'tudo'
            ? 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-start'
            : 'grid grid-cols-1 gap-6'
        }
      >
        {visao === 'tudo' && (
          <div className="lg:col-span-7 xl:col-span-8">
            <DespesasCategoriaBloco itens={dados.despesasPorCategoria} />
          </div>
        )}
        <div className={visao === 'tudo' ? 'lg:col-span-5 xl:col-span-4' : ''}>
          <ProximosDiasAgenda itens={dados.agenda} />
        </div>
      </div>
    </div>
  );
}
