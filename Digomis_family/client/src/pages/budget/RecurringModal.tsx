import { useState } from 'react';
import { clsx } from 'clsx';
import toast from 'react-hot-toast';
import type { RecurringExpense } from '@digomis-family/shared';
import { EXPENSE_CATEGORIES, RECURRING_FREQUENCY_LABELS } from '@digomis-family/shared';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { Input } from '../../components/ui/Input';
import api from '../../config/api';
import { CATEGORY_LABELS, type ModalTarget } from './constants';
import { toLocalDate } from './utils';

interface RecurringModalProps {
  familyId: string;
  target: ModalTarget<RecurringExpense>;
  onClose: () => void;
  onSaved: () => void;
}

interface RecurringForm {
  name: string; amount: string; category: string; description: string;
  frequency: 'weekly' | 'monthly' | 'quarterly' | 'yearly'; startDate: string;
}

export function RecurringModal({ familyId, target, onClose, onSaved }: RecurringModalProps) {
  return (
    <Modal
      isOpen={!!target}
      onClose={onClose}
      title={target?.mode === 'edit' ? 'Modifier la dépense récurrente' : 'Nouvelle dépense récurrente'}
    >
      {target && <RecurringFormBody familyId={familyId} target={target} onClose={onClose} onSaved={onSaved} />}
    </Modal>
  );
}

function RecurringFormBody({ familyId, target, onClose, onSaved }: RecurringModalProps & {
  target: NonNullable<ModalTarget<RecurringExpense>>;
}) {
  const r = target.data;
  const [form, setForm] = useState<RecurringForm>(() => r
    ? {
        name: r.name, amount: String(r.amount), category: r.category,
        description: r.description ?? '', frequency: r.frequency,
        startDate: toLocalDate(new Date(r.startDate)),
      }
    : {
        name: '', amount: '', category: 'subscriptions', description: '',
        frequency: 'monthly', startDate: toLocalDate(new Date()),
      });

  const save = async () => {
    if (!form.name || !form.amount) return;
    const payload = {
      name: form.name, amount: parseFloat(form.amount),
      category: form.category, description: form.description || null,
      frequency: form.frequency, startDate: new Date(form.startDate).toISOString(),
    };
    try {
      if (target.mode === 'edit' && r) {
        await api.patch(`/families/${familyId}/budget/recurring/${r._id}`, payload);
        toast.success('Dépense récurrente modifiée');
      } else {
        await api.post(`/families/${familyId}/budget/recurring`, payload);
        toast.success('Dépense récurrente créée');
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
        placeholder="Loyer, Netflix, Assurance..."
        required
      />
      <div className="flex gap-3">
        <div className="flex-1">
          <Input
            label="Montant (€)" type="number" step="0.01" min="0"
            value={form.amount}
            onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
            required
          />
        </div>
        <div className="flex-1">
          <label className="block text-sm font-medium mb-1">Catégorie</label>
          <select
            value={form.category}
            onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
            className="input-field"
          >
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>{CATEGORY_LABELS[c] ?? c}</option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <label className="block text-sm font-medium mb-1">Fréquence</label>
        <div className="grid grid-cols-2 gap-2">
          {(['weekly', 'monthly', 'quarterly', 'yearly'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setForm((prev) => ({ ...prev, frequency: f }))}
              className={clsx(
                'py-2 rounded-lg border text-sm transition-colors',
                form.frequency === f
                  ? 'border-budget bg-budget/10 text-budget font-medium'
                  : 'border-gray-200 dark:border-gray-700',
              )}
            >
              {RECURRING_FREQUENCY_LABELS[f]}
            </button>
          ))}
        </div>
      </div>
      <Input
        label="Date de début" type="date"
        value={form.startDate}
        onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
      />
      <Input
        label="Note (optionnel)"
        value={form.description}
        onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
        placeholder="Détails..."
      />
      <Button
        onClick={save} className="w-full"
        disabled={!form.name || !form.amount}
      >
        {target.mode === 'edit' ? 'Enregistrer' : 'Créer'}
      </Button>
    </div>
  );
}
