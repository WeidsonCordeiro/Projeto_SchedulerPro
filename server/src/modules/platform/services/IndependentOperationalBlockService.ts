/**
 * Bloqueios independentes da desactivação operacional.
 *
 * A Fase 5 persistirá suspensão financeira, suspensão administrativa
 * e cancelamento. Até lá este método devolve sempre false: não há
 * modelo persistido para consultar. A reactivação operacional ainda
 * não avalia bloqueios financeiros, administrativos ou comerciais
 * reais. O ponto de extensão fica aqui para o restauro de
 * funcionários respeitar a regra da secção 12.3 quando esses
 * modelos existirem.
 */
class IndependentOperationalBlockService {
  public async hasIndependentBlock(_companyId: string): Promise<boolean> {
    return false;
  }
}

export default new IndependentOperationalBlockService();
