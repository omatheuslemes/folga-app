import {
  Baby,
  Briefcase,
  Car,
  CreditCard,
  Droplets,
  GraduationCap,
  HeartPulse,
  Home,
  Landmark,
  Phone,
  PlusCircle,
  RotateCcw,
  Shield,
  ShoppingBag,
  ShoppingBasket,
  Sparkles,
  Tag,
  Utensils,
  Wallet,
  Wifi,
  Wrench,
  Zap,
  type LucideIcon,
} from 'lucide-react';

export type CategoryIconName =
  | 'droplets'
  | 'zap'
  | 'wifi'
  | 'shopping-basket'
  | 'home'
  | 'car'
  | 'utensils'
  | 'sparkles'
  | 'heart-pulse'
  | 'landmark'
  | 'tag'
  | 'wallet'
  | 'plus-circle'
  | 'rotate-ccw'
  | 'phone'
  | 'graduation-cap'
  | 'baby'
  | 'wrench'
  | 'credit-card'
  | 'shield'
  | 'shopping-bag'
  | 'briefcase';

export interface CategoryIconOption {
  name: CategoryIconName;
  label: string;
  Icon: LucideIcon;
}

export const CATEGORY_ICON_MAP: Readonly<Record<CategoryIconName, LucideIcon>> = {
  droplets: Droplets,
  zap: Zap,
  wifi: Wifi,
  'shopping-basket': ShoppingBasket,
  home: Home,
  car: Car,
  utensils: Utensils,
  sparkles: Sparkles,
  'heart-pulse': HeartPulse,
  landmark: Landmark,
  tag: Tag,
  wallet: Wallet,
  'plus-circle': PlusCircle,
  'rotate-ccw': RotateCcw,
  phone: Phone,
  'graduation-cap': GraduationCap,
  baby: Baby,
  wrench: Wrench,
  'credit-card': CreditCard,
  shield: Shield,
  'shopping-bag': ShoppingBag,
  briefcase: Briefcase,
};

export const CATEGORY_ICON_OPTIONS: ReadonlyArray<CategoryIconOption> = [
  { name: 'tag', label: 'Etiqueta', Icon: Tag },
  { name: 'home', label: 'Casa', Icon: Home },
  { name: 'shopping-basket', label: 'Mercado', Icon: ShoppingBasket },
  { name: 'shopping-bag', label: 'Compras', Icon: ShoppingBag },
  { name: 'utensils', label: 'Alimentação', Icon: Utensils },
  { name: 'car', label: 'Transporte', Icon: Car },
  { name: 'droplets', label: 'Água', Icon: Droplets },
  { name: 'zap', label: 'Energia', Icon: Zap },
  { name: 'wifi', label: 'Internet', Icon: Wifi },
  { name: 'phone', label: 'Telefone', Icon: Phone },
  { name: 'heart-pulse', label: 'Saúde', Icon: HeartPulse },
  { name: 'graduation-cap', label: 'Educação', Icon: GraduationCap },
  { name: 'baby', label: 'Família', Icon: Baby },
  { name: 'wrench', label: 'Manutenção', Icon: Wrench },
  { name: 'shield', label: 'Seguros', Icon: Shield },
  { name: 'sparkles', label: 'Lazer', Icon: Sparkles },
  { name: 'credit-card', label: 'Cartão', Icon: CreditCard },
  { name: 'landmark', label: 'Banco', Icon: Landmark },
  { name: 'wallet', label: 'Carteira', Icon: Wallet },
  { name: 'briefcase', label: 'Trabalho', Icon: Briefcase },
  { name: 'plus-circle', label: 'Extra', Icon: PlusCircle },
  { name: 'rotate-ccw', label: 'Reembolso', Icon: RotateCcw },
];

function isCategoryIconName(value: string): value is CategoryIconName {
  return Object.prototype.hasOwnProperty.call(CATEGORY_ICON_MAP, value);
}

/**
 * Resolve o ícone Lucide correspondente ao nome armazenado na tabela `categories`.
 * Usa `Tag` como fallback seguro para nomes desconhecidos ou ausentes.
 */
export function getCategoryIcon(iconName: string | null | undefined): LucideIcon {
  if (!iconName) {
    return Tag;
  }
  const normalized = iconName.trim().toLowerCase();
  if (isCategoryIconName(normalized)) {
    return CATEGORY_ICON_MAP[normalized];
  }
  return Tag;
}
