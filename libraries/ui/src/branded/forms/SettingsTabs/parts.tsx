import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Button } from '@cardinalapps/branding/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@cardinalapps/branding/dialog'
import { Icon, DotsThreeIcon } from '@cardinalapps/branding/icon'
import { Input } from '@cardinalapps/branding/input'
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@cardinalapps/branding/menu'
import { focusRing } from '@cardinalapps/ui/shell/Layout'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import strings from './i18n'

export const iconButton = `flex size-[2.75rem] shrink-0 cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-(length:--cb-type-title-font-size) text-text-soft transition-colors duration-fast ease-standard hover:bg-surface-hover hover:text-text disabled:cursor-not-allowed disabled:text-disabled disabled:hover:bg-transparent motion-reduce:transition-none ${focusRing}`

/*
  A row's secondary action (reset, remove): out of sight at rest, shown while the row is hovered
  or holds focus, and always on a touch screen. It stays in the tab order throughout.
*/
export const onRowReveal = 'opacity-0 group-hover/row:opacity-100 group-focus-within/row:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100 transition-opacity duration-fast ease-standard motion-reduce:transition-none'

export type MoreAction = {
  id: string,
  label: string,
  onSelect: () => void,
  disabled?: boolean,
}

// The few things to do to a theme or a shortcut set, behind one button.
export const MoreMenu = ({ label, actions, testId }: { label: string, actions: MoreAction[], testId: string }) => (
  <Menu>
    <MenuTrigger aria-label={label} data-testid={testId} className={iconButton}>
      <Icon icon={DotsThreeIcon} />
    </MenuTrigger>
    <MenuContent align="end" data-testid={`${testId}-menu`} className="[&_[data-slot=menu-item]]:py-2xs [&_[data-slot=menu-item]]:type-body-s">
      {actions.map((action) => (
        <MenuItem key={action.id} disabled={action.disabled} onClick={action.onSelect} data-testid={`${testId}-${action.id}`}>
          {action.label}
        </MenuItem>
      ))}
    </MenuContent>
  </Menu>
)

// A new name for a theme or a shortcut set: the current one to edit, Save and Cancel.
export const RenameDialog = ({ title, name, maxLength, onSave, onClose, testId }: {
  title: string,
  // The name to start from; null while the dialog is closed.
  name: string | null,
  maxLength: number,
  onSave: (name: string) => void,
  onClose: () => void,
  testId: string,
}) => {
  const t = useStrings(strings)
  const [draft, setDraft] = useState(name ?? '')

  useEffect(() => {
    if (name !== null) {
      setDraft(name)
    }
  }, [name])

  const save = () => {
    if (draft.trim()) {
      onSave(draft)
    }
  }

  return (
    <Dialog open={name !== null} onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent data-testid={testId}>
        <DialogTitle>{title}</DialogTitle>
        <form
          className="flex flex-col gap-s"
          onSubmit={(event) => {
            event.preventDefault()
            save()
          }}
        >
          <Input
            label={t('settings.theme.name')}
            value={draft}
            maxLength={maxLength}
            onChange={(event) => setDraft(event.target.value)}
            data-testid={`${testId}-input`}
            autoFocus
          />
          <DialogFooter>
            <Button type="button" intent="ghost" onClick={onClose}>{t('settings.cancel')}</Button>
            <Button type="submit" intent="secondary" disabled={!draft.trim()} data-testid={`${testId}-save`}>{t('settings.save')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// "Delete <name>?", with the consequence and a destructive confirm.
export const ConfirmDelete = ({ open, title, message, onConfirm, onClose, testId }: {
  open: boolean,
  title: ReactNode,
  message: ReactNode,
  onConfirm: () => void,
  onClose: () => void,
  testId: string,
}) => {
  const t = useStrings(strings)

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose() }}>
      <DialogContent data-testid={testId}>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription className="text-text-soft">{message}</DialogDescription>
        <DialogFooter>
          <Button type="button" intent="ghost" onClick={onClose} autoFocus>{t('settings.cancel')}</Button>
          <Button
            type="button"
            intent="danger"
            data-testid={`${testId}-confirm`}
            onClick={() => {
              onConfirm()
              onClose()
            }}
          >
            {t('settings.delete')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
