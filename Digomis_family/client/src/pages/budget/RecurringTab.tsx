import { Pencil, Trash2, AlertTriangle, Repeat } from 'lucide-react';
import { format } from 'date-fns';
import { clsx } from 'clsx';
import type { RecurringExpense } from '@digomis-family/shared';
import { RECURRING_FREQUENCY_LABELS, RECURRING_MONTHLY_FACTOR } from '@digomis-family/shared';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { CATEGORY_COLORS, CATEGORY_LABELS } from './constants';
import { daysUntilDue, recurringStatus } from './utils';

interface RecurringActions {
  payingId: string | null;
  onPay: (r: RecurringExpense) => void;
  onEdit: (r: RecurringExpense) => void;
  onDelete: (id: string) => void;
}

interface RecurringTabProps extends RecurringActions {
  recurring: RecurringExpense[];
  onAdd: () => void;
}

export function RecurringTab({ recurring, onAdd, ...actions }: RecurringTabProps) {
  const activeRecurring = recurring.filter((r) => r.isActive);
  const inactive = recurring.filter((r) => !r.isActive);
  const monthlyTotal = activeRecurring.reduce(
    (sum, r) => sum + r.amount * (RECURRING_MONTHLY_FACTOR[r.frequency] ?? 1),
    0,
  );
  const overdue  = activeRecurring.filter((r) => recurringStatus(r.nextDueDate) === 'overdue');
  const soon     = activeRecurring.filter((r) => recurringStatus(r.nextDueDate) === 'soon');
  const upcoming = activeRecurring.filter((r) => recurringStatus(r.nextDueDate) === 'upcoming');

  const section = (items: RecurringExpense[]) => (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {items.map((r) => <RecurringCard key={r._id} r={r} {...actions} />)}
    </div>
  );

  return (
    <div className="space-y-6">
      {activeRecurring.length > 0 && (
        <div className="card p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-gray-400">Équivalent mensuel total</p>
            <p className="text-2xl font-bold">{monthlyTotal.toFixed(2)} €</p>
          </div>
          <div className="text-right">
            <p className="text-xs text-gray-400">{activeRecurring.length} actif{activeRecurring.length > 1 ? 's' : ''}</p>
            {overdue.length > 0 && (
              <p className="text-xs text-red-500 font-medium">{overdue.length} en retard</p>
            )}
          </div>
        </div>
      )}

      {activeRecurring.length === 0 && inactive.length === 0 ? (
        <EmptyState
          icon={<Repeat className="w-12 h-12" />}
          title="Aucune dépense récurrente"
          description="Ajoutez loyer, abonnements, assurances... et payez-les en un clic chaque période."
          action={<Button size="sm" onClick={onAdd}>Ajouter</Button>}
        />
      ) : (
        <>
          {overdue.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-red-500 mb-3 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" /> En retard ({overdue.length})
              </h3>
              {section(overdue)}
            </div>
          )}
          {soon.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-orange-500 mb-3">Cette semaine ({soon.length})</h3>
              {section(soon)}
            </div>
          )}
          {upcoming.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-gray-500 mb-3">À venir ({upcoming.length})</h3>
              {section(upcoming)}
            </div>
          )}
          {inactive.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-gray-400 mb-3">Désactivés ({inactive.length})</h3>
              {section(inactive)}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function RecurringCard({ r, payingId, onPay, onEdit, onDelete }: RecurringActions & { r: RecurringExpense }) {
  const days = daysUntilDue(r.nextDueDate);
  const status = recurringStatus(r.nextDueDate);
  return (
    <div className={clsx('card p-4 relative group', !r.isActive && 'opacity-50')}>
      <div className="flex items-start gap-3">
        <div
          className="w-2.5 h-2.5 rounded-full flex-shrink-0 mt-1.5"
          style={{ backgroundColor: CATEGORY_COLORS[r.category] ?? '#6b7280' }}
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold text-sm truncate">{r.name}</p>
            <span className="font-bold text-sm whitespace-nowrap">{r.amount.toFixed(2)} €</span>
          </div>
          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
            <span className="text-xs text-gray-400">{CATEGORY_LABELS[r.category] ?? r.category}</span>
            <span className="text-xs bg-gray-100 dark:bg-gray-700 px-1.5 py-0.5 rounded">
              {RECURRING_FREQUENCY_LABELS[r.frequency]}
            </span>
            {r.isActive && (
              <span className={clsx(
                'text-xs font-medium px-1.5 py-0.5 rounded-full',
                status === 'overdue'  && 'bg-red-100 text-red-600 dark:bg-red-900/30',
                status === 'soon'     && 'bg-orange-100 text-orange-600 dark:bg-orange-900/30',
                status === 'upcoming' && 'bg-green-100 text-green-600 dark:bg-green-900/30',
              )}>
                {status === 'overdue' ? `En retard de ${Math.abs(days)}j`
                  : days === 0 ? "Aujourd'hui"
                  : `J-${days}`}
              </span>
            )}
          </div>
          {r.description && <p className="text-xs text-gray-400 mt-0.5 truncate">{r.description}</p>}
          {r.lastPaidAt && (
            <p className="text-xs text-gray-400 mt-0.5">
              Dernier paiement : {format(new Date(r.lastPaidAt), 'dd/MM/yyyy')}
            </p>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2 mt-3">
        {r.isActive && (
          <Button size="sm" onClick={() => onPay(r)} isLoading={payingId === r._id} className="flex-1">
            Payer maintenant
          </Button>
        )}
        <div className="flex gap-1 ml-auto">
          <button onClick={() => onEdit(r)} className="p-1.5 text-gray-400 hover:text-budget rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700">
            <Pencil className="w-4 h-4" />
          </button>
          <button
            onClick={() => onDelete(r._id)}
            className="p-1.5 text-gray-400 hover:text-red-500 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
