import { useEffect, useRef, useState } from 'react'
import { onIdTokenChanged, signOut } from 'firebase/auth'
import { ref, update } from 'firebase/database'
import { useLocation, useNavigate } from 'react-router-dom'
import logo from './assets/iTrackCycle-logo.png'
import CreateAccountPage from './components/CreateAccountPage.jsx'
import DriverProfilePage from './components/DriverProfilePage.jsx'
import DriverRecordPage from './components/DriverRecordPage.jsx'
import LoginPage from './components/LoginPage.jsx'
import AdminPortal from './components/AdminPortal.jsx'
import NotificationsPage from './components/NotificationsPage.jsx'
import NotificationPopover from './components/NotificationPopover.jsx'
import ReportsPage from './components/ReportsPage.jsx'
import SettingsPage from './components/SettingsPage.jsx'
import AboutPage from './components/AboutPage.jsx'
import AnalyzePage from './components/AnalyzePage.jsx'
import AssistantChat from './components/AssistantChat.jsx'
import useDriverRecords from './hooks/useDriverRecords.js'
import useDriverProfile from './hooks/useDriverProfile.js'
import useDriverSettings from './hooks/useDriverSettings.js'
import useDriverNotifications from './hooks/useDriverNotifications.js'
import { translate, useLanguage } from './LanguageContext.jsx'
import { auth, realtimeDatabase } from './firebase.js'
import { ensureUserAccount } from './services/driverAccount.js'
import './App.css'

const navigation = [
  { id: 'overview', label: 'Overview', icon: 'overview', group: 'workspace' },
  { id: 'earnings', label: 'Earnings', icon: 'earnings', group: 'workspace' },
  { id: 'expenses', label: 'Expenses', icon: 'expenses', group: 'workspace' },
  { id: 'fuel', label: 'Fuel log', icon: 'fuel', group: 'workspace' },
  { id: 'vehicles', label: 'My vehicles', icon: 'vehicles', group: 'workspace' },
  { id: 'analyze', label: 'Analyze', icon: 'analyze', group: 'workspace' },
  { id: 'profile', label: 'My profile', icon: 'profile', group: 'account' },
  { id: 'reports', label: 'Reports', icon: 'reports', group: 'workspace' },
  { id: 'settings', label: 'Settings', icon: 'settings', group: 'account' },
  { id: 'about', label: 'About iTrackCycle', icon: 'about', group: 'account' },
]

const iconPaths = {
  overview: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </>
  ),
  earnings: (
    <>
      <path d="M3 17 9 11l4 4 8-9" />
      <path d="M15 6h6v6" />
    </>
  ),
  expenses: (
    <>
      <rect x="3" y="5" width="18" height="15" rx="2" />
      <path d="M3 10h18M7 15h4" />
    </>
  ),
  fuel: (
    <>
      <path d="M6 21V4a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v17" />
      <path d="M6 13h10M9 6h4M16 8l3 2v7a2 2 0 0 0 4 0v-5l-2-2" />
      <path d="M4 21h14" />
    </>
  ),
  vehicles: (
    <>
      <path d="M5 17h14l1-6-2-5H7l-2 5-1 6Z" />
      <path d="M4 13h16M7 17v2m10-2v2" />
      <circle cx="7.5" cy="14.5" r=".5" />
      <circle cx="16.5" cy="14.5" r=".5" />
    </>
  ),
  reports: (
    <>
      <path d="M5 3h10l4 4v14H5z" />
      <path d="M14 3v5h5M8 13h8m-8 4h8" />
    </>
  ),
  analyze: (
    <>
      <path d="M4 19V5m0 14h16" />
      <path d="m7 15 4-4 3 2 5-6" />
    </>
  ),
  notifications: (
    <>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
      <path d="M10 21h4" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.7-1.4-2.4L7.3 15a8 8 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.7 1.4 2.4-1.4 1.1a8 8 0 0 1-.1 2Z" />
    </>
  ),
  logout: (
    <>
      <path d="M10 17l5-5-5-5M15 12H3" />
      <path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" />
    </>
  ),
  profile: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M5 21a7 7 0 0 1 14 0" />
    </>
  ),
  about: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5m0-8h.01" />
    </>
  ),
  arrowUpRight: (
    <>
      <path d="M7 17 17 7M8 7h9v9" />
    </>
  ),
}

