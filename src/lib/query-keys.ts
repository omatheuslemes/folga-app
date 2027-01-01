export const queryKeys = {
  userSettings: (userId: string) => ['user-settings', userId] as const,
  categoriesAll: (userId: string) => ['categories', userId] as const,
  allCategories: (userId: string) => ['categories', userId, 'all-including-archived'] as const,
  categories: (userId: string, kind: 'expense' | 'income' | 'all') =>
    ['categories', userId, kind] as const,
  recurringRules: (userId: string) => ['recurring-rules', userId] as const,
  cards: (userId: string) => ['cards', userId] as const,
  allCards: (userId: string) => ['cards', userId, 'all'] as const,
  cardFutureCount: (userId: string, cardId: string) =>
    ['cards', userId, 'future-count', cardId] as const,
  cardMonthDetailsAll: (userId: string) => ['card-month-details', userId] as const,
  cardMonthDetails: (userId: string, monthKey: string) =>
    ['card-month-details', userId, monthKey] as const,
  cashBalance: (userId: string) => ['cash-balance', userId] as const,
  statementAll: (userId: string) => ['statement', userId] as const,
  statement: (userId: string, monthKey: string) => ['statement', userId, monthKey] as const,
  cardBillPaymentsAll: (userId: string) => ['card-bill-payment', userId] as const,
  cardBillPayment: (userId: string, cardId: string, billingMonth: string) =>
    ['card-bill-payment', userId, cardId, billingMonth] as const,
  loansAll: (userId: string) => ['loans', userId] as const,
  loans: (userId: string, includeArchived: boolean) =>
    ['loans', userId, includeArchived ? 'all' : 'active'] as const,
  overdueAll: (userId: string) => ['overdue', userId] as const,
  overdue: (userId: string, currentMonth: string) =>
    ['overdue', userId, currentMonth] as const,
};
