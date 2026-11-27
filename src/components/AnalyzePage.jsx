import { useMemo, useState } from 'react'
import FeedbackBanner from './FeedbackBanner.jsx'
import { translate, useLanguage } from '../LanguageContext.jsx'
import { todayInManila } from '../utils/reportDates.js'
import { getComparison, getDriverAnalytics } from '../utils/driverAnalytics.js'

const moneyFormat = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  maximumFractionDigits: 2,
})
const numberFormat = new Intl.NumberFormat('en-PH', { maximumFractionDigits: 1 })
const chartColors = ['#3155a6', '#16a36a', '#d99923', '#7959b5', '#cf5b69', '#2393a5']
const periods = [
  ['day', 'Today'],
  ['week', 'This week'],
  ['month', 'This month'],
  ['year', 'This year'],
  ['all', 'All time'],
  ['custom', 'Custom range'],
]

function formatDate(value, language) {
  if (!value) return '—'
  return new Intl.DateTimeFormat(language === 'fil' ? 'fil-PH' : 'en-PH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Manila',
  }).format(new Date(`${value}T00:00:00+08:00`))
}

function rangeLabel(range, language, translateText) {
  if (!range.start && !range.end) return translateText('All time')
  if (range.start === range.end) return formatDate(range.start, language)
  return `${formatDate(range.start, language)} – ${formatDate(range.end, language)}`
}

function ComparisonCaption({ comparison, label, t }) {
  if (!comparison) return <span>{t('No previous-period records')}</span>
  const isPositive = comparison.amount > 0
  const isNeutral = comparison.amount === 0
  const direction = isNeutral ? t('No change') : isPositive ? t('Up') : t('Down')
  const percent = comparison.percentage == null
    ? ''
    : ` (${Math.abs(comparison.percentage).toFixed(1)}%)`
  return (
    <span className="analysis-comparison">
      {direction}{percent} {t(label)}
    </span>
  )
}

function MetricCard({ title, value, note, comparison, comparisonLabel, color, icon, t }) {
  return (
    <article className="analysis-metric-card">
      <div className="analysis-metric-top">
        <span>{t(title)}</span>
        <span className={`analysis-metric-icon ${color}`} aria-hidden="true">{icon}</span>
      </div>
      <strong className="analysis-metric-value">{value}</strong>
      {comparisonLabel
        ? <ComparisonCaption comparison={comparison} label={comparisonLabel} t={t} />
        : <span className="analysis-metric-note">{note}</span>}
    </article>
  )
}

function ChartCard({ title, subtitle, children, className = '' }) {
  return (
    <article className={`content-card analysis-card ${className}`}>
      <div className="card-heading">
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
      </div>
      {children}
    </article>
  )
}

