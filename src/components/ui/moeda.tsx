import { formatarMoeda, type Centavos, type FormatoMoeda } from '@/lib/money';

/**
 * Valor em reais com o "R$" menor e apagado, como numa coluna de livro-caixa:
 * o olho lê o número, não o símbolo. Usado nos números de destaque.
 */
export function Moeda({ centavos, ...opcoes }: { centavos: Centavos } & FormatoMoeda) {
  const texto = formatarMoeda(centavos, opcoes);
  const r = /^([+−-]?)R\$\s?(.*)$/.exec(texto);
  if (!r) return <>{texto}</>;
  return (
    <>
      {r[1]}
      <span className="mr-[0.2em] align-[0.12em] text-[0.62em] font-medium text-tertiary">R$</span>
      {r[2]}
    </>
  );
}
