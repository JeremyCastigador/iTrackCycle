import { useEffect, useRef, useState } from 'react'
import { translate } from '../LanguageContext.jsx'
import { dateFromTimestamp, getPeriodRange } from '../utils/reportDates.js'

const moneyFormat = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  maximumFractionDigits: 2,
})

function recordDate(record) {
  return record.date || dateFromTimestamp(record.createdAt)
}

function dateFromQuestion(question) {
  const isoMatch = question.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/)
  let year
  let month
  let day

  if (isoMatch) {
    [, year, month, day] = isoMatch
  } else {
    const monthNames = 'january february march april may june july august september october november december'.split(' ')
    const monthPattern = monthNames.map((name) => `${name.slice(0, 3)}\\w*`).join('|')
    const monthFirst = question.match(new RegExp(`\\b(${monthPattern})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?[,]?\\s+(\\d{4})\\b`, 'i'))
    const dayFirst = question.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${monthPattern})\\.?[,]?\\s+(\\d{4})\\b`, 'i'))
    const match = monthFirst || dayFirst
    if (!match) return ''

    if (monthFirst) {
      month = String(monthNames.findIndex((name) => name.startsWith(match[1].toLowerCase().slice(0, 3))) + 1)
      day = match[2]
      year = match[3]
    } else {
      day = match[1]
      month = String(monthNames.findIndex((name) => name.startsWith(match[2].toLowerCase().slice(0, 3))) + 1)
      year = match[3]
    }
  }

  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))
  if (
    date.getUTCFullYear() !== Number(year) ||
    date.getUTCMonth() !== Number(month) - 1 ||
    date.getUTCDate() !== Number(day)
  ) return ''

  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function formatQuestionDate(value, language) {
  return new Intl.DateTimeFormat(language === 'fil' ? 'fil-PH' : 'en-PH', {
    dateStyle: 'medium',
    timeZone: 'Asia/Manila',
  }).format(new Date(`${value}T00:00:00+08:00`))
}

function periodForQuestion(question) {
  if (/\b(this week|weekly|week|linggo)\b/.test(question)) return 'week'
  if (/\b(this month|monthly|month|buwan)\b/.test(question)) return 'month'
  if (/\b(all time|overall|lifetime|total|ever|kabuuan|lahat)\b/.test(question)) return 'all'
  return 'day'
}

function answerQuestion(question, { earnings, expenses, fuelRecords, vehicles, language }) {
  const normalized = question.toLowerCase().replace(/[’']/g, '')
  const explicitDate = dateFromQuestion(normalized)
  const period = periodForQuestion(normalized)
  const range = explicitDate
    ? { start: explicitDate, end: explicitDate }
    : getPeriodRange(period)
  const matchesPeriod = (record) => {
    const date = recordDate(record)
    return (!range.start || date >= range.start) && (!range.end || date <= range.end)
  }
  const isFilipino = language === 'fil'
  const periodLabel = explicitDate
    ? formatQuestionDate(explicitDate, language)
    : period === 'week'
    ? translate('this week', language)
    : period === 'month'
      ? translate('this month', language)
      : period === 'all'
        ? translate('all time', language)
        : translate('today', language)

  if (/\b(help|what can you do|commands|tulong|ano ang kaya)\b/.test(normalized)) {
    return translate('Ask me about your earnings, expenses, net income, or fuel spending. You can ask for today, this week, this month, or all time.', language)
  }

  if (/\b(developer|developer info|who made|who built|creator|sino gumawa|developer ba)\b/.test(normalized)) {
    return translate(
      'iTrackCycle was developed by Jeremy Karl M. Castigador, a BS Information Technology student at Bulacan State University. The project is a web application developed with React.js, JavaScript, Firebase, Tailwind CSS, and Cloudinary.',
      language,
    )
  }

  if (/\b(what is itrackcycle|about itrackcycle|what does itrackcycle do|project purpose|purpose of this app)\b/.test(normalized)) {
    return translate(
      'iTrackCycle is a web-based tricycle management and financial tracking system that helps Filipino tricycle drivers record earnings, expenses, fuel consumption, vehicle information, and financial reports.',
      language,
    )
  }

  let records
  let label
  if (/\b(net|profit|take home|natira|netong kita)\b/.test(normalized)) {
    const earningTotal = earnings.filter(matchesPeriod).reduce((sum, record) => sum + (Number(record.amount) || 0), 0)
    const expenseTotal = expenses.filter(matchesPeriod).reduce((sum, record) => sum + (Number(record.amount) || 0), 0)
    return isFilipino
      ? `Ang netong kita mo ${periodLabel} ay ${moneyFormat.format(earningTotal - expenseTotal)} (kita bawas gastos).`
      : `Your net income ${periodLabel} is ${moneyFormat.format(earningTotal - expenseTotal)} (earnings minus expenses).`
  }
  if (/\b(fuel|gas|gasoline|gasolina|petrol)\b/.test(normalized)) {
    records = fuelRecords.filter(matchesPeriod)
    if (explicitDate && /\b(log|logs|record|records|tala)\b/.test(normalized)) {
      if (!records.length) {
        return isFilipino
          ? `Walang fuel log noong ${periodLabel}.`
          : `There are no fuel logs for ${periodLabel}.`
      }

      const entries = records.map((record) => {
        const vehicle = vehicles.find((item) => item.id === record.vehicleId)
        const vehicleLabel = vehicle?.plateNumber || vehicle?.bodyNumber || ''
        const liters = Number(record.liters)
        const cost = Number(record.totalCost) || 0
        return `${Number.isFinite(liters) ? `${liters.toFixed(2)} L` : ''}${vehicleLabel ? ` · ${vehicleLabel}` : ''} · ${moneyFormat.format(cost)}`
      })
      return isFilipino
        ? `Mga fuel log noong ${periodLabel}: ${entries.join('; ')}.`
        : `Fuel logs for ${periodLabel}: ${entries.join('; ')}.`
    }
    label = isFilipino ? 'gastos sa gasolina' : 'fuel spending'
  } else if (/\b(expense|expenses|spending|spent|cost|gastos|gumastos)\b/.test(normalized)) {
    records = expenses.filter(matchesPeriod)
    label = isFilipino ? 'mga gastos' : 'expenses'
  } else if (/\b(earning|earnings|income|kita|kinita|made|make)\b/.test(normalized)) {
    records = earnings.filter(matchesPeriod)
    label = isFilipino ? 'kita' : 'earnings'
  } else {
    return translate('I can help with earnings, expenses, net income, and fuel spending. Try asking “What are my earnings today?”', language)
  }

  const amount = records.reduce((sum, record) => {
    const value = label.includes('fuel') || label.includes('gasolina')
      ? record.totalCost
      : record.amount
    return sum + (Number(value) || 0)
  }, 0)
  return isFilipino
    ? `Ang ${label} mo ${periodLabel} ay ${moneyFormat.format(amount)} mula sa ${records.length} ${records.length === 1 ? 'tala' : 'tala'}.`
    : `Your ${label} ${periodLabel} ${records.length ? `total ${moneyFormat.format(amount)} across ${records.length} ${records.length === 1 ? 'record' : 'records'}` : `are ${moneyFormat.format(amount)} with no records`}.`
}

function RobotIcon({ size = 22 }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v2m-7 4h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Z" />
      <circle cx="8.5" cy="13" r="1" />
      <circle cx="15.5" cy="13" r="1" />
      <path d="M9 17h6M2 12v4m20-4v4" />
    </svg>
  )
}

export default function AssistantChat({ earnings, expenses, fuelRecords, vehicles, isLoading, errors, language }) {
  const [isOpen, setIsOpen] = useState(false)
  const [messages, setMessages] = useState([])
  const messageListRef = useRef(null)
  const questionInputRef = useRef(null)
  const messageSequence = useRef(0)

  useEffect(() => {
    if (isOpen) messageListRef.current?.scrollTo({ top: messageListRef.current.scrollHeight, behavior: 'smooth' })
  }, [isOpen, messages])

  function sendQuestion(text) {
    const value = text.trim()
    if (!value) return
    const userMessage = { id: `${++messageSequence.current}-user`, role: 'user', text: value }
    let response
    if (isLoading) {
      response = translate('Your records are still loading. Please try again in a moment.', language)
    } else if (errors.length) {
      response = translate('I cannot access your records right now. Please check the error shown on the page and try again.', language)
    } else {
      response = answerQuestion(value, { earnings, expenses, fuelRecords, vehicles, language })
    }
    setMessages((current) => [
      ...current,
      userMessage,
      { id: `${++messageSequence.current}-assistant`, role: 'assistant', text: response },
    ])
  }

  function handleSubmit(event) {
    event.preventDefault()
    const input = questionInputRef.current
    if (!input) return
    sendQuestion(input.value)
    input.value = ''
  }

  const quickQuestions = [
    translate('Today’s earnings', language),
    translate('Today’s expenses', language),
    translate('Today’s net income', language),
    translate('Fuel spending today', language),
  ]

  return (
    <div className={`assistant-chat${isOpen ? ' is-open' : ''}`}>
      {isOpen && (
        <section className="assistant-panel" aria-label={translate('iTrackCycle Assistant', language)} aria-live="polite">
          <header className="assistant-header">
            <span className="assistant-avatar"><RobotIcon /></span>
            <div>
              <strong>{translate('iTrackCycle Assistant', language)}</strong>
              <small>{translate('Answers using your saved records', language)}</small>
            </div>
            <button type="button" className="assistant-close" aria-label={translate('Close assistant', language)} onClick={() => setIsOpen(false)}>×</button>
          </header>
          <div className="assistant-messages" ref={messageListRef} role="log" aria-label={translate('Chat messages', language)}>
            {!messages.length && (
              <div className="assistant-welcome">
                <p>{translate('Hi! I can help summarize your saved earnings, expenses, net income, and fuel spending.', language)}</p>
                <small>{translate('Your records stay in your account. No external AI service is used.', language)}</small>
                <div className="assistant-prompts">
                  {quickQuestions.map((prompt) => (
                    <button type="button" key={prompt} onClick={() => sendQuestion(prompt)}>{prompt}</button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((message) => (
              <p className={`assistant-message is-${message.role}`} key={message.id}>{message.text}</p>
            ))}
          </div>
          <form className="assistant-form" onSubmit={handleSubmit}>
            <label className="sr-only" htmlFor="assistant-question">{translate('Ask about your records', language)}</label>
            <input
              id="assistant-question"
              ref={questionInputRef}
              type="text"
              placeholder={translate('Ask about your records…', language)}
            />
            <button type="submit" aria-label={translate('Send message', language)}>
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="m22 2-7 20-4-9-9-4 20-7ZM22 2 11 13" />
              </svg>
            </button>
          </form>
          <p className="assistant-development-note">
            {translate('AI assistant is still in development.', language)}
          </p>
        </section>
      )}
      <button
        type="button"
        className="assistant-launcher"
        aria-label={translate(isOpen ? 'Close assistant' : 'Open assistant', language)}
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
      >
        <RobotIcon size={25} />
      </button>
    </div>
  )
}
