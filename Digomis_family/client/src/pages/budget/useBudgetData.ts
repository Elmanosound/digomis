import { useState, useEffect, useCallback, useMemo } from 'react';
import type {
  Expense, BudgetGoal, BudgetEnvelope, BudgetSummary,
  RecurringExpense, Income,
} from '@digomis-family/shared';
import { format, startOfMonth, endOfMonth } from 'date-fns';
import api from '../../config/api';
import { MONTH_NAMES } from './constants';

/** Loads every budget dataset for a family and exposes refetchers. */
export function useBudgetData(familyId: string | undefined) {
  const [summary, setSummary] = useState<BudgetSummary | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [totalExpenses, setTotalExpenses] = useState(0);
  const [incomes, setIncomes] = useState<Income[]>([]);
  const [totalIncomes, setTotalIncomes] = useState(0);
  const [goals, setGoals] = useState<BudgetGoal[]>([]);
  const [envelopes, setEnvelopes] = useState<BudgetEnvelope[]>([]);
  const [recurring, setRecurring] = useState<RecurringExpense[]>([]);

  // Shared period filter (expenses + incomes tabs)
  const [period, setPeriod] = useState<Date>(startOfMonth(new Date()));
  const [search, setSearch] = useState('');

  const fetchSummary = useCallback(async () => {
    if (!familyId) return;
    try {
      const { data } = await api.get(`/families/${familyId}/budget/summary`);
      setSummary(data);
    } catch { /* silent */ }
  }, [familyId]);

  const fetchExpenses = useCallback(async () => {
    if (!familyId) return;
    try {
      const start = format(startOfMonth(period), 'yyyy-MM-dd');
      const end   = format(endOfMonth(period),   'yyyy-MM-dd');
      const params: Record<string, string> = { startDate: start, endDate: end, limit: '200' };
      if (search.trim()) params.search = search.trim();
      const { data } = await api.get(`/families/${familyId}/budget/expenses`, { params });
      setExpenses(data.expenses);
      setTotalExpenses(data.total);
    } catch { /* silent */ }
  }, [familyId, period, search]);

  const fetchIncomes = useCallback(async () => {
    if (!familyId) return;
    try {
      const start = format(startOfMonth(period), 'yyyy-MM-dd');
      const end   = format(endOfMonth(period),   'yyyy-MM-dd');
      const { data } = await api.get(`/families/${familyId}/budget/incomes`, {
        params: { startDate: start, endDate: end, limit: '200' },
      });
      setIncomes(data.incomes);
      setTotalIncomes(data.total);
    } catch { /* silent */ }
  }, [familyId, period]);

  const fetchGoals = useCallback(async () => {
    if (!familyId) return;
    try {
      const { data } = await api.get(`/families/${familyId}/budget/goals`);
      setGoals(data.goals);
    } catch { /* silent */ }
  }, [familyId]);

  const fetchEnvelopes = useCallback(async () => {
    if (!familyId) return;
    try {
      const { data } = await api.get(`/families/${familyId}/budget/envelopes`);
      setEnvelopes(data.envelopes);
    } catch { /* silent */ }
  }, [familyId]);

  const fetchRecurring = useCallback(async () => {
    if (!familyId) return;
    try {
      const { data } = await api.get(`/families/${familyId}/budget/recurring`);
      setRecurring(data.recurring);
    } catch { /* silent */ }
  }, [familyId]);

  useEffect(() => {
    fetchSummary();
    fetchGoals();
    fetchEnvelopes();
    fetchRecurring();
  }, [fetchSummary, fetchGoals, fetchEnvelopes, fetchRecurring]);

  useEffect(() => {
    fetchExpenses();
    fetchIncomes();
  }, [fetchExpenses, fetchIncomes]);

  // 12-month trend for the overview chart
  const chartData = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 12 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const item = summary?.monthlyTrend.find((m) => m.month === key);
      return {
        label:    MONTH_NAMES[d.getMonth()],
        expenses: item?.expenses ?? 0,
        income:   item?.income   ?? 0,
      };
    });
  }, [summary]);

  const lastMonthExpenses = useMemo(() => {
    const now = new Date();
    const last = `${now.getFullYear()}-${String(now.getMonth()).padStart(2, '0')}`;
    const adjusted = last === `${now.getFullYear()}-00`
      ? `${now.getFullYear() - 1}-12`
      : last;
    return summary?.monthlyTrend.find((m) => m.month === adjusted)?.expenses ?? null;
  }, [summary]);

  return {
    summary, expenses, totalExpenses, incomes, totalIncomes, goals, envelopes, recurring,
    period, setPeriod, search, setSearch,
    chartData, lastMonthExpenses,
    fetchSummary, fetchExpenses, fetchIncomes, fetchGoals, fetchEnvelopes, fetchRecurring,
  };
}
