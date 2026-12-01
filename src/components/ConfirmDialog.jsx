import { useEffect, useRef } from 'react'
import { useLang } from '../i18n.jsx'

// Native modal dialog: Escape cancels, focus stays inside.
export function Dialog({ title, onClose, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const d = ref.current
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
    >
      <h2 id="dialog-title">{title}</h2>
      {children}
    </dialog>
  )
}

export default function ConfirmDialog({ title, text, action, onConfirm, onClose }) {
  const { t } = useLang()
  return (
    <Dialog title={title} onClose={onClose}>
      <p>{text}</p>
      <div className="row end">
        <button type="button" className="secondary" autoFocus onClick={onClose}>
          {t('common.cancel')}
        </button>
        <button type="button" className="danger" onClick={onConfirm}>
          {action}
        </button>
      </div>
    </Dialog>
  )
}
