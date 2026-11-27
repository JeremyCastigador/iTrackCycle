import { useEffect, useState } from 'react'
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithPopup,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth'
import { useNavigate } from 'react-router-dom'
import logo from '../assets/iTrackCycle-logo.png'
import googleIcon from '../assets/google-Icon.png'
import { auth } from '../firebase.js'
import { ensureUserAccount } from '../services/driverAccount.js'
import { translate, useLanguage } from '../LanguageContext.jsx'
import './AuthScreen.css'

const googleProvider = new GoogleAuthProvider()

function PasswordVisibilityToggle({ isVisible, onToggle, language }) {
  return (
    <button
      className="password-visibility-toggle"
      type="button"
      aria-label={translate(isVisible ? 'Hide password' : 'Show password', language)}
      aria-pressed={isVisible}
      onClick={onToggle}
    >
      {isVisible ? (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 12s3.5-7 9-7 9 7 9 7-3.5 7-9 7-9-7-9-7Z" />
          <circle cx="12" cy="12" r="2.5" />
        </svg>
      ) : (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2.5 12s3.5-7 9.5-7c1.5 0 2.9.4 4.1 1.1M21.5 12s-3.5 7-9.5 7c-1.5 0-2.9-.4-4.1-1.1" />
          <path d="M14.1 14.1a3 3 0 0 1-4.2-4.2" />
          <path d="m3 3 18 18" />
        </svg>
      )}
    </button>
  )
}

function authErrorMessage(error) {
  const messages = {
    'auth/email-already-in-use': 'An account already uses this email. Try signing in.',
    'auth/invalid-credential': 'That email and password combination was not recognized.',
    'auth/invalid-email': 'Enter a valid email address.',
    'auth/too-many-requests': 'Too many attempts. Please wait a moment and try again.',
    'auth/weak-password': 'Choose a password with at least 6 characters.',
    'auth/network-request-failed': 'Connection failed. Check your internet and try again.',
    'auth/requires-recent-login': 'For security, sign in again before changing your email address.',
    'auth/popup-closed-by-user': 'The Google sign-in window was closed before you finished.',
    'auth/popup-blocked': 'Your browser blocked the Google sign-in window. Allow popups and try again.',
    'auth/cancelled-popup-request': 'A Google sign-in window is already open.',
  }
  return messages[error.code] || error.message || 'Unable to continue. Please try again.'
}

