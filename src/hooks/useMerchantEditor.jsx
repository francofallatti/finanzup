import { useState } from 'react'
import MerchantModal from '../components/merchants/MerchantModal.jsx'
import MerchantTrialModal from '../components/merchants/MerchantTrialModal.jsx'
import { deleteItems, saveItem, updateItem } from '../services/dataStore.js'

// Editing the names of the shops (merchants.json), the same from the settings and from the
// settings of the cards. `merchants` is the list on screen and `setMerchants` takes a change
// to it (`(list) => newList`). Gives what each place needs to draw its own list:
// - `listOpen` / `toggleList`: whether the list is unfolded; saving one leaves it in sight.
// - `openNew()`, `openEdit(merchant)` and `openTrial()`: open its forms; `isOpen` says
//   whether one is open (a modal that holds the list hides meanwhile).
// - `remove(id)`: deletes one; a failure is left in `error`.
// - `modals`: the forms, to render once.
export function useMerchantEditor(merchants, setMerchants) {
  // null, 'merchant' or 'trial', and the one being edited (null for a new one).
  const [open, setOpen] = useState(null)
  const [editing, setEditing] = useState(null)
  const [listOpen, setListOpen] = useState(false)
  const [error, setError] = useState('')
  const close = () => setOpen(null)

  const save = async (merchant) => {
    if (editing) {
      await updateItem('/api/merchants', merchant.id, { name: merchant.name, patterns: merchant.patterns })
      setMerchants((list) => list.map((item) => (item.id === merchant.id ? merchant : item)))
    } else {
      await saveItem('/api/merchants', merchant)
      setMerchants((list) => [...list, merchant])
    }
    setListOpen(true)
    setOpen(null)
  }

  const remove = async (id) => {
    try {
      await deleteItems('/api/merchants', [id])
      setMerchants((list) => list.filter((item) => item.id !== id))
      setError('')
    } catch (removeError) {
      setError(removeError.message)
    }
  }

  const openEdit = (merchant) => {
    setEditing(merchant)
    setOpen('merchant')
  }

  const modals = (
    <>
      {open === 'merchant' && <MerchantModal editing={editing} merchants={merchants} onSubmit={save} onClose={close} />}
      {open === 'trial' && <MerchantTrialModal merchants={merchants} onClose={close} />}
    </>
  )

  return {
    listOpen,
    toggleList: () => setListOpen((shown) => !shown),
    isOpen: open !== null,
    openNew: () => openEdit(null),
    openEdit,
    openTrial: () => setOpen('trial'),
    remove,
    error,
    modals,
  }
}
