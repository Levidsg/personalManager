'use client';

import { useState, useTransition, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CurrencyInput } from '@/components/ui/currency-input';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import type { Centavos } from '@/lib/money';
import { atualizarProjeto, excluirProjeto } from '../actions';

/** Campos editáveis de um projeto (o status muda arrastando o card ou pelo menu). */
export interface ProjetoEditavel {
  id: string;
  clienteId: string;
  servicoId: string;
  titulo: string;
  descricao: string | null;
  valorTotalCentavos: Centavos;
  prazoEntrega: string;
  revisoesIncluidas: number;
  revisoesUsadas: number;
  horasEstimadas: number | null;
  totalRecebidoCentavos: Centavos;
}

interface Opcao {
  id: string;
  nome: string;
}

const campo =
  'w-full h-11 px-3.5 rounded-xl bg-card border border-border text-label text-body focus:outline-hidden focus:ring-2 focus:ring-accent/30';

function Rotulo({ htmlFor, children }: { htmlFor: string; children: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="text-caption1 font-medium text-secondary block mb-1.5">
      {children}
    </label>
  );
}

export function EditarProjetoSheet({
  projeto,
  clientes,
  servicos,
  aberto,
  onAbertoChange,
  aoExcluir,
}: {
  projeto: ProjetoEditavel | null;
  clientes: Opcao[];
  servicos: Opcao[];
  aberto: boolean;
  onAbertoChange: (aberto: boolean) => void;
  /** Chamado depois de excluir (ex.: voltar para a lista quando se está no detalhe). */
  aoExcluir?: () => void;
}) {
  const router = useRouter();
  const [salvando, startSalvar] = useTransition();
  const [excluindo, startExcluir] = useTransition();
  const [form, setForm] = useState<ProjetoEditavel | null>(projeto);
  const [abertoAntes, setAbertoAntes] = useState(aberto);

  // Ao abrir, recarrega o formulário com o projeto escolhido (descarta edição não salva).
  if (aberto !== abertoAntes) {
    setAbertoAntes(aberto);
    if (aberto) setForm(projeto);
  }

  if (!form) return null;

  const atualizar = <K extends keyof ProjetoEditavel>(chave: K, valor: ProjetoEditavel[K]) =>
    setForm((atual) => (atual ? { ...atual, [chave]: valor } : atual));

  const valorMudou = projeto !== null && form.valorTotalCentavos !== projeto.valorTotalCentavos;
  const podeExcluir = form.totalRecebidoCentavos === 0;

  const salvar = (e: React.FormEvent) => {
    e.preventDefault();
    if (form.titulo.trim().length < 2) {
      toast.erro('O título deve ter pelo menos 2 caracteres.');
      return;
    }
    if (form.valorTotalCentavos <= 0) {
      toast.erro('O valor total deve ser maior que zero.');
      return;
    }
    if (form.revisoesUsadas > form.revisoesIncluidas + 50) {
      toast.erro('Confira o número de revisões usadas.');
      return;
    }

    startSalvar(async () => {
      try {
        await atualizarProjeto(form.id, {
          clienteId: form.clienteId,
          servicoId: form.servicoId,
          titulo: form.titulo.trim(),
          descricao: form.descricao?.trim() || null,
          valorTotalCentavos: form.valorTotalCentavos,
          prazoEntrega: form.prazoEntrega,
          revisoesIncluidas: form.revisoesIncluidas,
          revisoesUsadas: form.revisoesUsadas,
          horasEstimadas: form.horasEstimadas,
        });
        toast.sucesso('Projeto salvo.');
        onAbertoChange(false);
      } catch (err: unknown) {
        toast.erro(err instanceof Error ? err.message : 'Não foi possível salvar o projeto.');
      }
    });
  };

  const excluir = () => {
    if (!confirm(`Excluir "${form.titulo}"? As parcelas e as horas registradas também serão removidas.`))
      return;
    startExcluir(async () => {
      try {
        await excluirProjeto(form.id);
        toast.sucesso('Projeto excluído.');
        onAbertoChange(false);
        if (aoExcluir) aoExcluir();
        else router.refresh();
      } catch (err: unknown) {
        toast.erro(err instanceof Error ? err.message : 'Não foi possível excluir o projeto.');
      }
    });
  };

  const ocupado = salvando || excluindo;

  return (
    <Sheet open={aberto} onOpenChange={onAbertoChange}>
      <SheetContent
        titulo="Editar projeto"
        descricao={form.titulo}
        rodape={
          <Button
            type="submit"
            form="form-editar-projeto"
            larguraTotal
            disabled={ocupado}
          >
            {salvando ? 'Salvando…' : 'Salvar alterações'}
          </Button>
        }
      >
        <form id="form-editar-projeto" onSubmit={salvar} className="space-y-4 py-2 pb-4">
          <div>
            <Rotulo htmlFor="editar-titulo">Título</Rotulo>
            <input
              id="editar-titulo"
              type="text"
              required
              value={form.titulo}
              onChange={(e) => atualizar('titulo', e.target.value)}
              className={campo}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Rotulo htmlFor="editar-cliente">Cliente</Rotulo>
              <select
                id="editar-cliente"
                value={form.clienteId}
                onChange={(e) => atualizar('clienteId', e.target.value)}
                className={campo}
              >
                {/* Mantém o cliente atual mesmo se ele estiver arquivado. */}
                {!clientes.some((c) => c.id === form.clienteId) && (
                  <option value={form.clienteId}>Cliente atual (arquivado)</option>
                )}
                {clientes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Rotulo htmlFor="editar-servico">Serviço</Rotulo>
              <select
                id="editar-servico"
                value={form.servicoId}
                onChange={(e) => atualizar('servicoId', e.target.value)}
                className={campo}
              >
                {!servicos.some((s) => s.id === form.servicoId) && (
                  <option value={form.servicoId}>Serviço atual (inativo)</option>
                )}
                {servicos.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nome}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Rotulo htmlFor="editar-valor">Valor total</Rotulo>
              <CurrencyInput
                id="editar-valor"
                value={form.valorTotalCentavos}
                onChange={(v) => atualizar('valorTotalCentavos', v)}
              />
            </div>
            <div>
              <Rotulo htmlFor="editar-prazo">Prazo de entrega</Rotulo>
              <input
                id="editar-prazo"
                type="date"
                required
                value={form.prazoEntrega}
                onChange={(e) => atualizar('prazoEntrega', e.target.value)}
                className={campo}
              />
            </div>
          </div>
          {valorMudou && (
            <p className="-mt-2 text-caption2 text-tertiary">
              As parcelas já cadastradas não mudam. Ajuste os valores delas em Recebimentos.
            </p>
          )}

          <div className="grid grid-cols-3 gap-3">
            <div>
              <Rotulo htmlFor="editar-rev-incluidas">Revisões</Rotulo>
              <input
                id="editar-rev-incluidas"
                type="number"
                min={0}
                inputMode="numeric"
                value={form.revisoesIncluidas}
                onChange={(e) => atualizar('revisoesIncluidas', Math.max(0, Number(e.target.value)))}
                className={campo}
              />
            </div>
            <div>
              <Rotulo htmlFor="editar-rev-usadas">Usadas</Rotulo>
              <input
                id="editar-rev-usadas"
                type="number"
                min={0}
                inputMode="numeric"
                value={form.revisoesUsadas}
                onChange={(e) => atualizar('revisoesUsadas', Math.max(0, Number(e.target.value)))}
                className={campo}
              />
            </div>
            <div>
              <Rotulo htmlFor="editar-horas">Horas est.</Rotulo>
              <input
                id="editar-horas"
                type="number"
                min={0}
                inputMode="numeric"
                placeholder="—"
                value={form.horasEstimadas ?? ''}
                onChange={(e) =>
                  atualizar(
                    'horasEstimadas',
                    e.target.value === '' ? null : Math.max(0, Number(e.target.value)),
                  )
                }
                className={campo}
              />
            </div>
          </div>

          <div>
            <Rotulo htmlFor="editar-descricao">Escopo e observações</Rotulo>
            <textarea
              id="editar-descricao"
              rows={3}
              value={form.descricao ?? ''}
              onChange={(e) => atualizar('descricao', e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-card border border-border text-label text-body focus:outline-hidden focus:ring-2 focus:ring-accent/30 resize-none"
            />
          </div>

          {podeExcluir && (
            <div className="pt-2 border-t border-separator">
              <Button
                variante="destrutivo"
                tamanho="sm"
                onClick={excluir}
                disabled={ocupado}
                icone={<Trash2 className="size-4" />}
              >
                {excluindo ? 'Excluindo…' : 'Excluir projeto'}
              </Button>
            </div>
          )}
        </form>
      </SheetContent>
    </Sheet>
  );
}

/** Botão "Editar" + sheet, para telas fora do quadro (ex.: detalhe do projeto). */
export function EditarProjetoBotao({
  projeto,
  clientes,
  servicos,
}: {
  projeto: ProjetoEditavel;
  clientes: Opcao[];
  servicos: Opcao[];
}) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <Button
        variante="secundario"
        tamanho="sm"
        onClick={() => setAberto(true)}
        icone={<Pencil className="size-4" />}
      >
        Editar
      </Button>
      <EditarProjetoSheet
        projeto={projeto}
        clientes={clientes}
        servicos={servicos}
        aberto={aberto}
        onAbertoChange={setAberto}
        aoExcluir={() => router.push('/projetos')}
      />
    </>
  );
}
