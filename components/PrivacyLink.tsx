'use client'

import { useTranslation } from 'react-i18next'
import { PRIVACY_URL } from '@/lib/site'

/** Link to the privacy policy; renders nothing when this build has none configured. */
export default function PrivacyLink() {
  const { t } = useTranslation()
  if (!PRIVACY_URL) return null
  return (
    <a href={PRIVACY_URL} target="_blank" rel="noopener noreferrer" style={{ color: 'inherit', textDecoration: 'underline' }}>
      {t('share.privacyPolicy')}
    </a>
  )
}
