import { useState } from 'react';
import {
  Wallet, Plus, TrendingUp, Target, Package, Repeat, Banknote,
} from 'lucide-react';
import type {
  Expense, BudgetGoal, BudgetEnvelope, RecurringExpense, Income,
} from '@digomis-family/shared';
import toast from 'react-hot-toast';
import { clsx } from 'clsx';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { useFamilyStore } from '../stores/familyStore';
import api from '../config/api';
import type { BudgetTab, DeleteTarget, ModalTarget } from './budget/constants';
import { useBudgetData } from './budget/useBudgetData';
import { OverviewTab } from './budget/OverviewTab';
import { ExpensesTab } from './budget/ExpensesTab';
import { IncomesTab } from './budget/IncomesTab';
import { EnvelopesTab } from './budget/EnvelopesTab';
import { GoalsTab } from './budget/GoalsTab';
import { RecurringTab } from './budget/RecurringTab';
import { ExpenseModal } from './budget/ExpenseModal';
import { IncomeModal } from './budget/IncomeModal';
import { EnvelopeModal } from './budget/EnvelopeModal';
import { GoalModal, ContributeModal } from './budget/GoalModals';
import { RecurringModal } from './budget/RecurringModal';
import { ReceiptLightbox, DeleteConfirmModal } from './budget/SmallModals';

const TABS = [
  { key: 'overview',  label: "Vue d'ensemble", icon: TrendingUp },
  { key: 'expenses',  label: 'Dépenses',        icon: Wallet     },
  { key: 'incomes',   label: 'Revenus',          icon: Banknote   },
  { key: 'envelopes', label: 'Enveloppes',       icon: Package    },
  { key: 'goals',     label: 'Objectifs',        icon: Target     },
  { key: 'recurring', label: 'Récurrents',       icon: Repeat     },
] as const;

