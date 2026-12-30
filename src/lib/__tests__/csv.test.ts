import { describe, expect, it } from 'vitest';
import {
  buildFolgaCsv,
  formatCentsForCsv,
  formatCsvCompetenceBR,
  formatCsvDateBR,
  sanitizeCsvTextCell,
  type FolgaCsvRow,
} from '@/lib/csv';

describe('formatCentsForCsv', () => {
  it('formata centavos inteiros com vírgula decimal e sem ponto de milhar', () => {
    expect(formatCentsForCsv(0)).toBe('0,00');
    expect(formatCentsForCsv(5)).toBe('0,05');
    expect(formatCentsForCsv(12345)).toBe('123,45');
    expect(formatCentsForCsv(1234567)).toBe('12345,67');
    expect(formatCentsForCsv(-990)).toBe('-9,90');
  });
});

describe('formatCsvDateBR / formatCsvCompetenceBR', () => {
  it('formata datas locais sem criar objetos Date', () => {
    expect(formatCsvDateBR('2026-12-30')).toBe('30/12/2026');
    expect(formatCsvCompetenceBR('2026-12-01')).toBe('12/2026');
    expect(formatCsvCompetenceBR('2027-01')).toBe('01/2027');
  });
});

describe('sanitizeCsvTextCell', () => {
  it('protege contra CSV Formula Injection prefixando com apóstrofo', () => {
    expect(sanitizeCsvTextCell('=SUM(A1:A5)')).toBe("'=SUM(A1:A5)");
    expect(sanitizeCsvTextCell('+cmd')).toBe("'+cmd");
    expect(sanitizeCsvTextCell('-10+20')).toBe("'-10+20");
    expect(sanitizeCsvTextCell('@foo')).toBe("'@foo");
    expect(sanitizeCsvTextCell('\tabc')).toBe("'\tabc");
    expect(sanitizeCsvTextCell('\rabc')).toBe("\"'\\rabc\"".replace('\\r', '\r'));
  });

  it('escapa aspas duplas, ponto e vírgula e quebra de linha', () => {
    expect(sanitizeCsvTextCell('Café; Padaria')).toBe('"Café; Padaria"');
    expect(sanitizeCsvTextCell('Item "especial"')).toBe('"Item ""especial"""');
    expect(sanitizeCsvTextCell('Linha 1\nLinha 2')).toBe('"Linha 1\nLinha 2"');
    expect(sanitizeCsvTextCell('=1+1; "x"')).toBe('"\'=1+1; ""x"""');
  });
});

describe('buildFolgaCsv', () => {
  it('usa separador ;, CRLF, vírgula decimal e identifica pagamento de fatura sem dupla contagem', () => {
    const rows: FolgaCsvRow[] = [
      {
        date: '2026-12-05',
        competence: '2026-12-01',
        origin: 'Conta fixa',
        type: 'Entrada',
        description: 'Salário',
        categoryOrCard: 'Salário',
        installment: '',
        status: 'Recebido',
        amountCents: 500000,
        countsAsExpense: 'Receita',
        notes: 'Folha mensal',
      },
      {
        date: '2026-12-10',
        competence: '2026-12-01',
        origin: 'Cartão',
        type: 'Saída',
        description: 'Notebook "Pro"; Loja X',
        categoryOrCard: 'Nubank · Eletrônicos',
        installment: '03/12',
        status: 'Lançado na fatura',
        amountCents: 45099,
        countsAsExpense: 'Sim',
        notes: 'Linha 1\nLinha 2',
      },
      {
        date: '2026-12-15',
        competence: '2026-12-01',
        origin: 'Pagamento de fatura',
        type: 'Saída',
        description: 'Fatura Nubank',
        categoryOrCard: 'Nubank',
        installment: '',
        status: 'Paga',
        amountCents: 45099,
        countsAsExpense: 'Não (evita dupla contagem)',
        notes: '',
      },
      {
        date: '2026-12-20',
        competence: '2026-12-01',
        origin: 'Lançamento',
        type: 'Saída',
        description: '=SUM(A1)',
        categoryOrCard: 'Outros',
        installment: '',
        status: 'Pago',
        amountCents: 12345,
        countsAsExpense: 'Sim',
        notes: '@malicioso',
      },
    ];

    const csv = buildFolgaCsv(rows);
    expect(csv).toContain('\r\n');
    expect(csv).not.toMatch(/(?<!\r)\n.*$/);

    const lines = csv.split('\r\n');
    expect(lines[0]).toBe(
      'Data;Competência;Origem;Tipo;Descrição;Categoria/Cartão;Parcela;Status;Valor (R$);Entra nos gastos?;Observações',
    );
    expect(lines[1]).toBe(
      '05/12/2026;12/2026;Conta fixa;Entrada;Salário;Salário;;Recebido;5000,00;Receita;Folha mensal',
    );
    expect(lines[2]).toContain('"Notebook ""Pro""; Loja X"');
    expect(lines[2]).toContain(';03/12;Lançado na fatura;450,99;Sim;"Linha 1\nLinha 2"');
    expect(lines[3]).toBe(
      '15/12/2026;12/2026;Pagamento de fatura;Saída;Fatura Nubank;Nubank;;Paga;450,99;Não (evita dupla contagem);',
    );
    expect(lines[4]).toBe(
      "20/12/2026;12/2026;Lançamento;Saída;'=SUM(A1);Outros;;Pago;123,45;Sim;'@malicioso",
    );
  });
});
