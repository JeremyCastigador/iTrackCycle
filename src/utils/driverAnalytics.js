import { dateFromTimestamp } from './reportDates.js'

const DAY_MS = 24 * 60 * 60 * 1000

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return false
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

function shiftDate(value, days) {
  const date = new Date(`${value}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

function normalizedName(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase()
}

function recordDate(record) {
  const value = String(record.date || '')
  if (isValidDate(value)) return value
  const fallback = dateFromTimestamp(record.createdAt || record.updatedAt)
  return isValidDate(fallback) ? fallback : ''
}

function recordAmount(value) {
  const amount = Number(value)
  return Number.isFinite(amount) ? amount : 0
}

function makeRange(period, date, startDate, endDate) {
  if (period === 'all') return { start: '', end: '', valid: true }
  if (period === 'custom') {
    const valid = isValidDate(startDate) && isValidDate(endDate) && startDate <= endDate
    return { start: startDate, end: endDate, valid }
  }
  if (!isValidDate(date)) return { start: '', end: '', valid: false }
  const anchor = new Date(`${date}T00:00:00Z`)
  if (period === 'day') return { start: date, end: date, valid: true }
  if (period === 'week') {
    const weekday = anchor.getUTCDay()
    const monday = shiftDate(date, weekday === 0 ? -6 : 1 - weekday)
    return { start: monday, end: shiftDate(monday, 6), valid: true }
  }
  if (period === 'month') {
    const start = `${date.slice(0, 7)}-01`
    const end = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + 1, 0))
      .toISOString().slice(0, 10)
    return { start, end, valid: true }
  }
  return { start: `${date.slice(0, 4)}-01-01`, end: `${date.slice(0, 4)}-12-31`, valid: true }
}

function inRange(record, range) {
  const date = recordDate(record)
  return Boolean(date) &&
    (!range.start || date >= range.start) &&
    (!range.end || date <= range.end)
}

function groupBy(records, getName, getAmount = () => 0) {
  const groups = new Map()
  records.forEach((record) => {
    const name = String(getName(record) || '').trim().replace(/\s+/g, ' ')
    const key = normalizedName(name)
    if (!key) return
    const group = groups.get(key) || { name, count: 0, amount: 0 }
    group.count += 1
    group.amount += recordAmount(getAmount(record))
    groups.set(key, group)
  })
  return [...groups.values()]
}

function buildTimeline(records, range, valueForRecord) {
  const totals = new Map()
  records.forEach((record) => {
    const date = recordDate(record)
    if (!date) return
    totals.set(date, (totals.get(date) || 0) + recordAmount(valueForRecord(record)))
  })
  const entries = [...totals.entries()].sort(([a], [b]) => a.localeCompare(b))
  if (entries.length <= 1) return entries.map(([date, amount]) => ({ date, amount }))

  const first = range.start || entries[0][0]
  const last = range.end || entries[entries.length - 1][0]
  const spanDays = Math.max(1, Math.round((Date.parse(`${last}T00:00:00Z`) - Date.parse(`${first}T00:00:00Z`)) / DAY_MS) + 1)
  if (spanDays <= 45) return entries.map(([date, amount]) => ({ date, amount }))

  const bucketByMonth = spanDays > 120
  const buckets = new Map()
  entries.forEach(([date, amount]) => {
    const key = bucketByMonth ? date.slice(0, 7) : shiftDate(date, -(new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7)
    buckets.set(key, (buckets.get(key) || 0) + amount)
  })
  return [...buckets.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, amount]) => ({ date, amount }))
}

function periodRecords(records, range) {
  return records.filter((record) => inRange(record, range))
}

function routeName(record) {
  const from = String(record.startingPoint || record.source || '').trim().replace(/\s+/g, ' ')
  const to = String(record.destination || '').trim().replace(/\s+/g, ' ')
  return from && to ? `${from} → ${to}` : ''
}

export function getDriverAnalytics({
  earnings = [],
  expenses = [],
  fuelRecords = [],
  vehicles = [],
  period = 'month',
  date,
  startDate,
  endDate,
}) {
  const range = makeRange(period, date, startDate, endDate)
  if (!range.valid) {
    return { valid: false, range, comparisonRange: null, current: null, previous: null }
  }

  const sourceRecords = { earnings, expenses, fuelRecords }
  const currentRecords = Object.fromEntries(
    Object.entries(sourceRecords).map(([key, records]) => [key, periodRecords(records, range)]),
  )

  let comparisonRange = null
  let previous = null
  if (period !== 'all') {
    if (period === 'month') {
      const end = shiftDate(range.start, -1)
      comparisonRange = { start: `${end.slice(0, 7)}-01`, end, valid: true }
    } else if (period === 'year') {
      const year = Number(range.start.slice(0, 4)) - 1
      comparisonRange = { start: `${year}-01-01`, end: `${year}-12-31`, valid: true }
    } else {
      const days = period === 'week' ? 7 : period === 'day' ? 1 : Math.round(
        (Date.parse(`${range.end}T00:00:00Z`) - Date.parse(`${range.start}T00:00:00Z`)) / DAY_MS,
      ) + 1
      comparisonRange = {
        start: shiftDate(range.start, -days),
        end: shiftDate(range.start, -1),
        valid: true,
      }
    }
    previous = Object.fromEntries(
      Object.entries(sourceRecords).map(([key, records]) => [key, periodRecords(records, comparisonRange)]),
    )
  }

  const currentEarnings = currentRecords.earnings
  const currentExpenses = currentRecords.expenses
  const currentFuel = currentRecords.fuelRecords
  const amountOf = (record) => recordAmount(record.amount)
  const fuelAmountOf = (record) => recordAmount(record.totalCost)
  const totalEarnings = currentEarnings.reduce((sum, record) => sum + amountOf(record), 0)
  const totalExpenses = currentExpenses.reduce((sum, record) => sum + amountOf(record), 0)
  const totalFuelCost = currentFuel.reduce((sum, record) => sum + fuelAmountOf(record), 0)
  const totalLiters = currentFuel.reduce((sum, record) => sum + recordAmount(record.liters), 0)
  const previousEarnings = previous?.earnings || []
  const previousExpenses = previous?.expenses || []
  const previousFuel = previous?.fuelRecords || []
  const previousTotals = previous ? {
    earnings: previousEarnings.reduce((sum, record) => sum + amountOf(record), 0),
    expenses: previousExpenses.reduce((sum, record) => sum + amountOf(record), 0),
    trips: previousEarnings.length,
    liters: previousFuel.reduce((sum, record) => sum + recordAmount(record.liters), 0),
  } : null

  const destinations = groupBy(currentEarnings, (record) => record.destination, amountOf)
  const startingPoints = groupBy(currentEarnings, (record) => record.startingPoint || record.source, amountOf)
  const routes = groupBy(currentEarnings, routeName, amountOf)
  const sortRankings = (items, sortBy = 'count') => [...items].sort((a, b) =>
    (sortBy === 'amount' ? b.amount - a.amount : b.count - a.count)
      || b.amount - a.amount
      || a.name.localeCompare(b.name),
  )

  const categoryTotals = groupBy(currentExpenses, (record) => record.category || 'Other', amountOf)
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name))
  const dayTotals = groupBy(currentEarnings, recordDate, amountOf)
  const highestDay = [...dayTotals].sort((a, b) => b.amount - a.amount)[0] || null
  const highestExpense = [...currentExpenses].sort((a, b) => amountOf(b) - amountOf(a))[0] || null
  const vehicleById = new Map(vehicles.map((vehicle) => [vehicle.id, vehicle]))
  const vehicleName = (vehicle) => [
    vehicle.plateNumber || vehicle.bodyNumber || vehicle.vehicleType || 'Vehicle',
    vehicle.brand,
    vehicle.model,
  ].filter(Boolean).join(' · ')

  const earningsByVehicle = groupBy(currentEarnings, (record) => {
    const vehicle = vehicleById.get(record.vehicleId)
    return vehicle ? vehicleName(vehicle) : record.vehicleId ? 'Unregistered vehicle' : 'Vehicle not recorded'
  }, amountOf)
  const fuelByVehicle = groupBy(currentFuel, (record) => {
    const vehicle = vehicleById.get(record.vehicleId)
    return vehicle ? vehicleName(vehicle) : record.vehicleId ? 'Unregistered vehicle' : 'Vehicle not recorded'
  }, fuelAmountOf)
  const vehiclePerformance = vehicles.map((vehicle) => {
    const vehicleEarnings = currentEarnings.filter((record) => record.vehicleId === vehicle.id)
    const vehicleFuel = currentFuel.filter((record) => record.vehicleId === vehicle.id)
    return {
      name: vehicleName(vehicle),
      status: vehicle.isActive === false ? 'Inactive' : 'Active',
      type: vehicle.vehicleType || 'Tricycle',
      plateNumber: vehicle.plateNumber || '—',
      bodyNumber: vehicle.bodyNumber || '—',
      brandModel: [vehicle.brand, vehicle.model].filter(Boolean).join(' ') || '—',
      trips: vehicleEarnings.length,
      earnings: vehicleEarnings.reduce((sum, record) => sum + amountOf(record), 0),
      fuelCost: vehicleFuel.reduce((sum, record) => sum + fuelAmountOf(record), 0),
      fuelLiters: vehicleFuel.reduce((sum, record) => sum + recordAmount(record.liters), 0),
      fuelPurchases: vehicleFuel.length,
    }
  }).sort((a, b) => b.trips - a.trips || b.earnings - a.earnings || a.name.localeCompare(b.name))

  const current = {
    earnings: currentEarnings,
    expenses: currentExpenses,
    fuelRecords: currentFuel,
    totalEarnings,
    totalExpenses,
    netEarnings: totalEarnings - totalExpenses,
    totalTrips: currentEarnings.length,
    averageEarningsPerTrip: currentEarnings.length ? totalEarnings / currentEarnings.length : 0,
    totalLiters,
    totalFuelCost,
    averageFuelPurchase: currentFuel.length ? totalFuelCost / currentFuel.length : 0,
    averageFuelPricePerLiter: totalLiters > 0 ? totalFuelCost / totalLiters : 0,
    destinations: sortRankings(destinations),
    startingPoints: sortRankings(startingPoints),
    routes: sortRankings(routes),
    destinationsByEarnings: sortRankings(destinations, 'amount'),
    categories: categoryTotals,
    highestDay,
    highestExpense,
    earningsTimeline: buildTimeline(currentEarnings, range, amountOf),
    expensesTimeline: buildTimeline(currentExpenses, range, amountOf),
    fuelTimeline: buildTimeline(currentFuel, range, fuelAmountOf),
    earningsByVehicle: sortRankings(earningsByVehicle, 'amount'),
    fuelByVehicle: sortRankings(fuelByVehicle, 'amount'),
    vehiclePerformance,
    activeVehicles: vehicles.filter((vehicle) => vehicle.isActive !== false).length,
    inactiveVehicles: vehicles.filter((vehicle) => vehicle.isActive === false).length,
  }
  return { valid: true, range, comparisonRange, current, previous, previousTotals }
}

export function getComparison(current, previous, previousRecordCount) {
  if (previous == null || !previousRecordCount) return null
  const amount = current - previous
  return {
    amount,
    percentage: previous === 0 ? null : (amount / Math.abs(previous)) * 100,
  }
}
