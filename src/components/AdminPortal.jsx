import { useMemo, useState } from 'react'
import { push, ref, set, update } from 'firebase/database'
import logo from '../assets/iTrackCycle-logo.png'
import { realtimeDatabase } from '../firebase.js'
import FeedbackBanner from './FeedbackBanner.jsx'
import useAdminData from '../hooks/useAdminData.js'
import { withDriverNotification } from '../services/driverNotifications.js'
import { compareRecordsNewestFirst, dateFromTimestamp, getPeriodRange, todayInManila } from '../utils/reportDates.js'
import { downloadReportPdf } from '../utils/reportPdf.js'
import { translate, useLanguage } from '../LanguageContext.jsx'
import ResponsiveDataTable from './ResponsiveDataTable.jsx'
import SettingsPage from './SettingsPage.jsx'

const pages = [
  { id: 'overview', label: 'Dashboard' },
  { id: 'drivers', label: 'Drivers' },
  { id: 'vehicles', label: 'Vehicles' },
  { id: 'earnings', label: 'Earnings' },
  { id: 'expenses', label: 'Expenses' },
  { id: 'fuel', label: 'Fuel logs' },
  { id: 'reports', label: 'Reports' },
  { id: 'announcements', label: 'Announcements' },
  { id: 'settings', label: 'Settings' },
]

const moneyFormat = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  maximumFractionDigits: 2,
})

function displayDate(value, language = 'en') {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value ?? ''))) return '—'
  return new Intl.DateTimeFormat(language === 'fil' ? 'fil-PH' : 'en-PH', {
    dateStyle: 'medium',
    timeZone: 'Asia/Manila',
  }).format(new Date(`${value}T00:00:00+08:00`))
}

function reportRangeLabel(range, language) {
  if (!range.start && !range.end) return translate('All dates', language)
  if (range.start === range.end) return displayDate(range.start, language)
  return `${range.start ? displayDate(range.start, language) : translate('Beginning', language)} – ${range.end ? displayDate(range.end, language) : translate('Present', language)}`
}

function earningRoute(record) {
  return [record.startingPoint || record.source, record.destination].filter(Boolean).join(' → ') || 'Earning'
}

function displayName(driver) {
  return `${driver?.firstName || ''} ${driver?.lastName || ''}`.trim() || driver?.email || 'Driver'
}

function AdminNavIcon({ page }) {
  const paths = {
    overview: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
    drivers: <><circle cx="9" cy="8" r="3" /><path d="M3 20a6 6 0 0 1 12 0M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5" /></>,
    vehicles: <><path d="M5 17h14l1-6-2-5H7l-2 5-1 6Z" /><path d="M4 13h16M7 17v2m10-2v2" /></>,
    earnings: <><path d="M3 17 9 11l4 4 8-9" /><path d="M15 6h6v6" /></>,
    expenses: <><rect x="3" y="5" width="18" height="15" rx="2" /><path d="M3 10h18M7 15h4" /></>,
    fuel: <><path d="M6 21V4a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v17M6 13h10M9 6h4" /><path d="m16 8 3 2v7a2 2 0 0 0 4 0v-5l-2-2M4 21h14" /></>,
    reports: <><path d="M5 3h10l4 4v14H5z" /><path d="M14 3v5h5M8 13h8m-8 4h8" /></>,
    announcements: <><path d="m3 11 18-5v12L3 13v-2Z" /><path d="m7 14 2 7h4l-2-6" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.7-1.4-2.4L7.3 15a8 8 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.7 1.4 2.4-1.4 1.1a8 8 0 0 1-.1 2Z" /></>,
  }

  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {paths[page]}
    </svg>
  )
}

function AdminTable({ columns, rows, emptyMessage, renderActions, cardIcon = 'record' }) {
  const sortedRows = [...rows].sort(compareRecordsNewestFirst)
  return (
    <div className="admin-table-card">
      <ResponsiveDataTable
        columns={columns}
        rows={sortedRows}
        rowKey={(row) => `${row.uid || ''}-${row.id || ''}`}
        emptyMessage={emptyMessage}
        actionsLabel="Manage"
        renderActions={renderActions}
        cardIcon={cardIcon}
        className="admin-table"
      />
    </div>
  )
}

