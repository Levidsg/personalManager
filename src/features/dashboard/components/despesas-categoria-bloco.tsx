'use client';

import { Moeda } from '@/components/ui/moeda';
import { formatarMoeda, type Centavos } from '@/lib/money';

interface CategoriaDespesaItem {
  id: string;
  nome: string;
  cor: string;
  totalCentavos: Centavos;
  percentual: number;
}

/**
 * Cores por ordem de peso: a maior categoria leva o azul do app, as seguintes
 * tons distintos e sóbrios, e da sexta em diante tudo vira cinza ("o resto").
 */
const PALETA = ['var(--accent)', '#2a9d8f', '#e9a23b', '#c8553d', '#7d6bb3'];
const COR_RESTO = 'var(--text-3)';

export function DespesasCategoriaBloco({ itens }: { itens: CategoriaDespesaItem[] }) {
  if (itens.length === 0) {
    return (
      <div className="space-y-2 rounded-2xl border border-border bg-card p-5 shadow-xs">
        <h3 className="text-headline font-semibold text-label">Despesas por categoria</h3>
        <p className="text-footnote text-secondary">Nenhuma despesa lançada neste mês.</p>
      </div>
    );
  }

  const ordenados = [...itens].sort((a, b) => b.totalCentavos - a.totalCentavos);
  const total = ordenados.reduce((s, c) => s + c.totalCentavos, 0);
  const cor = (i: number) => PALETA[i] ?? COR_RESTO;

  return (
    <div className="space-y-5 rounded-2xl border border-border bg-card p-5 shadow-xs">
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="text-headline font-semibold text-label">Despesas por categoria</h3>
        <span data-sensivel className="text-title3 font-semibold tabular-nums text-label">
          <Moeda centavos={total} />
        </span>
      </div>

      {/* Uma barra só, cada categoria no seu tamanho real. */}
      <div className="flex h-4 w-full gap-0.5 overflow-hidden rounded-md" role="img" aria-label="Divisão das despesas por categoria">
        {ordenados.map((c, i) => (
          <div
            key={c.id}
            title={`${c.nome}: ${c.percentual}%`}
            className="h-full first:rounded-l-md last:rounded-r-md"
            style={{ flexGrow: c.totalCentavos, flexBasis: 0, minWidth: 4, backgroundColor: cor(i) }}
          />
        ))}
      </div>

      {/* A lista é a legenda. */}
      <ul className="grid gap-x-8 sm:grid-cols-2">
        {ordenados.map((c, i) => (
          <li key={c.id} className="flex h-10 items-center gap-3 border-b border-separator text-subhead last:border-b-0 sm:[&:nth-last-child(2):nth-child(odd)]:border-b-0">
            <span className="size-2.5 shrink-0 rounded-sm" style={{ backgroundColor: cor(i) }} />
            <span className="min-w-0 flex-1 truncate text-label">{c.nome}</span>
            <span className="w-10 text-right text-footnote tabular-nums text-tertiary">{c.percentual}%</span>
            <span data-sensivel className="w-24 text-right tabular-nums text-label" aria-label={formatarMoeda(c.totalCentavos)}>
              <Moeda centavos={c.totalCentavos} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
