import { z } from 'zod';

const data = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida');

export const transacaoExtratoSchema = z.object({
  data,
  descricao: z.string().trim().min(1).max(100),
  valorCentavos: z.number().int().refine((v) => v !== 0, 'Valor zerado'),
  movimentoInterno: z.enum(['transferencia', 'reserva', 'estorno']).optional(),
});

export const prepararImportacaoSchema = z.array(transacaoExtratoSchema).min(1).max(1000);

export const itemImportacaoSchema = z.discriminatedUnion('tipo', [
  z.object({
    tipo: z.literal('despesa'),
    data,
    descricao: z.string().trim().min(1).max(100),
    valorCentavos: z.number().int().positive(),
    categoriaId: z.string().uuid('Escolha a categoria de todas as despesas marcadas'),
    metodoPagamento: z.enum(['dinheiro', 'cartao_credito', 'pix', 'cartao_debito', 'boleto']),
  }),
  z.object({
    tipo: z.literal('receita'),
    data,
    descricao: z.string().trim().min(1).max(100),
    valorCentavos: z.number().int().positive(),
    tipoEntrada: z.enum(['salario', 'extras', 'fundo_anterior', 'outras']),
  }),
]);

export const importarLancamentosSchema = z.array(itemImportacaoSchema).min(1).max(1000);

export type TransacaoParaPreparar = z.infer<typeof transacaoExtratoSchema>;
export type ItemImportacao = z.infer<typeof itemImportacaoSchema>;

export interface TransacaoPreparada extends TransacaoParaPreparar {
  /** Sugestão para despesas; null quando não há palpite. */
  categoriaSugeridaId: string | null;
  /** Já existe lançamento com mesma data, valor e tipo. */
  duplicada: boolean;
}