function Icon({ name, size = 20 }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {iconPaths[name]}
    </svg>
  )
}

function NavigationLinks({ activePage, onNavigate, language }) {
  return (
    <>
      <div className="nav-group">
        <p className="nav-heading">{translate('WORKSPACE', language)}</p>
        {navigation
          .filter((item) => item.group === 'workspace')
          .map((item) => (
            <button
              className={`nav-link${activePage === item.id ? ' is-active' : ''}`}
              key={item.id}
              type="button"
              title={translate(item.label, language)}
              aria-label={translate(item.label, language)}
              onClick={() => onNavigate(item.id)}
              aria-current={activePage === item.id ? 'page' : undefined}
            >
              <Icon name={item.icon} />
              <span>{translate(item.label, language)}</span>
            </button>
          ))}
      </div>
      <div className="nav-group">
        <p className="nav-heading">{translate('ACCOUNT', language)}</p>
        {navigation
          .filter((item) => item.group === 'account')
          .map((item) => (
            <button
              className={`nav-link${activePage === item.id ? ' is-active' : ''}`}
              key={item.id}
              type="button"
              title={translate(item.label, language)}
              aria-label={translate(item.label, language)}
              onClick={() => onNavigate(item.id)}
              aria-current={activePage === item.id ? 'page' : undefined}
            >
              <Icon name={item.icon} />
              <span>{translate(item.label, language)}</span>
            </button>
          ))}
      </div>
    </>
  )
}

function MetricCard({ label, icon, tone, value, caption, destination, actionLabel, onNavigate }) {
  return (
    <article className="metric-card">
      <div className="metric-card-top">
        <span>{label}</span>
        <span className={`metric-icon ${tone}`}>
          <Icon name={icon} size={19} />
        </span>
      </div>
      <p className="metric-value">{value}</p>
      <p className="metric-caption">{caption}</p>
      <button
        type="button"
        className="overview-card-action"
        aria-label={actionLabel}
        onClick={() => onNavigate(destination.page)}
      >
        <Icon name="arrowUpRight" size={17} />
      </button>
    </article>
  )
}

function EmptyPanel({ icon, title, description }) {
  return (
    <div className="empty-panel">
      <span className="empty-icon">
        <Icon name={icon} size={22} />
      </span>
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
  )
}

