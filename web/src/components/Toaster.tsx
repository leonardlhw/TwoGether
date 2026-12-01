import { useToast } from '../lib/toast'

/** Where showToast() messages appear (with an Undo button when there is one). Mounted once, in the shell. */
export function Toaster() {
  const toast = useToast()
  if (!toast) return null
  return (
    <div key={toast.id} className="undo-toast app-toast" role="status">
      <span>{toast.text}</span>
      {toast.action && (
        <button className="link-button" onClick={toast.action.run}>
          {toast.action.label}
        </button>
      )}
    </div>
  )
}
