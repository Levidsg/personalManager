import { describe, expect, it } from 'vitest';
import { chaveDescricao, lerCsv, lerData, lerExtrato, lerOfx, lerValor, sugerirCategoria } from '.';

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