export function BudgetPage() {
  const { activeFamily } = useFamilyStore();
  const familyId = activeFamily?._id;

  const [tab, setTab] = useState<BudgetTab>('overview');
  const data = useBudgetData(familyId);

  // Open modals (null = closed)
  const [expenseModal, setExpenseModal] = useState<ModalTarget<Expense>>(null);
  const [incomeModal, setIncomeModal] = useState<ModalTarget<Income>>(null);
  const [goalModal, setGoalModal] = useState<ModalTarget<BudgetGoal>>(null);
  const [contributeGoal, setContributeGoal] = useState<BudgetGoal | null>(null);
  const [envelopeModal, setEnvelopeModal] = useState<ModalTarget<BudgetEnvelope>>(null);
  const [recurringModal, setRecurringModal] = useState<ModalTarget<RecurringExpense>>(null);
  const [receiptLightbox, setReceiptLightbox] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<DeleteTarget | null>(null);
  const [payingId, setPayingId] = useState<string | null>(null);

  // Goal contribution history (expanded/collapsed per goal), kept across tab switches
  const [expandedGoals, setExpandedGoals] = useState<Set<string>>(new Set());
  const toggleGoalHistory = (goalId: string) =>
    setExpandedGoals((prev) => {
      const next = new Set(prev);
      if (next.has(goalId)) next.delete(goalId);
      else next.add(goalId);
      return next;
    });

  // ── Actions that span several datasets ──────────────────────────────────

  const refreshExpenses = () => { data.fetchExpenses(); data.fetchSummary(); };
  const refreshIncomes  = () => { data.fetchIncomes();  data.fetchSummary(); };

  const payRecurring = async (r: RecurringExpense) => {
    if (!familyId) return;
    setPayingId(r._id);
    try {
      await api.post(`/families/${familyId}/budget/recurring/${r._id}/pay`);
      toast.success(`"${r.name}" marqué comme payé`);
      data.fetchRecurring();
      data.fetchExpenses();
      data.fetchSummary();
    } catch { toast.error('Erreur lors du paiement'); }
    finally { setPayingId(null); }
  };

  const DELETE_ACTIONS: Record<DeleteTarget['type'], { path: string; success: string; refresh: () => void }> = {
    expense:   { path: 'expenses',  success: 'Dépense supprimée',           refresh: refreshExpenses },
    income:    { path: 'incomes',   success: 'Revenu supprimé',             refresh: refreshIncomes },
    goal:      { path: 'goals',     success: 'Objectif supprimé',           refresh: data.fetchGoals },
    envelope:  { path: 'envelopes', success: 'Enveloppe supprimée',         refresh: data.fetchEnvelopes },
    recurring: { path: 'recurring', success: 'Dépense récurrente supprimée', refresh: data.fetchRecurring },
  };

  const handleDeleteConfirm = async () => {
    if (!familyId || !deleteConfirm) return;
    const action = DELETE_ACTIONS[deleteConfirm.type];
    try {
      await api.delete(`/families/${familyId}/budget/${action.path}/${deleteConfirm.id}`);
      toast.success(action.success);
      setDeleteConfirm(null);
      action.refresh();
    } catch { toast.error('Erreur lors de la suppression'); }
  };

  // ── Guards ────────────────────────────────────────────────────────────────

  if (!familyId) {
    return (
      <EmptyState
        icon={<Wallet className="w-12 h-12" />}
        title="Aucune famille active"
        description="Sélectionnez ou créez une famille pour accéder au budget."
      />
    );
  }

  // ── Render ────────────────────────────────────────────────────────────────

  const openCreateExpense = () => setExpenseModal({ mode: 'create' });
  const openCreateIncome  = () => setIncomeModal({ mode: 'create' });

  return (
    <div>
      {/* ── Header ──────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-2xl font-bold">Budget</h2>
        {tab === 'expenses' && (
          <Button size="sm" onClick={openCreateExpense}>
            <Plus className="w-4 h-4 mr-1" /> Dépense
          </Button>
        )}
        {tab === 'incomes' && (
          <Button size="sm" onClick={openCreateIncome} className="bg-green-600 hover:bg-green-700">
            <Plus className="w-4 h-4 mr-1" /> Revenu
          </Button>
        )}
        {tab === 'envelopes' && (
          <Button size="sm" onClick={() => setEnvelopeModal({ mode: 'create' })}>
            <Plus className="w-4 h-4 mr-1" /> Enveloppe
          </Button>
        )}
        {tab === 'goals' && (
          <Button size="sm" onClick={() => setGoalModal({ mode: 'create' })}>
            <Plus className="w-4 h-4 mr-1" /> Objectif
          </Button>
        )}
        {tab === 'recurring' && (
          <Button size="sm" onClick={() => setRecurringModal({ mode: 'create' })}>
            <Plus className="w-4 h-4 mr-1" /> Récurrent
          </Button>
        )}
      </div>

      {/* ── Tab bar ─────────────────────────────────────────────────── */}
      <div className="-mx-4 sm:mx-0 rounded-none sm:rounded-xl flex gap-1 mb-6 bg-gray-100 dark:bg-gray-800 px-4 py-1 sm:px-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={clsx(
              'flex-shrink-0 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg text-xs font-medium transition-colors',
              tab === key
                ? 'bg-white dark:bg-gray-700 text-budget shadow-sm'
                : 'text-gray-500 hover:text-gray-700',
            )}
          >
            <Icon className="w-3.5 h-3.5 flex-shrink-0" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* ── Tabs ────────────────────────────────────────────────────── */}
      {tab === 'overview' && (
        <OverviewTab
          summary={data.summary}
          lastMonthExpenses={data.lastMonthExpenses}
          envelopeCount={data.envelopes.length}
          activeGoalCount={data.goals.filter((g) => !g.isCompleted).length}
          chartData={data.chartData}
          onAddExpense={openCreateExpense}
          onAddIncome={openCreateIncome}
        />
      )}
      {tab === 'expenses' && (
        <ExpensesTab
          period={data.period}
          setPeriod={data.setPeriod}
          search={data.search}
          setSearch={data.setSearch}
          expenses={data.expenses}
          totalExpenses={data.totalExpenses}
          onEdit={(exp) => setExpenseModal({ mode: 'edit', data: exp })}
          onDelete={(id) => setDeleteConfirm({ type: 'expense', id })}
          onViewReceipt={setReceiptLightbox}
        />
      )}
      {tab === 'incomes' && (
        <IncomesTab
          period={data.period}
          setPeriod={data.setPeriod}
          incomes={data.incomes}
          totalIncomes={data.totalIncomes}
          summary={data.summary}
          onAdd={openCreateIncome}
          onEdit={(inc) => setIncomeModal({ mode: 'edit', data: inc })}
          onDelete={(id) => setDeleteConfirm({ type: 'income', id })}
        />
      )}
      {tab === 'envelopes' && (
        <EnvelopesTab
          envelopes={data.envelopes}
          onAdd={() => setEnvelopeModal({ mode: 'create' })}
          onEdit={(env) => setEnvelopeModal({ mode: 'edit', data: env })}
          onDelete={(id) => setDeleteConfirm({ type: 'envelope', id })}
        />
      )}
      {tab === 'goals' && (
        <GoalsTab
          goals={data.goals}
          expandedGoals={expandedGoals}
          onToggleHistory={toggleGoalHistory}
          onAdd={() => setGoalModal({ mode: 'create' })}
          onEdit={(goal) => setGoalModal({ mode: 'edit', data: goal })}
          onDelete={(id) => setDeleteConfirm({ type: 'goal', id })}
          onContribute={setContributeGoal}
        />
      )}
      {tab === 'recurring' && (
        <RecurringTab
          recurring={data.recurring}
          payingId={payingId}
          onAdd={() => setRecurringModal({ mode: 'create' })}
          onPay={payRecurring}
          onEdit={(r) => setRecurringModal({ mode: 'edit', data: r })}
          onDelete={(id) => setDeleteConfirm({ type: 'recurring', id })}
        />
      )}

      {/* ── Modals ──────────────────────────────────────────────────── */}
      <ExpenseModal
        familyId={familyId} target={expenseModal}
        onClose={() => setExpenseModal(null)} onSaved={refreshExpenses}
      />
      <IncomeModal
        familyId={familyId} target={incomeModal}
        onClose={() => setIncomeModal(null)} onSaved={refreshIncomes}
      />
      <EnvelopeModal
        familyId={familyId} target={envelopeModal}
        onClose={() => setEnvelopeModal(null)} onSaved={data.fetchEnvelopes}
      />
      <GoalModal
        familyId={familyId} target={goalModal}
        onClose={() => setGoalModal(null)} onSaved={data.fetchGoals}
      />
      <ContributeModal
        familyId={familyId} goal={contributeGoal}
        onClose={() => setContributeGoal(null)} onSaved={data.fetchGoals}
      />
      <RecurringModal
        familyId={familyId} target={recurringModal}
        onClose={() => setRecurringModal(null)} onSaved={data.fetchRecurring}
      />
      <ReceiptLightbox url={receiptLightbox} onClose={() => setReceiptLightbox(null)} />
      <DeleteConfirmModal
        target={deleteConfirm}
        onCancel={() => setDeleteConfirm(null)}
        onConfirm={handleDeleteConfirm}
      />
    </div>
  );
}
