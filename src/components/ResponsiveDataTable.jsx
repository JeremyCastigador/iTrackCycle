import { translate, useLanguage } from '../LanguageContext.jsx'

function CategoryIcon({ type, category }) {
  if (type === 'earnings') {
    return <><path d="M4 16 10 10l4 4 6-7" /><path d="M15 7h5v5" /></>
  }
  if (type === 'fuel') {
    return <><path d="M6 21V4a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v17M6 13h10" /><path d="m16 8 3 2v7a2 2 0 0 0 4 0v-5l-2-2M4 21h14" /></>
  }
  if (type === 'vehicles') {
    return <><path d="M5 17h14l1-6-2-5H7l-2 5-1 6Z" /><path d="M4 13h16M7 17v2m10-2v2" /></>
  }
  if (type === 'expenses' && /fuel/i.test(category || '')) {
    return <><path d="M6 21V4a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v17M6 13h10" /><path d="m16 8 3 2v7a2 2 0 0 0 4 0v-5l-2-2M4 21h14" /></>
  }
  if (type === 'expenses' && /maintenance/i.test(category || '')) {
    return <><path d="m14.7 6.3 3 3M5 21l7.2-7.2M14 4a5 5 0 0 0 6 6l-5 5-6-6 5-5Z" /><path d="m4 20 2-2" /></>
  }
  if (type === 'expenses' && /food/i.test(category || '')) {
    return <><path d="M4 3v7m4-7v7M6 3v18M16 3v18M13 8c0-3 1-5 3-5v10h-3" /></>
  }
  if (type === 'expenses' && /parking/i.test(category || '')) {
    return <><path d="M6 21V3h7a5 5 0 0 1 0 10H6" /><path d="M6 13h7" /></>
  }
  if (type === 'expenses' && /association/i.test(category || '')) {
    return <><circle cx="9" cy="8" r="3" /><path d="M3 20a6 6 0 0 1 12 0m2-9a3 3 0 0 0 0-6m1 9a5 5 0 0 1 3 5" /></>
  }
  return <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8m-8 4h8m-8 4h5" /></>
}

function CardIcon({ type, category }) {
  return (
    <span className={`responsive-data-card-icon is-${type}`} aria-hidden="true">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <CategoryIcon type={type} category={category} />
      </svg>
    </span>
  )
}

function displayValue(column, row, language) {
  const value = column.mobileValue ? column.mobileValue(row) : column.value(row)
  return translate(value || '—', language)
}

function mobileValueTone(column, row) {
  const value = String(column.value(row) || '').toLowerCase()
  if (column.label === 'Status') {
    if (value === 'active') return 'is-success'
    if (value === 'inactive') return 'is-destructive'
  }
  if (column.label === 'Verification') {
    if (value === 'verified') return 'is-success'
    if (value === 'rejected') return 'is-destructive'
  }
  return ''
}

function MobileCard({ columns, row, rowKey, renderActions, cardIcon, language }) {
  const headline = columns.find((column) => column.mobileRole === 'headline')
  const summary = columns.filter((column) => column.mobileRole === 'summary')
  const details = columns.filter((column) => !column.mobileRole || column.mobileRole === 'details')
  const category = columns.find((column) => column.label === 'Category')?.value(row)
  const type = typeof cardIcon === 'function' ? cardIcon(row) : cardIcon

  return (
    <article className="responsive-data-card" key={rowKey}>
      <div className="responsive-data-card-header">
        <CardIcon type={type} category={category} />
        {headline && (
          <div className="responsive-data-card-headline">
            <span>{translate(headline.mobileLabel || headline.label, language)}</span>
            <strong>{displayValue(headline, row, language)}</strong>
          </div>
        )}
        {renderActions && (
          <details
            className="responsive-data-card-menu"
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault()
                event.currentTarget.open = false
                event.currentTarget.querySelector('summary')?.focus()
              }
            }}
          >
            <summary aria-label={translate('More actions', language)} title={translate('More actions', language)}>
              <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                <circle cx="5" cy="12" r="1.8" />
                <circle cx="12" cy="12" r="1.8" />
                <circle cx="19" cy="12" r="1.8" />
              </svg>
            </summary>
            <div
              className="responsive-data-card-menu-items"
              role="group"
              aria-label={translate('More actions', language)}
              onClick={(event) => {
                if (event.target.closest('button')) {
                  event.currentTarget.closest('details').open = false
                }
              }}
            >
              {renderActions(row)}
            </div>
          </details>
        )}
      </div>

      {summary.length > 0 && (
        <dl className="responsive-data-card-summary">
          {summary.map((column) => (
            <div className={column.mobileWide ? 'is-wide' : ''} key={column.label}>
              <dt>{translate(column.mobileLabel || column.label, language)}</dt>
              <dd className={mobileValueTone(column, row)}>{displayValue(column, row, language)}</dd>
            </div>
          ))}
        </dl>
      )}

      {details.length > 0 && (
        <details className="responsive-data-card-details">
          <summary>{translate('Details', language)}</summary>
          <dl>
            {details.map((column) => (
              <div key={column.label}>
                <dt>{translate(column.mobileLabel || column.label, language)}</dt>
                <dd className={mobileValueTone(column, row)}>{displayValue(column, row, language)}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </article>
  )
}

export default function ResponsiveDataTable({
  columns,
  rows,
  rowKey,
  renderActions,
  emptyMessage,
  actionsLabel = 'Actions',
  cardIcon = 'record',
  className = '',
}) {
  const { language } = useLanguage()
  const getRowKey = rowKey || ((row, index) => row.id || row.uid || index)

  return (
    <div className="responsive-data-table">
      <div className="responsive-data-table-desktop record-table-scroll">
        <table className={`record-table${renderActions ? ' record-table-with-actions' : ''} ${className}`.trim()}>
          <thead>
            <tr>
              {columns.map((column) => <th key={column.label}>{translate(column.label, language)}</th>)}
              {renderActions && <th className="record-actions-heading">{translate(actionsLabel, language)}</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={getRowKey(row, index)}>
                {columns.map((column) => (
                  <td className={column.className || ''} key={column.label}>
                    {translate(column.value(row) || '—', language)}
                  </td>
                ))}
                {renderActions && <td className="record-actions">{renderActions(row)}</td>}
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td className="admin-empty-cell" colSpan={columns.length + (renderActions ? 1 : 0)}>
                  {translate(emptyMessage, language)}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="responsive-data-table-mobile">
        {rows.length > 0
          ? rows.map((row, index) => (
              <MobileCard
                key={getRowKey(row, index)}
                columns={columns}
                row={row}
                rowKey={getRowKey(row, index)}
                renderActions={renderActions}
                cardIcon={cardIcon}
                language={language}
              />
            ))
          : <p className="responsive-data-table-empty">{translate(emptyMessage, language)}</p>}
      </div>
    </div>
  )
}
