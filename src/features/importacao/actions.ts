'use server';

import { and, desc, eq, gte, isNotNull, lte } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { db } from '@/db/client';
import { categorias, lancamentos } from '@/db/schema';
import { chaveDescricao, sugerirCategoria } from '@/lib/extrato';
import {
  importarLancamentosSchema,
  prepararImportacaoSchema,
  type ItemImportacao,
  type TransacaoParaPreparar,
  type TransacaoPreparada,
} from './schema';

/** Categoria mais usada para cada "chave" de descrição nas despesas já lançadas. */
async function historicoDeCategorias(): Promise<Map<string, string>> {
  const linhas = await db
    .select({ descricao: lancamentos.descricao, categoriaId: lancamentos.categoriaId })
    .from(lancamentos)
    .where(and(eq(lancamentos.tipo, 'despesa'), isNotNull(lancamentos.categoriaId)))
    .orderBy(desc(lancamentos.data))
    .limit(3000);

  const contagem = new Map<string, Map<string, number>>();
  for (const l of linhas) {
    const chave = chaveDescricao(l.descricao);
    if (!chave || !l.categoriaId) continue;
    const porCategoria = contagem.get(chave) ?? new Map<string, number>();
    porCategoria.set(l.categoriaId, (porCategoria.get(l.categoriaId) ?? 0) + 1);
    contagem.set(chave, porCategoria);
  }

  const mapa = new Map<string, string>();
  for (const [chave, porCategoria] of contagem) {
    const [melhor] = [...porCategoria.entries()].sort((a, b) => b[1] - a[1]);
    if (melhor) mapa.set(chave, melhor[0]);
  }
  return mapa;
}

/**
 * Recebe as transações lidas do arquivo (no navegador) e devolve, para cada uma,
 * a categoria sugerida e se ela parece já ter sido lançada.
 */
export async function prepararImportacao(
  transacoes: TransacaoParaPreparar[],
): Promise<TransacaoPreparada[]> {
  const lista = prepararImportacaoSchema.parse(transacoes);
  const datas = lista.map((t) => t.data).sort();

  const [listaCategorias, historico, existentes] = await Promise.all([
    db.select({ id: categorias.id, nome: categorias.nome }).from(categorias),
    historicoDeCategorias(),
    db
      .select({ data: lancamentos.data, valorCentavos: lancamentos.valorCentavos, tipo: lancamentos.tipo })
      .from(lancamentos)
      .where(and(gte(lancamentos.data, datas[0]!), lte(lancamentos.data, datas[datas.length - 1]!))),
  ]);

  // Conta quantos lançamentos iguais já existem, para não marcar duas compras iguais no mesmo dia.
  const jaLancados = new Map<string, number>();
  for (const e of existentes) {
    const chave = `${e.data}|${e.valorCentavos}|${e.tipo}`;
    jaLancados.set(chave, (jaLancados.get(chave) ?? 0) + 1);
  }

  return lista.map((t) => {
    const tipo = t.valorCentavos < 0 ? 'despesa' : 'receita';
    const chave = `${t.data}|${Math.abs(t.valorCentavos)}|${tipo}`;
    const restantes = jaLancados.get(chave) ?? 0;
    if (restantes > 0) jaLancados.set(chave, restantes - 1);
    return {
      ...t,
      categoriaSugeridaId: tipo === 'despesa' ? sugerirCategoria(t.descricao, listaCategorias, historico) : null,
      duplicada: restantes > 0,
    };
  });
}

/** Grava as transações revisadas de uma vez (tudo ou nada). */
export async function importarLancamentos(itens: ItemImportacao[]) {
  const lista = importarLancamentosSchema.parse(itens);
  const trabalhoPorCategoria = new Map(
    (await db.select({ id: categorias.id, trabalhoPadrao: categorias.trabalhoPadrao }).from(categorias)).map(
      (c) => [c.id, c.trabalhoPadrao],
    ),
  );

  await db.transaction(async (tx) => {
    await tx.insert(lancamentos).values(
      lista.map((item) =>
        item.tipo === 'despesa'
          ? {
              tipo: 'despesa' as const,
              descricao: item.descricao,
              valorCentavos: item.valorCentavos,
              data: item.data,
              categoriaId: item.categoriaId,
              metodoPagamento: item.metodoPagamento,
              trabalho: trabalhoPorCategoria.get(item.categoriaId) ?? false,
              origem: 'manual' as const,
            }
          : {
              tipo: 'receita' as const,
              descricao: item.descricao,
              valorCentavos: item.valorCentavos,
              data: item.data,
              tipoEntrada: item.tipoEntrada,
              origem: 'manual' as const,
            },
      ),
    );
  });

  revalidatePath('/lancamentos');
  revalidatePath('/financas');
  revalidatePath('/');
  return { importados: lista.length };
}
