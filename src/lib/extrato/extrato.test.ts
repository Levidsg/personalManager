import { describe, expect, it } from 'vitest';
import {
  ErroExtrato,
  chaveDescricao,
  detectarFormato,
  lerCsv,
  lerData,
  lerExtrato,
  lerOfx,
  lerPdf,
  lerValor,
  sugerirCategoria,
} from '.';

describe('lerValor', () => {
  it.each([
    ['1.234,56', 123456],
    ['-45,90', -4590],
    ['45.90', 4590],
    ['R$ 1.234,56', 123456],
    ['(12,00)', -1200],
    ['1,234.56', 123456],
    ['10,00-', -1000],
    ['abc', null],
    ['', null],
  ])('%s → %s', (bruto, esperado) => {
    expect(lerValor(bruto)).toBe(esperado);
  });
});

describe('lerData', () => {
  it.each([
    ['31/12/2026', '2026-12-31'],
    ['1/2/26', '2026-02-01'],
    ['2026-12-31', '2026-12-31'],
    ['20261231120000[-3:BRT]', '2026-12-31'],
    ['31/02/2026', null],
    ['ontem', null],
  ])('%s → %s', (bruto, esperado) => {
    expect(lerData(bruto)).toBe(esperado);
  });
});

const OFX = `OFXHEADER:100
DATA:OFXSGML
CHARSET:1252

<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20261203000000[-3:BRT]
<TRNAMT>-52.30
<FITID>1
<MEMO>COMPRA CARTAO - SUPERMERCADO BOM PRECO
</STMTTRN>
<STMTTRN>
<TRNTYPE>CREDIT
<DTPOSTED>20261205000000[-3:BRT]
<TRNAMT>2500.00
<FITID>2
<NAME>PIX RECEBIDO CLIENTE
</STMTTRN>
</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;

describe('lerOfx', () => {
  it('lê transações SGML sem tags de fechamento', () => {
    expect(lerOfx(OFX)).toEqual([
      { data: '2026-12-03', descricao: 'COMPRA CARTAO - SUPERMERCADO BOM PRECO', valorCentavos: -5230 },
      { data: '2026-12-05', descricao: 'PIX RECEBIDO CLIENTE', valorCentavos: 250000 },
    ]);
  });

  it('detecta OFX pelo conteúdo mesmo sem extensão', () => {
    expect(lerExtrato('extrato.txt', OFX).transacoes).toHaveLength(2);
  });
});

describe('lerCsv', () => {
  it('lê CSV brasileiro com ponto e vírgula', () => {
    const csv = 'Data;Descrição;Valor\n03/12/2026;"Padaria; Centro";-12,50\n05/12/2026;Salário;3.000,00\n';
    const r = lerCsv(csv);
    expect(r.transacoes).toEqual([
      { data: '2026-12-03', descricao: 'Padaria; Centro', valorCentavos: -1250 },
      { data: '2026-12-05', descricao: 'Salário', valorCentavos: 300000 },
    ]);
    expect(r.pareceFatura).toBe(false);
  });

  it('reconhece fatura de cartão (tudo positivo, colunas em inglês)', () => {
    const csv = 'date,title,amount\n2026-12-01,Netflix,55.90\n2026-12-02,Uber,23.10\n';
    const r = lerCsv(csv);
    expect(r.transacoes).toHaveLength(2);
    expect(r.pareceFatura).toBe(true);
  });

  it('avisa quando faltam colunas', () => {
    expect(() => lerCsv('nome;idade\nAna;30')).toThrow(/data e valor/);
  });
});

describe('sugerirCategoria', () => {
  const categorias = [
    { id: 'mercado', nome: 'Supermercado' },
    { id: 'transporte', nome: 'Gasolina / Transporte' },
    { id: 'lazer', nome: 'Lazer e Entretenimento' },
  ];

  it('usa o histórico antes das palavras-chave', () => {
    const historico = new Map([[chaveDescricao('UBER *TRIP'), 'lazer']]);
    expect(sugerirCategoria('Uber *Trip', categorias, historico)).toBe('lazer');
  });

  it('cai nas palavras-chave sem histórico', () => {
    expect(sugerirCategoria('COMPRA CARTAO - SUPERMERCADO BOM PRECO', categorias, new Map())).toBe('mercado');
    expect(sugerirCategoria('POSTO IPIRANGA 123', categorias, new Map())).toBe('transporte');
    expect(sugerirCategoria('Netflix.com', categorias, new Map())).toBe('lazer');
  });

  it('não chuta quando não sabe', () => {
    expect(sugerirCategoria('XPTO LTDA', categorias, new Map())).toBeNull();
  });
});

describe('lerPdf (extrato de conta Mercado Pago)', () => {
  // Texto como o pdf.js extrai: descrições longas quebram linha; cabeçalho repete a cada página.
  const texto = [
    '1/2 ',
    'EXTRATO DE CONTA',
    'Fulana Teste da Silva',
    'CPF/CNPJ:  00000000000   1   12345678 Agência:   Conta: ',
    'De 01-11-2026 al 30-11-2026',
    'Periodo: Saldo inicial:   R$ 100,00   Entradas:   R$ 330,05',
    'Saidas:   R$ -290,00',
    'Saldo final:   R$ 140,05',
    'DETALHE DOS MOVIMENTOS',
    'Data   Descrição   ID da operação   Valor   Saldo',
    '03-11-2026   Rendimentos   1752560574647   R$ 0,03   R$ 100,03',
    '03-11-2026   Pix enviado Padaria',
    'Pão Quente  187595265844   R$ -10,00   R$ 90,03',
    '04-11-2026',
    'Pagamento com Pix Loja',
    'Exemplo LTDA.',
    '187777261440   R$ -60,00   R$ 30,03',
    '05-11-2026   Pix recebido FULANA',
    'TESTE DA SILVA   187894067800   R$ 200,00   R$ 230,03',
    'Mercado Pago Instituição de Pagamento Ltda. CNPJ n.º 10.573.521/0001-91. Av. das Nações Unidas, nº 3.003',
    '2/2 ',
    'Data   Descrição   ID da operação   Valor   Saldo',
    '06-11-2026   Dinheiro reservado Viagem   190000000001   R$ -100,00   R$ 130,03',
    '07-11-2026   Reembolso de transferência enviada Loja',
    'Exemplo LTDA.  187777261440   R$ 60,00   R$ 190,03',
    '08-11-2026   Pagamento Netflix   190000000002   R$ -120,00   R$ 70,03',
    '09-11-2026   Dinheiro retirado Viagem   190000000003   R$ 70,00   R$ 140,03',
    '10-11-2026   Rendimentos   1752560574648   R$ 0,02   R$ 140,05',
  ].join('\n');

  it('lê todas as linhas, inclusive descrições quebradas, e confere com os totais', () => {
    const r = lerPdf(texto);
    expect(r.conferencia).toEqual({
      entradasCentavos: 33005,
      saidasCentavos: -29000,
      lidasEntradas: 33005,
      lidasSaidas: -29000,
    });
    expect(r.transacoes.map((t) => t.descricao)).toContain('Pagamento com Pix Loja Exemplo LTDA.');
    expect(r.transacoes.find((t) => t.descricao.startsWith('Pix enviado'))).toMatchObject({
      data: '2026-11-03',
      descricao: 'Pix enviado Padaria Pão Quente',
      valorCentavos: -1000,
    });
  });

  it('agrupa rendimentos e marca movimentos internos', () => {
    const r = lerPdf(texto);
    expect(r.transacoes.filter((t) => /rendimento/i.test(t.descricao))).toEqual([
      { data: '2026-11-10', descricao: 'Rendimentos da conta', valorCentavos: 5 },
    ]);
    const motivo = (inicio: string) => r.transacoes.find((t) => t.descricao.startsWith(inicio))?.movimentoInterno;
    expect(motivo('Pix recebido FULANA')).toBe('transferencia');
    expect(motivo('Dinheiro reservado')).toBe('reserva');
    expect(motivo('Dinheiro retirado')).toBe('reserva');
    expect(motivo('Reembolso')).toBe('estorno');
    expect(motivo('Pagamento com Pix Loja')).toBe('estorno');
    expect(motivo('Pix enviado Padaria')).toBeUndefined();
    expect(motivo('Pagamento Netflix')).toBeUndefined();
  });

  it('é escolhido pela extensão .pdf', () => {
    expect(detectarFormato('extrato.pdf', '')).toBe('pdf');
    expect(lerExtrato('extrato.pdf', texto).transacoes.length).toBe(8);
  });

  it('não confunde o período do cabeçalho com uma transação', () => {
    expect(lerPdf(texto).transacoes.every((t) => !t.descricao.includes('Saldo'))).toBe(true);
  });

  it('lê o saldo final e o fim do período', () => {
    expect(lerPdf(texto).saldoFinal).toEqual({ valorCentavos: 14005, data: '2026-11-30' });
  });

  it('aceita data com hífen', () => {
    expect(lerData('03-11-2026')).toBe('2026-11-03');
  });

  it('avisa quando o PDF não tem movimentos legíveis', () => {
    expect(() => lerPdf('documento escaneado')).toThrow(ErroExtrato);
  });
});
