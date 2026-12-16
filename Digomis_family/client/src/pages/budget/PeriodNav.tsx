import type { Dispatch, SetStateAction } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { format, addMonths, subMonths, startOfMonth } from 'date-fns';
import { fr } from 'date-fns/locale';

/** Month navigator shared by the expenses and incomes tabs. */
export function PeriodNav({ period, setPeriod }: {
  period: Date;
  setPeriod: Dispatch<SetStateAction<Date>>;
}) {
  return (
    <div className="flex items-center justify-between">
      <button
        onClick={() => setPeriod((p) => subMonths(p, 1))}
        className="p-2 touch:p-3 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>
      <div className="flex items-center gap-2">
        <span className="font-semibold text-sm capitalize">
          {format(period, 'MMMM yyyy', { locale: fr })}
        </span>
        {format(period, 'yyyy-MM') !== format(new Date(), 'yyyy-MM') && (
          <button
            onClick={() => setPeriod(startOfMonth(new Date()))}
            className="text-xs text-budget underline"
          >
            Aujourd'hui
          </button>
        )}
      </div>
      <button
        onClick={() => setPeriod((p) => addMonths(p, 1))}
        className="p-2 touch:p-3 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800"
      >
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  );
}
