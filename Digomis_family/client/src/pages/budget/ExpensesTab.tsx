import type { Dispatch, SetStateAction } from 'react';
import { Wallet, Pencil, Trash2, Search, Receipt } from 'lucide-react';
import { format } from 'date-fns';
import type { Expense } from '@digomis-family/shared';
import { EmptyState } from '../../components/ui/EmptyState';
import { CATEGORY_COLORS, CATEGORY_LABELS, getMediaUrl } from './constants';
import { PeriodNav } from './PeriodNav';

interface ExpensesTabProps {
  period: Date;
  setPeriod: Dispatch<SetStateAction<Date>>;
  search: string;
  setSearch: (value: string) => void;
  expenses: Expense[];
  totalExpenses: number;
  onEdit: (expense: Expense) => void;
  onDelete: (id: string) => void;
  onViewReceipt: (url: string | null) => void;
}

export function ExpensesTab({
  period, setPeriod, search, setSearch, expenses, totalExpenses,
  onEdit, onDelete, onViewReceipt,
}: ExpensesTabProps) {
  return (
    <div className="space-y-4">
      <PeriodNav period={period} setPeriod={setPeriod} />

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input
          type="text"
          placeholder="Rechercher..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="input-field pl-9 text-sm"
        />
      </div>

      {expenses.length > 0 && (
        <div className="flex items-center justify-between text-sm text-gray-500 px-1">
          <span>{totalExpenses} dépense{totalExpenses > 1 ? 's' : ''}</span>
          <span className="font-semibold text-gray-800 dark:text-gray-200">
            Total : {expenses.reduce((s, e) => s + e.amount, 0).toFixed(2)} €
          </span>
        </div>
      )}

      <div className="card divide-y divide-gray-100 dark:divide-gray-700">
        {expenses.length === 0 ? (
          <EmptyState
            icon={<Wallet className="w-10 h-10" />}
            title="Aucune dépense"
            description="Ajoutez votre première dépense"
          />
        ) : (
          expenses.map((exp) => (
            <div key={exp._id} className="flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-3 group">
              <div
                className="w-3 h-3 rounded-full flex-shrink-0"
                style={{ backgroundColor: CATEGORY_COLORS[exp.category] ?? '#6b7280' }}
              />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{exp.description}</p>
                <p className="text-xs text-gray-400">
                  {CATEGORY_LABELS[exp.category] ?? exp.category} · {format(new Date(exp.date), 'dd/MM/yyyy')}
                </p>
              </div>
              {exp.isRecurring && (
                <span className="text-xs bg-purple-100 dark:bg-purple-900/30 text-purple-600 px-2 py-0.5 rounded-full hidden sm:inline">
                  Récurrent
                </span>
              )}
              {exp.receiptUrl && (
                <button
                  onClick={() => onViewReceipt(getMediaUrl(exp.receiptUrl))}
                  className="p-1 text-gray-300 hover:text-budget transition-colors flex-shrink-0"
                  title="Voir le reçu"
                >
                  <Receipt className="w-4 h-4" />
                </button>
              )}
              <span className="font-semibold text-sm whitespace-nowrap">{exp.amount.toFixed(2)} €</span>
              <div className="flex sm:gap-1 opacity-0 group-hover:opacity-100 touch:opacity-100 transition-opacity">
                <button onClick={() => onEdit(exp)} className="p-1 touch:p-2 text-gray-400 hover:text-budget">
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  onClick={() => onDelete(exp._id)}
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