function TimelineChart({ title, items, language, t }) {
  if (!items.length) return <ChartCard title={t(title)}><p className="analysis-empty">{t('No records in this period.')}</p></ChartCard>

  const width = 620
  const height = 190
  const left = 38
  const right = 12
  const top = 14
  const bottom = 34
  const max = Math.max(1, ...items.map((item) => item.amount))
  const points = items.map((item, index) => {
    const x = items.length === 1
      ? (left + width - right) / 2
      : left + index * ((width - left - right) / (items.length - 1))
    const y = top + (1 - item.amount / max) * (height - top - bottom)
    return { ...item, x, y }
  })
  const path = points.map((point, index) => `${index ? 'L' : 'M'} ${point.x} ${point.y}`).join(' ')
  const tickIndexes = [...new Set([0, Math.floor((items.length - 1) / 2), items.length - 1])]
  const tickLabels = tickIndexes.map((index) => ({
    x: points[index].x,
    text: items[index].date.length === 7
      ? new Intl.DateTimeFormat(language === 'fil' ? 'fil-PH' : 'en-PH', { month: 'short', year: '2-digit', timeZone: 'UTC' })
        .format(new Date(`${items[index].date}-01T00:00:00Z`))
      : formatDate(items[index].date, language),
  }))

  return (
    <ChartCard title={t(title)}>
      <div className="analysis-chart-wrap">
        <svg className="analysis-line-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={t(title)}>
          {[0, 0.5, 1].map((fraction) => {
            const y = top + fraction * (height - top - bottom)
            return <line key={fraction} x1={left} x2={width - right} y1={y} y2={y} className="analysis-chart-grid" />
          })}
          <path d={path} className="analysis-chart-line" />
          {points.map((point) => (
            <circle key={point.date} cx={point.x} cy={point.y} r="3.5" className="analysis-chart-point">
              <title>{`${formatDate(point.date, language)}: ${moneyFormat.format(point.amount)}`}</title>
            </circle>
          ))}
          {tickLabels.map((tick, index) => (
            <text key={`${tick.text}-${index}`} x={tick.x} y={height - 8} textAnchor="middle" className="analysis-chart-label">
              {tick.text}
            </text>
          ))}
        </svg>
      </div>
      <ul className="sr-only" aria-label={t('Chart data')}>
        {items.map((item) => (
          <li key={item.date}>{`${formatDate(item.date, language)}: ${moneyFormat.format(item.amount)}`}</li>
        ))}
      </ul>
      <p className="analysis-chart-caption">{t('Amounts are grouped by date within the selected period.')}</p>
    </ChartCard>
  )
}

function RankingList({ items, valueType = 'count', emptyText, t }) {
  if (!items.length) return <p className="analysis-empty">{t(emptyText || 'No records in this period.')}</p>
  const max = Math.max(1, ...items.map((item) => valueType === 'amount' ? item.amount : item.count))
  return (
    <ol className="analysis-ranking-list">
      {items.slice(0, 5).map((item, index) => {
        const value = valueType === 'amount' ? item.amount : item.count
        const percent = (value / max) * 100
        return (
          <li key={`${item.name}-${index}`}>
            <div className="analysis-ranking-top">
              <span className="analysis-ranking-name"><span>{index + 1}</span>{item.name}</span>
              <strong>{valueType === 'amount' ? moneyFormat.format(value) : `${numberFormat.format(value)} ${t('trips')}`}</strong>
            </div>
            <div
              className="analysis-ranking-track"
              role="progressbar"
              aria-label={`${item.name}: ${valueType === 'amount' ? moneyFormat.format(value) : `${value} ${t('trips')}`}`}
              aria-valuemin="0"
              aria-valuemax={max}
              aria-valuenow={value}
            >
              <span style={{ width: `${percent}%` }} />
            </div>
          </li>
        )
      })}
    </ol>
  )
}

function ExpenseBreakdown({ categories, t }) {
  const total = categories.reduce((sum, item) => sum + item.amount, 0)
  if (!categories.length || total <= 0) return <p className="analysis-empty">{t('No expense records in this period.')}</p>
  const circumference = 2 * Math.PI * 42
  return (
    <div className="analysis-breakdown">
      <svg className="analysis-donut" viewBox="0 0 120 120" role="img" aria-label={t('Expenses by category')}>
        <circle cx="60" cy="60" r="42" className="analysis-donut-track" />
        {categories.map((category, index) => {
          const length = category.amount / total * circumference
          const offset = categories.slice(0, index).reduce(
            (sum, preceding) => sum + preceding.amount / total * circumference,
            0,
          )
          return (
            <circle
              key={category.name}
              cx="60"
              cy="60"
              r="42"
              fill="none"
              stroke={chartColors[index % chartColors.length]}
              strokeDasharray={`${length} ${circumference - length}`}
              strokeDashoffset={-offset}
              strokeWidth="13"
              transform="rotate(-90 60 60)"
            >
              <title>{`${category.name}: ${moneyFormat.format(category.amount)}`}</title>
            </circle>
          )
        })}
        <text x="60" y="56" textAnchor="middle" className="analysis-donut-total">{categories.length}</text>
        <text x="60" y="70" textAnchor="middle" className="analysis-donut-caption">{t('categories')}</text>
      </svg>
      <ul className="analysis-legend">
        {categories.slice(0, 6).map((category, index) => (
          <li key={category.name}>
            <span className="analysis-legend-dot" style={{ backgroundColor: chartColors[index % chartColors.length] }} />
            <span>{category.name}</span>
            <strong>{moneyFormat.format(category.amount)}</strong>
          </li>
        ))}
      </ul>
    </div>
  )
}

