import { useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  addDriverRecord,
  deleteDriverRecord,
  deleteFuelRecord,
  saveFuelRecord,
  updateDriverRecord,
} from '../services/driverRecords.js'
import { uploadImageToCloudinary } from '../cloudinary.js'
import FeedbackBanner from './FeedbackBanner.jsx'
import ResponsiveDataTable from './ResponsiveDataTable.jsx'
import { compareRecordsNewestFirst, dateFromTimestamp, getPeriodRange, todayInManila } from '../utils/reportDates.js'
import { translate, useLanguage } from '../LanguageContext.jsx'

const expenseCategories = [
  'Vehicle Maintenance',
  'Food',
  'Parking Fees',
  'Association Fees',
  'Other Expenses',
]

const moneyFormat = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  maximumFractionDigits: 2,
})

const dateFormat = new Intl.DateTimeFormat('en-PH', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

function localDateValue(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${values.year}-${values.month}-${values.day}`
}

function localTimeValue() {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Manila',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date())
}

function formatDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value ?? ''))) return '—'
  return dateFormat.format(new Date(`${value}T00:00:00+08:00`))
}

function vehicleLabel(vehicle) {
  return vehicle.plateNumber || vehicle.bodyNumber || vehicle.id
}

function readRememberedVehicleDetails(uid) {
  try {
    const saved = JSON.parse(window.localStorage.getItem(`itrackcycle:last-vehicle-details:${uid}`) || '{}')
    return {
      vehicleType: typeof saved.vehicleType === 'string' ? saved.vehicleType : '',
      brand: typeof saved.brand === 'string' ? saved.brand : '',
      model: typeof saved.model === 'string' ? saved.model : '',
      fuelType: typeof saved.fuelType === 'string' ? saved.fuelType : '',
    }
  } catch (error) {
    console.error('Read remembered vehicle details failed:', error)
    return { vehicleType: '', brand: '', model: '', fuelType: '' }
  }
}

function readRememberedRecordValues(uid, page) {
  const fields = page === 'expenses'
    ? ['vehicleId', 'category', 'amount', 'description']
    : ['vehicleId', 'liters', 'pricePerLiter', 'totalCost', 'odometer']
  try {
    const saved = JSON.parse(window.localStorage.getItem(`itrackcycle:last-${page}-record:${uid}`) || '{}')
    return Object.fromEntries(fields
      .filter((field) => saved[field] !== undefined && saved[field] !== null)
      .map((field) => [field, String(saved[field])]))
  } catch (error) {
    console.error(`Read remembered ${page} values failed:`, error)
    return {}
  }
}

function saveRememberedRecordValues(uid, page, values) {
  try {
    window.localStorage.setItem(`itrackcycle:last-${page}-record:${uid}`, JSON.stringify(values))
  } catch (error) {
    console.error(`Remember ${page} values failed:`, error)
  }
}

function errorText(error) {
  if (error.code === 'PERMISSION_DENIED' || error.code === 'database/permission-denied') {
    return 'Firebase denied this change. Check your connection and account permissions.'
  }
  return error.message || 'Unable to save this record. Please try again.'
}

function fieldDefinitions(page, vehicles, editingRecord) {
  const activeVehicleOptions = vehicles
    .filter((vehicle) => vehicle.isActive !== false || vehicle.id === editingRecord?.vehicleId)
    .map((vehicle) => ({
      value: vehicle.id,
      label: `${vehicleLabel(vehicle)}${vehicle.model ? ` · ${vehicle.model}` : ''}${vehicle.isActive === false ? ' · inactive' : ''}`,
    }))
  const vehicleField = {
    name: 'vehicleId',
    label: 'Vehicle',
    type: 'select',
    options: activeVehicleOptions,
    required: true,
  }

  if (page === 'earnings') {
    return [
      vehicleField,
      { name: 'amount', label: 'Amount (PHP)', type: 'number', placeholder: 'e.g. 250', min: '0.01', step: '0.01', required: true },
      { name: 'startingPoint', label: 'Starting point', type: 'text', placeholder: 'e.g. Barangay Hall', required: true },
      { name: 'destination', label: 'Destination', type: 'text', placeholder: 'e.g. City market', required: true },
      { name: 'date', label: 'Date', type: 'date', required: true },
      { name: 'time', label: 'Time', type: 'time', required: true },
      { name: 'notes', label: 'Notes', type: 'textarea', placeholder: 'e.g. Passenger requested a short stop', required: false },
    ]
  }

  if (page === 'expenses') {
    return [
      vehicleField,
      {
        name: 'category',
        label: 'Category',
        type: 'select',
        options: expenseCategories.map((category) => ({ value: category, label: category })),
        required: true,
      },
      { name: 'amount', label: 'Amount (PHP)', type: 'number', placeholder: 'e.g. 150', min: '0.01', step: '0.01', required: true },
      { name: 'date', label: 'Date', type: 'date', required: true },
      { name: 'time', label: 'Time', type: 'time', required: true },
      { name: 'description', label: 'Description', type: 'text', placeholder: 'e.g. Tricycle repair', required: true },
      { name: 'receipt', label: 'Receipt image (optional)', type: 'file', required: false },
    ]
  }

  if (page === 'fuel') {
    return [
      vehicleField,
      { name: 'date', label: 'Date', type: 'date', required: true },
      { name: 'time', label: 'Time', type: 'time', required: true },
      { name: 'liters', label: 'Liters', type: 'number', placeholder: 'e.g. 5.5', min: '0.001', step: '0.001', required: true },
      { name: 'pricePerLiter', label: 'Price per liter (PHP)', type: 'number', placeholder: 'e.g. 65', min: '0.0001', step: '0.0001', required: true },
      { name: 'totalCost', label: 'Calculated fuel expense', type: 'number', placeholder: 'e.g. 100', min: '0.01', step: '0.01', required: true },
      { name: 'odometer', label: 'Odometer (optional)', type: 'number', placeholder: 'e.g. 12500', min: '0', step: '1', required: false },
    ]
  }

  return [
    { name: 'vehicleType', label: 'Vehicle type', type: 'select', options: ['Tricycle', 'Motorcycle', 'Other'].map((value) => ({ value, label: value })), required: true },
    { name: 'plateNumber', label: 'Plate number', type: 'text', placeholder: 'e.g. ABC 1234', required: true },
    { name: 'bodyNumber', label: 'Body number', type: 'text', placeholder: 'e.g. 12345', required: true },
    { name: 'brand', label: 'Brand', type: 'text', placeholder: 'e.g. Honda', required: false },
    { name: 'model', label: 'Model', type: 'text', placeholder: 'e.g. TMX 125', required: false },
    { name: 'fuelType', label: 'Fuel type', type: 'select', options: ['Gasoline', 'Diesel', 'Electric', 'Other'].map((value) => ({ value, label: value })), required: true },
    { name: 'plateProof', label: 'Plate number proof photo', type: 'file', required: !editingRecord?.plateProofUrl },
    { name: 'bodyNumberProof', label: 'Body number proof photo', type: 'file', required: !editingRecord?.bodyNumberProofUrl },
    ...(editingRecord
      ? [{
          name: 'isActive',
          label: 'Status',
          type: 'select',
          className: 'vehicle-status-field',
          options: [
            { value: 'active', label: 'Active' },
            { value: 'inactive', label: 'Inactive' },
          ],
          required: true,
        }]
      : []),
  ]
}

function getDefaultValue(field, record, page, lastEarningVehicleId, vehicles, lastVehicleDetails, lastRecordValues) {
  if (field.name === 'isActive') {
    return record?.isActive === false ? 'inactive' : 'active'
  }
  if (record && record[field.name] !== undefined && record[field.name] !== null) {
    return record[field.name]
  }
  if (
    page === 'earnings' &&
    field.name === 'vehicleId' &&
    vehicles.some((vehicle) => vehicle.id === lastEarningVehicleId && vehicle.isActive !== false)
  ) {
    return lastEarningVehicleId
  }
  if (['expenses', 'fuel'].includes(page) && field.name === 'vehicleId') {
    return vehicles.some((vehicle) => vehicle.id === lastRecordValues.vehicleId && vehicle.isActive !== false)
      ? lastRecordValues.vehicleId
      : ''
  }
  if (['expenses', 'fuel'].includes(page) && lastRecordValues[field.name] !== undefined) {
    return lastRecordValues[field.name]
  }
  if (page === 'vehicles' && lastVehicleDetails[field.name]) {
    return lastVehicleDetails[field.name]
  }
  if (field.name === 'date') return localDateValue()
  if (field.name === 'time') return localTimeValue()
  if (field.name === 'vehicleType') return 'Tricycle'
  if (field.name === 'fuelType') return 'Gasoline'
  if (field.name === 'isActive') return true
  if (page === 'expenses' && field.name === 'category') return expenseCategories[0]
  return ''
}

function recordColumns(page, vehicles) {
  const getVehicle = (record) =>
    vehicles.find((vehicle) => vehicle.id === record.vehicleId)
  if (page === 'earnings') {
    return [
      { label: 'Date', value: (record) => formatDate(record.date), mobileRole: 'summary' },
      {
        label: 'Starting point',
        value: (record) => record.startingPoint || record.source,
        mobileRole: 'summary',
        mobileLabel: 'Route',
        mobileWide: true,
        mobileValue: (record) => `${record.startingPoint || record.source || '—'} → ${record.destination || '—'}`,
      },
      { label: 'Destination', value: (record) => record.destination, mobileRole: 'hidden' },
      { label: 'Vehicle', value: (record) => getVehicle(record) ? vehicleLabel(getVehicle(record)) : '—', mobileRole: 'summary' },
      { label: 'Amount', value: (record) => moneyFormat.format(Number(record.amount) || 0), className: 'record-amount', mobileRole: 'headline' },
    ]
  }
  if (page === 'expenses') {
    return [
      { label: 'Date', value: (record) => formatDate(record.date), mobileRole: 'summary' },
      { label: 'Category', value: (record) => record.category, mobileRole: 'summary' },
      { label: 'Description', value: (record) => record.description, mobileRole: 'summary' },
      { label: 'Amount', value: (record) => moneyFormat.format(Number(record.amount) || 0), className: 'record-amount', mobileRole: 'headline' },
    ]
  }
  if (page === 'fuel') {
    return [
      { label: 'Date', value: (record) => formatDate(record.date), mobileRole: 'summary' },
      { label: 'Vehicle', value: (record) => getVehicle(record) ? vehicleLabel(getVehicle(record)) : '—', mobileRole: 'summary' },
      { label: 'Liters', value: (record) => Number(record.liters || 0).toFixed(2), mobileRole: 'summary' },
      { label: 'Amount', value: (record) => moneyFormat.format(Number(record.totalCost) || 0), className: 'record-amount', mobileRole: 'headline' },
    ]
  }
  return [
    { label: 'Vehicle', value: (record) => record.vehicleType || 'Tricycle', mobileRole: 'headline' },
    { label: 'Plate / body number', value: (record) => [record.plateNumber, record.bodyNumber].filter(Boolean).join(' / ') || '—', mobileRole: 'summary' },
    { label: 'Brand / model', value: (record) => [record.brand, record.model].filter(Boolean).join(' ') || '—', mobileRole: 'summary' },
    { label: 'Fuel type', value: (record) => record.fuelType, mobileRole: 'details' },
    { label: 'Status', value: (record) => record.isActive === false ? 'Inactive' : 'Active', mobileRole: 'summary' },
  ]
}

export default function DriverRecordPage({
  page,
  uid,
  records,
  vehicles,
  earnings,
  expenses,
  fuelRecords,
  isLoading,
  loadError,
  referenceDataLoading = false,
  referenceDataError = '',
}) {
  const { language } = useLanguage()
  const [lastEarningVehicleId, setLastEarningVehicleId] = useState(() => {
    if (page !== 'earnings' || !uid) return ''
    try {
      return window.localStorage.getItem(`itrackcycle:last-earning-vehicle:${uid}`) || ''
    } catch (error) {
      console.error('Read remembered earning vehicle failed:', error)
      return ''
    }
  })
  const [lastVehicleDetails, setLastVehicleDetails] = useState(() =>
    page === 'vehicles' && uid
      ? readRememberedVehicleDetails(uid)
      : { vehicleType: '', brand: '', model: '', fuelType: '' },
  )
  const [lastRecordValues, setLastRecordValues] = useState(() =>
    ['expenses', 'fuel'].includes(page) && uid
      ? readRememberedRecordValues(uid, page)
      : {},
  )
  const [search, setSearch] = useState('')
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingRecord, setEditingRecord] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [deletingId, setDeletingId] = useState('')
  const [formError, setFormError] = useState('')
  const [pageError, setPageError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [fuelValues, setFuelValues] = useState({ liters: '', pricePerLiter: '', totalCost: '' })
  const lastFuelInput = useRef('')
  const [dateFilter, setDateFilter] = useState('all')
  const [filterDate, setFilterDate] = useState(todayInManila)
  const [filterStartDate, setFilterStartDate] = useState('')
  const [filterEndDate, setFilterEndDate] = useState('')
  const [activeFilter, setActiveFilter] = useState('all')
  const [fuelTypeFilter, setFuelTypeFilter] = useState('all')
  const [vehicleFilter, setVehicleFilter] = useState('all')
  const [vehicleTypeFilter, setVehicleTypeFilter] = useState('all')
  const [amountMin, setAmountMin] = useState('')
  const [amountMax, setAmountMax] = useState('')
  const [litersMin, setLitersMin] = useState('')
  const [litersMax, setLitersMax] = useState('')
  const [startingPointFilter, setStartingPointFilter] = useState('')
  const [destinationFilter, setDestinationFilter] = useState('')
  const [expenseCategoryFilter, setExpenseCategoryFilter] = useState('all')
  const [expenseAmountMin, setExpenseAmountMin] = useState('')
  const [expenseAmountMax, setExpenseAmountMax] = useState('')
  const fields = useMemo(
    () => fieldDefinitions(page, vehicles, editingRecord),
    [editingRecord, page, vehicles],
  )
  const columns = useMemo(() => recordColumns(page, vehicles), [page, vehicles])
  const title = translate(page === 'fuel' ? 'Fuel log' : page.charAt(0).toUpperCase() + page.slice(1), language)
  const collection = page === 'fuel' ? 'fuelRecords' : page
  const filteredRecords = useMemo(() => {
    const query = search.trim().toLowerCase()
    const range = dateFilter === 'all'
      ? { start: '', end: '' }
      : getPeriodRange(dateFilter, {
          date: filterDate,
          startDate: filterStartDate,
          endDate: filterEndDate,
        })
    return [...records]
      .filter((record) => {
        if (!query) return true
        return [
          ...Object.values(record),
          record.startingPoint,
          record.destination,
          record.source,
          vehicles.find((vehicle) => vehicle.id === record.vehicleId)?.vehicleType,
        ].some((value) => String(value ?? '').toLowerCase().includes(query))
      })
      .filter((record) => {
        if (page === 'vehicles') return true
        const recordDate = record.date || dateFromTimestamp(record.createdAt)
        return (!range.start || recordDate >= range.start) &&
          (!range.end || recordDate <= range.end)
      })
      .filter((record) => page !== 'expenses' || expenseCategoryFilter === 'all' || record.category === expenseCategoryFilter)
      .filter((record) => page !== 'expenses' || expenseAmountMin === '' || Number(record.amount) >= Number(expenseAmountMin))
      .filter((record) => page !== 'expenses' || expenseAmountMax === '' || Number(record.amount) <= Number(expenseAmountMax))
      .filter((record) => page !== 'vehicles' || activeFilter === 'all' ||
        (activeFilter === 'active' ? record.isActive !== false : record.isActive === false))
      .filter((record) => page !== 'vehicles' || fuelTypeFilter === 'all' || record.fuelType === fuelTypeFilter)
      .filter((record) => page !== 'fuel' || vehicleFilter === 'all' || record.vehicleId === vehicleFilter)
      .filter((record) => page !== 'earnings' || vehicleTypeFilter === 'all' ||
        vehicles.find((vehicle) => vehicle.id === record.vehicleId)?.vehicleType === vehicleTypeFilter)
      .filter((record) => page !== 'earnings' || !startingPointFilter.trim() ||
        String(record.startingPoint || record.source || '').toLowerCase().includes(startingPointFilter.trim().toLowerCase()))
      .filter((record) => page !== 'earnings' || !destinationFilter.trim() ||
        String(record.destination || '').toLowerCase().includes(destinationFilter.trim().toLowerCase()))
      .filter((record) => page !== 'earnings' || amountMin === '' || Number(record.amount) >= Number(amountMin))
      .filter((record) => page !== 'earnings' || amountMax === '' || Number(record.amount) <= Number(amountMax))
      .filter((record) => page !== 'fuel' || litersMin === '' || Number(record.liters) >= Number(litersMin))
      .filter((record) => page !== 'fuel' || litersMax === '' || Number(record.liters) <= Number(litersMax))
      .sort(compareRecordsNewestFirst)
  }, [
    activeFilter, amountMax, amountMin, dateFilter, destinationFilter,
    expenseAmountMax, expenseAmountMin, expenseCategoryFilter, filterDate,
    filterEndDate, filterStartDate, fuelTypeFilter, litersMax, litersMin, page,
    records, search, startingPointFilter, vehicleFilter, vehicleTypeFilter, vehicles,
  ])

  function openForm(record = null) {
    setEditingRecord(record)
    setFormError('')
    setPageError('')
    setSuccessMessage('')
    if (page === 'fuel') {
      const liters = Number(record?.liters)
      const price = Number(record?.pricePerLiter)
      const totalCost = Number(record?.totalCost)
      const defaults = record ? {} : lastRecordValues
      setFuelValues({
        liters: record?.liters == null ? defaults.liters || '' : String(record.liters),
        pricePerLiter: record?.pricePerLiter == null ? defaults.pricePerLiter || '' : String(record.pricePerLiter),
        totalCost: record?.totalCost == null
          ? defaults.totalCost || (
            Number(defaults.liters) > 0 && Number(defaults.pricePerLiter) > 0
              ? String(Math.round(Number(defaults.liters) * Number(defaults.pricePerLiter) * 100) / 100)
              : liters > 0 && price > 0
                ? String(Math.round(liters * price * 100) / 100)
                : ''
          )
          : String(totalCost),
      })
      lastFuelInput.current = ''
    }
    setIsModalOpen(true)
  }

  function closeForm() {
    if (isSubmitting) return
    setIsModalOpen(false)
    setEditingRecord(null)
    setFormError('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setFormError('')
    setPageError('')
    setSuccessMessage('')
    const formData = new FormData(event.currentTarget)
    const data = {}

    for (const field of fields) {
      if (field.type === 'file' || field.type === 'checkbox') continue
      const value = String(formData.get(field.name) || '').trim()
      if (field.type === 'number' && value !== '') {
        data[field.name] = Number(value)
      } else {
        data[field.name] = value
      }
    }

    if (page === 'vehicles') {
      data.isActive = editingRecord ? formData.get('isActive') === 'active' : true
      const plateNumber = String(formData.get('plateNumber') || '').trim()
      const bodyNumber = String(formData.get('bodyNumber') || '').trim()
      const plateNumberChanged = plateNumber !== String(editingRecord?.plateNumber || '').trim()
      const bodyNumberChanged = bodyNumber !== String(editingRecord?.bodyNumber || '').trim()
      const plateProofFile = formData.get('plateProof')
      const bodyNumberProofFile = formData.get('bodyNumberProof')
      const hasPlateProof = plateProofFile instanceof File && plateProofFile.size > 0
      const hasBodyNumberProof = bodyNumberProofFile instanceof File && bodyNumberProofFile.size > 0

      if ((!editingRecord || plateNumberChanged || !editingRecord.plateProofUrl) && !hasPlateProof) {
        setFormError('Upload a clear photo showing the vehicle plate number.')
        return
      }
      if ((!editingRecord || bodyNumberChanged || !editingRecord.bodyNumberProofUrl) && !hasBodyNumberProof) {
        setFormError('Upload a clear photo showing the vehicle body number.')
        return
      }
    }

    const numericFields = page === 'fuel'
      ? ['liters', 'pricePerLiter', 'totalCost']
      : page === 'vehicles'
        ? []
        : ['amount']
    if (numericFields.some((field) => !Number.isFinite(data[field]) || data[field] <= 0)) {
      setFormError('Enter an amount greater than zero for all required number fields.')
      return
    }

    if (page === 'expenses') {
      const receiptFile = formData.get('receipt')
      if (receiptFile instanceof File && receiptFile.size > 0) {
        setIsSubmitting(true)
        try {
          const uploadedImage = await uploadImageToCloudinary(receiptFile)
          data.receiptImage = uploadedImage.secure_url
          data.receiptCloudinaryPublicId = uploadedImage.public_id
        } catch (error) {
          console.error('Receipt upload failed:', error)
          setFormError(translate(error.message || 'Unable to upload the receipt image.', language))
          setIsSubmitting(false)
          return
        }
      } else if (editingRecord) {
        data.receiptImage = editingRecord.receiptImage || ''
        data.receiptCloudinaryPublicId = editingRecord.receiptCloudinaryPublicId || ''
      } else {
        data.receiptImage = ''
        data.receiptCloudinaryPublicId = ''
      }
    }

    setIsSubmitting(true)
    try {
      if (page === 'vehicles') {
        const plateProofFile = formData.get('plateProof')
        const bodyNumberProofFile = formData.get('bodyNumberProof')
        const hasPlateProof = plateProofFile instanceof File && plateProofFile.size > 0
        const hasBodyNumberProof = bodyNumberProofFile instanceof File && bodyNumberProofFile.size > 0
        const plateNumberChanged = data.plateNumber !== String(editingRecord?.plateNumber || '').trim()
        const bodyNumberChanged = data.bodyNumber !== String(editingRecord?.bodyNumber || '').trim()
        const [plateProof, bodyNumberProof] = await Promise.all([
          hasPlateProof ? uploadImageToCloudinary(plateProofFile) : null,
          hasBodyNumberProof ? uploadImageToCloudinary(bodyNumberProofFile) : null,
        ])
        data.plateProofUrl = plateProof?.secure_url || editingRecord?.plateProofUrl || ''
        data.plateProofPublicId = plateProof?.public_id || editingRecord?.plateProofPublicId || ''
        data.bodyNumberProofUrl = bodyNumberProof?.secure_url || editingRecord?.bodyNumberProofUrl || ''
        data.bodyNumberProofPublicId = bodyNumberProof?.public_id || editingRecord?.bodyNumberProofPublicId || ''
        const proofChanged = hasPlateProof || hasBodyNumberProof || plateNumberChanged || bodyNumberChanged
        data.verificationStatus = !editingRecord || proofChanged
          ? 'pending'
          : editingRecord.verificationStatus || 'pending'
        data.verificationNote = editingRecord?.verificationNote || ''
        data.verifiedAt = editingRecord?.verifiedAt || 0
        data.reviewedBy = editingRecord?.reviewedBy || ''
        if (editingRecord) {
          await updateDriverRecord(collection, uid, editingRecord, data)
        } else {
          await addDriverRecord(collection, uid, data)
          const vehicleDetails = {
            vehicleType: data.vehicleType,
            brand: data.brand,
            model: data.model,
            fuelType: data.fuelType,
          }
          setLastVehicleDetails(vehicleDetails)
          try {
            window.localStorage.setItem(
              `itrackcycle:last-vehicle-details:${uid}`,
              JSON.stringify(vehicleDetails),
            )
          } catch (error) {
            console.error('Remember vehicle details failed:', error)
          }
        }
      } else if (page === 'fuel') {
        const linkedExpense = expenses.find(
          (expense) => expense.id === editingRecord?.expenseId,
        )
        await saveFuelRecord(uid, editingRecord, data, linkedExpense)
        if (!editingRecord) {
          const rememberedValues = {
            vehicleId: data.vehicleId,
            liters: data.liters,
            pricePerLiter: data.pricePerLiter,
            totalCost: data.totalCost,
            odometer: data.odometer,
          }
          setLastRecordValues(rememberedValues)
          saveRememberedRecordValues(uid, page, rememberedValues)
        }
      } else if (editingRecord) {
        await updateDriverRecord(collection, uid, editingRecord, data)
      } else {
        await addDriverRecord(collection, uid, data)
        if (page === 'earnings' && data.vehicleId) {
          setLastEarningVehicleId(data.vehicleId)
          try {
            window.localStorage.setItem(`itrackcycle:last-earning-vehicle:${uid}`, data.vehicleId)
          } catch (error) {
            console.error('Remember earning vehicle failed:', error)
          }
        }
        if (page === 'expenses') {
          const rememberedValues = {
            vehicleId: data.vehicleId,
            category: data.category,
            amount: data.amount,
            description: data.description,
          }
          setLastRecordValues(rememberedValues)
          saveRememberedRecordValues(uid, page, rememberedValues)
        }
      }
      setSuccessMessage(translate(editingRecord ? 'Record updated successfully.' : 'Record added successfully.', language))
      setIsModalOpen(false)
      setEditingRecord(null)
    } catch (error) {
      console.error(`${title} save failed:`, error)
      setFormError(translate(errorText(error), language))
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleDelete(record) {
    setPageError('')
    setSuccessMessage('')

    if (page === 'vehicles') {
      if (referenceDataLoading || referenceDataError) {
        setPageError(
          translate(referenceDataError || 'Your transaction records are still loading. Try deleting the vehicle again in a moment.', language),
        )
        return
      }
      const hasLinkedRecord = [...earnings, ...expenses, ...fuelRecords]
        .some((transaction) => transaction.vehicleId === record.id)
      if (hasLinkedRecord) {
        setPageError(translate('This vehicle has linked earnings, expenses, or fuel records. Remove or update those records before deleting the vehicle.', language))
        return
      }
    }

    if (page === 'expenses' && record.category === 'Fuel') {
      setPageError(translate('Fuel expenses are linked to Fuel Log records. Delete them from the Fuel Log to keep totals in sync.', language))
      return
    }

    if (!window.confirm(translate(page === 'fuel'
      ? 'Delete this fuel record and its linked expense? This cannot be undone.'
      : 'Delete this record? This cannot be undone.', language))) {
      return
    }

    setDeletingId(record.id)
    try {
      if (page === 'fuel') {
        await deleteFuelRecord(uid, record, fuelRecords)
      } else {
        await deleteDriverRecord(collection, uid, record)
      }
      setSuccessMessage(translate('Record deleted successfully.', language))
    } catch (error) {
      console.error(`${title} deletion failed:`, error)
      setPageError(translate(errorText(error), language))
    } finally {
      setDeletingId('')
    }
  }

  function handleFieldChange(event) {
    const { name, value } = event.target
    if (page !== 'fuel' || !['liters', 'pricePerLiter', 'totalCost'].includes(name)) return

    setFuelValues((current) => {
      const next = { ...current, [name]: value }
      const liters = Number(next.liters)
      const price = Number(next.pricePerLiter)
      const total = Number(next.totalCost)
      const hasLiters = next.liters !== '' && Number.isFinite(liters) && liters > 0
      const hasPrice = next.pricePerLiter !== '' && Number.isFinite(price) && price > 0
      const hasTotal = next.totalCost !== '' && Number.isFinite(total) && total > 0
      const round = (number, places) => String(Number(number.toFixed(places)))

      if (name === 'liters' && hasLiters) {
        if (hasPrice) {
          next.totalCost = round(liters * price, 2)
        } else if (hasTotal) {
          next.pricePerLiter = round(total / liters, 4)
        }
      } else if (name === 'pricePerLiter' && hasPrice) {
        if (hasLiters) {
          next.totalCost = round(liters * price, 2)
        } else if (hasTotal) {
          next.liters = round(total / price, 3)
        }
      } else if (name === 'totalCost' && hasTotal) {
        if (hasLiters && hasPrice) {
          if (lastFuelInput.current === 'liters') {
            next.pricePerLiter = round(total / liters, 4)
          } else {
            next.liters = round(total / price, 3)
          }
        } else if (hasLiters) {
          next.pricePerLiter = round(total / liters, 4)
        } else if (hasPrice) {
          next.liters = round(total / price, 3)
        }
      }

      return next
    })
    lastFuelInput.current = name
  }

  return (
    <section className="record-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{translate('ITRACKCYCLE WORKSPACE', language)}</p>
          <h1>{title}</h1>
          <p className="page-subtitle">
            {page === 'earnings' && translate('Record, update, and review your ride earnings.', language)}
            {page === 'expenses' && translate('Keep everyday expenses organized and up to date.', language)}
            {page === 'fuel' && translate('Track fuel purchases and keep each purchase linked to one expense.', language)}
            {page === 'vehicles' && translate('Manage the tricycles connected to your account.', language)}
          </p>
        </div>
        <button className="record-add-button" type="button" onClick={() => openForm()}>
          <span aria-hidden="true">+</span> {translate('Add', language)} {translate(page === 'fuel' ? 'fuel record' : page === 'vehicles' ? 'vehicle' : page.slice(0, -1) || 'expense', language)}
        </button>
      </div>

      {page === 'expenses' && (
        <p className="record-hint">
          {translate('Fuel purchases are added and edited in Fuel Log so their linked records stay consistent.', language)}
        </p>
      )}
      {loadError && <FeedbackBanner type="error">{translate(loadError, language)}</FeedbackBanner>}
      {pageError && <FeedbackBanner type="error">{translate(pageError, language)}</FeedbackBanner>}
      {successMessage && <FeedbackBanner>{translate(successMessage, language)}</FeedbackBanner>}

      <div className="record-toolbar record-toolbar-filtered">
        <label className="record-search">
          <span className="sr-only">{translate('Search', language)} {title.toLowerCase()}</span>
          <span aria-hidden="true">⌕</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={`${translate('Search', language)} ${title.toLowerCase()}…`}
          />
        </label>
        {page !== 'expenses' && (
          <div className="record-filters">
            {(page === 'earnings' || page === 'fuel') && (
              <>
                <label className="record-filter-field">
                  {translate('Date', language)}
                  <select value={dateFilter} onChange={(event) => setDateFilter(event.target.value)}>
                    <option value="all">{translate('All dates', language)}</option>
                    <option value="day">{translate('Daily', language)}</option>
                    <option value="week">{translate('This week', language)}</option>
                    <option value="month">{translate('This month', language)}</option>
                    <option value="custom">{translate('Custom range', language)}</option>
                  </select>
                </label>
                {dateFilter === 'custom' ? (
                  <>
                    <label className="record-filter-field">{translate('From', language)}<input type="date" value={filterStartDate} onChange={(event) => setFilterStartDate(event.target.value)} /></label>
                    <label className="record-filter-field">{translate('To', language)}<input type="date" value={filterEndDate} onChange={(event) => setFilterEndDate(event.target.value)} /></label>
                  </>
                ) : dateFilter !== 'all' && (
                  <label className="record-filter-field">{translate('Date', language)}<input type="date" value={filterDate} onChange={(event) => setFilterDate(event.target.value)} /></label>
                )}
              </>
            )}
            {page === 'earnings' && (
              <>
                <label className="record-filter-field">{translate('Starting point', language)}<input type="search" value={startingPointFilter} onChange={(event) => setStartingPointFilter(event.target.value)} /></label>
                <label className="record-filter-field">{translate('Destination', language)}<input type="search" value={destinationFilter} onChange={(event) => setDestinationFilter(event.target.value)} /></label>
                <label className="record-filter-field">
                  {translate('Vehicle type', language)}
                  <select value={vehicleTypeFilter} onChange={(event) => setVehicleTypeFilter(event.target.value)}>
                    <option value="all">{translate('All vehicle types', language)}</option>
                    {[...new Set(vehicles.map((vehicle) => vehicle.vehicleType).filter(Boolean))].sort().map((type) => (
                      <option value={type} key={type}>{type}</option>
                    ))}
                  </select>
                </label>
                <label className="record-filter-field">{translate('Amount from', language)}<input type="number" min="0" step="0.01" value={amountMin} placeholder={translate('e.g. 100', language)} onChange={(event) => setAmountMin(event.target.value)} /></label>
                <label className="record-filter-field">{translate('Amount to', language)}<input type="number" min="0" step="0.01" value={amountMax} placeholder={translate('e.g. 1000', language)} onChange={(event) => setAmountMax(event.target.value)} /></label>
              </>
            )}
            {page === 'fuel' && (
              <>
                <label className="record-filter-field">
                  {translate('Vehicle', language)}
                  <select value={vehicleFilter} onChange={(event) => setVehicleFilter(event.target.value)}>
                    <option value="all">{translate('All vehicles', language)}</option>
                    {vehicles.map((vehicle) => <option value={vehicle.id} key={vehicle.id}>{vehicleLabel(vehicle)}</option>)}
                  </select>
                </label>
                <label className="record-filter-field">{translate('Liters from', language)}<input type="number" min="0" step="0.01" value={litersMin} placeholder={translate('e.g. 5', language)} onChange={(event) => setLitersMin(event.target.value)} /></label>
                <label className="record-filter-field">{translate('Liters to', language)}<input type="number" min="0" step="0.01" value={litersMax} placeholder={translate('e.g. 20', language)} onChange={(event) => setLitersMax(event.target.value)} /></label>
              </>
            )}
            {page === 'vehicles' && (
              <>
                <label className="record-filter-field">
                  {translate('Fuel type', language)}
                  <select value={fuelTypeFilter} onChange={(event) => setFuelTypeFilter(event.target.value)}>
                    <option value="all">{translate('All fuel types', language)}</option>
                    {[...new Set(records.map((record) => record.fuelType).filter(Boolean))].sort().map((type) => (
                      <option value={type} key={type}>{type}</option>
                    ))}
                  </select>
                </label>
                <label className="record-filter-field">
                  {translate('Status', language)}
                  <select value={activeFilter} onChange={(event) => setActiveFilter(event.target.value)}>
                    <option value="all">{translate('All vehicles', language)}</option>
                    <option value="active">{translate('Active', language)}</option>
                    <option value="inactive">{translate('Inactive', language)}</option>
                  </select>
                </label>
              </>
            )}
          </div>
        )}
        {page === 'expenses' && (
          <div className="record-filters">
            <label className="record-filter-field">
              {translate('Date', language)}
              <select value={dateFilter} onChange={(event) => setDateFilter(event.target.value)}>
                <option value="all">{translate('All dates', language)}</option>
                <option value="day">{translate('Daily', language)}</option>
                <option value="week">{translate('This week', language)}</option>
                <option value="month">{translate('This month', language)}</option>
                <option value="custom">{translate('Custom range', language)}</option>
              </select>
            </label>
            {dateFilter === 'custom' ? (
              <>
                <label className="record-filter-field">{translate('From', language)}<input type="date" value={filterStartDate} onChange={(event) => setFilterStartDate(event.target.value)} /></label>
                <label className="record-filter-field">{translate('To', language)}<input type="date" value={filterEndDate} onChange={(event) => setFilterEndDate(event.target.value)} /></label>
              </>
            ) : dateFilter !== 'all' && (
              <label className="record-filter-field">{translate('Date', language)}<input type="date" value={filterDate} onChange={(event) => setFilterDate(event.target.value)} /></label>
            )}
            <label className="record-filter-field">
              {translate('Category', language)}
              <select value={expenseCategoryFilter} onChange={(event) => setExpenseCategoryFilter(event.target.value)}>
                <option value="all">{translate('All categories', language)}</option>
                {[...new Set(records.map((record) => record.category).filter(Boolean))].sort().map((category) => (
                  <option value={category} key={category}>{category}</option>
                ))}
              </select>
            </label>
            <label className="record-filter-field">{translate('Amount from', language)}<input type="number" min="0" step="0.01" value={expenseAmountMin} onChange={(event) => setExpenseAmountMin(event.target.value)} /></label>
            <label className="record-filter-field">{translate('Amount to', language)}<input type="number" min="0" step="0.01" value={expenseAmountMax} onChange={(event) => setExpenseAmountMax(event.target.value)} /></label>
          </div>
        )}
        <span className="record-count">{filteredRecords.length} {translate(filteredRecords.length === 1 ? 'record' : 'records', language)}</span>
      </div>

      <div className="record-table-card">
        {isLoading ? (
          <p className="record-table-state">{translate('Loading your records…', language)}</p>
        ) : filteredRecords.length === 0 ? (
          <div className="record-table-state">
            <strong>{search ? translate('No matching records', language) : `${translate('No', language)} ${title.toLowerCase()} ${translate('yet', language)}`}</strong>
            <span>{search ? translate('Try another search.', language) : translate('Add your first record to get started.', language)}</span>
          </div>
        ) : (
          <ResponsiveDataTable
            columns={columns}
            rows={filteredRecords}
            rowKey={(record) => record.id}
            cardIcon={page}
            renderActions={(record) => {
              const isFuelExpense = page === 'expenses' && record.category === 'Fuel'
              return isFuelExpense ? (
                <span className="linked-record-label">{translate('Manage in Fuel Log', language)}</span>
              ) : (
                <>
                  <button className="record-action-button" type="button" onClick={() => openForm(record)}>
                    {translate('Edit', language)}
                  </button>
                  <button
                    className="record-action-button is-delete"
                    type="button"
                    disabled={deletingId === record.id}
                    onClick={() => handleDelete(record)}
                  >
                    {translate(deletingId === record.id ? 'Deleting…' : 'Delete', language)}
                  </button>
                </>
              )
            }}
          />
        )}
      </div>

      {isModalOpen && createPortal((
        <div
          className="record-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeForm()
          }}
        >
          <section
            className="record-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="record-modal-title"
          >
            <button
              className="record-modal-close"
              type="button"
              aria-label={translate('Close', language)}
              disabled={isSubmitting}
              onClick={closeForm}
            >
              ×
            </button>
            <p className="eyebrow">{translate(editingRecord ? 'UPDATE YOUR RECORD' : 'NEW RECORD', language)}</p>
            <h2 id="record-modal-title">
              {translate(editingRecord ? 'Edit' : 'Add', language)} {translate(page === 'fuel' ? 'fuel record' : page === 'vehicles' ? 'vehicle' : page.slice(0, -1), language)}
            </h2>
            <p className="record-modal-description">
              {page === 'fuel'
                ? translate('Saving fuel will also create or update its linked Fuel expense.', language)
                : translate('Enter the details below, then save your changes.', language)}
            </p>

            {page !== 'vehicles' && !editingRecord && vehicles.filter((vehicle) => vehicle.isActive !== false).length === 0 && (
              <FeedbackBanner type="error" className="record-modal-feedback">
                {translate('Add an active vehicle before recording', language)} {title.toLowerCase()}.
              </FeedbackBanner>
            )}

            <form className="record-form" onSubmit={handleSubmit}>
              <div className={`record-fields-grid${page === 'vehicles' && editingRecord ? ' vehicle-record-fields-grid' : ''}`}>
                {fields.map((field) => {
                  const id = `record-field-${field.name}`
                  const value = getDefaultValue(
                    field,
                    editingRecord,
                    page,
                    lastEarningVehicleId,
                    vehicles,
                    lastVehicleDetails,
                    lastRecordValues,
                  )
                  if (field.type === 'file') {
                    const proofUrl = editingRecord?.[field.name === 'plateProof' ? 'plateProofUrl' : 'bodyNumberProofUrl']
                    return (
                      <div className="record-field" key={field.name}>
                        <label htmlFor={id}>
                          <span>{translate(field.label, language)}{field.required && <i aria-hidden="true"> *</i>}</span>
                        </label>
                        {proofUrl && (
                          <a className="vehicle-proof-current" href={proofUrl} target="_blank" rel="noreferrer">
                            {translate('View current proof photo', language)}
                          </a>
                        )}
                        <input
                          id={id}
                          name={field.name}
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          required={field.required}
                        />
                        <small>{translate('JPG, PNG, or WebP; maximum 5 MB.', language)}</small>
                      </div>
                    )
                  }
                  return (
                    <label
                      className={`record-field${field.type === 'textarea' ? ' is-wide' : ''}${field.className ? ` ${field.className}` : ''}`}
                      htmlFor={id}
                      key={field.name}
                    >
                      <span>{translate(field.label, language)}{field.required && <i aria-hidden="true"> *</i>}</span>
                      {field.type === 'select' ? (
                        <select
                          id={id}
                          name={field.name}
                          defaultValue={field.name === 'vehicleId' ? value : value}
                          required={field.required}
                        >
                          <option value="" disabled>
                            {field.name === 'vehicleId' && field.options.length === 0
                              ? translate('No active vehicles', language)
                              : `${translate('Select', language)} ${translate(field.label, language).toLowerCase()}`}
                          </option>
                          {field.options.map((option) => (
                            <option key={option.value} value={option.value}>{translate(option.label, language)}</option>
                          ))}
                        </select>
                      ) : field.type === 'textarea' ? (
                        <textarea
                          id={id}
                          name={field.name}
                          defaultValue={value}
                          placeholder={field.placeholder ? translate(field.placeholder, language) : undefined}
                          rows="3"
                          required={field.required}
                        />
                      ) : field.type === 'checkbox' ? (
                        <span className="record-checkbox">
                          <input
                            id={id}
                            name={field.name}
                            type="checkbox"
                            defaultChecked={Boolean(value)}
                          />
                          <span>{translate('Available for new records', language)}</span>
                        </span>
                      ) : (
                        <input
                          id={id}
                          name={field.name}
                          type={field.type}
                          placeholder={field.placeholder ? translate(field.placeholder, language) : undefined}
                          defaultValue={page === 'fuel' && Object.hasOwn(fuelValues, field.name) ? undefined : value}
                          value={page === 'fuel' && Object.hasOwn(fuelValues, field.name) ? fuelValues[field.name] : undefined}
                          min={field.min}
                          step={field.step}
                          accept={field.type === 'file' ? 'image/*' : undefined}
                          required={field.required}
                          onChange={handleFieldChange}
                        />
                      )}
                    </label>
                  )
                })}
              </div>
              {formError && <FeedbackBanner type="error" className="record-modal-feedback">{translate(formError, language)}</FeedbackBanner>}
              <div className="record-form-actions">
                <button className="record-cancel-button" type="button" disabled={isSubmitting} onClick={closeForm}>
                  {translate('Cancel', language)}
                </button>
                <button className="record-save-button" type="submit" disabled={isSubmitting}>
                  {translate(isSubmitting ? 'Saving…' : editingRecord ? 'Save changes' : 'Add record', language)}
                </button>
              </div>
            </form>
          </section>
        </div>
      ), document.body)}
    </section>
  )
}
