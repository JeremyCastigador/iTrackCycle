import { useState } from 'react'
import { ref, update } from 'firebase/database'
import { realtimeDatabase } from '../firebase.js'
import { translate, useLanguage } from '../LanguageContext.jsx'
import FeedbackBanner from './FeedbackBanner.jsx'
import { withDriverNotification } from '../services/driverNotifications.js'

const preferenceFields = [
  { key: 'earningsReminders', label: 'Earnings reminders', description: 'Reminders related to recording your earnings.' },
  { key: 'expenseReminders', label: 'Expense reminders', description: 'Reminders related to tracking your expenses.' },
  { key: 'systemNotifications', label: 'Account updates', description: 'Important account and system notifications.' },
]

export default function SettingsPage({
  uid,
  settings,
  isLoading,
  loadError,
  onThemeChange,
  notifyOnPreferenceChange = true,
}) {
  const { language, setLanguage } = useLanguage()
  const [savingKey, setSavingKey] = useState('')
  const [saveError, setSaveError] = useState('')
  const [saveNotice, setSaveNotice] = useState('')

  async function updatePreference(key, value) {
    setSaveError('')
    setSaveNotice('')
    setSavingKey(key)
    try {
      const changes = { [`userSettings/${uid}/notificationPreferences/${key}`]: value }
      await update(ref(realtimeDatabase), notifyOnPreferenceChange
        ? withDriverNotification(changes, uid, {
            title: 'Settings updated',
            message: `${preferenceFields.find((field) => field.key === key)?.label || 'A preference'} was ${value ? 'enabled' : 'disabled'}.`,
          })
        : changes)
      setSaveNotice('Your notification settings were saved.')
    } catch (error) {
      console.error('Save notification preference failed:', error)
      setSaveError(`${translate('Unable to save this setting.', language)} ${error.message}`)
    } finally {
      setSavingKey('')
    }
  }

  async function updateLanguage(value) {
    setSaveError('')
    setSaveNotice('')
    setSavingKey('language')
    try {
      await update(ref(realtimeDatabase), { [`userSettings/${uid}/language`]: value })
      setLanguage(value)
      setSaveNotice('Your language preference was saved.')
    } catch (error) {
      console.error('Save language preference failed:', error)
      setSaveError(`${translate('Unable to save this setting.', language)} ${error.message}`)
    } finally {
      setSavingKey('')
    }
  }

  async function updateTheme(value) {
    setSaveError('')
    setSaveNotice('')
    setSavingKey('theme')
    try {
      await onThemeChange(value)
      setSaveNotice('Your appearance preference was saved.')
    } catch (error) {
      console.error('Save appearance preference failed:', error)
      setSaveError(`${translate('Unable to save this setting.', language)} ${error.message}`)
    } finally {
      setSavingKey('')
    }
  }

  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="eyebrow">{translate('ACCOUNT', language)}</p>
          <h1>{translate('Settings', language)}</h1>
          <p className="page-subtitle">{translate('Choose which in-app updates you want to receive.', language)}</p>
        </div>
      </div>
      {loadError && <FeedbackBanner type="error">{translate(loadError, language)}</FeedbackBanner>}
      <article className="content-card settings-card">
        <div className="card-heading">
          <div><h2>{translate('Notification preferences', language)}</h2><p>{translate('Changes are saved to your account as you make them.', language)}</p></div>
        </div>
        {isLoading ? <p className="record-table-state">{translate('Loading settings…', language)}</p> : (
          <>
            <label className="settings-language-option">
              <span>
                <strong>{translate('Appearance', language)}</strong>
                <small>{translate('Choose the visual style for your account.', language)}</small>
              </span>
              <select
                value={['glass', 'dark'].includes(settings.theme) ? settings.theme : 'light'}
                disabled={Boolean(savingKey) || Boolean(loadError)}
                onChange={(event) => updateTheme(event.target.value)}
                aria-label={translate('Appearance', language)}
              >
                <option value="light">{translate('Light (default)', language)}</option>
                <option value="glass">{translate('Glassmorphism', language)}</option>
                <option value="dark">{translate('Dark mode', language)}</option>
              </select>
            </label>
            <label className="settings-language-option">
              <span>
                <strong>{translate('Language', language)}</strong>
                <small>{translate('Choose your preferred language for iTrackCycle.', language)}</small>
              </span>
              <select
                value={settings.language === 'fil' ? 'fil' : 'en'}
                disabled={Boolean(savingKey) || Boolean(loadError)}
                onChange={(event) => updateLanguage(event.target.value)}
                aria-label={translate('Language', language)}
              >
                <option value="en">English</option>
                <option value="fil">Filipino</option>
              </select>
            </label>
            <div className="settings-options">
              {preferenceFields.map(({ key, label, description }) => (
              <label className="settings-option" key={key}>
                <span>
                  <strong>{translate(label, language)}</strong>
                  <small>{translate(description, language)}</small>
                </span>
                <input
                  type="checkbox"
                  checked={settings.notificationPreferences[key] !== false}
                  disabled={Boolean(savingKey) || Boolean(loadError)}
                  onChange={(event) => updatePreference(key, event.target.checked)}
                  aria-label={translate(label, language)}
                />
              </label>
              ))}
            </div>
          </>
        )}
        {saveError && <FeedbackBanner type="error" className="settings-feedback">{translate(saveError, language)}</FeedbackBanner>}
        {saveNotice && <FeedbackBanner className="settings-feedback">{translate(saveNotice, language)}</FeedbackBanner>}
      </article>
      <p className="settings-note">{translate('Transaction amounts are recorded and displayed in Philippine pesos (PHP).', language)}</p>
    </section>
  )
}
