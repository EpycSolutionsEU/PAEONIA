// Copy-to-clipboard helper used for secrets and backup codes.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

interface CopyButtonProps {
  value: string
  label?: string
}

export function CopyButton({ value, label }: CopyButtonProps) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)

  async function handleCopy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      // The clipboard can be unavailable (permissions, insecure context); the
      // value stays visible so it can still be copied manually.
    }
  }

  return (
    <button type="button" onClick={() => void handleCopy()} className="btn btn-secondary btn-sm">
      {copied ? t('security.copyButton.copied') : (label ?? t('security.copyButton.copy'))}
    </button>
  )
}