export default function AuthScreen({ mode = 'login' }) {
  const navigate = useNavigate()
  const { language } = useLanguage()
  const isRegistering = mode === 'register'
  const [isResettingPassword, setIsResettingPassword] = useState(false)
  const [isPasswordVisible, setIsPasswordVisible] = useState(false)
  const [isConfirmPasswordVisible, setIsConfirmPasswordVisible] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    const currentUser = auth.currentUser
    if (!currentUser) return undefined

    let active = true
    ensureUserAccount(currentUser)
      .then((role) => {
        if (active) navigate(role === 'admin' ? '/admin' : '/overview', { replace: true })
      })
      .catch((error) => {
        console.error('Signed-in account initialization failed:', error)
        if (active) navigate('/overview', { replace: true })
      })

    return () => {
      active = false
    }
  }, [navigate])

  async function finishAuthentication(user, name) {
    try {
      const role = await ensureUserAccount(user, name)
      navigate(role === 'admin' ? '/admin' : '/overview', { replace: true })
    } catch (error) {
      console.error('Signed-in account initialization failed:', error)
      await signOut(auth)
      throw new Error(
        `Your sign-in succeeded, but your account could not be initialized. Check your connection and Firebase database rules, then try again. ${error.message}`,
        { cause: error },
      )
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setErrorMessage('')
    setNotice('')

    const formData = new FormData(event.currentTarget)
    const email = String(formData.get('email') || '').trim()
    const password = String(formData.get('password') || '')
    const confirmPassword = String(formData.get('confirmPassword') || '')

    if (isRegistering && password !== confirmPassword) {
      setErrorMessage('Passwords do not match.')
      return
    }

    setIsSubmitting(true)

    try {
      if (isResettingPassword) {
        await sendPasswordResetEmail(auth, email)
        setNotice('Password reset instructions have been sent to your email.')
        setIsResettingPassword(false)
        return
      }

      if (isRegistering) {
        const firstName = String(formData.get('firstName') || '').trim()
        const lastName = String(formData.get('lastName') || '').trim()
        const credential = await createUserWithEmailAndPassword(auth, email, password)
        const displayName = `${firstName} ${lastName}`.trim()
        await updateProfile(credential.user, { displayName })
        await finishAuthentication(credential.user, { firstName, lastName })
      } else {
        const credential = await signInWithEmailAndPassword(auth, email, password)
        await finishAuthentication(credential.user)
      }
    } catch (error) {
      console.error('Authentication action failed:', error)
      setErrorMessage(authErrorMessage(error))
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleGoogleSignIn() {
    setErrorMessage('')
    setNotice('')
    setIsSubmitting(true)
    try {
      const credential = await signInWithPopup(auth, googleProvider)
      await finishAuthentication(credential.user)
    } catch (error) {
      console.error('Google authentication failed:', error)
      setErrorMessage(authErrorMessage(error))
    } finally {
      setIsSubmitting(false)
    }
  }

  function changeMode(mode) {
    if (mode === 'register') navigate('/create-account')
    else navigate('/login')
    setIsResettingPassword(mode === 'reset')
    setErrorMessage('')
    setNotice('')
  }

  const title = isResettingPassword
    ? 'Reset your password'
    : isRegistering
      ? 'Create your account'
      : 'Welcome back'

  return (
    <main className="auth-page">
      <section
        key={`${mode}-${isResettingPassword ? 'reset' : 'auth'}`}
        className="auth-card"
        aria-labelledby="auth-title"
      >
        <div className="auth-brand">
          <img src={logo} alt="" />
          <span>
            <strong>iTrackCycle</strong>
            <small>Every ride. Every expense. Every earnings.</small>
          </span>
        </div>
        <p className="auth-eyebrow">YOUR WORK, ON TRACK</p>
        <h1 id="auth-title">{translate(title, language)}</h1>
        <p className="auth-description">
        {translate(isResettingPassword
            ? 'We’ll email you a link to reset your password.'
            : isRegistering
              ? 'Create a secure account to keep your driver records in one place.'
            : 'Sign in to manage your earnings, expenses, and rides.', language)}
        </p>

        <form className="auth-form" onSubmit={handleSubmit}>
          {isRegistering && (
            <div className="auth-name-fields">
              <label>
                {translate('First name', language)}
                <input autoComplete="given-name" name="firstName" placeholder={translate('e.g. Juan', language)} required />
              </label>
              <label>
                {translate('Last name', language)}
                <input autoComplete="family-name" name="lastName" placeholder={translate('e.g. Dela Cruz', language)} required />
              </label>
            </div>
          )}
          <label>
            {translate('Email address', language)}
            <span className="auth-input-wrap">
              <svg
                className="auth-input-icon"
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="3" y="5" width="18" height="14" rx="2" />
                <path d="m3 7 9 6 9-6" />
              </svg>
              <input
                autoComplete="email"
                name="email"
                type="email"
                required
                placeholder="you@example.com"
              />
            </span>
          </label>
          {!isResettingPassword && (
            <label>
              {translate('Password', language)}
              <span className="auth-input-wrap">
                <svg
                  className="auth-input-icon"
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="4" y="10" width="16" height="11" rx="2" />
                  <path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2" />
                </svg>
                <input
                  autoComplete={isRegistering ? 'new-password' : 'current-password'}
                  aria-label="Password"
                  name="password"
                  type={isPasswordVisible ? 'text' : 'password'}
                  minLength={6}
                  required
                  placeholder={isRegistering ? 'At least 6 characters' : 'Enter your password'}
                />
                <PasswordVisibilityToggle
                  isVisible={isPasswordVisible}
                  onToggle={() => setIsPasswordVisible((visible) => !visible)}
                  language={language}
                />
              </span>
            </label>
          )}
          {isRegistering && (
            <label>
              {translate('Confirm password', language)}
              <span className="auth-input-wrap">
                <svg
                  className="auth-input-icon"
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="4" y="10" width="16" height="11" rx="2" />
                  <path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2" />
                </svg>
                <input
                  autoComplete="new-password"
                  name="confirmPassword"
                  type={isConfirmPasswordVisible ? 'text' : 'password'}
                  minLength={6}
                  required
                  placeholder={translate('Re-enter your password', language)}
                />
                <PasswordVisibilityToggle
                  isVisible={isConfirmPasswordVisible}
                  onToggle={() => setIsConfirmPasswordVisible((visible) => !visible)}
                  language={language}
                />
              </span>
            </label>
          )}

          {errorMessage && (
            <p className="auth-message is-error" role="alert">
              {translate(errorMessage, language)}
            </p>
          )}
          {notice && <p className="auth-message is-success">{translate(notice, language)}</p>}

          <button className="auth-submit" type="submit" disabled={isSubmitting}>
            {isSubmitting
              ? translate('Please wait…', language)
              : isResettingPassword
              ? translate('Send reset link', language)
                : isRegistering
              ? translate('Create account', language)
              : translate('Sign in', language)}
          </button>
        </form>

        {!isResettingPassword && (
          <div className="auth-google-section">
            <div className="auth-divider"><span>{translate('or', language)}</span></div>
            <button
              className="auth-google-button"
              type="button"
              disabled={isSubmitting}
              onClick={handleGoogleSignIn}
            >
              <img className="auth-google-icon" src={googleIcon} alt="" />
              {isSubmitting ? translate('Please wait…', language) : translate(isRegistering ? 'Sign up with Google' : 'Continue with Google', language)}
            </button>
          </div>
        )}

        <div className="auth-links">
          {!isRegistering && !isResettingPassword && (
            <button type="button" onClick={() => changeMode('reset')}>
              {translate('Forgot password?', language)}
            </button>
          )}
          <p>
            {translate(isRegistering ? 'Already have an account?' : 'New to iTrackCycle?', language)}
            <button
              type="button"
              onClick={() => changeMode(isRegistering ? 'login' : 'register')}
            >
              {translate(isRegistering ? 'Sign in' : 'Create account', language)}
            </button>
          </p>
          {isResettingPassword && (
            <button type="button" onClick={() => changeMode('login')}>
              {translate('Back to sign in', language)}
            </button>
          )}
        </div>
        <p className="auth-support">
          {translate('Need help?', language)} <a href="mailto:itrackcycle@gmail.com?subject=iTrackCycle%20Support">{translate('Contact support', language)}</a>
        </p>
      </section>
    </main>
  )
}