export default function AdminPortal({
  user,
  onSignOut,
  theme = 'light',
  onThemeChange,
  settings,
  settingsLoading,
  settingsError,
}) {
  const { language, setLanguage } = useLanguage()
  const t = (text) => translate(text, language)
  const data = useAdminData(user.uid)
  const [activePage, setActivePage] = useState('overview')
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [editingItem, setEditingItem] = useState(null)
  const [reviewingVehicle, setReviewingVehicle] = useState(null)
  const [reviewNote, setReviewNote] = useState('')
  const [reviewError, setReviewError] = useState('')
  const [feedback, setFeedback] = useState(null)
  const [isSaving, setIsSaving] = useState(false)
  const [isReviewingVehicle, setIsReviewingVehicle] = useState(false)
  const [search, setSearch] = useState('')
  const [dateFilter, setDateFilter] = useState('all')
  const [filterDate, setFilterDate] = useState(todayInManila)
  const [filterStartDate, setFilterStartDate] = useState('')
  const [filterEndDate, setFilterEndDate] = useState('')
  const [driverFilter, setDriverFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [fuelTypeFilter, setFuelTypeFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [vehicleFilter, setVehicleFilter] = useState('all')
  const [vehicleTypeFilter, setVehicleTypeFilter] = useState('all')
  const [amountMin, setAmountMin] = useState('')
  const [amountMax, setAmountMax] = useState('')
  const [expenseAmountMin, setExpenseAmountMin] = useState('')
  const [expenseAmountMax, setExpenseAmountMax] = useState('')
  const [litersMin, setLitersMin] = useState('')
  const [litersMax, setLitersMax] = useState('')
  const [reportType, setReportType] = useState('all')
  const [reportPeriod, setReportPeriod] = useState('month')
  const [reportDate, setReportDate] = useState(todayInManila)
  const [reportStartDate, setReportStartDate] = useState(todayInManila)
  const [reportEndDate, setReportEndDate] = useState(todayInManila)
  const [reportDriver, setReportDriver] = useState('all')
  const [generatedReport, setGeneratedReport] = useState(null)
  const [reportError, setReportError] = useState('')
  const [announcementError, setAnnouncementError] = useState('')
  const [announcementBusy, setAnnouncementBusy] = useState(false)
  const [languageError, setLanguageError] = useState('')
  const [themeError, setThemeError] = useState('')

  async function handleLanguageChange(value) {
    const previousLanguage = language
    setLanguageError('')
    setLanguage(value)
    try {
      await update(ref(realtimeDatabase), { [`userSettings/${user.uid}/language`]: value })
    } catch (error) {
      console.error('Save admin language preference failed:', error)
      setLanguage(previousLanguage)
      setLanguageError(`${t('Unable to save this setting.')} ${error.message}`)
    }
  }

  async function handleThemeChange(value) {
    setThemeError('')
    try {
      await onThemeChange(value)
    } catch (error) {
      console.error('Save admin appearance preference failed:', error)
      setThemeError(`${t('Unable to save this setting.')} ${error.message}`)
    }
  }

  const driversById = useMemo(
    () => Object.fromEntries(data.drivers.map((driver) => [driver.uid, driver])),
    [data.drivers],
  )

  const filterRows = (rows, terms) => {
    const query = search.trim().toLowerCase()
    const range = dateFilter === 'all'
      ? { start: '', end: '' }
      : getPeriodRange(dateFilter, {
          date: filterDate,
          startDate: filterStartDate,
          endDate: filterEndDate,
        })
    return rows.filter((row) => {
      if (query && !terms(row).some((term) => String(term ?? '').toLowerCase().includes(query))) return false
      if (activePage !== 'drivers' && activePage !== 'expenses' && driverFilter !== 'all' && row.uid !== driverFilter) return false
      if ((activePage === 'drivers' || activePage === 'vehicles') && statusFilter !== 'all') {
        const isActive = row.isActive !== false
        if (statusFilter === 'active' && !isActive) return false
        if (statusFilter === 'inactive' && isActive) return false
      }
      if (activePage === 'vehicles' && fuelTypeFilter !== 'all' && row.fuelType !== fuelTypeFilter) return false
      if (activePage === 'expenses' && categoryFilter !== 'all' && row.category !== categoryFilter) return false
      if (activePage === 'expenses' && expenseAmountMin !== '' && Number(row.amount) < Number(expenseAmountMin)) return false
      if (activePage === 'expenses' && expenseAmountMax !== '' && Number(row.amount) > Number(expenseAmountMax)) return false
      if (activePage === 'fuel' && vehicleFilter !== 'all' && `${row.uid}:${row.vehicleId}` !== vehicleFilter) return false
      const vehicle = data.vehicles.find((item) => item.uid === row.uid && item.id === row.vehicleId)
      if (activePage === 'earnings' && vehicleTypeFilter !== 'all' && vehicle?.vehicleType !== vehicleTypeFilter) return false
      if (activePage === 'earnings' && amountMin !== '' && Number(row.amount) < Number(amountMin)) return false
      if (activePage === 'earnings' && amountMax !== '' && Number(row.amount) > Number(amountMax)) return false
      if (activePage === 'fuel' && litersMin !== '' && Number(row.liters) < Number(litersMin)) return false
      if (activePage === 'fuel' && litersMax !== '' && Number(row.liters) > Number(litersMax)) return false
      if (activePage === 'vehicles') return true
      const rowDate = row.date || dateFromTimestamp(row.updatedAt || row.createdAt)
      return (!range.start || rowDate >= range.start) && (!range.end || rowDate <= range.end)
    })
  }

  async function saveDriver(event) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const uid = editingItem.uid
    setIsSaving(true)
    try {
      await update(
        ref(realtimeDatabase),
        withDriverNotification(
          {
            [`drivers/${uid}/firstName`]: String(formData.get('firstName') || '').trim(),
            [`drivers/${uid}/lastName`]: String(formData.get('lastName') || '').trim(),
            [`drivers/${uid}/phoneNumber`]: String(formData.get('phoneNumber') || '').trim(),
            [`drivers/${uid}/birthday`]: String(formData.get('birthday') || ''),
            [`drivers/${uid}/todaId`]: String(formData.get('todaId') || '').trim(),
            [`drivers/${uid}/location`]: {
              barangay: String(formData.get('barangay') || '').trim(),
              city: String(formData.get('city') || '').trim(),
              province: String(formData.get('province') || '').trim(),
            },
            [`drivers/${uid}/isActive`]: formData.get('isActive') === 'on',
            [`drivers/${uid}/updatedAt`]: Date.now(),
          },
          uid,
          { title: 'Driver profile updated by admin', message: 'An administrator updated your driver profile.' },
        ),
      )
      setEditingItem(null)
      setFeedback({ type: 'success', message: t('Driver information updated.') })
    } catch (error) {
      console.error('Admin driver update failed:', error)
      setFeedback({ type: 'error', message: `${t('Unable to update driver.')} ${error.message}` })
    } finally {
      setIsSaving(false)
    }
  }

  async function saveVehicle(event) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const { uid, id } = editingItem
    setIsSaving(true)
    setFeedback(null)
    try {
      const plateNumber = String(formData.get('plateNumber') || '').trim()
      const bodyNumber = String(formData.get('bodyNumber') || '').trim()
      const plateNumberChanged = plateNumber !== String(editingItem.plateNumber || '').trim()
      const bodyNumberChanged = bodyNumber !== String(editingItem.bodyNumber || '').trim()
      const proofChanged = plateNumberChanged || bodyNumberChanged
      const verificationStatus = proofChanged
        ? 'pending'
        : editingItem.verificationStatus || 'pending'
      await update(
        ref(realtimeDatabase),
        withDriverNotification(
          {
            [`vehicles/${uid}/${id}`]: {
              vehicleType: String(formData.get('vehicleType') || 'Tricycle'),
              fuelType: String(formData.get('fuelType') || 'Gasoline'),
              createdAt: editingItem.createdAt || Date.now(),
              plateNumber,
              bodyNumber,
              brand: String(formData.get('brand') || '').trim(),
              model: String(formData.get('model') || '').trim(),
              isActive: formData.get('isActive') === 'active',
              plateProofUrl: plateNumberChanged ? '' : editingItem.plateProofUrl || '',
              plateProofPublicId: plateNumberChanged ? '' : editingItem.plateProofPublicId || '',
              bodyNumberProofUrl: bodyNumberChanged ? '' : editingItem.bodyNumberProofUrl || '',
              bodyNumberProofPublicId: bodyNumberChanged ? '' : editingItem.bodyNumberProofPublicId || '',
              verificationStatus,
              verificationNote: proofChanged ? '' : editingItem.verificationNote || '',
              verifiedAt: proofChanged ? 0 : editingItem.verifiedAt || 0,
              reviewedBy: proofChanged ? '' : editingItem.reviewedBy || '',
              updatedAt: Date.now(),
            },
          },
          uid,
          { title: 'Vehicle updated by admin', message: 'An administrator updated your registered vehicle.' },
        ),
      )
      setEditingItem(null)
      setFeedback({ type: 'success', message: t('Vehicle information updated.') })
    } catch (error) {
      console.error('Admin vehicle update failed:', error)
      setFeedback({ type: 'error', message: `${t('Unable to update vehicle.')} ${error.message}` })
    } finally {
      setIsSaving(false)
    }
  }

  async function reviewVehicle(status) {
    if (!reviewingVehicle || isReviewingVehicle) return
    const note = reviewNote.trim()
    if (status === 'verified' && (!reviewingVehicle.plateProofUrl || !reviewingVehicle.bodyNumberProofUrl)) {
      setReviewError(t('Both proof photos are required before a vehicle can be verified.'))
      return
    }
    if (status === 'rejected' && !note) {
      setReviewError(t('Add a note explaining what proof needs to be corrected.'))
      return
    }

    const { uid, id } = reviewingVehicle
    setIsReviewingVehicle(true)
    setReviewError('')
    try {
      await update(
        ref(realtimeDatabase),
        withDriverNotification(
          {
            [`vehicles/${uid}/${id}/verificationStatus`]: status,
            [`vehicles/${uid}/${id}/verificationNote`]: status === 'rejected' ? note : '',
            [`vehicles/${uid}/${id}/verifiedAt`]: status === 'verified' ? Date.now() : 0,
            [`vehicles/${uid}/${id}/reviewedBy`]: user.uid,
            [`vehicles/${uid}/${id}/updatedAt`]: Date.now(),
          },
          uid,
          {
            title: status === 'verified' ? 'Vehicle verified' : 'Vehicle proof needs changes',
            message: status === 'verified'
              ? 'An administrator verified your vehicle number proof.'
              : `An administrator reviewed your vehicle proof: ${note}`,
          },
        ),
      )
      setReviewingVehicle(null)
      setReviewNote('')
      setFeedback({
        type: 'success',
        message: status === 'verified' ? t('Vehicle proof verified.') : t('Vehicle proof rejected. The driver was notified.'),
      })
    } catch (error) {
      console.error(`Admin vehicle ${status} review failed:`, error)
      setReviewError(`${t('Unable to save vehicle verification.')} ${error.message}`)
    } finally {
      setIsReviewingVehicle(false)
    }
  }

  async function publishAnnouncement(event) {
    event.preventDefault()
    setAnnouncementError('')
    setFeedback(null)
    setAnnouncementBusy(true)
    const formElement = event.currentTarget
    const formData = new FormData(formElement)
    const announcementRef = push(ref(realtimeDatabase, 'announcements'))
    if (!announcementRef.key) {
      setAnnouncementBusy(false)
      setAnnouncementError(t('Unable to generate an announcement ID.'))
      return
    }
    try {
      await set(announcementRef, {
        title: String(formData.get('title') || '').trim(),
        message: String(formData.get('message') || '').trim(),
        createdAt: Date.now(),
        createdBy: user.uid,
        isPublished: true,
      })
      formElement.reset()
      setFeedback({ type: 'success', message: t('Announcement published to all drivers.') })
    } catch (error) {
      console.error('Admin announcement publish failed:', error)
      setAnnouncementError(`${t('Unable to publish announcement.')} ${error.message}`)
    } finally {
      setAnnouncementBusy(false)
    }
  }

  function getAdminReportRows() {
    if (!generatedReport) return []
    const source = generatedReport.reportType === 'earnings'
      ? data.earnings
      : generatedReport.reportType === 'expenses'
        ? data.expenses
        : generatedReport.reportType === 'fuel'
          ? data.fuelRecords
          : [...data.earnings, ...data.expenses]
    return source
      .filter((row) => generatedReport.driver === 'all' || row.uid === generatedReport.driver)
      .filter((row) => {
        const rowDate = row.date || dateFromTimestamp(row.createdAt)
        return (!generatedReport.range.start || rowDate >= generatedReport.range.start) &&
          (!generatedReport.range.end || rowDate <= generatedReport.range.end)
      })
      .map((row) => {
        const kind = row.liters !== undefined
          ? 'Fuel'
          : row.category !== undefined || row.description !== undefined
            ? 'Expense'
            : 'Earning'
        return {
          ...row,
          kind,
          description: kind === 'Earning' ? earningRoute(row) : kind === 'Fuel' ? 'Fuel purchase' : row.description || row.category,
          amount: kind === 'Fuel' ? Number(row.totalCost) || 0 : Number(row.amount) || 0,
        }
      })
      .sort(compareRecordsNewestFirst)
  }

  function generateAdminReport(event) {
    event.preventDefault()
    setReportError('')
    const range = getPeriodRange(reportPeriod, {
      date: reportDate,
      startDate: reportStartDate,
      endDate: reportEndDate,
    })
    if (range.start && range.end && range.start > range.end) {
      setReportError(t('The start date must be on or before the end date.'))
      return
    }
    setGeneratedReport({ range, reportType, driver: reportDriver })
  }

  async function exportAdminReport(rows) {
    setReportError('')
    try {
      await downloadReportPdf({
      filename: 'itrackcycle-admin-report.pdf',
      title: 'iTrackCycle Admin Report',
      subtitle: `${reportRangeLabel(generatedReport.range, language)} · ${rows.length} ${t('records')} · ${generatedReport.driver === 'all' ? t('All drivers') : displayName(driversById[generatedReport.driver])}`,
      headers: ['Date', 'Driver', 'Type', 'Description', 'Category', 'Amount (PHP)'].map(t),
      rows: rows.map((row) => [
        displayDate(row.date, language),
        displayName(driversById[row.uid]),
        t(row.kind),
        row.description.replaceAll(' → ', ` ${t('to')} `),
        t(row.category || '—'),
        `PHP ${row.amount.toFixed(2)}`,
      ]),
      })
    } catch (error) {
      console.error('Admin report PDF export failed:', error)
      setReportError(t('Unable to create the PDF report. Please try again.'))
    }
  }

  const drivers = filterRows(data.drivers, (driver) => [
    displayName(driver), driver.email, driver.phoneNumber, driver.todaId, driver.uid,
  ])
  const vehicles = filterRows(data.vehicles, (vehicle) => [
    vehicle.plateNumber, vehicle.bodyNumber, vehicle.brand, vehicle.model,
    displayName(driversById[vehicle.uid]), vehicle.uid,
  ])
  const earnings = filterRows(data.earnings, (row) => [
    row.startingPoint, row.destination, row.source, row.date, displayName(driversById[row.uid]), row.uid,
  ])
  const expenses = filterRows(data.expenses, (row) => [row.category, row.description, row.date, displayName(driversById[row.uid]), row.uid])
  const fuelRecords = filterRows(data.fuelRecords, (row) => [
    row.date, row.vehicleId, row.liters, displayName(driversById[row.uid]), row.uid,
  ])

  const pageTitles = {
    overview: 'Admin dashboard',
    drivers: 'Registered drivers',
    vehicles: 'Registered vehicles',
    earnings: 'Driver earnings',
    expenses: 'Driver expenses',
    fuel: 'Fuel logs',
    reports: 'Admin reports',
    announcements: 'Announcements',
    settings: 'Settings',
  }

  function renderActivePage() {
    if (activePage === 'settings') {
      return (
        <SettingsPage
          uid={user.uid}
          settings={settings}
          isLoading={settingsLoading}
          loadError={settingsError}
          onThemeChange={onThemeChange}
          notifyOnPreferenceChange={false}
        />
      )
    }

    if (activePage === 'overview') {
      return (
        <>
          <div className="admin-metrics">
            {[
              { label: 'Drivers', value: data.drivers.length, page: 'drivers' },
              { label: 'Vehicles', value: data.vehicles.length, page: 'vehicles' },
              { label: 'Earnings records', value: data.earnings.length, page: 'earnings' },
              { label: 'Expenses', value: data.expenses.length, page: 'expenses' },
              { label: 'Fuel logs', value: data.fuelRecords.length, page: 'fuel' },
              { label: 'Active drivers', value: data.drivers.filter((driver) => driver.isActive !== false).length, page: 'drivers' },
            ].map((metric) => (
              <article key={metric.label}>
                <span>{t(metric.label)}</span>
                <strong>{metric.value}</strong>
                <button
                  type="button"
                  className="overview-card-action"
                  aria-label={`${t('Go to')} ${t(pages.find((page) => page.id === metric.page)?.label || metric.label)}`}
                  onClick={() => { setActivePage(metric.page); setSearch(''); setFeedback(null) }}
                >
                  <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M7 17 17 7M8 7h9v9" />
                  </svg>
                </button>
              </article>
            ))}
          </div>
          <article className="content-card admin-overview-card">
            <div className="card-heading"><div><h2>{t('Recent driver registrations')}</h2><p>{t('Most recently updated driver profiles')}</p></div></div>
            <AdminTable
              columns={[
                { label: 'Driver', value: (row) => displayName(row) },
                { label: 'Email', value: (row) => row.email },
                { label: 'TODA ID', value: (row) => row.todaId },
                { label: 'Status', value: (row) => row.isActive === false ? 'Inactive' : 'Active' },
              ]}
              rows={[...filterRows(data.drivers, (driver) => [
                displayName(driver), driver.email, driver.phoneNumber, driver.todaId, driver.uid,
              ])].sort((a, b) => Number(b.updatedAt || b.createdAt) - Number(a.updatedAt || a.createdAt)).slice(0, 5)}
              emptyMessage={t('No driver accounts found.')}
              cardIcon="drivers"
            />
          </article>
        </>
      )
    }

    if (activePage === 'drivers') {
      return (
        <AdminTable
          columns={[
            { label: 'Driver', value: (row) => displayName(row) },
            { label: 'Email', value: (row) => row.email },
            { label: 'Phone', value: (row) => row.phoneNumber },
            { label: 'TODA ID', value: (row) => row.todaId },
            { label: 'Location', value: (row) => [row.location?.barangay, row.location?.city, row.location?.province].filter(Boolean).join(', ') },
            { label: 'Status', value: (row) => row.isActive === false ? 'Inactive' : 'Active' },
          ]}
          rows={drivers}
          emptyMessage={t('No drivers match your search.')}
          cardIcon="drivers"
          renderActions={(row) => (
            <button type="button" className="record-action-button" onClick={() => setEditingItem({ type: 'driver', ...row })}>{t('Edit')}</button>
          )}
        />
      )
    }

    if (activePage === 'vehicles') {
      return (
        <AdminTable
          columns={[
            { label: 'Driver', value: (row) => displayName(driversById[row.uid]) },
            { label: 'Vehicle type', value: (row) => row.vehicleType || 'Tricycle', mobileRole: 'headline' },
            { label: 'Plate number', value: (row) => row.plateNumber, mobileRole: 'summary' },
            { label: 'Body number', value: (row) => row.bodyNumber, mobileRole: 'summary' },
            { label: 'Brand / model', value: (row) => [row.brand, row.model].filter(Boolean).join(' ') || '—', mobileRole: 'summary' },
            { label: 'Status', value: (row) => row.isActive === false ? 'Inactive' : 'Active', mobileRole: 'summary' },
            { label: 'Fuel', value: (row) => row.fuelType, mobileRole: 'details' },
            { label: 'Driver', value: (row) => displayName(driversById[row.uid]), mobileRole: 'details' },
            { label: 'Verification', value: (row) => row.verificationStatus === 'verified' ? 'Verified' : row.verificationStatus === 'rejected' ? 'Rejected' : 'Pending review', mobileRole: 'details' },
          ]}
          rows={vehicles}
          emptyMessage={t('No registered vehicles match your search.')}
          cardIcon="vehicles"
          renderActions={(row) => (
            <>
              <button type="button" className="record-action-button" onClick={() => { setReviewingVehicle(row); setReviewNote(row.verificationNote || ''); setReviewError('') }}>{t('Review proof')}</button>
              <button type="button" className="record-action-button" onClick={() => setEditingItem({ type: 'vehicle', ...row })}>{t('Edit')}</button>
            </>
          )}
        />
      )
    }

    if (activePage === 'reports') {
      const reportRows = getAdminReportRows()
      const earningsTotal = reportRows
        .filter((row) => row.kind === 'Earning')
        .reduce((sum, row) => sum + row.amount, 0)
      const expensesTotal = reportRows
        .filter((row) => row.kind === 'Expense' || row.kind === 'Fuel')
        .reduce((sum, row) => sum + row.amount, 0)
      return (
        <>
          <article className="content-card admin-report-card">
            <div className="card-heading">
              <div><h2>{t('Generate a report')}</h2><p>{t('Select the data and date range to include.')}</p></div>
            </div>
            <form className="admin-report-form" onSubmit={generateAdminReport}>
              <label className="report-control-field">
                {t('Data')}
                <select value={reportType} onChange={(event) => setReportType(event.target.value)}>
                  <option value="all">{t('Earnings and expenses')}</option>
                  <option value="earnings">{t('Earnings only')}</option>
                  <option value="expenses">{t('Expenses only')}</option>
                  <option value="fuel">{t('Fuel logs only')}</option>
                </select>
              </label>
              <label className="report-control-field">
                {t('Driver')}
                <select value={reportDriver} onChange={(event) => setReportDriver(event.target.value)}>
                  <option value="all">{t('All drivers')}</option>
                  {data.drivers.map((driver) => (
                    <option key={driver.uid} value={driver.uid}>{displayName(driver)}</option>
                  ))}
                </select>
              </label>
              <label className="report-control-field">
                {t('Period')}
                <select value={reportPeriod} onChange={(event) => setReportPeriod(event.target.value)}>
                  <option value="day">{t('Daily')}</option>
                  <option value="week">{t('Weekly')}</option>
                  <option value="month">{t('Monthly')}</option>
                  <option value="year">{t('Yearly')}</option>
                  <option value="custom">{t('Custom range')}</option>
                </select>
              </label>
              {reportPeriod === 'custom' ? (
                <>
                  <label className="report-control-field">{t('From')}<input type="date" value={reportStartDate} onChange={(event) => setReportStartDate(event.target.value)} required /></label>
                  <label className="report-control-field">{t('To')}<input type="date" value={reportEndDate} onChange={(event) => setReportEndDate(event.target.value)} required /></label>
                </>
              ) : (
                <label className="report-control-field">
                  {t('Date')}
                  <input type="date" value={reportDate} onChange={(event) => setReportDate(event.target.value)} required />
                </label>
              )}
              <button className="record-save-button report-generate-button" type="submit">{t('Generate report')}</button>
            </form>
            {reportError && <FeedbackBanner type="error" className="report-form-error">{t(reportError)}</FeedbackBanner>}
          </article>
          {generatedReport && (
            <>
              <div className="report-result-heading">
                <div>
                  <h2>{t(generatedReport.reportType === 'all' ? 'Earnings and expenses' : `${generatedReport.reportType[0].toUpperCase()}${generatedReport.reportType.slice(1)}`)} {t('report')}</h2>
                  <p>{reportRangeLabel(generatedReport.range, language)} · {reportRows.length} {t('records')} · {generatedReport.driver === 'all' ? t('All drivers') : displayName(driversById[generatedReport.driver])}</p>
                </div>
                <button className="record-add-button" type="button" disabled={!reportRows.length} onClick={() => exportAdminReport(reportRows)}>{t('Download PDF')}</button>
              </div>
              {(generatedReport.reportType === 'all' || generatedReport.reportType === 'earnings' || generatedReport.reportType === 'expenses') && (
                <div className="admin-metrics admin-report-metrics">
                  {generatedReport.reportType !== 'expenses' && <article><span>{t('Total earnings')}</span><strong>{moneyFormat.format(earningsTotal)}</strong></article>}
                  {generatedReport.reportType !== 'earnings' && <article><span>{t('Total expenses')}</span><strong>{moneyFormat.format(expensesTotal)}</strong></article>}
                  {generatedReport.reportType === 'all' && <article><span>{t('Net income')}</span><strong>{moneyFormat.format(earningsTotal - expensesTotal)}</strong></article>}
                </div>
              )}
              {generatedReport.reportType === 'fuel' && (
                <div className="admin-metrics admin-report-metrics">
                  <article><span>{t('Fuel costs')}</span><strong>{moneyFormat.format(expensesTotal)}</strong></article>
                </div>
              )}
              <AdminTable
                columns={[
                  { label: 'Date', value: (row) => displayDate(row.date, language), mobileRole: 'summary' },
                  { label: 'Driver', value: (row) => displayName(driversById[row.uid]), mobileRole: 'details' },
                  { label: 'Type', value: (row) => row.kind, mobileRole: 'summary' },
                  { label: 'Description', value: (row) => row.description, mobileRole: 'summary' },
                  { label: 'Amount', value: (row) => moneyFormat.format(row.amount), mobileRole: 'headline' },
                ]}
                rows={reportRows}
                emptyMessage={t('No records match the selected report options.')}
                cardIcon="reports"
              />
            </>
          )}
        </>
      )
    }

    const columns = activePage === 'earnings'
      ? [
          { label: 'Driver', value: (row) => displayName(driversById[row.uid]), mobileRole: 'details' },
          { label: 'Date', value: (row) => displayDate(row.date, language), mobileRole: 'summary' },
          {
            label: 'Starting point',
            value: (row) => row.startingPoint || row.source,
            mobileRole: 'summary',
            mobileLabel: 'Route',
            mobileWide: true,
            mobileValue: (row) => `${row.startingPoint || row.source || '—'} → ${row.destination || '—'}`,
          },
          { label: 'Destination', value: (row) => row.destination, mobileRole: 'hidden' },
          { label: 'Vehicle', value: (row) => {
            const vehicle = vehicles.find((item) => item.uid === row.uid && item.id === row.vehicleId)
            return vehicle ? vehicle.plateNumber || vehicle.bodyNumber || vehicle.vehicleType : row.vehicleId
          }, mobileRole: 'summary' },
          { label: 'Vehicle type', value: (row) => vehicles.find((vehicle) => vehicle.uid === row.uid && vehicle.id === row.vehicleId)?.vehicleType, mobileRole: 'details' },
          { label: 'Amount', value: (row) => moneyFormat.format(Number(row.amount) || 0), mobileRole: 'headline' },
        ]
      : activePage === 'expenses'
        ? [
            { label: 'Driver', value: (row) => displayName(driversById[row.uid]), mobileRole: 'details' },
            { label: 'Date', value: (row) => displayDate(row.date, language), mobileRole: 'summary' },
            { label: 'Category', value: (row) => row.category, mobileRole: 'summary' },
            { label: 'Description', value: (row) => row.description, mobileRole: 'summary' },
            { label: 'Amount', value: (row) => moneyFormat.format(Number(row.amount) || 0), mobileRole: 'headline' },
          ]
        : [
            { label: 'Driver', value: (row) => displayName(driversById[row.uid]), mobileRole: 'details' },
            { label: 'Date', value: (row) => displayDate(row.date, language), mobileRole: 'summary' },
            { label: 'Vehicle', value: (row) => vehicles.find((vehicle) => vehicle.uid === row.uid && vehicle.id === row.vehicleId)?.plateNumber || row.vehicleId, mobileRole: 'summary' },
            { label: 'Liters', value: (row) => row.liters, mobileRole: 'summary' },
            { label: 'Price/liter', value: (row) => moneyFormat.format(Number(row.pricePerLiter) || 0), mobileRole: 'details' },
            { label: 'Total', value: (row) => moneyFormat.format(Number(row.totalCost) || 0), mobileRole: 'headline' },
          ]
    const rows = activePage === 'earnings'
      ? earnings
      : activePage === 'expenses'
        ? expenses
        : fuelRecords
    return <AdminTable columns={columns} rows={rows} emptyMessage={t('No matching records')} cardIcon={activePage} />
  }

  return (
    <div className={`app-shell admin-shell${sidebarCollapsed ? ' is-sidebar-collapsed' : ''}`}>
      {mobileNavOpen && (
        <button
          aria-label={t('Close admin navigation')}
          className="sidebar-backdrop"
          type="button"
          onClick={() => setMobileNavOpen(false)}
        />
      )}
      <aside id="admin-sidebar" className={`sidebar${mobileNavOpen ? ' is-open' : ''}`}>
        <a className="brand" href="/admin" onClick={(event) => { event.preventDefault(); setActivePage('overview') }}>
          <img src={logo} alt="" className="brand-logo" />
          <span className="brand-copy"><strong>iTrackCycle</strong><span>{t('Admin portal')}</span></span>
        </a>
        <nav className="sidebar-nav admin-sidebar-nav" aria-label={t('Admin navigation')}>
          <div className="nav-group">
            <p className="nav-heading">{t('ADMINISTRATION')}</p>
            {pages.map((page) => (
              <button
                type="button"
                key={page.id}
                className={`nav-link${activePage === page.id ? ' is-active' : ''}`}
                title={t(page.label)}
                aria-label={t(page.label)}
                aria-current={activePage === page.id ? 'page' : undefined}
                onClick={() => { setActivePage(page.id); setSearch(''); setFeedback(null); setMobileNavOpen(false) }}
              >
                <AdminNavIcon page={page.id} />
                <span>{t(page.label)}</span>
              </button>
            ))}
          </div>
        </nav>
        <div className="sidebar-footer">
          <span className="profile-copy"><strong>{user.displayName || 'System Admin'}</strong><span>{user.email}</span></span>
          <button className="sign-out-button" type="button" aria-label={t('Sign out')} title={t('Sign out')} onClick={onSignOut}>
            <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M10 17l5-5-5-5M15 12H3" />
              <path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" />
            </svg>
          </button>
        </div>
      </aside>
      <div className="main-column">
        <header className="topbar admin-topbar">
          <button
            className="sidebar-collapse-toggle"
            type="button"
            aria-label={t(sidebarCollapsed ? 'Expand navigation' : 'Collapse navigation')}
            title={t(sidebarCollapsed ? 'Expand navigation' : 'Collapse navigation')}
            aria-controls="admin-sidebar"
            aria-expanded={!sidebarCollapsed}
            onClick={() => setSidebarCollapsed((isCollapsed) => !isCollapsed)}
          >
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <path d="M9 4v16M15 9l-3 3 3 3" />
            </svg>
          </button>
          <button
            className="menu-toggle"
            type="button"
            aria-label={t(mobileNavOpen ? 'Close admin menu' : 'Open admin menu')}
            aria-expanded={mobileNavOpen}
            onClick={() => setMobileNavOpen((open) => !open)}
          >
            <span />
            <span />
            <span />
          </button>
          <div className="mobile-brand"><img src={logo} alt="" /><strong>iTrackCycle</strong></div>
          <div className="admin-topbar-account">
            <span className="admin-role-chip">{t('ADMINISTRATOR')}</span>
            <label className="sr-only" htmlFor="admin-language">{t('Language')}</label>
            <select id="admin-language" className="admin-language-select" value={language} onChange={(event) => handleLanguageChange(event.target.value)}>
              <option value="en">{t('English')}</option>
              <option value="fil">{t('Filipino')}</option>
            </select>
            <label className="sr-only" htmlFor="admin-theme">{t('Appearance')}</label>
            <select id="admin-theme" className="admin-language-select" value={['glass', 'dark'].includes(theme) ? theme : 'light'} onChange={(event) => handleThemeChange(event.target.value)}>
              <option value="light">{t('Light')}</option>
              <option value="glass">{t('Glass')}</option>
              <option value="dark">{t('Dark')}</option>
            </select>
            <span>{user.email}</span>
          </div>
        </header>
        {themeError && <FeedbackBanner type="error">{themeError}</FeedbackBanner>}
        <main className="main-content admin-main-content">
          {activePage !== 'settings' && (
            <div className="page-heading">
              <div>
                <p className="eyebrow">{t('ITRACKCYCLE ADMINISTRATION')}</p>
                <h1>{t(pageTitles[activePage])}</h1>
                <p className="page-subtitle">{t('Review and manage driver activity and account data.')}</p>
              </div>
              {activePage !== 'announcements' && activePage !== 'reports' && (
                <label className="record-search admin-search">
                  <span className="sr-only">{t('Search')} {t(pageTitles[activePage])}</span>
                  <span aria-hidden="true">⌕</span>
                  <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('Search records…')} />
                </label>
              )}
            </div>
          )}
          {activePage !== 'announcements' && activePage !== 'reports' && activePage !== 'settings' && (
            <div className="admin-filter-toolbar">
              {activePage !== 'vehicles' && (
                <>
                  <label className="record-filter-field">
                    {t('Date')}
                    <select value={dateFilter} onChange={(event) => setDateFilter(event.target.value)}>
                      <option value="all">{t('All dates')}</option>
                      <option value="day">{t('Daily')}</option>
                      <option value="week">{t('Weekly')}</option>
                      <option value="month">{t('Monthly')}</option>
                      <option value="custom">{t('Custom range')}</option>
                    </select>
                  </label>
                  {dateFilter === 'custom' ? (
                    <>
                      <label className="record-filter-field">{t('From')}<input type="date" value={filterStartDate} onChange={(event) => setFilterStartDate(event.target.value)} /></label>
                      <label className="record-filter-field">{t('To')}<input type="date" value={filterEndDate} onChange={(event) => setFilterEndDate(event.target.value)} /></label>
                    </>
                  ) : dateFilter !== 'all' && (
                    <label className="record-filter-field">{t('Date')}<input type="date" value={filterDate} onChange={(event) => setFilterDate(event.target.value)} /></label>
                  )}
                </>
              )}
              {activePage !== 'drivers' && activePage !== 'expenses' && (
                <label className="record-filter-field">
                  {t('Driver')}
                  <select value={driverFilter} onChange={(event) => setDriverFilter(event.target.value)}>
                    <option value="all">{t('All drivers')}</option>
                    {data.drivers.map((driver) => (
                      <option key={driver.uid} value={driver.uid}>{displayName(driver)}</option>
                    ))}
                  </select>
                </label>
              )}
              {(activePage === 'drivers' || activePage === 'vehicles') && (
                <label className="record-filter-field">
                  {t('Status')}
                  <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                    <option value="all">{t('All statuses')}</option>
                    <option value="active">{t('Active')}</option>
                    <option value="inactive">{t('Inactive')}</option>
                  </select>
                </label>
              )}
              {activePage === 'vehicles' && (
                <label className="record-filter-field">
                  {t('Fuel type')}
                  <select value={fuelTypeFilter} onChange={(event) => setFuelTypeFilter(event.target.value)}>
                    <option value="all">{t('All fuel types')}</option>
                    {[...new Set(data.vehicles.map((row) => row.fuelType).filter(Boolean))].sort().map((fuelType) => (
                      <option value={fuelType} key={fuelType}>{fuelType}</option>
                    ))}
                  </select>
                </label>
              )}
              {activePage === 'expenses' && (
                <>
                  <label className="record-filter-field">
                    {t('Category')}
                    <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
                      <option value="all">{t('All categories')}</option>
                      {[...new Set(data.expenses.map((row) => row.category).filter(Boolean))].sort().map((category) => (
                        <option value={category} key={category}>{category}</option>
                      ))}
                    </select>
                  </label>
                  <label className="record-filter-field">{t('Amount from')}<input type="number" min="0" step="0.01" value={expenseAmountMin} onChange={(event) => setExpenseAmountMin(event.target.value)} /></label>
                  <label className="record-filter-field">{t('Amount to')}<input type="number" min="0" step="0.01" value={expenseAmountMax} onChange={(event) => setExpenseAmountMax(event.target.value)} /></label>
                </>
              )}
              {activePage === 'earnings' && (
                <>
                  <label className="record-filter-field">
                    {t('Vehicle type')}
                    <select value={vehicleTypeFilter} onChange={(event) => setVehicleTypeFilter(event.target.value)}>
                      <option value="all">{t('All vehicle types')}</option>
                      {[...new Set(data.vehicles.map((vehicle) => vehicle.vehicleType).filter(Boolean))].sort().map((type) => (
                        <option value={type} key={type}>{type}</option>
                      ))}
                    </select>
                  </label>
                  <label className="record-filter-field">{t('Amount from')}<input type="number" min="0" step="0.01" value={amountMin} onChange={(event) => setAmountMin(event.target.value)} /></label>
                  <label className="record-filter-field">{t('Amount to')}<input type="number" min="0" step="0.01" value={amountMax} onChange={(event) => setAmountMax(event.target.value)} /></label>
                </>
              )}
              {activePage === 'fuel' && (
                <>
                  <label className="record-filter-field">
                    {t('Vehicle')}
                    <select value={vehicleFilter} onChange={(event) => setVehicleFilter(event.target.value)}>
                      <option value="all">{t('All vehicles')}</option>
                      {data.vehicles.map((vehicle) => (
                        <option value={`${vehicle.uid}:${vehicle.id}`} key={`${vehicle.uid}:${vehicle.id}`}>
                          {displayName(driversById[vehicle.uid])} · {vehicle.plateNumber || vehicle.bodyNumber || vehicle.id}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="record-filter-field">{t('Liters from')}<input type="number" min="0" step="0.01" value={litersMin} onChange={(event) => setLitersMin(event.target.value)} /></label>
                  <label className="record-filter-field">{t('Liters to')}<input type="number" min="0" step="0.01" value={litersMax} onChange={(event) => setLitersMax(event.target.value)} /></label>
                </>
              )}
            </div>
          )}
          {languageError && <FeedbackBanner type="error">{languageError}</FeedbackBanner>}
          {data.errors.map((error) => <FeedbackBanner type="error" key={error}>{t(error)}</FeedbackBanner>)}
          {feedback && <FeedbackBanner type={feedback.type}>{t(feedback.message)}</FeedbackBanner>}
          {data.isLoading ? <article className="content-card"><p className="record-table-state">{t('Loading admin data…')}</p></article>
            : activePage === 'announcements' ? (
              <article className="content-card admin-announcement-card">
                <div className="card-heading"><div><h2>{t('Publish an announcement')}</h2><p>{t('This message will appear in every driver’s in-app notification feed.')}</p></div></div>
                {announcementError && <FeedbackBanner type="error">{t(announcementError)}</FeedbackBanner>}
                <form className="admin-announcement-form" onSubmit={publishAnnouncement}>
                  <label className="profile-information-field">{t('Title')}<input name="title" required maxLength={100} /></label>
                  <label className="profile-information-field">{t('Message')}<textarea name="message" rows={4} required maxLength={1000} /></label>
                  <button className="record-save-button" type="submit" disabled={announcementBusy}>{t(announcementBusy ? 'Publishing…' : 'Publish announcement')}</button>
                </form>
              </article>
            ) : renderActivePage()}
          <footer className="app-footer">
            <span>iTrackCycle Admin</span>
            <span>{t('Driver and fleet management')}</span>
            <a href="mailto:itrackcycle@gmail.com?subject=iTrackCycle%20Support">{t('Contact support')}</a>
          </footer>
        </main>
      </div>

      {editingItem && (
        <div className="record-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !isSaving) setEditingItem(null) }}>
          <section className="record-modal" role="dialog" aria-modal="true" aria-labelledby="admin-edit-title">
            <button className="record-modal-close" type="button" aria-label={t('Close')} disabled={isSaving} onClick={() => setEditingItem(null)}>×</button>
            <p className="eyebrow">{t('ADMIN MANAGEMENT')}</p>
            <h2 id="admin-edit-title">{t('Edit')} {t(editingItem.type)}</h2>
            <p className="record-modal-description">{t('Changes are saved to the driver’s Realtime Database records.')}</p>
            <form className="record-form" onSubmit={editingItem.type === 'driver' ? saveDriver : saveVehicle}>
              <div className="record-fields-grid">
                {editingItem.type === 'driver' ? (
                  <>
                    <label className="record-field">{t('First name')}<input name="firstName" defaultValue={editingItem.firstName || ''} required /></label>
                    <label className="record-field">{t('Last name')}<input name="lastName" defaultValue={editingItem.lastName || ''} required /></label>
                    <label className="record-field">{t('Phone number')}<input name="phoneNumber" defaultValue={editingItem.phoneNumber || ''} /></label>
                    <label className="record-field">{t('Birthday')}<input name="birthday" type="date" defaultValue={editingItem.birthday || ''} /></label>
                    <label className="record-field">TODA ID<input name="todaId" defaultValue={editingItem.todaId || ''} /></label>
                    <label className="record-field">{t('Barangay')}<input name="barangay" defaultValue={editingItem.location?.barangay || ''} /></label>
                    <label className="record-field">{t('City or municipality')}<input name="city" defaultValue={editingItem.location?.city || ''} /></label>
                    <label className="record-field">{t('Province')}<input name="province" defaultValue={editingItem.location?.province || ''} /></label>
                  </>
                ) : (
                  <>
                    <label className="record-field">
                      {t('Vehicle type')}
                      <select name="vehicleType" defaultValue={editingItem.vehicleType || 'Tricycle'} required>
                        {['Tricycle', 'Motorcycle', 'Other'].map((type) => <option key={type} value={type}>{t(type)}</option>)}
                      </select>
                    </label>
                    <label className="record-field">{t('Plate number')}<input name="plateNumber" defaultValue={editingItem.plateNumber || ''} required /></label>
                    <label className="record-field">{t('Body number')}<input name="bodyNumber" defaultValue={editingItem.bodyNumber || ''} required /></label>
                    <label className="record-field">
                      {t('Status')}
                      <select name="isActive" defaultValue={editingItem.isActive === false ? 'inactive' : 'active'}>
                        <option value="active">{t('Active')}</option>
                        <option value="inactive">{t('Inactive')}</option>
                      </select>
                    </label>
                    <label className="record-field">{t('Brand')}<input name="brand" defaultValue={editingItem.brand || ''} /></label>
                    <label className="record-field">{t('Model')}<input name="model" defaultValue={editingItem.model || ''} /></label>
                    <label className="record-field">
                      {t('Fuel type')}
                      <select name="fuelType" defaultValue={editingItem.fuelType || 'Gasoline'} required>
                        {['Gasoline', 'Diesel', 'Electric', 'Other'].map((fuelType) => <option key={fuelType} value={fuelType}>{t(fuelType)}</option>)}
                      </select>
                    </label>
                  </>
                )}
              </div>
              <div className="record-form-actions">
                <button className="record-cancel-button" type="button" disabled={isSaving} onClick={() => setEditingItem(null)}>{t('Cancel')}</button>
                <button className="record-save-button" type="submit" disabled={isSaving}>{t(isSaving ? 'Saving…' : 'Save changes')}</button>
              </div>
            </form>
          </section>
        </div>
      )}

      {reviewingVehicle && (
        <div
          className="record-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isReviewingVehicle) {
              setReviewingVehicle(null)
              setReviewNote('')
            }
          }}
        >
          <section className="record-modal vehicle-review-modal" role="dialog" aria-modal="true" aria-labelledby="vehicle-review-title">
            <button
              className="record-modal-close"
              type="button"
              aria-label={t('Close')}
              disabled={isReviewingVehicle}
              onClick={() => { setReviewingVehicle(null); setReviewNote('') }}
            >×</button>
            <p className="eyebrow">{t('VEHICLE VERIFICATION')}</p>
            <h2 id="vehicle-review-title">{t('Review vehicle proof')}</h2>
            <p className="record-modal-description">
              {displayName(driversById[reviewingVehicle.uid])} · {reviewingVehicle.plateNumber || '—'} · {reviewingVehicle.bodyNumber || '—'}
            </p>
            <div className="vehicle-review-proofs">
              {[
                { label: 'Plate number proof', url: reviewingVehicle.plateProofUrl },
                { label: 'Body number proof', url: reviewingVehicle.bodyNumberProofUrl },
              ].map((proof) => (
                <div className="vehicle-review-proof" key={proof.label}>
                  <strong>{t(proof.label)}</strong>
                  {proof.url ? (
                    <a href={proof.url} target="_blank" rel="noreferrer">
                      <img src={proof.url} alt={`${t(proof.label)} ${t('photo')}`} />
                      <span>{t('Open full-size photo')}</span>
                    </a>
                  ) : <p>{t('No proof photo uploaded.')}</p>}
                </div>
              ))}
            </div>
            {reviewError && <FeedbackBanner type="error">{reviewError}</FeedbackBanner>}
            <form
              className="vehicle-review-form"
              onSubmit={(event) => { event.preventDefault(); reviewVehicle('rejected') }}
            >
              <label className="record-field">
                <span>{t('Note for the driver (required to reject)')}</span>
                <textarea
                  value={reviewNote}
                  onChange={(event) => setReviewNote(event.target.value)}
                  rows={3}
                  maxLength={500}
                  placeholder={t('Explain which proof photo needs correction.')}
                />
              </label>
              <div className="record-form-actions">
                <button
                  className="record-cancel-button"
                  type="button"
                  disabled={isReviewingVehicle}
                  onClick={() => { setReviewingVehicle(null); setReviewNote('') }}
                >{t('Cancel')}</button>
                <button className="record-action-button is-delete" type="submit" disabled={isReviewingVehicle}>
                  {t(isReviewingVehicle ? 'Saving…' : 'Reject and request resubmission')}
                </button>
                <button
                  className="record-save-button"
                  type="button"
                  disabled={isReviewingVehicle}
                  onClick={() => reviewVehicle('verified')}
                >{t(isReviewingVehicle ? 'Saving…' : 'Approve and verify')}</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  )
}
