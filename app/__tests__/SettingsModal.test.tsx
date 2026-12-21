import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { SettingsModal } from '../components/SettingsModal'
import { TAB_GROUPS } from '../config/tabs'

function renderModal() {
  const tabOrder = { groups: TAB_GROUPS, moveUp: vi.fn(), moveDown: vi.fn() }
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
      tabOrder={tabOrder}
    />,
  )
  return tabOrder
}

describe('SettingsModal', () => {
  it('moves a menu tab up or down inside its group', () => {
    const tabOrder = renderModal()

    expect(screen.getByText('Volgorde van het menu')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Cloze omhoog' }))
    fireEvent.click(screen.getByRole('button', { name: 'Herschrijver omlaag' }))

    expect(tabOrder.moveUp).toHaveBeenCalledWith('cloze')
    expect(tabOrder.moveDown).toHaveBeenCalledWith('herschrijver')
  })

  it('cannot move the first tab of a group up or the last one down', () => {
    renderModal()

    expect((screen.getByRole('button', { name: 'Quiz omhoog' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Handige links omlaag' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Artikelen omhoog' }) as HTMLButtonElement).disabled).toBe(true)
  })
})
