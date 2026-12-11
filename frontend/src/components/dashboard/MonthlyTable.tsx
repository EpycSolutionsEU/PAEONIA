// The monthly overview table.
//
// Every month of the period with its income, expenses and net figure. It is
// shared by the insights page and the analytics pages, which present the same
// aggregated series in different contexts.
import { useTranslation } from 'react-i18next'
import type { DashboardMonth } from '../../lib/api'
import { formatAmount } from '../../lib/format'

export function MonthlyTable({ months, currency }: { months: DashboardMonth[]; currency: string }) {
  const { t, i18n } = useTranslation()

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[26rem] text-sm">
        <thead>
          <tr className="text-left text-xs uppercase tracking-wide text-subtle">
            <th scope="col" className="pb-2 font-medium">
              {t('app.insights.table.month')}
            </th>
            <th scope="col" className="pb-2 text-right font-medium">
              {t('app.insights.table.income')}
            </th>
            <th scope="col" className="pb-2 text-right font-medium">
              {t('app.insights.table.expenses')}
            </th>
            <th scope="col" className="pb-2 text-right font-medium">
              {t('app.insights.table.net')}
            </th>
          </tr>
        </thead>
        <tbody>
          {months.map((month) => (
            <tr key={month.month} className="border-t border-border">
              <th scope="row" className="py-2.5 text-left font-normal text-foreground">
                {monthLabel(month.month, i18n.language)}
              </th>
              <td className="tabular py-2.5 text-right text-success">
                {formatAmount(month.income, currency)}
              </td>
              <td className="tabular py-2.5 text-right text-danger">
                {formatAmount(month.expenses, currency)}
              </td>
              <td
                className={`tabular py-2.5 text-right ${Number(month.net) < 0 ? 'text-danger' : 'text-success'}`}
              >
                {formatAmount(month.net, currency)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function monthLabel(month: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(
    new Date(`${month}-01T00:00:00`),
  )
}
