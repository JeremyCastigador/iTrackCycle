import { useMemo, useState } from 'react'
import FeedbackBanner from './FeedbackBanner.jsx'
import { compareRecordsNewestFirst, getPeriodRange, todayInManila } from '../utils/reportDates.js'
import { downloadReportPdf } from '../utils/reportPdf.js'
import { translate, useLanguage } from '../LanguageContext.jsx'

const moneyFormat = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  maximumFractionDigits: 2,
})

const reportPeriods = [
  ['day', 'Daily'],
  ['week', 'Weekly'],
  ['month', 'Monthly'],
  ['year', 'Yearly'],
  ['custom', 'Custom range'],
]

function formatDate(value, language = 'en') {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value ?? ''))) return '—'
  return new Intl.DateTimeFormat(language === 'fil' ? 'fil-PH' : 'en-PH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Manila',
  }).format(new Date(`${value}T00:00:00+08:00`))
}

function rangeLabel(range, language) {
  if (!range.start && !range.end) return translate('All dates', language)
  if (range.start === range.end) return formatDate(range.start, language)
  return `${formatDate(range.start, language)} – ${formatDate(range.end, language)}`
}

export default function ReportsPage({ earnings, expenses, fuelRecords, isLoading, errors }) {
  const { language } = useLanguage()
  const t = (text) => translate(text, language)
  const [period, setPeriod] = useState('month')
  const [date, setDate] = useState(todayInManila)
  const [startDate, setStartDate] = useState(todayInManila)
  const [endDate, setEndDate] = useState(todayInManila)
  const [reportType, setReportType] = useState('all')
  const [generated, setGenerated] = useState(null)
  const [formError, setFormError] = useState('')
  const [pdfError, setPdfError] = useState('')

  const availableRecords = useMemo(() => [
    ...earnings.map((record) => ({
      id: `earning-${record.id}`,
      date: record.date,
      time: record.time,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      description: [record.startingPoint || record.source, record.destination].filter(Boolean).join(' → ') || 'Earning',
      kind: 'Earning',
      amount: Number(record.amount) || 0,
      category: '',
    })),
    ...expenses.map((record) => ({
      id: `expense-${record.id}`,
      date: record.date,
      time: record.time,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      description: record.description || record.category || 'Expense',
      kind: 'Expense',
      amount: Number(record.amount) || 0,
      category: record.category || 'Other',
    })),
    ...fuelRecords.map((record) => ({
      id: `fuel-${record.id}`,
      date: record.date,
      time: record.time,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      description: 'Fuel purchase',
      kind: 'Fuel',
      amount: Number(record.totalCost) || 0,
      category: 'Fuel',
    })),
  ], [earnings, expenses, fuelRecords])

  function generateReport(event) {
    event.preventDefault()
    setFormError('')
    const range = getPeriodRange(period, { date, startDate, endDate })
    if (range.start && range.end && range.start > range.end) {
      setFormError('The start date must be on or before the end date.')
      return
    }
    setGenerated({ range, reportType })
  }

  const transactions = useMemo(() => {
    if (!generated) return []
    return availableRecords
      .filter((record) => (
        (generated.reportType === 'all' && record.kind !== 'Fuel') ||
        (generated.reportType === 'earnings' && record.kind === 'Earning') ||
        (generated.reportType === 'expenses' && record.kind === 'Expense') ||
        (generated.reportType === 'fuel' && record.kind === 'Fuel')
      ))
      .filter((record) => (
        (!generated.range.start || record.date >= generated.range.start) &&
        (!generated.range.end || record.date <= generated.range.end)
      ))
      .sort(compareRecordsNewestFirst)
  }, [availableRecords, generated])

  const earningsTotal = transactions
    .filter((record) => record.kind === 'Earning')
    .reduce((sum, record) => sum + record.amount, 0)
  const expensesTotal = transactions
    .filter((record) => record.kind === 'Expense')
    .reduce((sum, record) => sum + record.amount, 0)
  const fuelTotal = transactions
    .filter((record) => record.kind === 'Fuel')
    .reduce((sum, record) => sum + record.amount, 0)
  const categoryTotals = new Map()
  transactions.filter((record) => record.kind === 'Expense').forEach((record) => {
    categoryTotals.set(record.category, (categoryTotals.get(record.category) || 0) + record.amount)
  })

  async function exportReport() {
    setPdfError('')
    try {
      await downloadReportPdf({
        filename: 'itrackcycle-driver-report.pdf',
        title: 'iTrackCycle Driver Report',
        subtitle: `${rangeLabel(generated.range, language)} · ${transactions.length} ${t('transactions')}`,
        headers: ['Date', 'Type', 'Description', 'Category', 'Amount (PHP)'].map(t),
        rows: transactions.map((record) => [
          formatDate(record.date, language),
          t(record.kind),
          record.description.replaceAll(' → ', ` ${t('to')} `),
          t(record.category || '—'),
          `PHP ${record.amount.toFixed(2)}`,
        ]),
      })
    } catch (error) {
      console.error('Driver report PDF export failed:', error)
      setPdfError(t('Unable to create the PDF report. Please try again.'))
    }
  }

  return (
    <section>
      <div className="page-heading reports-heading">
        <div>
          <p className="eyebrow">{t('ITRACKCYCLE WORKSPACE')}</p>
          <h1>{t('Reports')}</h1>
          <p className="page-subtitle">{t('Choose a period and report type to generate your activity summary.')}</p>
        </div>
      </div>
      {errors.map((error) => <FeedbackBanner type="error" key={error}>{t(error)}</FeedbackBanner>)}
      <article className="content-card report-controls-card">
        <form className="report-controls" onSubmit={generateReport}>
          <label className="report-control-field">
            {t('Report type')}
            <select value={reportType} onChange={(event) => setReportType(event.target.value)}>
              <option value="all">{t('Earnings and expenses')}</option>
              <option value="earnings">{t('Earnings only')}</option>
              <option value="expenses">{t('Expenses only')}</option>
              <option value="fuel">{t('Fuel logs only')}</option>
            </select>
          </label>
          <label className="report-control-field">
            {t('Period')}
            <select value={period} onChange={(event) => setPeriod(event.target.value)}>
              {reportPeriods.map(([value, label]) => <option value={value} key={value}>{t(label)}</option>)}
            </select>
          </label>
          {period === 'custom' ? (
            <>
              <label className="report-control-field">{t('From')}<input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} required /></label>
              <label className="report-control-field">{t('To')}<input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} required /></label>
            </>
          ) : (
            <label className="report-control-field">
              {t(period === 'day' ? 'Report day' : period === 'week' ? 'Week containing' : period === 'year' ? 'Year containing' : 'Month containing')}
              <input
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                required
              />
            </label>
          )}
          <button className="record-save-button report-generate-button" type="submit" disabled={isLoading}>
            {t('Generate report')}
          </button>
        </form>
        {formError && <FeedbackBanner type="error" className="report-form-error">{t(formError)}</FeedbackBanner>}
      </article>

      {generated && (
        <>
          <div className="report-result-heading">
            <div>
              <h2>
                {t(generated.reportType === 'earnings' ? 'Earnings' :
                  generated.reportType === 'expenses' ? 'Expenses' :
                    generated.reportType === 'fuel' ? 'Fuel logs' : 'Earnings and expenses')} {t('report')}
              </h2>
              <p>{rangeLabel(generated.range, language)} · {transactions.length} {t('transactions')}</p>
            </div>
            <button type="button" className="record-add-button" disabled={!transactions.length} onClick={exportReport}>
              {t('Download PDF')}
            </button>
          </div>
          {pdfError && <FeedbackBanner type="error">{pdfError}</FeedbackBanner>}
          <div className="metrics-grid report-metrics">
            {generated.reportType !== 'expenses' && generated.reportType !== 'fuel' && (
              <article className="metric-card">
                <div className="metric-card-top"><span>{t('Earnings')}</span></div>
                <p className="metric-value">{moneyFormat.format(earningsTotal)}</p>
                <p className="metric-caption">{transactions.filter((record) => record.kind === 'Earning').length} {t('recorded')}</p>
              </article>
            )}
            {generated.reportType !== 'earnings' && generated.reportType !== 'fuel' && (
              <article className="metric-card">
                <div className="metric-card-top"><span>{t('Expenses')}</span></div>
                <p className="metric-value">{moneyFormat.format(expensesTotal)}</p>
                <p className="metric-caption">{transactions.filter((record) => record.kind === 'Expense').length} {t('recorded')}</p>
              </article>
            )}
            {generated.reportType === 'fuel' && (
              <article className="metric-card">
                <div className="metric-card-top"><span>{t('Fuel costs')}</span></div>
                <p className="metric-value">{moneyFormat.format(fuelTotal)}</p>
                <p className="metric-caption">{transactions.length} {t('Fuel logs')}</p>
              </article>
            )}
            {generated.reportType === 'all' && (
              <article className="metric-card">
                <div className="metric-card-top"><span>{t('Net income')}</span></div>
                <p className="metric-value">{moneyFormat.format(earningsTotal - expensesTotal)}</p>
                <p className="metric-caption">{t('Earnings minus expenses')}</p>
              </article>
            )}
          </div>
          {categoryTotals.size > 0 && (
            <article className="content-card report-category-card">
              <div className="card-heading"><div><h2>{t('Expenses by category')}</h2><p>{rangeLabel(generated.range, language)}</p></div></div>
              <div className="report-category-list">
                {[...categoryTotals.entries()].sort((a, b) => b[1] - a[1]).map(([category, total]) => (
                  <div className="report-category-row" key={category}><span>{category}</span><strong>{moneyFormat.format(total)}</strong></div>
                ))}
              </div>
            </article>
          )}
          <article className="content-card report-transactions report-result-table">
            <div className="card-heading"><div><h2>{t('Transactions')}</h2><p>{t('Generated report details')}</p></div></div>
            {transactions.length ? (
              <div className="record-table-scroll">
                <table className="record-table">
                  <thead><tr><th>{t('Date')}</th><th>{t('Description')}</th><th>{t('Type')}</th><th>{t('Category')}</th><th>{t('Amount')}</th></tr></thead>
                  <tbody>
                    {transactions.map((record) => (
                      <tr key={record.id}>
                        <td data-label={t('Date')}>{formatDate(record.date, language)}</td><td data-label={t('Description')}>{record.description}</td><td data-label={t('Type')}>{t(record.kind)}</td>
                        <td data-label={t('Category')}>{t(record.category || '—')}</td><td className="record-amount" data-label={t('Amount')}>{moneyFormat.format(record.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="record-table-state">{t(isLoading ? 'Loading report…' : 'No records found for this selection.')}</p>}
          </article>
        </>
      )}
    </section>
  )
}
