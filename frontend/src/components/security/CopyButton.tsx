// Copy-to-clipboard helper used for secrets and backup codes.
import { useState } from 'react'

interface CopyButtonProps {
  value: string
  label?: string
}

export function CopyButton({ value, label = 'Copy' }: CopyButtonProps) {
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
      {copied ? 'Copied' : label}
    </button>
  )
}
