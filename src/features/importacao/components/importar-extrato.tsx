'use client';

import { AlertTriangle, ArrowLeftRight, Check, CircleCheck, FileUp, Loader2, RotateCcw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useState, useTransition, type DragEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/components/ui/toast';
import { cn } from '@/lib/cn';
import { formatarData, mesDe, nomeDoMes, primeiroDia, somarMeses } from '@/lib/dates';
import {
  ErroExtrato,
  chaveDescricao,
  decodificarArquivo,
  detectarFormato,
  lerExtrato,
  type Conferencia,
  type MotivoInterno,
  type TransacaoExtrato,
} from '@/lib/extrato';
import { formatarMoeda } from '@/lib/money';
import { importarLancamentos, prepararImportacao } from '../actions';
import type { ItemImportacao } from '../schema';
import { plural } from '@/lib/plural';

type Metodo = 'pix' | 'cartao_debito' | 'cartao_credito' | 'dinheiro' | 'boleto';
type TipoEntrada = 'salario' | 'extras' | 'fundo_anterior' | 'outras';

const METODOS: { valor: Metodo; rotulo: string }[] = [
  { valor: 'pix', rotulo: 'Pix' },
  { valor: 'cartao_debito', rotulo: 'Débito' },
  { valor: 'cartao_credito', rotulo: 'Crédito' },
  { valor: 'dinheiro', rotulo: 'Dinheiro' },
  { valor: 'boleto', rotulo: 'Boleto' },
];

const ENTRADAS: { valor: TipoEntrada; rotulo: string }[] = [
  { valor: 'outras', rotulo: 'Outras entradas' },
  { valor: 'extras', rotulo: 'Extras / freela' },
  { valor: 'salario', rotulo: 'Salário' },
  { valor: 'fundo_anterior', rotulo: 'Fundo anterior' },
];

interface Linha {
  id: number;
  data: string;
  descricao: string;
  /** Com sinal, como veio do arquivo. */
  valorOriginal: number;
  marcada: boolean;
  duplicada: boolean;
  interno?: MotivoInterno;
  categoriaId: string | null;
  /** O usuário escolheu a categoria desta linha (não propaga por cima). */
  categoriaManual: boolean;
  tipoEntrada: TipoEntrada;
}

const MOTIVOS: Record<MotivoInterno, string> = {
  transferencia: 'Entre suas contas',
  reserva: 'Caixinha / reserva',
  estorno: 'Estornado',
};

type Filtro = 'todas' | 'pendentes' | 'despesas' | 'receitas';

interface Props {
  categorias: { id: string; nome: string }[];
}

const campo =
  'h-11 w-full rounded-xl border border-border bg-card-secondary px-3 text-subhead text-label lg:h-9 lg:text-footnote ' +
  'focus:outline-none focus:ring-2 focus:ring-accent/30';

export function ImportarExtrato({ categorias }: Props) {
  const router = useRouter();
  const [linhas, setLinhas] = useState<Linha[] | null>(null);
  const [nomeArquivo, setNomeArquivo] = useState('');
  const [pareceFatura, setPareceFatura] = useState(false);
  const [conferencia, setConferencia] = useState<Conferencia | null>(null);
  const [positivoEhGasto, setPositivoEhGasto] = useState(false);
  const [metodo, setMetodo] = useState<Metodo>('pix');
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [arrastando, setArrastando] = useState(false);
  const [lendo, startLeitura] = useTransition();
  const [salvando, startSalvar] = useTransition();

  const tipoDe = (l: Linha) => {
    const valor = positivoEhGasto ? -l.valorOriginal : l.valorOriginal;
    return valor < 0 ? 'despesa' : 'receita';
  };

  const abrirArquivo = (arquivo: File) => {
    startLeitura(async () => {
      try {
        const bytes = await arquivo.arrayBuffer();
        const texto =
          detectarFormato(arquivo.name, '') === 'pdf'
            ? await (await import('@/lib/extrato/pdf')).extrairTextoPdf(bytes)
            : decodificarArquivo(bytes);
        const lido = lerExtrato(arquivo.name, texto);
        // Fatura de cartão: os gastos vêm positivos. Para sugerir categorias, invertemos o sinal.
        const transacoes: TransacaoExtrato[] = lido.pareceFatura
          ? lido.transacoes.map((t) => ({ ...t, valorCentavos: -t.valorCentavos }))
          : [...lido.transacoes];
        // O saldo que sobrou no fim do extrato vira o "Fundo anterior" do mês seguinte.
        const fundo = lido.saldoFinal && lido.saldoFinal.valorCentavos > 0 ? lido.saldoFinal : null;
        if (fundo) {
          const mes = mesDe(fundo.data);
          transacoes.push({
            data: primeiroDia(somarMeses(mes, 1)),
            descricao: `Saldo que sobrou em ${nomeDoMes(mes)}`,
            valorCentavos: fundo.valorCentavos,
          });
        }
        const preparadas = await prepararImportacao(transacoes);
        setNomeArquivo(arquivo.name);
        setPareceFatura(lido.pareceFatura);
        setConferencia(lido.conferencia ?? null);
        setPositivoEhGasto(false);
        setMetodo(lido.pareceFatura ? 'cartao_credito' : 'pix');
        setFiltro('todas');
        setLinhas(
          preparadas.map((t, i) => ({
            id: i,
            data: t.data,
            descricao: t.descricao,
            valorOriginal: t.valorCentavos,
            marcada: !t.duplicada && !t.movimentoInterno,
            duplicada: t.duplicada,
            interno: t.movimentoInterno,
            categoriaId: t.categoriaSugeridaId,
            categoriaManual: false,
            tipoEntrada: fundo && i === preparadas.length - 1 ? 'fundo_anterior' : 'outras',
          })),
        );
      } catch (erro) {
        toast.erro(
          erro instanceof ErroExtrato
            ? erro.message
            : 'Não consegui ler esse arquivo. Use o extrato em PDF, OFX ou CSV exportado pelo banco.',
        );
      }
    });
  };

  const atualizar = (id: number, mudanca: Partial<Linha>) =>
    setLinhas((atual) => atual?.map((l) => (l.id === id ? { ...l, ...mudanca } : l)) ?? null);

  /** Escolher a categoria de uma compra aplica a mesma às compras parecidas ainda não escolhidas. */
  const escolherCategoria = (alvo: Linha, categoriaId: string) => {
    const chave = chaveDescricao(alvo.descricao);
    setLinhas(
      (atual) =>
        atual?.map((l) => {
          if (l.id === alvo.id) return { ...l, categoriaId, categoriaManual: true };
          if (chave && !l.categoriaManual && chaveDescricao(l.descricao) === chave) return { ...l, categoriaId };
          return l;
        }) ?? null,
    );
  };

  const resumo = useMemo(() => {
    const marcadas = (linhas ?? []).filter((l) => l.marcada);
    let saldo = 0;
    let semCategoria = 0;
    for (const l of marcadas) {
      const valor = positivoEhGasto ? -l.valorOriginal : l.valorOriginal;
      saldo += valor;
      if (valor < 0 && !l.categoriaId) semCategoria++;
    }
    return { marcadas: marcadas.length, saldo, semCategoria };
  }, [linhas, positivoEhGasto]);

  const visiveis = useMemo(() => {
    if (!linhas) return [];
    return linhas.filter((l) => {
      const tipo = tipoDe(l);
      if (filtro === 'despesas') return tipo === 'despesa';
      if (filtro === 'receitas') return tipo === 'receita';
      if (filtro === 'pendentes') return l.marcada && tipo === 'despesa' && !l.categoriaId;
      return true;
    });
    // tipoDe depende só de positivoEhGasto
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linhas, filtro, positivoEhGasto]);

  const importar = () => {
    if (!linhas) return;
    if (resumo.semCategoria > 0) {
      setFiltro('pendentes');
      toast.erro(`Escolha a categoria de ${plural(resumo.semCategoria, 'despesa', 'despesas')} antes de importar`);
      return;
    }
    const itens: ItemImportacao[] = linhas
      .filter((l) => l.marcada)
      .map((l) => {
        const valor = positivoEhGasto ? -l.valorOriginal : l.valorOriginal;
        return valor < 0
          ? {
              tipo: 'despesa',
              data: l.data,
              descricao: l.descricao,
              valorCentavos: -valor,
              categoriaId: l.categoriaId!,
              metodoPagamento: metodo,
            }
          : { tipo: 'receita', data: l.data, descricao: l.descricao, valorCentavos: valor, tipoEntrada: l.tipoEntrada };
      });

    startSalvar(async () => {
      try {
        const { importados } = await importarLancamentos(itens);
        toast.sucesso(`${plural(importados, 'lançamento importado', 'lançamentos importados')}`);
        // Abre o mês com mais lançamentos importados.
        const porMes = new Map<string, number>();
        for (const i of itens) porMes.set(mesDe(i.data), (porMes.get(mesDe(i.data)) ?? 0) + 1);
        const [mes] = [...porMes.entries()].sort((a, b) => b[1] - a[1])[0] ?? [];
        router.push(mes ? `/lancamentos?mes=${mes}` : '/lancamentos');
      } catch (erro) {
        toast.erro(erro instanceof Error ? erro.message : 'Não foi possível importar.');
      }
    });
  };

  /* ---------------- passo 1: escolher arquivo ---------------- */

  if (!linhas) {
    const soltar = (e: DragEvent) => {
      e.preventDefault();
      setArrastando(false);
      const arquivo = e.dataTransfer.files[0];
      if (arquivo) abrirArquivo(arquivo);
    };
    return (
      <div className="space-y-4">
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setArrastando(true);
          }}
          onDragLeave={() => setArrastando(false)}
          onDrop={soltar}
          className={cn(
            'flex min-h-64 cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed bg-card px-6 py-10 text-center transition-colors duration-150',
            arrastando ? 'border-accent bg-accent/5' : 'border-border-strong hover:border-accent/60',
            lendo && 'pointer-events-none opacity-70',
          )}
        >
          <span className="flex size-14 items-center justify-center rounded-2xl bg-accent/10 text-accent">
            {lendo ? <Loader2 className="size-7 animate-spin" /> : <FileUp className="size-7" strokeWidth={1.75} />}
          </span>
          <span className="text-headline font-semibold text-label">
            {lendo ? 'Lendo o extrato…' : 'Escolha o extrato do banco'}
          </span>
          <span className="max-w-sm text-footnote text-label-2">
            PDF, OFX ou CSV. Nada é salvo até você revisar e confirmar.
          </span>
          {!lendo && (
            <span className="mt-1 inline-flex h-11 items-center rounded-control bg-accent-fill px-5 text-headline font-semibold text-on-accent lg:h-9 lg:text-subhead">
              Escolher arquivo
            </span>
          )}
          <input
            type="file"
            accept=".pdf,.ofx,.csv,.txt,application/pdf,text/csv,application/x-ofx"
            className="sr-only"
            onChange={(e) => {
              const arquivo = e.target.files?.[0];
              if (arquivo) abrirArquivo(arquivo);
              e.target.value = '';
            }}
          />
        </label>

        <div className="rounded-2xl bg-card p-4 text-footnote text-label-2">
          <p className="font-semibold text-label">Onde encontro o arquivo?</p>
          <p className="mt-1">
            No app ou site do banco, abra o extrato da conta (ou a fatura do cartão), escolha o período e procure por
            &quot;Exportar&quot;. O PDF do extrato de conta do Mercado Pago é lido direto; OFX e CSV também funcionam.
            Rendimentos diários viram um lançamento só, e transferências entre suas contas, caixinhas e estornos
            já vêm desmarcados.
          </p>
        </div>
      </div>
    );
  }

  /* ---------------- passo 2: revisar ---------------- */

  const barraDeAcao = (
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <p className="text-subhead font-semibold text-label">
          {resumo.marcadas} de {linhas.length} marcadas
        </p>
        <p className={cn('text-caption1', resumo.semCategoria ? 'text-warning' : 'text-label-2')}>
          {resumo.semCategoria
            ? `${plural(resumo.semCategoria, 'despesa sem categoria', 'despesas sem categoria')}`
            : `Saldo ${formatarMoeda(resumo.saldo, { sinal: true })}`}
        </p>
      </div>
      <Button onClick={importar} disabled={salvando || resumo.marcadas === 0}>
        {salvando ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
        Importar {resumo.marcadas || ''}
      </Button>
    </div>
  );

  return (
    <div className="space-y-4 pb-28 lg:pb-0">
      {/* Arquivo e opções gerais */}
      <div className="space-y-4 rounded-2xl bg-card p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-subhead font-semibold text-label">{nomeArquivo}</p>
            <p className="text-caption1 text-label-2">{linhas.length} transações encontradas</p>
          </div>
          <Button variante="simples" tamanho="sm" onClick={() => setLinhas(null)}>
            <RotateCcw className="size-4" />
            Trocar
          </Button>
        </div>

        {conferencia && <AvisoConferencia conferencia={conferencia} />}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="metodo-importacao" className="mb-1.5 block text-caption1 font-medium text-label-2">
              Forma de pagamento das despesas
            </label>
            <select
              id="metodo-importacao"
              value={metodo}
              onChange={(e) => setMetodo(e.target.value as Metodo)}
              className={campo}
            >
              {METODOS.map((m) => (
                <option key={m.valor} value={m.valor}>
                  {m.rotulo}
                </option>
              ))}
            </select>
          </div>
          {pareceFatura && (
            <div className="flex items-center justify-between gap-3 rounded-xl bg-card-secondary px-3 py-2">
              <span className="text-footnote text-label-2">
                Todos os valores vieram positivos: tratei como gastos de fatura.
              </span>
              <Switch
                checked={!positivoEhGasto}
                onCheckedChange={(v) => setPositivoEhGasto(!v)}
                rotulo="Tratar valores como gastos"
              />
            </div>
          )}
        </div>

        <div className="hidden border-t border-separator pt-4 lg:block">{barraDeAcao}</div>
      </div>

      {/* Filtros */}
      <div role="tablist" aria-label="Filtrar transações" className="flex flex-wrap gap-1.5">
        {(
          [
            ['todas', 'Todas'],
            ['pendentes', `Sem categoria${resumo.semCategoria ? ` (${resumo.semCategoria})` : ''}`],
            ['despesas', 'Despesas'],
            ['receitas', 'Receitas'],
          ] as const
        ).map(([valor, rotulo]) => (
          <button
            key={valor}
            type="button"
            role="tab"
            aria-selected={filtro === valor}
            onClick={() => setFiltro(valor)}
            className={cn(
              'alvo-toque h-9 rounded-full px-4 text-footnote font-medium transition-colors duration-150',
              filtro === valor ? 'bg-accent-fill text-on-accent' : 'bg-fill text-label-2 active:bg-fill-2',
            )}
          >
            {rotulo}
          </button>
        ))}
      </div>

      {/* Transações */}
      <ul className="divide-y divide-separator overflow-hidden rounded-2xl bg-card">
        {visiveis.length === 0 && (
          <li className="p-6 text-center text-footnote text-label-2">Nada por aqui neste filtro.</li>
        )}
        {visiveis.map((l) => {
          const tipo = tipoDe(l);
          const valor = Math.abs(l.valorOriginal);
          const faltaCategoria = l.marcada && tipo === 'despesa' && !l.categoriaId;
          return (
            <li key={l.id} className={cn('flex gap-3 p-3 transition-opacity', !l.marcada && 'opacity-55')}>
              <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center lg:size-9">
                <input
                  type="checkbox"
                  checked={l.marcada}
                  onChange={(e) => atualizar(l.id, { marcada: e.target.checked })}
                  aria-label={`Importar ${l.descricao}`}
                  className="size-5 cursor-pointer accent-[var(--accent-fill)]"
                />
              </label>
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="line-clamp-2 text-subhead font-medium break-words text-label">{l.descricao}</p>
                    <p className="flex flex-wrap items-center gap-x-2 text-caption1 text-label-2">
                      {formatarData(l.data, { omitirAnoSe: Number(l.data.slice(0, 4)) })}
                      {l.duplicada && (
                        <span className="inline-flex items-center gap-1 font-medium text-warning">
                          <AlertTriangle className="size-3" aria-hidden="true" />
                          Parece já lançado
                        </span>
                      )}
                      {l.interno && (
                        <span className="inline-flex items-center gap-1 font-medium text-label-2">
                          <ArrowLeftRight className="size-3" aria-hidden="true" />
                          {MOTIVOS[l.interno]}
                        </span>
                      )}
                    </p>
                  </div>
                  <span
                    data-sensivel
                    className={cn(
                      'shrink-0 text-subhead font-semibold tabular-nums',
                      tipo === 'despesa' ? 'text-label' : 'text-positive',
                    )}
                  >
                    {tipo === 'despesa' ? '−' : '+'}
                    {formatarMoeda(valor)}
                  </span>
                </div>
                {tipo === 'despesa' ? (
                  <select
                    aria-label={`Categoria de ${l.descricao}`}
                    value={l.categoriaId ?? ''}
                    onChange={(e) => escolherCategoria(l, e.target.value)}
                    disabled={!l.marcada}
                    className={cn(campo, faltaCategoria && 'border-warning ring-1 ring-warning/30')}
                  >
                    <option value="" disabled>
                      Escolha a categoria
                    </option>
                    {categorias.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                  </select>
                ) : (
                  <select
                    aria-label={`Tipo de entrada de ${l.descricao}`}
                    value={l.tipoEntrada}
                    onChange={(e) => atualizar(l.id, { tipoEntrada: e.target.value as TipoEntrada })}
                    disabled={!l.marcada}
                    className={campo}
                  >
                    {ENTRADAS.map((t) => (
                      <option key={t.valor} value={t.valor}>
                        {t.rotulo}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {/* Barra fixa no celular, acima da barra de abas */}
      <div className="material fixed inset-x-3 bottom-[calc(var(--tabbar-h)+var(--safe-bottom)+0.5rem)] z-40 rounded-2xl border border-separator p-3 shadow-float lg:hidden">
        {barraDeAcao}
      </div>
    </div>
  );
}

function AvisoConferencia({ conferencia: c }: { conferencia: Conferencia }) {
  const bate = c.entradasCentavos === c.lidasEntradas && c.saidasCentavos === c.lidasSaidas;
  return (
    <div
      className={cn(
        'flex items-start gap-2 rounded-xl px-3 py-2.5 text-footnote',
        bate ? 'bg-positive/10 text-label' : 'bg-warning/10 text-label',
      )}
    >
      {bate ? (
        <CircleCheck className="mt-0.5 size-4 shrink-0 text-positive" aria-hidden="true" />
      ) : (
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
      )}
      <p>
        {bate ? 'Conferido com o extrato: ' : 'Os totais não bateram com o extrato. Revise antes de importar. '}
        entradas <span data-sensivel>{formatarMoeda(c.lidasEntradas)}</span> e saídas{' '}
        <span data-sensivel>{formatarMoeda(Math.abs(c.lidasSaidas))}</span>
        {!bate && (
          <>
            {' '}
            (o banco informa <span data-sensivel>{formatarMoeda(c.entradasCentavos)}</span> e{' '}
            <span data-sensivel>{formatarMoeda(Math.abs(c.saidasCentavos))}</span>)
          </>
        )}
        .
      </p>
    </div>
  );
}
