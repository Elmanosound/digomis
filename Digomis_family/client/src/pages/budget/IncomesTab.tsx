import type { Dispatch, SetStateAction } from 'react';
import { Pencil, Trash2, Banknote } from 'lucide-react';
import { format } from 'date-fns';
import { clsx } from 'clsx';
import type { BudgetSummary, Income } from '@digomis-family/shared';
import { INCOME_CATEGORY_LABELS } from '@digomis-family/shared';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { INCOME_COLORS } from './constants';
import { PeriodNav } from './PeriodNav';

interface IncomesTabProps {
  period: Date;
  setPeriod: Dispatch<SetStateAction<Date>>;
  incomes: Income[];
  totalIncomes: number;
  summary: BudgetSummary | null;
  onAdd: () => void;
  onEdit: (income: Income) => void;
  onDelete: (id: string) => void;
}

export function IncomesTab({
  period, setPeriod, incomes, totalIncomes, summary, onAdd, onEdit, onDelete,
}: IncomesTabProps) {
  return (
    <div className="space-y-4">
      <PeriodNav period={period} setPeriod={setPeriod} />

      {/* Period summary */}
      {incomes.length > 0 && (
        <div className="card p-4 flex items-center justify-between bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800">
          <div>
            <p className="text-xs text-green-600 dark:text-green-400">
              {totalIncomes} entrée{totalIncomes > 1 ? 's' : ''} ce mois
            </p>
            <p className="text-2xl font-bold text-green-700 dark:text-green-400">
              +{incomes.reduce((s, i) => s + i.amount, 0).toFixed(2)} €
            </p>
          </div>
          {summary && summary.totalSpent > 0 && summary.totalIncome > 0 && (
            <div className="text-right">
              <p className="text-xs text-gray-500">Solde</p>
              <p className={clsx(
                'text-lg font-bold',
                summary.balance >= 0 ? 'text-green-600' : 'text-red-500',
              )}>
                {summary.balance >= 0 ? '+' : ''}{summary.balance.toFixed(2)} €
              </p>
            </div>
          )}
        </div>
      )}

      <div className="card divide-y divide-gray-100 dark:divide-gray-700">
        {incomes.length === 0 ? (
          <EmptyState
            icon={<Banknote className="w-10 h-10" />}
            title="Aucun revenu ce mois"
            description="Enregistrez vos salaires, freelance, loyers perçus…"
            action={<Button size="sm" onClick={onAdd} className="bg-green-600 hover:bg-green-700 text-white">Ajouter un revenu</Button>}
          />
        ) : (
          incomes.map((inc) => (
            <div key={inc._id} className="flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-3 group">
              <div
                className="w-3 h-3 rounded-full flex-shrink-0"
                style={{ backgroundColor: INCOME_COLORS[inc.category] ?? '#6b7280' }}
              />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{inc.description ?? inc.category}</p>
                <p className="text-xs text-gray-400">
                  {INCOME_CATEGORY_LABELS[inc.category as keyof typeof INCOME_CATEGORY_LABELS] ?? inc.category}
                  {' · '}
                  {format(new Date(inc.date), 'dd/MM/yyyy')}
                </p>
              </div>
              {inc.isRecurring && (
                <span className="text-xs bg-green-100 dark:bg-green-900/30 text-green-600 px-2 py-0.5 rounded-full hidden sm:inline">
                  Récurrent
                </span>
              )}
              <span className="font-semibold text-sm text-green-600 whitespace-nowrap">
                +{inc.amount.toFixed(2)} €
              </span>
              <div className="flex sm:gap-1 opacity-0 group-hover:opacity-100 touch:opacity-100 transition-opacity">
                <button onClick={() => onEdit(inc)} className="p-1 touch:p-2 text-gray-400 hover:text-budget">
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  onClick={() => onDelete(inc._id)}
                  className="p-1 touch:p-2 text-gray-400 hover:text-red-500"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