function InsightList({ analytics, t, language }) {
  const items = []
  if (analytics.highestDay) {
    items.push({
      title: t('Strongest earnings day'),
      detail: `${formatDate(analytics.highestDay.name, language)} · ${moneyFormat.format(analytics.highestDay.amount)}`,
      icon: '↑',
    })
  }
  if (analytics.destinations[0]) {
    const destination = analytics.destinations[0]
    items.push({
      title: t('Most recorded destination'),
      detail: `${destination.name} · ${destination.count} ${t('trips')}`,
      icon: '⌖',
    })
  }
  if (analytics.categories[0]) {
    const category = analytics.categories[0]
    items.push({
      title: t('Largest expense category'),
      detail: `${category.name} · ${moneyFormat.format(category.amount)}`,
      icon: '₱',
    })
  }
  if (analytics.totalLiters > 0) {
    items.push({
      title: t('Average fuel price'),
      detail: `${moneyFormat.format(analytics.averageFuelPricePerLiter)} / L`,
      icon: '⛽',
    })
  }
  if (!items.length) return <p className="analysis-empty">{t('Add earnings, expense, or fuel records to see insights.')}</p>
  return (
    <ul className="analysis-insight-list">
      {items.map((item) => (
        <li key={item.title}>
          <span className="analysis-insight-icon" aria-hidden="true">{item.icon}</span>
          <span><strong>{item.title}</strong><small>{item.detail}</small></span>
        </li>
      ))}
    </ul>
  )
}

