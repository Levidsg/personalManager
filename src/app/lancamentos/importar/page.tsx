import { ArrowLeft } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getCategorias } from '@/features/categorias/queries';
import { ImportarExtrato } from '@/features/importacao/components/importar-extrato';

export const metadata: Metadata = { title: 'Importar extrato' };

export default async function ImportarExtratoPage() {
  const categorias = await getCategorias();

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="space-y-3">
        <Link
          href="/lancamentos"
          className="alvo-toque inline-flex items-center gap-1.5 text-caption1 font-medium text-secondary transition-colors hover:text-label"
        >
          <ArrowLeft className="size-4" />
          Lançamentos
        </Link>
        <div>
          <h2 className="text-title1 font-semibold tracking-tight text-label">Importar extrato</h2>
          <p className="mt-0.5 text-footnote text-secondary">
            Traga as transações do banco e confira a categoria de cada gasto antes de salvar.
          </p>
        </div>
      </div>
      <ImportarExtrato categorias={categorias.map((c) => ({ id: c.id, nome: c.nome }))} />
    </div>
  );
}
