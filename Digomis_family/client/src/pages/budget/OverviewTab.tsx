import { Plus, TrendingUp, TrendingDown } from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from 'recharts';
import { clsx } from 'clsx';
import type { BudgetSummary } from '@digomis-family/shared';
import { Button } from '../../components/ui/Button';
import { CATEGORY_COLORS, CATEGORY_LABELS } from './constants';

interface OverviewTabProps {
  summary: BudgetSummary | null;
  lastMonthExpenses: number | null;
  envelopeCount: number;
  activeGoalCount: number;
  chartData: { label: string; expenses: number; income: number }[];
  onAddExpense: () => void;
  onAddIncome: () => void;
}

export function OverviewTab({
  summary, lastMonthExpenses, envelopeCount, activeGoalCount, chartData,
  onAddExpense, onAddIncome,
}: OverviewTabProps) {
  return (
    <div className="space-y-5">

      {/* Balance card — prominent */}
      <div className={clsx(
        'card p-5 text-center border-2',
        (summary?.balance ?? 0) >= 0
          ? 'border-green-200 dark:border-green-800'
          : 'border-red-200 dark:border-red-800',
      )}>
        <p className="text-xs text-gray-500 mb-1">Solde du mois</p>
        <p className={clsx(
          'text-3xl font-extrabold',
          (summary?.balance ?? 0) >= 0 ? 'text-green-600' : 'text-red-500',
        )}>
          {summary
            ? `${summary.balance >= 0 ? '+' : ''}${summary.balance.toFixed(2)} €`
            : '—'}
        </p>
        {summary && summary.totalIncome > 0 && (
          <p className={clsx(
            'text-sm mt-1 font-medium',
            summary.savingsRate >= 0 ? 'text-green-500' : 'text-red-400',
          )}>
            Taux d'épargne : {summary.savingsRate.toFixed(1)} %
          </p>
        )}
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="card p-4">
          <p className="text-xs text-gray-500 mb-1">Dépenses</p>
          <p className="text-xl font-bold text-red-500">
            {summary?.totalSpent.toFixed(2) ?? '—'} €
          </p>
          {lastMonthExpenses != null && summary?.totalSpent != null && (
            <div className="flex items-center gap-1 mt-0.5">
              {summary.totalSpent > lastMonthExpenses
                ? <TrendingUp className="w-3.5 h-3.5 text-red-400" />
                : <TrendingDown className="w-3.5 h-3.5 text-green-400" />}
              <span className="text-xs text-gray-400">
                {lastMonthExpenses.toFixed(0)} € le mois passé
              </span>
            </div>
          )}
        </div>
        <div className="card p-4">
          <p className="text-xs text-gray-500 mb-1">Revenus</p>
          <p className="text-xl font-bold text-green-600">
            {summary?.totalIncome.toFixed(2) ?? '—'} €
          </p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-gray-500 mb-1">Enveloppes</p>
          <p className="text-xl font-bold">{envelopeCount}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-gray-500 mb-1">Objectifs actifs</p>
          <p className="text-xl font-bold">{activeGoalCount}</p>
        </div>
      </div>

      {/* Grouped bar chart — expenses vs income */}
      <div className="card p-4">
        <h3 className="font-semibold text-sm mb-4">Revenus vs Dépenses (12 mois)</h3>
        {chartData.some((d) => d.expenses > 0 || d.income > 0) ? (
          <ResponsiveContainer width="100%" height={190}>
            <BarChart data={chartData} margin={{ top: 4, right: 4, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
              <XAxis dataKey="label" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} tickFormatter={(v) => `${v}€`} />
              <Tooltip
                formatter={(v, name) => [
                  `${Number(v ?? 0).toFixed(2)} €`,
                  name === 'expenses' ? 'Dépenses' : 'Revenus',
                ]}
                cursor={{ fill: 'rgba(139,92,246,0.06)' }}
              />
              <Legend
                formatter={(name) => name === 'expenses' ? 'Dépenses' : 'Revenus'}
                iconType="circle"
                iconSize={8}
                wrapperStyle={{ fontSize: 11 }}
              />
              <Bar dataKey="income"   fill="#22c55e" radius={[3, 3, 0, 0]} name="income" />
              <Bar dataKey="expenses" fill="#8b5cf6" radius={[3, 3, 0, 0]} name="expenses" />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <p className="text-sm text-gray-400 text-center py-8">Aucune donnée enregistrée</p>
        )}
      </div>

      {/* Category breakdown */}
      {summary && summary.byCategory.length > 0 && (
        <div className="card p-4">
          <h3 className="font-semibold text-sm mb-4">Répartition des dépenses ce mois</h3>
          <div className="space-y-2.5">
            {summary.byCategory.slice(0, 8).map((cat) => (
              <div key={cat.category} className="flex items-center gap-3">
                <div
                  className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                  style={{ backgroundColor: CATEGORY_COLORS[cat.category] ?? '#6b7280' }}
                />
                <span className="text-sm flex-1 min-w-0 truncate">
                  {CATEGORY_LABELS[cat.category] ?? cat.category}
                </span>
                <span className="text-sm font-medium whitespace-nowrap">{cat.total.toFixed(2)} €</span>
                <div className="w-20 bg-gray-100 dark:bg-gray-700 rounded-full h-2 flex-shrink-0">
                  <div
                    className="h-2 rounded-full"
                    style={{
                      width: `${(cat.total / summary.totalSpent) * 100}%`,
                      backgroundColor: CATEGORY_COLORS[cat.category] ?? '#6b7280',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Quick actions */}
      <div className="grid grid-cols-2 gap-3">
        <Button onClick={onAddExpense} variant="secondary">
          <Plus className="w-4 h-4 mr-2" /> Dépense
        </Button>
        <Button onClick={onAddIncome} className="bg-green-600 hover:bg-green-700 text-white">
          <Plus className="w-4 h-4 mr-2" /> Revenu
        </Button>
      </div>
    </div>
  );
}
