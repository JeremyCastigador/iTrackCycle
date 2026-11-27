import { translate, useLanguage } from '../LanguageContext.jsx'

export default function AboutPage() {
  const { language } = useLanguage()
  const t = (text) => translate(text, language)

  return (
    <section className="about-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t('ABOUT THE WEBSITE')}</p>
          <h1>{t('About iTrackCycle')}</h1>
          <p className="page-subtitle">{t('Technology supporting the livelihood of Filipino tricycle drivers.')}</p>
        </div>
      </div>

      <article className="content-card about-intro-card">
        <span className="about-brand-mark" aria-hidden="true">i</span>
        <div>
          <h2>{t('About iTrackCycle')}</h2>
          <p>{t('iTrackCycle is a web-based tricycle management and financial tracking system designed to help Filipino tricycle drivers monitor and manage their daily operations.')}</p>
          <p>{t('The platform provides tools for recording daily earnings, tracking expenses, monitoring fuel consumption, managing vehicle information, and generating financial reports. It helps drivers understand their daily income, expenses, and overall financial performance through an organized and accessible dashboard.')}</p>
          <p>{t('Our goal is to make financial tracking easier, more convenient, and more accessible for tricycle drivers through technology.')}</p>
        </div>
      </article>

      <div className="about-values-grid">
        <article className="content-card about-value-card">
          <span className="about-section-label">{t('Our Mission')}</span>
          <h2>{t('Empowering drivers with simple tools')}</h2>
          <p>{t('To empower tricycle drivers with a simple and reliable digital platform that helps them manage their daily earnings, expenses, and financial activities.')}</p>
        </article>
        <article className="content-card about-value-card">
          <span className="about-section-label">{t('Our Vision')}</span>
          <h2>{t('A more connected local transportation sector')}</h2>
          <p>{t('To contribute to the digital transformation of local transportation by providing practical technology solutions that support the livelihood and financial awareness of Filipino tricycle drivers.')}</p>
        </article>
      </div>

      <article className="content-card about-developer-card">
        <div className="about-developer-heading">
          <span className="about-section-label">{t('Developer Credits')}</span>
          <h2>{t('Developed by')}</h2>
          <p className="about-developer-name">Jeremy Karl M. Castigador</p>
          <p>{t('BS Information Technology Student')}<br />Bulacan State University</p>
        </div>
        <dl className="about-project-details">
          <div><dt>{t('Project')}</dt><dd>iTrackCycle</dd></div>
          <div><dt>{t('Development')}</dt><dd>{t('Web Application Development')}</dd></div>
          <div><dt>{t('Technologies')}</dt><dd>React.js, JavaScript, Firebase, Tailwind CSS, and Cloudinary</dd></div>
        </dl>
        <p className="about-developer-note">{t('Designed and developed with the goal of making everyday financial management easier for Filipino tricycle drivers.')}</p>
      </article>

      <p className="about-copyright">© 2026 iTrackCycle. {t('All Rights Reserved.')}</p>
    </section>
  )
}
