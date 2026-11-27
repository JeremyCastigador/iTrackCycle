export function todayInManila() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${values.year}-${values.month}-${values.day}`
}

export function dateFromTimestamp(timestamp) {
  const date = new Date(Number(timestamp))
  if (!Number.isFinite(date.getTime())) return ''
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${values.year}-${values.month}-${values.day}`
}

export function compareRecordsNewestFirst(a, b) {
  const dateA = String(a.date || dateFromTimestamp(a.createdAt || a.updatedAt))
  const dateB = String(b.date || dateFromTimestamp(b.createdAt || b.updatedAt))
  return dateB.localeCompare(dateA)
    || Number(b.createdAt || b.updatedAt || 0) - Number(a.createdAt || a.updatedAt || 0)
    || String(b.time || '').localeCompare(String(a.time || ''))
}

export function getPeriodRange(period, { date = todayInManila(), startDate = '', endDate = '' } = {}) {
  if (period === 'custom') return { start: startDate, end: endDate }
  if (period === 'all') return { start: '', end: '' }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { start: date, end: date }
  if (period === 'day') return { start: date, end: date }

  const utcDate = new Date(`${date}T00:00:00Z`)
  if (period === 'week') {
    const weekday = utcDate.getUTCDay()
    const mondayOffset = weekday === 0 ? -6 : 1 - weekday
    const monday = new Date(utcDate)
    monday.setUTCDate(monday.getUTCDate() + mondayOffset)
    const sunday = new Date(monday)
    sunday.setUTCDate(sunday.getUTCDate() + 6)
    return { start: toDateString(monday), end: toDateString(sunday) }
  }
  if (period === 'month') {
    const first = new Date(Date.UTC(utcDate.getUTCFullYear(), utcDate.getUTCMonth(), 1))
    const last = new Date(Date.UTC(utcDate.getUTCFullYear(), utcDate.getUTCMonth() + 1, 0))
    return { start: toDateString(first), end: toDateString(last) }
  }
  if (period === 'year') {
    return {
      start: `${utcDate.getUTCFullYear()}-01-01`,
      end: `${utcDate.getUTCFullYear()}-12-31`,
    }
  }
  return { start: date, end: date }
}

function toDateString(date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`
}

export function downloadCsv(filename, rows) {
  if (!rows.length) return
  const escapeCell = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`
  const csv = rows.map((row) => row.map(escapeCell).join(',')).join('\r\n')
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