function EarningsChart({ earnings, today, money, language }) {
  const todayDate = new Date(`${today}T00:00:00Z`)
  const weekday = todayDate.getUTCDay()
  const mondayOffset = weekday === 0 ? -6 : 1 - weekday
  const weekStart = new Date(todayDate)
  weekStart.setUTCDate(weekStart.getUTCDate() + mondayOffset)
  const formatter = new Intl.DateTimeFormat(language === 'fil' ? 'fil-PH' : 'en-PH', {
    weekday: 'short',
    timeZone: 'UTC',
  })
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(weekStart)
    date.setUTCDate(weekStart.getUTCDate() + index)
    const key = date.toISOString().slice(0, 10)
    const amount = earnings
      .filter((record) => record.date === key)
      .reduce((sum, record) => sum + (Number(record.amount) || 0), 0)
    return { key, label: formatter.format(date), amount }
  })
  const total = days.reduce((sum, day) => sum + day.amount, 0)
  const maxAmount = Math.max(...days.map((day) => day.amount), 1)
  const magnitude = 10 ** Math.floor(Math.log10(maxAmount))
  const axisMaximum = Math.ceil(maxAmount / magnitude) * magnitude
  const chart = { width: 700, height: 250, left: 70, right: 20, top: 20, bottom: 38 }
  const plotWidth = chart.width - chart.left - chart.right
  const plotHeight = chart.height - chart.top - chart.bottom
  const points = days.map((day, index) => ({
    ...day,
    x: chart.left + (plotWidth * index) / (days.length - 1),
    y: chart.top + plotHeight * (1 - day.amount / axisMaximum),
  }))
  const line = points.map(({ x, y }) => `${x},${y}`).join(' ')
  const compactMoney = (value) => new Intl.NumberFormat('en-PH', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value)

  return (
    <div className="earnings-chart">
      <div className="earnings-chart-summary">
        <span>{translate('This week', language)}</span>
        <strong>{money(total)}</strong>
      </div>
      <svg
        className="earnings-chart-svg"
        viewBox={`0 0 ${chart.width} ${chart.height}`}
        role="img"
        aria-label={`${translate('Daily earnings this week', language)}. ${money(total)}.`}
      >
        <title>{translate('Daily earnings this week', language)}</title>
        <desc>{translate('Line chart showing earnings for each day from Monday through Sunday.', language)}</desc>
        {[0, 1, 2, 3, 4].map((tick) => {
          const value = (axisMaximum * tick) / 4
          const y = chart.top + plotHeight * (1 - tick / 4)
          return (
            <g key={tick}>
              <line className="earnings-chart-gridline" x1={chart.left} x2={chart.width - chart.right} y1={y} y2={y} />
              <text className="earnings-chart-axis-label" x={chart.left - 10} y={y + 4} textAnchor="end">
                {compactMoney(value)}
              </text>
            </g>
          )
        })}
        <polyline className="earnings-chart-line" points={line} />
        {points.map((point) => (
          <g key={point.key}>
            <circle className="earnings-chart-point" cx={point.x} cy={point.y} r="5">
              <title>{`${point.label}: ${money(point.amount)}`}</title>
            </circle>
            <text className="earnings-chart-day-label" x={point.x} y={chart.height - 11} textAnchor="middle">
              {point.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  )
}

function Overview({ earnings, expenses, fuelRecords, isLoading, errors, language, onNavigate }) {
  const date = new Intl.DateTimeFormat(language === 'fil' ? 'fil-PH' : 'en-PH', {
    dateStyle: 'full',
    timeZone: 'Asia/Manila',
  }).format(new Date())
  const dateParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const dateValues = Object.fromEntries(dateParts.map(({ type, value }) => [type, value]))
  const today = `${dateValues.year}-${dateValues.month}-${dateValues.day}`
  const money = (amount) =>
    new Intl.NumberFormat('en-PH', {
      style: 'currency',
      currency: 'PHP',
      maximumFractionDigits: 2,
    }).format(amount)
  const sumAmount = (records) =>
    records.reduce((sum, record) => sum + (Number(record.amount) || 0), 0)
  const todaysEarnings = earnings.filter((record) => record.date === today)
  const todaysExpenses = expenses.filter((record) => record.date === today)
  const fuelSpending = todaysExpenses
    .filter((record) => record.category === 'Fuel')
    .reduce((sum, record) => sum + (Number(record.amount) || 0), 0)
  const todayEarningsTotal = sumAmount(todaysEarnings)
  const todayExpensesTotal = sumAmount(todaysExpenses)
  const recentItems = [
    ...earnings.map((record) => ({
      id: `earning-${record.id}`,
      label: [record.startingPoint || record.source, record.destination].filter(Boolean).join(' → ') || 'Earning',
      type: 'Earning',
      date: record.date,
      amount: Number(record.amount) || 0,
      positive: true,
    })),
    ...expenses.map((record) => ({
      id: `expense-${record.id}`,
      label: record.description || record.category || 'Expense',
      type: record.category || 'Expense',
      date: record.date,
      amount: Number(record.amount) || 0,
      positive: false,
    })),
  ]
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
    .slice(0, 5)

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">{translate('YOUR DAY, MADE CLEARER', language)}</p>
          <h1>{translate('Overview', language)}</h1>
          <p className="page-subtitle">{translate('A simple view of your rides and your income.', language)}</p>
        </div>
        <div className="date-chip">{date}</div>
      </div>

      <section className="metrics-grid" aria-label={translate('Financial summary', language)}>
        <MetricCard label={translate('Today’s earnings', language)} icon="earnings" tone="blue" value={money(todayEarningsTotal)} caption={`${todaysEarnings.length} ${translate('earning records', language)}`} destination={{ page: 'earnings' }} actionLabel={translate('Go to Earnings', language)} onNavigate={onNavigate} />
        <MetricCard label={translate('Today’s expenses', language)} icon="expenses" tone="amber" value={money(todayExpensesTotal)} caption={`${todaysExpenses.length} ${translate('expense records', language)}`} destination={{ page: 'expenses' }} actionLabel={translate('Go to Expenses', language)} onNavigate={onNavigate} />
        <MetricCard label={translate('Today’s net income', language)} icon="reports" tone="green" value={money(todayEarningsTotal - todayExpensesTotal)} caption={translate('Earnings minus expenses', language)} destination={{ page: 'reports' }} actionLabel={translate('Go to Reports', language)} onNavigate={onNavigate} />
        <MetricCard label={translate('Fuel spending', language)} icon="fuel" tone="violet" value={money(fuelSpending)} caption={`${fuelRecords.filter((record) => record.date === today).length} ${translate('fuel records', language)}`} destination={{ page: 'fuel' }} actionLabel={translate('Go to Fuel log', language)} onNavigate={onNavigate} />
      </section>
      {isLoading && <p className="record-alert" role="status">{translate('Loading your financial records…', language)}</p>}
      {errors.map((error) => <p className="record-alert is-error" key={error}>{error}</p>)}

      <section className="overview-grid" aria-label={translate('Dashboard details', language)}>
        <article className="content-card earnings-card">
          <div className="card-heading">
            <div>
              <h2>{translate('Earnings overview', language)}</h2>
              <p>{translate('Your daily earnings this week.', language)}</p>
            </div>
          </div>
          <EarningsChart earnings={earnings} today={today} money={money} language={language} />
        </article>

        <article className="content-card activity-card">
          <div className="card-heading">
            <div>
              <h2>{translate('Recent activity', language)}</h2>
              <p>{translate('Your latest earnings and expenses.', language)}</p>
            </div>
          </div>
          {recentItems.length ? (
            <div className="recent-list">
              {recentItems.map((item) => (
                <div className="recent-row" key={item.id}>
                  <span className={`recent-mark${item.positive ? ' is-positive' : ''}`}>
                    {item.positive ? '+' : '−'}
                  </span>
                  <span className="recent-copy">
                    <strong>{item.label}</strong>
                    <small>{translate(item.type, language)} · {formatRecentDate(item.date, language)}</small>
                  </span>
                  <strong className={`recent-amount${item.positive ? ' is-positive' : ''}`}>
                    {item.positive ? '+' : '−'}{money(item.amount)}
                  </strong>
                </div>
              ))}
            </div>
          ) : (
            <EmptyPanel
              icon="reports"
              title={translate('Your activity will appear here', language)}
              description={translate('Add an earning or expense to see recent activity.', language)}
            />
          )}
        </article>
      </section>
    </>
  )
}

function formatRecentDate(value, language) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value ?? ''))) return translate('Date unavailable', language)
  return new Intl.DateTimeFormat(language === 'fil' ? 'fil-PH' : 'en-PH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(`${value}T00:00:00+08:00`))
}

