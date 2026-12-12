import {
  Plus, Pencil, Trash2, PiggyBank, CheckCircle2,
  AlertTriangle, Calendar, ChevronDown, Clock,
} from 'lucide-react';
import { format } from 'date-fns';
import { clsx } from 'clsx';
import type { BudgetGoal } from '@digomis-family/shared';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { deadlineAlert, projectGoalDate } from './utils';

interface GoalsTabProps {
  goals: BudgetGoal[];
  /** Goals whose contribution history is expanded (kept by the page across tab switches). */
  expandedGoals: Set<string>;
  onToggleHistory: (goalId: string) => void;
  onAdd: () => void;
  onEdit: (goal: BudgetGoal) => void;
  onDelete: (id: string) => void;
  onContribute: (goal: BudgetGoal) => void;
}

export function GoalsTab({
  goals, expandedGoals, onToggleHistory, onAdd, onEdit, onDelete, onContribute,
}: GoalsTabProps) {
  if (goals.length === 0) {
    return (
      <div>
        <EmptyState
          icon={<PiggyBank className="w-12 h-12" />}
          title="Aucun objectif"
          description="Créez un objectif d'épargne et suivez votre progression"
          action={<Button size="sm" onClick={onAdd}>Créer un objectif</Button>}
        />
      </div>
    );
  }

  return (
    <div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {goals.map((goal) => (
          <GoalCard
            key={goal._id}
            goal={goal}
            expanded={expandedGoals.has(goal._id)}
            onToggleHistory={() => onToggleHistory(goal._id)}
            onEdit={onEdit}
            onDelete={onDelete}
            onContribute={onContribute}
          />
        ))}
      </div>
    </div>
  );
}

function GoalCard({ goal, expanded, onToggleHistory, onEdit, onDelete, onContribute }: {
  goal: BudgetGoal;
  expanded: boolean;
  onToggleHistory: () => void;
  onEdit: (goal: BudgetGoal) => void;
  onDelete: (id: string) => void;
  onContribute: (goal: BudgetGoal) => void;
}) {
  const pct = Math.min((goal.currentAmount / goal.targetAmount) * 100, 100);
  const projection = projectGoalDate(goal);
  const alert = deadlineAlert(goal);
  return (
    <div className={clsx('card p-4 relative group', goal.isCompleted && 'opacity-75')}>
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-2">
          {goal.icon ? (
            <span className="text-2xl">{goal.icon}</span>
          ) : (
            <div className="w-9 h-9 rounded-xl bg-budget/10 flex items-center justify-center">
              <PiggyBank className="w-5 h-5 text-budget" />
            </div>
          )}
          <div>
            <h3 className="font-semibold text-sm flex items-center gap-1.5">
              {goal.name}
              {goal.isCompleted && <CheckCircle2 className="w-4 h-4 text-green-500" />}
              {alert && !goal.isCompleted && <AlertTriangle className="w-4 h-4 text-orange-500" />}
            </h3>
            {goal.deadline && (
              <p className={clsx('text-xs flex items-center gap-0.5', alert ? 'text-orange-500' : 'text-gray-400')}>
                <Calendar className="w-3 h-3" />
                {format(new Date(goal.deadline), 'dd/MM/yyyy')}
              </p>
            )}
          </div>
        </div>
        <div className="flex gap-1 opacity-0 group-hover:opacity-100 touch:opacity-100 transition-opacity">
          <button onClick={() => onEdit(goal)} className="p-1 touch:p-2 text-gray-400 hover:text-budget">
            <Pencil className="w-4 h-4" />
          </button>
          <button
            onClick={() => onDelete(goal._id)}
            className="p-1 touch:p-2 text-gray-400 hover:text-red-500"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
      <div className="mb-2">
        <div className="w-full bg-gray-100 dark:bg-gray-700 rounded-full h-3">
          <div
            className={clsx('h-3 rounded-full transition-all', goal.isCompleted ? 'bg-green-500' : 'bg-budget')}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
      <div className="flex items-center justify-between text-sm mb-3">
        <span className="text-gray-500">
          {goal.currentAmount.toFixed(2)} / {goal.targetAmount.toFixed(2)} {goal.currency}
        </span>
        <span className={clsx('font-bold', goal.isCompleted ? 'text-green-500' : 'text-budget')}>
          {Math.round(pct)}%
        </span>
      </div>
      {projection && !goal.isCompleted && (
        <p className="text-xs text-gray-400 mb-3">
          À ce rythme, atteint en <span className="font-medium text-gray-600">{projection}</span>
        </p>
      )}
      {goal.contributions.length > 0 && (
        <div className="mb-3">
          <button
            onClick={onToggleHistory}
            className="flex items-center gap-1 text-xs text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
          >
            <Clock className="w-3 h-3" />
            {goal.contributions.length} contribution{goal.contributions.length > 1 ? 's' : ''}
            <ChevronDown className={clsx('w-3 h-3 transition-transform', expanded && 'rotate-180')} />
          </button>
          {expanded && (
            <div className="mt-2 space-y-2 max-h-44 overflow-y-auto pr-1">
              {[...goal.contributions]
                .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                .map((c) => (
                  <div key={c._id} className="flex items-start gap-2">
                    <div className="w-6 h-6 rounded-full bg-budget/10 flex items-center justify-center text-xs font-bold text-budget flex-shrink-0 mt-0.5">
                      {c.user.firstName[0].toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-medium truncate">{c.user.firstName}</span>
                        <span className="text-xs font-semibold text-budget whitespace-nowrap">+{c.amount.toFixed(2)} €</span>
                      </div>
                      <p className="text-xs text-gray-400">{format(new Date(c.date), 'dd/MM/yyyy')}</p>
                      {c.note && <p className="text-xs text-gray-500 italic truncate">{c.note}</p>}
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}
      {!goal.isCompleted && (
        <Button size="sm" variant="secondary" onClick={() => onContribute(goal)} className="w-full">
          <Plus className="w-3.5 h-3.5 mr-1" /> Contribuer
        </Button>
      )}
    </div>
  );
}
