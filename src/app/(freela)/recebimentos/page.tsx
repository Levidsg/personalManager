import { getRecebimentos } from '@/features/recebimentos/queries';
import { RecebimentosTabs } from '@/features/recebimentos/components/recebimentos-tabs';
import { NovoRecebimentoSheet } from '@/features/recebimentos/components/novo-recebimento-sheet';

export const dynamic = 'force-dynamic';

interface RecebimentosPageProps {
  searchParams: Promise<{
    clienteId?: string;
  }>;
}

export default async function RecebimentosPage({ searchParams }: RecebimentosPageProps) {
  const [dados, resolvedSearchParams] = await Promise.all([
    getRecebimentos(),
    searchParams,
  ]);
  const clienteIdInicial =
    typeof resolvedSearchParams.clienteId === 'string' &&
    resolvedSearchParams.clienteId.trim() !== ''
      ? resolvedSearchParams.clienteId.trim()
      : undefined;

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-title1 font-semibold tracking-tight text-label">
            Recebimentos
          </h2>
          <p className="text-footnote text-secondary mt-0.5">
            Parcelas a vencer, atrasadas e já recebidas
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <NovoRecebimentoSheet projetos={dados.projetos} />
        </div>
      </div>

      {/* Abas e Listagem com Ações */}
      <RecebimentosTabs
        aReceber={dados.aReceber}
        atrasados={dados.atrasados}
        recebidos={dados.recebidos}
        totalAReceberCentavos={dados.totalAReceberCentavos}
        totalAtrasadoCentavos={dados.totalAtrasadoCentavos}
        totalRecebidoCentavos={dados.totalRecebidoCentavos}
        clientes={dados.clientes}
        projetos={dados.projetos}
        clienteIdInicial={clienteIdInicial}
      />
    </div>
  );
}
