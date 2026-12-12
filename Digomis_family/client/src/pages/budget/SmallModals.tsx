import { Receipt } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import type { DeleteTarget } from './constants';

export function ReceiptLightbox({ url, onClose }: { url: string | null; onClose: () => void }) {
  return (
    <Modal isOpen={!!url} onClose={onClose} title="Reçu">
      {url && (
        <div className="flex justify-center">
          {url.endsWith('.pdf') ? (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 bg-budget text-white rounded-lg hover:bg-budget/90"
            >
              <Receipt className="w-4 h-4" /> Ouvrir le PDF
            </a>
          ) : (
            <img
              src={url}
              alt="Reçu"
              className="max-w-full max-h-[70vh] object-contain rounded-lg"
            />
          )}
        </div>
      )}
    </Modal>
  );
}

const DELETE_MESSAGES: Record<DeleteTarget['type'], string> = {
  expense:   'Supprimer cette dépense ? Cette action est irréversible.',
  income:    'Supprimer ce revenu ? Cette action est irréversible.',
  goal:      'Supprimer cet objectif et toutes ses contributions ? Cette action est irréversible.',
  envelope:  'Supprimer cette enveloppe ? Cette action est irréversible.',
  recurring: 'Supprimer cette dépense récurrente ? Les dépenses déjà générées seront conservées.',
};

export function DeleteConfirmModal({ target, onCancel, onConfirm }: {
  target: DeleteTarget | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal isOpen={!!target} onClose={onCancel} title="Confirmer la suppression">
      <div className="space-y-4">
        <p className="text-sm text-gray-600 dark:text-gray-400">
          {target && DELETE_MESSAGES[target.type]}
        </p>
        <div className="flex gap-2 justify-end">
          <Button variant="secondary" onClick={onCancel}>Annuler</Button>
          <Button className="bg-red-600 hover:bg-red-700 text-white" onClick={onConfirm}>
            Supprimer
          </Button>
        </div>
      </div>
    </Modal>
  );
}
