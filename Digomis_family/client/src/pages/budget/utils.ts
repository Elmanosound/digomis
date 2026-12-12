import type { BudgetGoal } from '@digomis-family/shared';
import { format } from 'date-fns';

export function toLocalDate(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function envelopeColor(spent: number, budget: number) {
  const pct = budget > 0 ? spent / budget : 0;
  if (pct >= 1) return 'text-red-500';
  if (pct >= 0.7) return 'text-orange-500';
  return 'text-green-600';
}
export function envelopeBg(spent: number, budget: number) {
  const pct = budget > 0 ? spent / budget : 0;
  if (pct >= 1) return 'bg-red-500';
  if (pct >= 0.7) return 'bg-orange-400';
  return 'bg-green-500';
}

export function daysUntilDue(nextDueDate: string): number {
  return Math.round((new Date(nextDueDate).getTime() - Date.now()) / 86_400_000);
}

export function recurringStatus(nextDueDate: string): 'overdue' | 'soon' | 'upcoming' {
  const d = daysUntilDue(nextDueDate);
  if (d < 0) return 'overdue';
  if (d <= 7) return 'soon';
  return 'upcoming';
}

export function projectGoalDate(goal: BudgetGoal): string | null {
  if (goal.isCompleted || goal.currentAmount <= 0 || goal.contributions.length === 0) return null;
  const sorted = [...goal.contributions].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
  );
  const firstDate = new Date(sorted[0].date);
  const now = new Date();
  const daysActive = Math.max(1, (now.getTime() - firstDate.getTime()) / 86_400_000);
  const dailyRate = goal.currentAmount / daysActive;
  if (dailyRate <= 0) return null;
  const daysLeft = (goal.targetAmount - goal.currentAmount) / dailyRate;
  return format(new Date(now.getTime() + daysLeft * 86_400_000), 'MM/yyyy');
}

export function deadlineAlert(goal: BudgetGoal): boolean {
  if (!goal.deadline || goal.isCompleted) return false;
  const daysLeft = (new Date(goal.deadline).getTime() - Date.now()) / 86_400_000;
  return daysLeft >= 0 && daysLeft <= 30;
}
