export const CATEGORY_LABELS: Record<string, string> = {
  groceries: 'Courses', utilities: 'Factures', transport: 'Transport',
  entertainment: 'Loisirs', health: 'Santé', education: 'Éducation',
  clothing: 'Vêtements', housing: 'Logement', dining: 'Restaurant',
  subscriptions: 'Abonnements', other: 'Autre',
};
export const CATEGORY_COLORS: Record<string, string> = {
  groceries: '#22c55e', utilities: '#3b82f6', transport: '#f59e0b',
  entertainment: '#ec4899', health: '#ef4444', education: '#8b5cf6',
  clothing: '#14b8a6', housing: '#6366f1', dining: '#f97316',
  subscriptions: '#06b6d4', other: '#6b7280',
};
export const INCOME_COLORS: Record<string, string> = {
  salary: '#22c55e', freelance: '#3b82f6', rental: '#f59e0b',
  investment: '#8b5cf6', gift: '#ec4899', other: '#6b7280',
};
export const GOAL_EMOJIS = [
  '🏠', '🚗', '✈️', '🏖️', '🎓', '💒', '👶', '💻',
  '🏋️', '🎸', '🎮', '📱', '🐕', '🌴', '💎', '🏔️',
  '🚀', '🎯', '🛥️', '🎨', '🍕', '🏥', '⚡', '🌱',
];
export const ENVELOPE_COLORS = [
  '#ef4444', '#f97316', '#f59e0b', '#22c55e',
  '#14b8a6', '#3b82f6', '#8b5cf6', '#ec4899', '#6b7280',
];
export const PERIOD_LABELS: Record<string, string> = {
  monthly: 'Mensuel', weekly: 'Hebdo', yearly: 'Annuel',
};
export const MONTH_NAMES = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Jun',
  'Jul', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'];

// Base URL for local media files (/uploads/...)
const MEDIA_BASE = '';
export function getMediaUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith('http')) return url;
  return `${MEDIA_BASE}${url}`;
}

export type BudgetTab = 'overview' | 'expenses' | 'incomes' | 'envelopes' | 'goals' | 'recurring';

export type DeleteTarget = {
  type: 'expense' | 'income' | 'goal' | 'envelope' | 'recurring';
  id: string;
};

/** State of a create/edit modal: null when closed. */
export type ModalTarget<T> = { mode: 'create' | 'edit'; data?: T } | null;
