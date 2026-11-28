import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material'

export default function ConfirmDialog({ open, title, children, pending, error, onClose, onConfirm }) {
  return <Dialog open={open} onClose={pending ? undefined : onClose} aria-labelledby="admin-confirm-title" fullWidth maxWidth="sm">
    <DialogTitle id="admin-confirm-title">{title}</DialogTitle><DialogContent>{children}<div aria-live="polite">{error && <Alert severity="error">{error.message}</Alert>}</div></DialogContent>
    <DialogActions><Button autoFocus disabled={pending} onClick={onClose}>Cancel</Button><Button variant="contained" disabled={pending} onClick={onConfirm}>{pending ? 'Saving…' : 'Confirm'}</Button></DialogActions>
  </Dialog>
}
