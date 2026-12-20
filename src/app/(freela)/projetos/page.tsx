import { getProjetos } from '@/features/projetos/queries';
import { ProjetosView } from '@/features/projetos/components/projetos-view';
import { NovoProjetoSheet } from '@/features/projetos/components/novo-projeto-sheet';

export const dynamic = 'force-dynamic';

export default async function ProjetosPage() {
  const dados = await getProjetos();

  return (
    <div className="space-y-5">
      {/* No celular o título já está na barra do topo; aqui só no desktop. */}
      <div className="hidden lg:block">
        <h2 className="text-title1 font-semibold tracking-tight text-label">Projetos</h2>
        <p className="mt-0.5 text-footnote text-secondary">
          Arraste os cards para acompanhar cada etapa até a entrega
        </p>
      </div>

      <ProjetosView
        projetos={dados.projetos}
        opcoes={{ clientes: dados.clientes, servicos: dados.servicos }}
        acao={<NovoProjetoSheet clientes={dados.clientes} servicos={dados.servicos} />}
      />
    </div>
  );
}
