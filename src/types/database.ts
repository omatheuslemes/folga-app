export type ThemePreference = 'light' | 'dark' | 'system';

export type CardStartMode = 'current' | 'next';

export type CategoryKind = 'expense' | 'income' | 'both';

export type TransactionKind = 'expense' | 'income';

export type TransactionStatus = 'pending' | 'paid';

export type CardPurchaseInputMode = 'total' | 'installment';

export type CardBillStatus = 'open' | 'paid';

export type LoanStatus = 'active' | 'settled' | 'archived';

export type LoanInstallmentStatus = 'pending' | 'paid' | 'amortized';

export type LoanInstallmentOrigin = 'preexisting' | 'app';

export type LoanExtraPaymentStrategy = 'reduce_term' | 'reduce_amount';

export type RecurringEditScope = 'this_month' | 'this_and_future';

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      user_settings: {
        Row: {
          user_id: string;
          opening_balance_cents: number;
          balance_start_date: string;
          theme: ThemePreference;
          default_card_start_mode: CardStartMode;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          opening_balance_cents?: number;
          balance_start_date?: string;
          theme?: ThemePreference;
          default_card_start_mode?: CardStartMode;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          opening_balance_cents?: number;
          balance_start_date?: string;
          theme?: ThemePreference;
          default_card_start_mode?: CardStartMode;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      categories: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          kind: CategoryKind;
          icon: string;
          color: string;
          sort_order: number;
          is_archived: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          kind: CategoryKind;
          icon?: string;
          color?: string;
          sort_order?: number;
          is_archived?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          kind?: CategoryKind;
          icon?: string;
          color?: string;
          sort_order?: number;
          is_archived?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      cards: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          color: string;
          sort_order: number;
          is_archived: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          color?: string;
          sort_order?: number;
          is_archived?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          color?: string;
          sort_order?: number;
          is_archived?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      recurring_rules: {
        Row: {
          id: string;
          user_id: string;
          kind: TransactionKind;
          title: string;
          category_id: string | null;
          amount_cents: number;
          due_day: number | null;
          start_month: string;
          end_month: string | null;
          is_active: boolean;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          kind: TransactionKind;
          title: string;
          category_id?: string | null;
          amount_cents: number;
          due_day?: number | null;
          start_month: string;
          end_month?: string | null;
          is_active?: boolean;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          kind?: TransactionKind;
          title?: string;
          category_id?: string | null;
          amount_cents?: number;
          due_day?: number | null;
          start_month?: string;
          end_month?: string | null;
          is_active?: boolean;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'recurring_rules_category_id_fkey';
            columns: ['category_id'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['id'];
          },
        ];
      };
      transactions: {
        Row: {
          id: string;
          user_id: string;
          kind: TransactionKind;
          title: string;
          category_id: string | null;
          recurring_rule_id: string | null;
          amount_cents: number;
          competence_month: string;
          occurred_on: string;
          status: TransactionStatus;
          paid_on: string | null;
          is_override: boolean;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          kind: TransactionKind;
          title: string;
          category_id?: string | null;
          recurring_rule_id?: string | null;
          amount_cents: number;
          competence_month: string;
          occurred_on: string;
          status?: TransactionStatus;
          paid_on?: string | null;
          is_override?: boolean;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          kind?: TransactionKind;
          title?: string;
          category_id?: string | null;
          recurring_rule_id?: string | null;
          amount_cents?: number;
          competence_month?: string;
          occurred_on?: string;
          status?: TransactionStatus;
          paid_on?: string | null;
          is_override?: boolean;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'transactions_category_id_fkey';
            columns: ['category_id'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'transactions_recurring_rule_id_fkey';
            columns: ['recurring_rule_id'];
            isOneToOne: false;
            referencedRelation: 'recurring_rules';
            referencedColumns: ['id'];
          },
        ];
      };
      card_purchases: {
        Row: {
          id: string;
          user_id: string;
          card_id: string;
          category_id: string | null;
          description: string;
          input_mode: CardPurchaseInputMode;
          total_cents: number;
          installments_count: number;
          start_month: string;
          purchased_on: string;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          card_id: string;
          category_id?: string | null;
          description: string;
          input_mode?: CardPurchaseInputMode;
          total_cents: number;
          installments_count?: number;
          start_month: string;
          purchased_on?: string;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          card_id?: string;
          category_id?: string | null;
          description?: string;
          input_mode?: CardPurchaseInputMode;
          total_cents?: number;
          installments_count?: number;
          start_month?: string;
          purchased_on?: string;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'fk_card_purchases_card';
            columns: ['card_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'cards';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'card_purchases_category_id_fkey';
            columns: ['category_id'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['id'];
          },
        ];
      };
      card_installments: {
        Row: {
          id: string;
          user_id: string;
          purchase_id: string;
          card_id: string;
          category_id: string | null;
          installment_number: number;
          installments_count: number;
          billing_month: string;
          amount_cents: number;
          is_override: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          purchase_id: string;
          card_id: string;
          category_id?: string | null;
          installment_number: number;
          installments_count: number;
          billing_month: string;
          amount_cents: number;
          is_override?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          purchase_id?: string;
          card_id?: string;
          category_id?: string | null;
          installment_number?: number;
          installments_count?: number;
          billing_month?: string;
          amount_cents?: number;
          is_override?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'fk_card_installments_purchase';
            columns: ['purchase_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'card_purchases';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'fk_card_installments_card';
            columns: ['card_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'cards';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'card_installments_category_id_fkey';
            columns: ['category_id'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['id'];
          },
        ];
      };
      card_bill_payments: {
        Row: {
          id: string;
          user_id: string;
          card_id: string;
          billing_month: string;
          status: CardBillStatus;
          paid_amount_cents: number;
          paid_on: string | null;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          card_id: string;
          billing_month: string;
          status?: CardBillStatus;
          paid_amount_cents?: number;
          paid_on?: string | null;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          card_id?: string;
          billing_month?: string;
          status?: CardBillStatus;
          paid_amount_cents?: number;
          paid_on?: string | null;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'fk_card_bill_payments_card';
            columns: ['card_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'cards';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      loans: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          category_id: string | null;
          installment_amount_cents: number;
          total_installments: number;
          initial_paid_installments: number;
          start_month: string;
          due_day: number | null;
          status: LoanStatus;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          category_id?: string | null;
          installment_amount_cents: number;
          total_installments: number;
          initial_paid_installments?: number;
          start_month: string;
          due_day?: number | null;
          status?: LoanStatus;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          category_id?: string | null;
          installment_amount_cents?: number;
          total_installments?: number;
          initial_paid_installments?: number;
          start_month?: string;
          due_day?: number | null;
          status?: LoanStatus;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'loans_category_id_fkey';
            columns: ['category_id'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['id'];
          },
        ];
      };
      loan_installments: {
        Row: {
          id: string;
          user_id: string;
          loan_id: string;
          installment_number: number;
          due_month: string;
          amount_cents: number;
          status: LoanInstallmentStatus;
          origin: LoanInstallmentOrigin;
          paid_on: string | null;
          paid_amount_cents: number | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          loan_id: string;
          installment_number: number;
          due_month: string;
          amount_cents: number;
          status?: LoanInstallmentStatus;
          origin?: LoanInstallmentOrigin;
          paid_on?: string | null;
          paid_amount_cents?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          loan_id?: string;
          installment_number?: number;
          due_month?: string;
          amount_cents?: number;
          status?: LoanInstallmentStatus;
          origin?: LoanInstallmentOrigin;
          paid_on?: string | null;
          paid_amount_cents?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'fk_loan_installments_loan';
            columns: ['loan_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'loans';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      loan_extra_payments: {
        Row: {
          id: string;
          user_id: string;
          loan_id: string;
          payment_date: string;
          competence_month: string;
          amount_cents: number;
          strategy: LoanExtraPaymentStrategy;
          installments_reduced: number;
          notes: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          loan_id: string;
          payment_date?: string;
          competence_month: string;
          amount_cents: number;
          strategy?: LoanExtraPaymentStrategy;
          installments_reduced?: number;
          notes?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          loan_id?: string;
          payment_date?: string;
          competence_month?: string;
          amount_cents?: number;
          strategy?: LoanExtraPaymentStrategy;
          installments_reduced?: number;
          notes?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'fk_loan_extra_payments_loan';
            columns: ['loan_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'loans';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: {
      ensure_month_entries: {
        Args: {
          p_month: string;
        };
        Returns: number;
      };
      create_card_purchase: {
        Args: {
          p_card_id: string;
          p_category_id: string | null;
          p_description: string;
          p_input_mode: CardPurchaseInputMode;
          p_amount_cents: number;
          p_installments_count: number;
          p_start_month: string;
          p_purchased_on?: string;
          p_notes?: string | null;
          p_purchase_id?: string | null;
        };
        Returns: string;
      };
      get_cash_balance: {
        Args: Record<string, never>;
        Returns: number;
      };
      create_loan: {
        Args: {
          p_name: string;
          p_installment_amount_cents: number;
          p_total_installments: number;
          p_initial_paid_installments: number;
          p_first_pending_month: string;
          p_due_day?: number | null;
          p_category_id?: string | null;
          p_notes?: string | null;
          p_loan_id?: string | null;
        };
        Returns: string;
      };
      toggle_loan_installment: {
        Args: {
          p_installment_id: string;
          p_mark_paid: boolean;
          p_paid_on?: string;
          p_paid_amount_cents?: number | null;
        };
        Returns: string;
      };
      apply_loan_amortization: {
        Args: {
          p_loan_id: string;
          p_amount_cents: number;
          p_strategy: LoanExtraPaymentStrategy;
          p_installments_to_settle?: number;
          p_new_installment_cents?: number | null;
          p_payment_date?: string;
          p_notes?: string | null;
          p_payment_id?: string | null;
        };
        Returns: string;
      };
      update_card_purchase_details: {
        Args: {
          p_purchase_id: string;
          p_description: string;
          p_category_id: string | null;
        };
        Returns: undefined;
      };
      update_recurring_rule_scope: {
        Args: {
          p_rule_id: string;
          p_effective_month: string;
          p_scope: RecurringEditScope;
          p_title: string;
          p_category_id: string | null;
          p_amount_cents: number;
          p_due_day?: number | null;
          p_notes?: string | null;
        };
        Returns: string;
      };
      stop_recurring_rule: {
        Args: {
          p_rule_id: string;
          p_effective_month: string;
          p_delete_future_pending?: boolean;
        };
        Returns: undefined;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}

export type PublicTables = Database['public']['Tables'];
export type TableName = keyof PublicTables;
export type TableRow<T extends TableName> = PublicTables[T]['Row'];
export type TableInsert<T extends TableName> = PublicTables[T]['Insert'];
export type TableUpdate<T extends TableName> = PublicTables[T]['Update'];
