import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { analyticsPromise } from './firebase.js'
import { LanguageProvider } from './LanguageContext.jsx'
import './index.css'
import App from './App.jsx'

analyticsPromise.catch((error) => {
  console.error('Firebase Analytics initialization failed:', error)
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <LanguageProvider>
        <App />
      </LanguageProvider>
    </BrowserRouter>
  </StrictMode>,
)
