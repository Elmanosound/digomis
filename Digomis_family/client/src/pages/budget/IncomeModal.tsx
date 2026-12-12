import { useState } from 'react';
import toast from 'react-hot-toast';
import type { Income } from '@digomis-family/shared';
import { INCOME_CATEGORIES, INCOME_CATEGORY_LABELS } from '@digomis-family/shared';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { Input } from '../../components/ui/Input';
import api from '../../config/api';
import type { ModalTarget } from './constants';
import { toLocalDate } from './utils';

interface IncomeModalProps {
  familyId: string;
  target: ModalTarget<Income>;
  onClose: () => void;
  onSaved: () => void;
}

export function IncomeModal({ familyId, target, onClose, onSaved }: IncomeModalProps) {
  return (
    <Modal
      isOpen={!!target}
      onClose={onClose}
      title={target?.mode === 'edit' ? 'Modifier le revenu' : 'Nouveau revenu'}
    >
      {target && <IncomeForm familyId={familyId} target={target} onClose={onClose} onSaved={onSaved} />}
    </Modal>
  );
}

function IncomeForm({ familyId, target, onClose, onSaved }: IncomeModalProps & {
  target: NonNullable<ModalTarget<Income>>;
}) {
  const inc = target.data;
  const [form, setForm] = useState(() => inc
    ? {
        amount: String(inc.amount), category: inc.category,
        description: inc.description ?? '', date: toLocalDate(new Date(inc.date)),
        isRecurring: inc.isRecurring,
      }
    : {
        amount: '', category: 'salary', description: '',
        date: toLocalDate(new Date()), isRecurring: false,
      });

  const save = async () => {
    if (!form.amount || !form.description) return;
    const payload = { ...form, amount: parseFloat(form.amount), date: new Date(form.date).toISOString() };
    try {
      if (target.mode === 'edit' && inc) {
        await api.patch(`/families/${familyId}/budget/incomes/${inc._id}`, payload);
        toast.success('Revenu modifié');
      } else {
        await api.post(`/families/${familyId}/budget/incomes`, payload);
        toast.success('Revenu ajouté');
      }
      onClose();
      onSaved();
    } catch { toast.error('Erreur lors de la sauvegarde'); }
  };

  return (
    <div className="space-y-4">
      <Input
        label="Montant (€)" type="number" step="0.01" min="0"
        value={form.amount}
        onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
        required
      />
      <div>
        <label className="block text-sm font-medium mb-1">Catégorie</label>
        <select
          value={form.category}
          onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
          className="input-field"
        >
          {INCOME_CATEGORIES.map((c) => (
            <option key={c} value={c}>{INCOME_CATEGORY_LABELS[c]}</option>
          ))}
        </select>
      </div>
      <Input
        label="Description"
        value={form.description}
        onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
        placeholder="Salaire mai, Mission freelance ABC…"
        required
      />
      <Input
        label="Date" type="date"
        value={form.date}
        onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
      />
      <label className="flex items-center gap-2 text-sm cursor-pointer">
        <input
          type="checkbox"
          checked={form.isRecurring}
          onChange={(e) => setForm((f) => ({ ...f, isRecurring: e.target.checked }))}
          className="rounded"
        />
        Revenu récurrent (salaire mensuel, etc.)
      </label>
      <Button
        onClick={save}
        className="w-full bg-green-600 hover:bg-green-700 text-white"
        disabled={!form.amount || !form.description}
      >
        {target.mode === 'edit' ? 'Enregistrer' : 'Ajouter'}
      </Button>
    </div>
  );
}
