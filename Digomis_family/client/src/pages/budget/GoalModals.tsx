import { useState } from 'react';
import { clsx } from 'clsx';
import toast from 'react-hot-toast';
import type { BudgetGoal } from '@digomis-family/shared';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { Input } from '../../components/ui/Input';
import api from '../../config/api';
import { GOAL_EMOJIS, type ModalTarget } from './constants';
import { toLocalDate } from './utils';

// ─── Create / edit goal ──────────────────────────────────────────────────────

interface GoalModalProps {
  familyId: string;
  target: ModalTarget<BudgetGoal>;
  onClose: () => void;
  onSaved: () => void;
}

export function GoalModal({ familyId, target, onClose, onSaved }: GoalModalProps) {
  return (
    <Modal
      isOpen={!!target}
      onClose={onClose}
      title={target?.mode === 'edit' ? "Modifier l'objectif" : 'Nouvel objectif'}
    >
      {target && <GoalForm familyId={familyId} target={target} onClose={onClose} onSaved={onSaved} />}
    </Modal>
  );
}

function GoalForm({ familyId, target, onClose, onSaved }: GoalModalProps & {
  target: NonNullable<ModalTarget<BudgetGoal>>;
}) {
  const goal = target.data;
  const [form, setForm] = useState(() => goal
    ? {
        name: goal.name, targetAmount: String(goal.targetAmount), currency: goal.currency,
        deadline: goal.deadline ? toLocalDate(new Date(goal.deadline)) : '', icon: goal.icon ?? '',
      }
    : { name: '', targetAmount: '', currency: 'EUR', deadline: '', icon: '' });

  const save = async () => {
    if (!form.name || !form.targetAmount) return;
    const payload = {
      name: form.name, targetAmount: parseFloat(form.targetAmount),
      currency: form.currency, deadline: form.deadline || null,
      icon: form.icon || null,
    };
    try {
      if (target.mode === 'edit' && goal) {
        await api.patch(`/families/${familyId}/budget/goals/${goal._id}`, payload);
        toast.success('Objectif modifié');
      } else {
        await api.post(`/families/${familyId}/budget/goals`, payload);
        toast.success('Objectif créé');
      }
      onClose();
      onSaved();
    } catch { toast.error('Erreur lors de la sauvegarde'); }
  };

  return (
    <div className="space-y-4">
      <Input
        label="Nom"
        value={form.name}
        onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
        required
      />
      <div>
        <label className="block text-sm font-medium mb-2">
          Icône
          {form.icon && (
            <button
              onClick={() => setForm((f) => ({ ...f, icon: '' }))}
              className="ml-2 text-xs text-gray-400 hover:text-red-500 font-normal"
            >
              Retirer
            </button>
          )}
        </label>
        <div className="grid grid-cols-8 gap-1.5">
          {GOAL_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => setForm((f) => ({ ...f, icon: f.icon === emoji ? '' : emoji }))}
              className={clsx(
                'text-xl p-1.5 rounded-lg transition-colors hover:bg-gray-100 dark:hover:bg-gray-700',
                form.icon === emoji ? 'bg-budget/15 ring-2 ring-budget ring-offset-1' : '',
              )}
            >
              {emoji}
            </button>
          ))}
        </div>
        {form.icon && (
          <p className="text-xs text-gray-400 mt-1.5">
            Sélectionné : <span className="text-base">{form.icon}</span>
          </p>
        )}
      </div>
      <Input
        label="Montant cible (€)" type="number" step="0.01" min="0"
        value={form.targetAmount}
        onChange={(e) => setForm((f) => ({ ...f, targetAmount: e.target.value }))}
        required
      />
      <Input
        label="Échéance (optionnel)" type="date"
        value={form.deadline}
        onChange={(e) => setForm((f) => ({ ...f, deadline: e.target.value }))}
      />
      <Button onClick={save} className="w-full" disabled={!form.name || !form.targetAmount}>
        {target.mode === 'edit' ? 'Enregistrer' : 'Créer'}
      </Button>
    </div>
  );
}

// ─── Contribute to a goal ────────────────────────────────────────────────────

interface ContributeModalProps {
  familyId: string;
  goal: BudgetGoal | null;
  onClose: () => void;
  onSaved: () => void;
}

export function ContributeModal({ familyId, goal, onClose, onSaved }: ContributeModalProps) {
  return (
    <Modal
      isOpen={!!goal}
      onClose={onClose}
      title={`Contribuer — ${goal?.name}`}
    >
      {goal && <ContributeForm familyId={familyId} goal={goal} onClose={onClose} onSaved={onSaved} />}
    </Modal>
  );
}

function ContributeForm({ familyId, goal, onClose, onSaved }: ContributeModalProps & { goal: BudgetGoal }) {
  const [form, setForm] = useState({ amount: '', note: '' });

  const save = async () => {
    if (!form.amount) return;
    try {
      await api.post(`/families/${familyId}/budget/goals/${goal._id}/contribute`, {
        amount: parseFloat(form.amount), note: form.note || undefined,
      });
      toast.success('Contribution ajoutée !');
      onClose();
      onSaved();
    } catch { toast.error("Erreur lors de l'ajout"); }
  };

  return (
    <div className="space-y-4">
      <div className="bg-gray-50 dark:bg-gray-800 rounded-xl p-3 text-sm">
        <div className="flex justify-between mb-1">
          <span>Progression actuelle</span>
          <span className="font-semibold">
            {goal.currentAmount.toFixed(2)} / {goal.targetAmount.toFixed(2)} {goal.currency}
          </span>
        </div>
        <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
          <div
            className="h-2 rounded-full bg-budget"
            style={{ width: `${Math.min((goal.currentAmount / goal.targetAmount) * 100, 100)}%` }}
          />
        </div>
      </div>
      <Input
        label="Montant (€)" type="number" step="0.01" min="0"
        value={form.amount}
        onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
        required
      />
      <Input
        label="Note (optionnel)"
        value={form.note}
        onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
      />
      <Button onClick={save} className="w-full" disabled={!form.amount}>
        Confirmer la contribution
      </Button>
    </div>
  );
}
