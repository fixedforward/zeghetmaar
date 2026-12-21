import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { SettingsModal } from '../components/SettingsModal'
import { TAB_GROUPS } from '../config/tabs'

function renderModal() {
  const tabSettings = { groups: TAB_GROUPS, visibleGroups: TAB_GROUPS, hidden: new Set(['vertaler'] as const), moveUp: vi.fn(), moveDown: vi.fn(), toggleHidden: vi.fn() }
  render(
    <SettingsModal
      isOpen
      open={vi.fn()}
      close={vi.fn()}
      activeModel=""
      setActiveModel={vi.fn()}
      theme="systeem"
      setTheme={vi.fn()}
      session={null}
      onSignIn={vi.fn()}
      onSignOut={vi.fn()}
      tabSettings={tabSettings}
    />,
  )
  return tabSettings
}

describe('SettingsModal', () => {
  it('moves a menu tab up or down inside its group', () => {
    const tabSettings = renderModal()

    fireEvent.click(screen.getByRole('button', { name: 'Afbeeldingen omhoog' }))
    fireEvent.click(screen.getByRole('button', { name: 'Herschrijver omlaag' }))

    expect(tabSettings.moveUp).toHaveBeenCalledWith('afbeeldingen')
    expect(tabSettings.moveDown).toHaveBeenCalledWith('herschrijver')
  })

  it('shows which tabs are hidden and toggles one', () => {
    const tabSettings = renderModal()

    expect((screen.getByRole('checkbox', { name: 'Engels → Nederlands tonen' }) as HTMLInputElement).checked).toBe(false)
    expect((screen.getByRole('checkbox', { name: 'Taaleilanden tonen' }) as HTMLInputElement).checked).toBe(true)

    fireEvent.click(screen.getByRole('checkbox', { name: 'Taaleilanden tonen' }))
    expect(tabSettings.toggleHidden).toHaveBeenCalledWith('taaleilanden')
  })

  it('cannot move the first tab of a group up or the last one down', () => {
    renderModal()

    expect((screen.getByRole('button', { name: 'Taaleilanden omhoog' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Handige links omlaag' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Luisteren omhoog' }) as HTMLButtonElement).disabled).toBe(true)
  })
})
