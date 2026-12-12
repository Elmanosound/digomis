import { useState } from 'react';
import { clsx } from 'clsx';
import toast from 'react-hot-toast';
import type { BudgetEnvelope } from '@digomis-family/shared';
import { EXPENSE_CATEGORIES } from '@digomis-family/shared';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { Input } from '../../components/ui/Input';
import api from '../../config/api';
import { CATEGORY_LABELS, ENVELOPE_COLORS, PERIOD_LABELS, type ModalTarget } from './constants';

interface EnvelopeModalProps {
  familyId: string;
  target: ModalTarget<BudgetEnvelope>;
  onClose: () => void;
  onSaved: () => void;
}

interface EnvelopeForm {
  name: string; budgetedAmount: string; currency: string;
  period: 'monthly' | 'weekly' | 'yearly'; category: string; color: string; icon: string;
}

export function EnvelopeModal({ familyId, target, onClose, onSaved }: EnvelopeModalProps) {
  return (
    <Modal
      isOpen={!!target}
      onClose={onClose}
      title={target?.mode === 'edit' ? "Modifier l'enveloppe" : 'Nouvelle enveloppe'}
    >
      {target && <EnvelopeFormBody familyId={familyId} target={target} onClose={onClose} onSaved={onSaved} />}
    </Modal>
  );
}

function EnvelopeFormBody({ familyId, target, onClose, onSaved }: EnvelopeModalProps & {
  target: NonNullable<ModalTarget<BudgetEnvelope>>;
}) {
  const env = target.data;
  const [form, setForm] = useState<EnvelopeForm>(() => env
    ? {
        name: env.name, budgetedAmount: String(env.budgetedAmount), currency: env.currency,
        period: env.period, category: env.category ?? '', color: env.color, icon: env.icon ?? '',
      }
    : {
        name: '', budgetedAmount: '', currency: 'EUR',
        period: 'monthly', category: '', color: '#3b82f6', icon: '',
      });

  const save = async () => {
    if (!form.name || !form.budgetedAmount) return;
    const payload = {
      name: form.name, budgetedAmount: parseFloat(form.budgetedAmount),
      currency: form.currency, period: form.period,
      category: form.category || null, color: form.color,
      icon: form.icon || null,
    };
    try {
      if (target.mode === 'edit' && env) {
        await api.patch(`/families/${familyId}/budget/envelopes/${env._id}`, payload);
        toast.success('Enveloppe modifiée');
      } else {
        await api.post(`/families/${familyId}/budget/envelopes`, payload);
        toast.success('Enveloppe créée');
      }
      onClose();
      onSaved();
    } catch { toast.error('Erreur lors de la sauvegarde'); }
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <div className="flex-1">
          <Input
            label="Nom"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            required
          />
        </div>
        <div className="w-24">
          <Input
            label="Icône"
            value={form.icon}
            onChange={(e) => setForm((f) => ({ ...f, icon: e.target.value }))}
            placeholder="🏠"
          />
        </div>
      </div>
      <Input
        label="Budget (€)" type="number" step="0.01" min="0"
        value={form.budgetedAmount}
        onChange={(e) => setForm((f) => ({ ...f, budgetedAmount: e.target.value }))}
        required
      />
      <div>
        <label className="block text-sm font-medium mb-1">Période</label>
        <div className="flex gap-2">
          {(['monthly', 'weekly', 'yearly'] as const).map((p) => (
            <button
              key={p}
              onClick={() => setForm((f) => ({ ...f, period: p }))}
              className={clsx(
                'flex-1 py-2 rounded-lg border text-sm transition-colors',
                form.period === p
                  ? 'border-budget bg-budget/10 text-budget font-medium'
                  : 'border-gray-200 dark:border-gray-700',
              )}
            >
              {PERIOD_LABELS[p]}
            </button>
          ))}
        </div>
      </div>
      <div>
        <label className="block text-sm font-medium mb-1">Catégorie liée (optionnel)</label>
        <select
          value={form.category}
          onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
          className="input-field"
        >
          <option value="">— Aucune —</option>
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c} value={c}>{CATEGORY_LABELS[c] ?? c}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="block text-sm font-medium mb-2">Couleur</label>
        <div className="flex gap-2 flex-wrap">
          {ENVELOPE_COLORS.map((c) => (
            <button
              key={c}
              onClick={() => setForm((f) => ({ ...f, color: c }))}
              className={clsx(
                'w-8 h-8 rounded-full transition-transform',
                form.color === c && 'ring-2 ring-offset-2 ring-gray-400 scale-110',
              )}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
      </div>
      <Button
        onClick={save} className="w-full"
        disabled={!form.name || !form.budgetedAmount}
      >
        {target.mode === 'edit' ? 'Enregistrer' : 'Créer'}
      </Button>
    </div>
  );
}