export default function AnalyzePage({ earnings, expenses, fuelRecords, vehicles, isLoading, errors }) {
  const { language } = useLanguage()
  const t = (text) => translate(text, language)
  const [period, setPeriod] = useState('month')
  const [date, setDate] = useState(todayInManila)
  const [startDate, setStartDate] = useState(todayInManila)
  const [endDate, setEndDate] = useState(todayInManila)
  const [rankingMetric, setRankingMetric] = useState('count')

  const result = useMemo(() => getDriverAnalytics({
    earnings, expenses, fuelRecords, vehicles, period, date, startDate, endDate,
  }), [earnings, expenses, fuelRecords, vehicles, period, date, startDate, endDate])
  const current = result.current
  const previous = result.previousTotals
  const comparisonLabel = period === 'all'
    ? ''
    : result.range.start === result.range.end
      ? 'vs previous day'
      : 'vs previous period'

  return (
    <section className="analyze-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t('ITRACKCYCLE WORKSPACE')}</p>
          <h1>{t('Analyze')}</h1>
          <p className="page-subtitle">{t('Explore your earnings, expenses, fuel use, and vehicle performance.')}</p>
        </div>
      </div>

      {errors.map((error) => <FeedbackBanner type="error" key={error}>{t(error)}</FeedbackBanner>)}
      <div className="content-card analysis-filter-card">
        <div className="analysis-filter-heading">
          <div>
            <h2>{t('Performance overview')}</h2>
            <p>{result.valid ? rangeLabel(result.range, language, t) : t('Choose a valid date range to view insights.')}</p>
          </div>
          <label className="analysis-period-control">
            <span>{t('Period')}</span>
            <select value={period} onChange={(event) => setPeriod(event.target.value)}>
              {periods.map(([value, label]) => <option value={value} key={value}>{t(label)}</option>)}
            </select>
          </label>
        </div>
        {period !== 'all' && period !== 'custom' && (
          <label className="analysis-date-control">
            <span>{t('Anchor date')}</span>
            <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
          </label>
        )}
        {period === 'custom' && (
          <div className="analysis-custom-dates">
            <label><span>{t('Start date')}</span><input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label>
            <label><span>{t('End date')}</span><input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} /></label>
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="content-card analysis-state" role="status">{t('Loading your analytics…')}</div>
      ) : !result.valid ? (
        <div className="content-card analysis-state" role="alert">{t('The start date must be on or before the end date, and both dates must be selected.')}</div>
      ) : (
        <>
          <div className="analysis-metrics">
            <MetricCard
              title="Total earnings"
              value={moneyFormat.format(current.totalEarnings)}
              note={t('Recorded in selected period')}
              comparison={getComparison(current.totalEarnings, previous?.earnings, result.previous?.earnings.length)}
              comparisonLabel={comparisonLabel}
              color="blue"
              icon="↗"
              t={t}
            />
            <MetricCard
              title="Total expenses"
              value={moneyFormat.format(current.totalExpenses)}
              note={t('Recorded in selected period')}
              comparison={getComparison(current.totalExpenses, previous?.expenses, result.previous?.expenses.length)}
              comparisonLabel={comparisonLabel}
              color="amber"
              icon="−"
              t={t}
            />
            <MetricCard
              title="Net earnings"
              value={moneyFormat.format(current.netEarnings)}
              note={t('Earnings less recorded expenses')}
              color={current.netEarnings < 0 ? 'red' : 'green'}
              icon="="
              t={t}
            />
            <MetricCard
              title="Trips recorded"
              value={numberFormat.format(current.totalTrips)}
              note={t('Recorded in selected period')}
              comparison={getComparison(current.totalTrips, previous?.trips, result.previous?.earnings.length)}
              comparisonLabel={comparisonLabel}
              color="violet"
              icon="⌁"
              t={t}
            />
            <MetricCard
              title="Fuel consumed"
              value={`${numberFormat.format(current.totalLiters)} L`}
              note={t('Recorded in selected period')}
              comparison={getComparison(current.totalLiters, previous?.liters, result.previous?.fuelRecords.length)}
              comparisonLabel={comparisonLabel}
              color="teal"
              icon="⛽"
              t={t}
            />
          </div>
          <p className="analysis-accounting-note">{t('Expense totals use expense records; Fuel Log records are shown separately and are not added a second time.')}</p>

          <div className="analysis-grid analysis-grid-wide">
            <TimelineChart title="Earnings trend" items={current.earningsTimeline} language={language} t={t} />
            <TimelineChart title="Expenses trend" items={current.expensesTimeline} language={language} t={t} />
          </div>
          <div className="analysis-grid">
            <ChartCard title={t('Top destinations')} subtitle={t('Ranked by trip count or earnings.')}>
              <div className="analysis-ranking-toggle" role="group" aria-label={t('Destination ranking metric')}>
                <button type="button" className={rankingMetric === 'count' ? 'is-selected' : ''} aria-pressed={rankingMetric === 'count'} onClick={() => setRankingMetric('count')}>{t('Trips')}</button>
                <button type="button" className={rankingMetric === 'amount' ? 'is-selected' : ''} aria-pressed={rankingMetric === 'amount'} onClick={() => setRankingMetric('amount')}>{t('Earnings')}</button>
              </div>
              <RankingList
                items={rankingMetric === 'amount' ? current.destinationsByEarnings : current.destinations}
                valueType={rankingMetric}
                emptyText="No destination records in this period."
                t={t}
              />
            </ChartCard>
            <ChartCard title={t('Top starting points')} subtitle={t('Most frequently recorded origins.')}>
              <RankingList items={current.startingPoints} emptyText="No starting-point records in this period." t={t} />
            </ChartCard>
            <ChartCard title={t('Top routes')} subtitle={t('Most frequently recorded origin-to-destination trips.')}>
              <RankingList items={current.routes} emptyText="No complete route records in this period." t={t} />
            </ChartCard>
            <ChartCard title={t('Expenses by category')} subtitle={t('Recorded expense amounts in this period.')}>
              <ExpenseBreakdown categories={current.categories} t={t} />
            </ChartCard>
          </div>
          <div className="analysis-grid analysis-grid-wide">
            <TimelineChart title="Fuel spending trend" items={current.fuelTimeline} language={language} t={t} />
            <ChartCard title={t('Fuel overview')} subtitle={t('Calculated only from your Fuel Log entries.')}>
              <div className="analysis-fuel-summary">
                <div><span>{t('Fuel purchases')}</span><strong>{current.fuelRecords.length}</strong></div>
                <div><span>{t('Total fuel cost')}</span><strong>{moneyFormat.format(current.totalFuelCost)}</strong></div>
                <div><span>{t('Average purchase')}</span><strong>{moneyFormat.format(current.averageFuelPurchase)}</strong></div>
                <div><span>{t('Average price per liter')}</span><strong>{current.totalLiters ? `${moneyFormat.format(current.averageFuelPricePerLiter)} / L` : '—'}</strong></div>
                <div><span>{t('Fuel by vehicle')}</span><strong>{current.fuelByVehicle[0]?.name || '—'}</strong></div>
              </div>
              {!current.fuelRecords.length && <p className="analysis-empty">{t('No fuel records in this period.')}</p>}
            </ChartCard>
          </div>
          <div className="analysis-grid">
            <ChartCard title={t('Vehicle performance')} subtitle={t('Earnings and trips from records in this period.')}>
              <div className="analysis-vehicle-summary">
                <span>{t('Active vehicles')} <strong>{current.activeVehicles}</strong></span>
                <span>{t('Inactive vehicles')} <strong>{current.inactiveVehicles}</strong></span>
              </div>
              {current.vehiclePerformance.length ? (
                <div className="analysis-vehicle-list">
                  {current.vehiclePerformance.map((vehicle) => (
                    <div className="analysis-vehicle-row" key={vehicle.name}>
                      <div className="analysis-vehicle-details">
                        <strong>{vehicle.name}</strong>
                        <span>{vehicle.type} · {vehicle.brandModel} · {t(vehicle.status)}</span>
                        <small>{t('Plate/body number')}: {vehicle.plateNumber} / {vehicle.bodyNumber}</small>
                      </div>
                      <div className="analysis-vehicle-values">
                        <strong>{moneyFormat.format(vehicle.earnings)}</strong>
                        <span>{vehicle.trips} {t('trips')}</span>
                        {vehicle.fuelPurchases > 0 && (
                          <span>{moneyFormat.format(vehicle.fuelCost)} {t('Fuel cost')} · {numberFormat.format(vehicle.fuelLiters)} L</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : <p className="analysis-empty">{t('No vehicles have been added yet.')}</p>}
              <div className="analysis-vehicle-footnote">
                {t('Top earning vehicle')}: <strong>{current.earningsByVehicle[0]?.name || '—'}</strong>
              </div>
            </ChartCard>
            <ChartCard title={t('Highlights')} subtitle={t('Patterns observed in your recorded data.')}>
              <InsightList analytics={current} t={t} language={language} />
              <div className="analysis-extra-stats">
                <span>{t('Average earnings per trip')}</span>
                <strong>{current.totalTrips ? moneyFormat.format(current.averageEarningsPerTrip) : '—'}</strong>
                <span>{t('Highest single expense')}</span>
                <strong>{current.highestExpense ? moneyFormat.format(Number(current.highestExpense.amount) || 0) : '—'}</strong>
                <span>{t('Highest earning destination')}</span>
                <strong>{current.destinationsByEarnings[0]?.name || '—'}</strong>
              </div>
            </ChartCard>
          </div>
          {period !== 'all' && (
            <p className="analysis-period-footnote">{t('Comparison')}: {comparisonLabel === 'vs previous day' ? t('previous day') : t('previous period')} · {rangeLabel(result.comparisonRange, language, t)}</p>
          )}
        </>
      )}
    </section>
  )
}
