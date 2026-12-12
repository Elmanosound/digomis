import { useState } from 'react';
import { Receipt, Upload, X } from 'lucide-react';
import toast from 'react-hot-toast';
import type { Expense } from '@digomis-family/shared';
import { EXPENSE_CATEGORIES } from '@digomis-family/shared';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { Input } from '../../components/ui/Input';
import api from '../../config/api';
import { CATEGORY_LABELS, getMediaUrl, type ModalTarget } from './constants';
import { toLocalDate } from './utils';

interface ExpenseModalProps {
  familyId: string;
  target: ModalTarget<Expense>;
  onClose: () => void;
  onSaved: () => void;
}

export function ExpenseModal({ familyId, target, onClose, onSaved }: ExpenseModalProps) {
  return (
    <Modal
      isOpen={!!target}
      onClose={onClose}
      title={target?.mode === 'edit' ? 'Modifier la dépense' : 'Nouvelle dépense'}
    >
      {/* Mounted on each opening, so the form starts from the target. */}
      {target && <ExpenseForm familyId={familyId} target={target} onClose={onClose} onSaved={onSaved} />}
    </Modal>
  );
}

function ExpenseForm({ familyId, target, onClose, onSaved }: ExpenseModalProps & {
  target: NonNullable<ModalTarget<Expense>>;
}) {
  const exp = target.data;
  const [form, setForm] = useState(() => exp
    ? {
        amount: String(exp.amount), category: exp.category,
        description: exp.description, date: toLocalDate(new Date(exp.date)),
        isRecurring: exp.isRecurring,
      }
    : {
        amount: '', category: 'groceries', description: '',
        date: toLocalDate(new Date()), isRecurring: false,
      });

  // Receipt upload
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptBlobUrl, setReceiptBlobUrl] = useState<string | null>(null);
  const existingReceipt = exp?.receiptUrl ?? null;
  const [removeExistingReceipt, setRemoveExistingReceipt] = useState(false);

  const save = async () => {
    if (!form.amount || !form.description) return;
    const payload = { ...form, amount: parseFloat(form.amount), date: new Date(form.date).toISOString() };
    try {
      let expenseId: string;
      if (target.mode === 'edit' && exp) {
        await api.patch(`/families/${familyId}/budget/expenses/${exp._id}`, payload);
        expenseId = exp._id;
        toast.success('Dépense modifiée');
      } else {
        const { data } = await api.post(`/families/${familyId}/budget/expenses`, payload);
        expenseId = data.expense._id;
        toast.success('Dépense ajoutée');
      }
      // Receipt: remove existing if flagged
      if (removeExistingReceipt && existingReceipt) {
        await api.delete(`/families/${familyId}/budget/expenses/${expenseId}/receipt`);
      }
      // Receipt: upload new file if selected
      if (receiptFile) {
        const body = new FormData();
        body.append('receipt', receiptFile);
        await api.post(
          `/families/${familyId}/budget/expenses/${expenseId}/receipt`,
          body,
          { headers: { 'Content-Type': 'multipart/form-data' } },
        );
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
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c} value={c}>{CATEGORY_LABELS[c] ?? c}</option>
          ))}
        </select>
      </div>
      <Input
        label="Description"
        value={form.description}
        onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
        required
      />
      {/* Receipt upload */}
      <div>
        <label className="block text-sm font-medium mb-1">Reçu (optionnel)</label>
        {/* Existing receipt in edit mode */}
        {existingReceipt && !removeExistingReceipt && (
          <div className="flex items-center gap-2 mb-2 p-2 bg-gray-50 dark:bg-gray-800 rounded-lg">
            {existingReceipt.match(/\.pdf$/i) ? (
              <Receipt className="w-8 h-8 text-gray-400 flex-shrink-0" />
            ) : (
              <img
                src={getMediaUrl(existingReceipt) ?? ''}
                alt="Reçu"
                className="w-12 h-12 object-cover rounded flex-shrink-0"
              />
            )}
            <span className="text-xs text-gray-500 flex-1 truncate">Reçu existant</span>
            <button
              type="button"
              onClick={() => setRemoveExistingReceipt(true)}
              className="p-1 text-gray-400 hover:text-red-500 transition-colors"
              title="Supprimer le reçu"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        {/* New file preview */}
        {receiptBlobUrl && (
          <div className="flex items-center gap-2 mb-2 p-2 bg-budget/5 rounded-lg">
            {receiptFile?.type === 'application/pdf' ? (
              <Receipt className="w-8 h-8 text-budget flex-shrink-0" />
            ) : (
              <img src={receiptBlobUrl} alt="Nouveau reçu" className="w-12 h-12 object-cover rounded flex-shrink-0" />
            )}
            <span className="text-xs text-gray-500 flex-1 truncate">{receiptFile?.name}</span>
            <button
              type="button"
              onClick={() => { setReceiptFile(null); setReceiptBlobUrl(null); }}
              className="p-1 text-gray-400 hover:text-red-500 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        {/* Upload zone (shown when no new file is pending) */}
        {!receiptBlobUrl && (
          <label className="flex items-center gap-2 cursor-pointer p-3 border-2 border-dashed border-gray-200 dark:border-gray-700 rounded-lg hover:border-budget transition-colors">
            <Upload className="w-4 h-4 text-gray-400 flex-shrink-0" />
            <span className="text-sm text-gray-400">
              {existingReceipt && !removeExistingReceipt ? 'Remplacer le reçu' : 'Joindre un reçu'}
            </span>
            <input
              type="file"
              accept="image/*,application/pdf"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setReceiptFile(file);
                setReceiptBlobUrl(URL.createObjectURL(file));
                setRemoveExistingReceipt(false);
                e.target.value = '';
              }}
            />
          </label>
        )}
      </div>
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
        Dépense récurrente
      </label>
      <Button onClick={save} className="w-full" disabled={!form.amount || !form.description}>
        {target.mode === 'edit' ? 'Enregistrer' : 'Ajouter'}
      </Button>
    </div>
  );
}