function App() {
  const location = useLocation()
  const navigate = useNavigate()
  const { language, setLanguage } = useLanguage()
  const [user, setUser] = useState(null)
  const [accountRole, setAccountRole] = useState(null)
  const [isAuthReady, setIsAuthReady] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const [accountSetupError, setAccountSetupError] = useState('')
  const initializedUid = useRef('')
  const earningsState = useDriverRecords(user?.uid, 'earnings')
  const expensesState = useDriverRecords(user?.uid, 'expenses')
  const fuelState = useDriverRecords(user?.uid, 'fuelRecords')
  const vehiclesState = useDriverRecords(user?.uid, 'vehicles')
  const profileState = useDriverProfile(user?.uid)
  const settingsState = useDriverSettings(user?.uid)
  const notificationsState = useDriverNotifications(user?.uid)
  const activePage = location.pathname.slice(1) || 'overview'
  const driverDisplayName =
    `${profileState.profile.firstName || ''} ${profileState.profile.lastName || ''}`.trim() ||
    user?.displayName ||
    translate('Driver account', language)

  useEffect(() => {
    if (!user) {
      setLanguage('en')
      document.documentElement.dataset.theme = 'light'
      document.documentElement.style.colorScheme = 'light'
      return
    }
    if (!settingsState.isLoading) {
      setLanguage(settingsState.settings.language === 'fil' ? 'fil' : 'en')
      const theme = ['glass', 'dark'].includes(settingsState.settings.theme)
        ? settingsState.settings.theme
        : 'light'
      document.documentElement.dataset.theme = theme
      document.documentElement.style.colorScheme = theme === 'dark' ? 'dark' : 'light'
    }
  }, [setLanguage, settingsState.isLoading, settingsState.settings.language, settingsState.settings.theme, user])

  useEffect(() => {
    document.documentElement.lang = language === 'fil' ? 'fil' : 'en'
  }, [language])

  useEffect(() => {
    const unsubscribe = onIdTokenChanged(
      auth,
      (currentUser) => {
        setUser(currentUser)
        setAccountRole(null)
        if (!currentUser) setAccountSetupError('')
        setIsAuthReady(true)
      },
      (error) => {
        console.error('Firebase authentication state check failed:', error)
        setLogoutError('Unable to verify your sign-in status. Refresh the page and try again.')
        setIsAuthReady(true)
      },
    )
    return unsubscribe
  }, [])

  useEffect(() => {
    if (!isAuthReady) return
    const isAuthPath = ['/login', '/create-account'].includes(location.pathname)
    if (!user && !auth.currentUser && !isAuthPath) {
      navigate('/login', { replace: true })
    } else if (isAuthPath) {
      return
    } else if (user && accountRole) {
      if (accountRole === 'admin') {
        if (!location.pathname.startsWith('/admin')) navigate('/admin', { replace: true })
      } else if (location.pathname.startsWith('/admin')) {
        navigate('/overview', { replace: true })
      } else if (
        location.pathname !== '/notifications' &&
        !navigation.some((item) => `/${item.id}` === location.pathname)
      ) {
        navigate('/overview', { replace: true })
      }
    }
  }, [accountRole, isAuthReady, location.pathname, navigate, user])

  useEffect(() => {
    if (!user) {
      initializedUid.current = ''
      return undefined
    }

    if (['/login', '/create-account'].includes(location.pathname)) {
      return undefined
    }

    if (initializedUid.current === user.uid) return undefined
    initializedUid.current = user.uid

    ensureUserAccount(user)
      .then((role) => {
        if (auth.currentUser?.uid === user.uid) setAccountRole(role)
        if (auth.currentUser?.uid === user.uid) setAccountSetupError('')
      })
      .catch((error) => {
        console.error('Signed-in account initialization failed:', error)
        if (auth.currentUser?.uid !== user.uid) return
        initializedUid.current = ''
        setAccountRole('error')
        setAccountSetupError(
          `Unable to initialize your Realtime Database account for UID ${user.uid}. Check database rules and sign in again. ${error.message}`,
        )
      })
    return undefined
  }, [location.pathname, user])

  async function navigateTo(page) {
    setMobileNavOpen(false)
    setLogoutError('')
    navigate(`/${page}`)
  }

  async function saveTheme(theme) {
    await update(ref(realtimeDatabase), { [`userSettings/${user.uid}/theme`]: theme })
  }

  async function handleSignOut() {
    setLogoutError('')
    try {
      await signOut(auth)
    } catch (error) {
      console.error('Firebase sign-out failed:', error)
      setLogoutError('Unable to sign out. Please try again.')
    }
  }

  if (!isAuthReady) {
    return     <main className="auth-status">{translate('Checking your sign-in status…', language)}</main>
  }

  if (['/login', '/create-account'].includes(location.pathname)) {
    return location.pathname === '/create-account'
      ? <CreateAccountPage />
      : <LoginPage />
  }

  if (!user) {
    return <LoginPage />
  }

  if (!accountRole || accountRole === 'error') {
    return (
      <main className="auth-status">
        {accountRole === 'error'
          ? accountSetupError || translate('Unable to load your account role.', language)
          : translate('Loading your account…', language)}
      </main>
    )
  }

  if (accountRole === 'admin') {
    return (
      <AdminPortal
        user={user}
        onSignOut={handleSignOut}
        theme={settingsState.settings.theme}
        onThemeChange={saveTheme}
        settings={settingsState.settings}
        settingsLoading={settingsState.isLoading}
        settingsError={settingsState.error}
      />
    )
  }

  return (
    <div className={`app-shell${sidebarCollapsed ? ' is-sidebar-collapsed' : ''}`}>
      {mobileNavOpen && (
        <button
          aria-label="Close navigation menu"
          className="sidebar-backdrop"
          onClick={() => setMobileNavOpen(false)}
          type="button"
        />
      )}

      <aside id="app-sidebar" className={`sidebar${mobileNavOpen ? ' is-open' : ''}`}>
        <a
          className="brand"
          href="#overview"
          onClick={(event) => {
            event.preventDefault()
            navigateTo('overview')
          }}
        >
          <img src={logo} alt="" className="brand-logo" />
          <span className="brand-copy">
            <strong>iTrackCycle</strong>
            <span>Every ride. Every expense. Every earnings.</span>
          </span>
        </a>

        <nav className="sidebar-nav" aria-label="Main navigation">
          <NavigationLinks activePage={activePage} onNavigate={navigateTo} language={language} />
        </nav>

        <div className="sidebar-footer">
          <button
            className="avatar-placeholder"
            type="button"
            aria-label={translate('Open your profile', language)}
            onClick={() => navigateTo('profile')}
          >
            {profileState.profile.profileImage ? (
              <img src={profileState.profile.profileImage} alt="" />
            ) : (
              <Icon name="profile" size={18} />
            )}
          </button>
          <span className="profile-copy">
            <strong>{driverDisplayName}</strong>
            <span>{user.email}</span>
          </span>
          <button
            className="sign-out-button"
            type="button"
            aria-label={translate('Sign out', language)}
            title={translate('Sign out', language)}
            onClick={handleSignOut}
          >
            <Icon name="logout" size={17} />
          </button>
        </div>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <button
            className="sidebar-collapse-toggle"
            type="button"
            aria-label={translate(sidebarCollapsed ? 'Expand navigation' : 'Collapse navigation', language)}
            title={translate(sidebarCollapsed ? 'Expand navigation' : 'Collapse navigation', language)}
            aria-controls="app-sidebar"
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
            aria-label={translate(mobileNavOpen ? 'Close menu' : 'Open menu', language)}
            aria-expanded={mobileNavOpen}
            onClick={() => setMobileNavOpen((isOpen) => !isOpen)}
          >
            <span />
            <span />
            <span />
          </button>
          <div className="mobile-brand">
            <img src={logo} alt="" />
            <strong>iTrackCycle</strong>
          </div>
          <div className="topbar-right">
            <span className="topbar-status">
              <span className="status-dot" />
              {translate('Your daily companion', language)}
            </span>
            <NotificationPopover
              uid={user.uid}
              notifications={notificationsState.notifications}
              isLoading={notificationsState.isLoading}
              loadError={notificationsState.error}
              onViewAll={() => navigateTo('notifications')}
            />
            <button
              className="topbar-avatar"
              type="button"
              aria-label={translate('Open your profile', language)}
              onClick={() => navigateTo('profile')}
            >
              {profileState.profile.profileImage ? (
                <img src={profileState.profile.profileImage} alt="" />
              ) : (
                <Icon name="profile" size={17} />
              )}
            </button>
          </div>
        </header>

        <main className="main-content">
          <div key={activePage} className="app-page-transition">
          {logoutError && <p className="record-alert is-error" role="alert">{logoutError}</p>}
          {accountSetupError && (
            <p className="record-alert is-error" role="alert">{accountSetupError}</p>
          )}
          {activePage === 'overview' ? (
            <Overview
              earnings={earningsState.records}
              expenses={expensesState.records}
              fuelRecords={fuelState.records}
              vehicles={vehiclesState.records}
              isLoading={earningsState.isLoading || expensesState.isLoading || fuelState.isLoading || vehiclesState.isLoading}
              errors={[earningsState.error, expensesState.error, fuelState.error, vehiclesState.error].filter(Boolean)}
              language={language}
              onNavigate={navigateTo}
            />
          ) : ['earnings', 'expenses', 'fuel', 'vehicles'].includes(activePage) ? (
            <DriverRecordPage
              page={activePage}
              uid={user.uid}
              records={
                activePage === 'earnings'
                  ? earningsState.records
                  : activePage === 'expenses'
                    ? expensesState.records
                    : activePage === 'fuel'
                      ? fuelState.records
                      : vehiclesState.records
              }
              vehicles={vehiclesState.records}
              earnings={earningsState.records}
              expenses={expensesState.records}
              fuelRecords={fuelState.records}
              isLoading={
                activePage === 'earnings'
                  ? earningsState.isLoading
                  : activePage === 'expenses'
                    ? expensesState.isLoading
                    : activePage === 'fuel'
                      ? fuelState.isLoading
                      : vehiclesState.isLoading
              }
              loadError={
                activePage === 'earnings'
                  ? earningsState.error
                  : activePage === 'expenses'
                    ? expensesState.error
                    : activePage === 'fuel'
                      ? fuelState.error
                      : vehiclesState.error
              }
              referenceDataLoading={
                activePage === 'vehicles' &&
                (earningsState.isLoading || expensesState.isLoading || fuelState.isLoading)
              }
              referenceDataError={
                activePage === 'vehicles'
                  ? [earningsState.error, expensesState.error, fuelState.error]
                    .filter(Boolean)
                    .join(' ')
                  : ''
              }
            />
          ) : activePage === 'profile' ? (
            <DriverProfilePage
              uid={user.uid}
              user={user}
              profile={profileState.profile}
              vehicles={vehiclesState.records}
              isVehiclesLoading={vehiclesState.isLoading}
              vehiclesError={vehiclesState.error}
              isLoading={profileState.isLoading}
              loadError={profileState.error}
            />
          ) : activePage === 'reports' ? (
            <ReportsPage
              earnings={earningsState.records}
              expenses={expensesState.records}
              fuelRecords={fuelState.records}
              isLoading={earningsState.isLoading || expensesState.isLoading || fuelState.isLoading}
              errors={[earningsState.error, expensesState.error, fuelState.error].filter(Boolean)}
            />
          ) : activePage === 'analyze' ? (
            <AnalyzePage
              earnings={earningsState.records}
              expenses={expensesState.records}
              fuelRecords={fuelState.records}
              vehicles={vehiclesState.records}
              isLoading={earningsState.isLoading || expensesState.isLoading || fuelState.isLoading || vehiclesState.isLoading}
              errors={[earningsState.error, expensesState.error, fuelState.error, vehiclesState.error].filter(Boolean)}
            />
          ) : activePage === 'notifications' ? (
            <NotificationsPage
              uid={user.uid}
              notifications={notificationsState.notifications}
              isLoading={notificationsState.isLoading}
              loadError={notificationsState.error}
            />
          ) : activePage === 'settings' ? (
            <SettingsPage
              uid={user.uid}
              settings={settingsState.settings}
              isLoading={settingsState.isLoading}
              loadError={settingsState.error}
              onThemeChange={saveTheme}
            />
          ) : activePage === 'about' ? (
            <AboutPage />
          ) : (
            <Overview
              earnings={earningsState.records}
              expenses={expensesState.records}
              fuelRecords={fuelState.records}
              isLoading={earningsState.isLoading || expensesState.isLoading || fuelState.isLoading}
              errors={[earningsState.error, expensesState.error, fuelState.error].filter(Boolean)}
              language={language}
            />
          )}
          </div>
          <footer className="app-footer">
            <span>iTrackCycle</span>
            <span>{translate('Helping you keep every ride on track.', language)}</span>
            <a href="mailto:itrackcycle@gmail.com?subject=iTrackCycle%20Support">{translate('Contact support', language)}</a>
          </footer>
        </main>
      </div>
      <AssistantChat
        earnings={earningsState.records}
        expenses={expensesState.records}
        fuelRecords={fuelState.records}
        vehicles={vehiclesState.records}
        isLoading={earningsState.isLoading || expensesState.isLoading || fuelState.isLoading || vehiclesState.isLoading}
        errors={[earningsState.error, expensesState.error, fuelState.error, vehiclesState.error].filter(Boolean)}
        language={language}
      />
    </div>
  )
}

export default App
