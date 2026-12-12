import { Pencil, Trash2, Package } from 'lucide-react';
import { clsx } from 'clsx';
import type { BudgetEnvelope } from '@digomis-family/shared';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { CATEGORY_LABELS, PERIOD_LABELS } from './constants';
import { envelopeBg, envelopeColor } from './utils';

interface EnvelopesTabProps {
  envelopes: BudgetEnvelope[];
  onAdd: () => void;
  onEdit: (envelope: BudgetEnvelope) => void;
  onDelete: (id: string) => void;
}

export function EnvelopesTab({ envelopes, onAdd, onEdit, onDelete }: EnvelopesTabProps) {
  if (envelopes.length === 0) {
    return (
      <div>
        <EmptyState
          icon={<Package className="w-12 h-12" />}
          title="Aucune enveloppe"
          description="Créez des enveloppes budgétaires pour suivre vos catégories de dépenses"
          action={<Button size="sm" onClick={onAdd}>Créer une enveloppe</Button>}
        />
      </div>
    );
  }

  return (
    <div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {envelopes.map((env) => (
          <EnvelopeCard key={env._id} env={env} onEdit={onEdit} onDelete={onDelete} />
        ))}
      </div>
    </div>
  );
}

function EnvelopeCard({ env, onEdit, onDelete }: {
  env: BudgetEnvelope;
  onEdit: (envelope: BudgetEnvelope) => void;
  onDelete: (id: string) => void;
}) {
  const pct = env.budgetedAmount > 0 ? env.spentAmount / env.budgetedAmount : 0;
  const remaining = env.budgetedAmount - env.spentAmount;
  return (
    <div className="card p-4 relative group">
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-2">
          {env.icon && <span className="text-xl">{env.icon}</span>}
          <div>
            <h3 className="font-semibold text-sm">{env.name}</h3>
            <div className="flex items-center gap-1.5 mt-0.5">
              {env.category && (
                <span className="text-xs bg-gray-100 dark:bg-gray-700 px-1.5 py-0.5 rounded">
                  {CATEGORY_LABELS[env.category] ?? env.category}
                </span>
              )}
              <span className="text-xs text-gray-400">{PERIOD_LABELS[env.period]}</span>
            </div>
          </div>
        </div>
        <div className="flex gap-1 opacity-0 group-hover:opacity-100 touch:opacity-100 transition-opacity">
          <button onClick={() => onEdit(env)} className="p-1 touch:p-2 text-gray-400 hover:text-budget">
            <Pencil className="w-4 h-4" />
          </button>
          <button
            onClick={() => onDelete(env._id)}
            className="p-1 touch:p-2 text-gray-400 hover:text-red-500"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
      <div className="mb-2">
        <div className="flex items-center justify-between text-xs mb-1">
          <span className={envelopeColor(env.spentAmount, env.budgetedAmount)}>
            {env.spentAmount.toFixed(2)} € dépensés
          </span>
          <span className="text-gray-400">{env.budgetedAmount.toFixed(2)} €</span>
        </div>
        <div className="w-full bg-gray-100 dark:bg-gray-700 rounded-full h-2.5">
          <div
            className={clsx('h-2.5 rounded-full transition-all', envelopeBg(env.spentAmount, env.budgetedAmount))}
            style={{ width: `${Math.min(pct * 100, 100)}%` }}
          />
        </div>
      </div>
      <div className="flex items-center justify-between text-xs">
        <span className={clsx('font-medium', remaining < 0 ? 'text-red-500' : 'text-gray-500')}>
          {remaining < 0 ? `Dépassement : ${Math.abs(remaining).toFixed(2)} €` : `Restant : ${remaining.toFixed(2)} €`}
        </span>
        <span className={clsx('font-semibold', envelopeColor(env.spentAmount, env.budgetedAmount))}>
          {Math.round(pct * 100)}%
        </span>
      </div>
    </div>
  );
}
