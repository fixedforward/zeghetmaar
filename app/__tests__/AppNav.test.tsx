import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { BottomNav, SideNav } from '../components/AppNav'
import { TAB_GROUPS, orderTabGroups } from '../config/tabs'
import { visibleTabGroups } from '../hooks/useTabSettings'

const baseProps = (): ComponentProps<typeof SideNav> => ({
  activeTab: 'vandaag',
  groups: TAB_GROUPS,
  doneToday: new Set(['taaleilanden']),
  onSelect: vi.fn(),
  onOpenSettings: vi.fn(),
})

describe('SideNav', () => {
  it('shows every tab under its group heading', () => {
    render(<SideNav {...baseProps()} />)
    for (const heading of ['Oefenen', 'Mijn lijsten', 'Hulpmiddelen']) {
      expect(screen.getByText(heading)).toBeTruthy()
    }
    expect(screen.getByRole('button', { name: /Herschrijver/ })).toBeTruthy()
  })

  it('shows the tabs of a group in my order', () => {
    render(<SideNav {...baseProps()} groups={orderTabGroups(['links', 'herschrijver'])} />)
    const names = screen.getAllByRole('button').map(b => b.textContent)
    expect(names.indexOf('Handige links')).toBeLessThan(names.indexOf('Herschrijver'))
  })

  it('marks the open tab and the goals done today', () => {
    render(<SideNav {...baseProps()} activeTab="taaleilanden" />)
    expect(screen.getByRole('button', { name: /Taaleilanden/ }).getAttribute('aria-current')).toBe('page')
    expect(within(screen.getByRole('button', { name: /Taaleilanden/ })).getByTitle('Vandaag gedaan')).toBeTruthy()
  })
})

describe('BottomNav', () => {
  it('opens the Oefenen sheet and picks a tab from it', () => {
    const props = baseProps()
    render(<BottomNav {...props} />)
    fireEvent.click(screen.getByRole('button', { name: 'Oefenen' }))
    const sheet = screen.getByRole('dialog', { name: 'Oefenen' })
    fireEvent.click(within(sheet).getByRole('button', { name: /Taaleilanden/ }))
    expect(props.onSelect).toHaveBeenCalledWith('taaleilanden')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('puts the other groups and Instellingen under Meer', () => {
    const props = baseProps()
    render(<BottomNav {...props} />)
    fireEvent.click(screen.getByRole('button', { name: 'Meer' }))
    const sheet = screen.getByRole('dialog', { name: 'Meer' })
    expect(within(sheet).getByRole('button', { name: /Notities/ })).toBeTruthy()
    fireEvent.click(within(sheet).getByText('Instellingen'))
    expect(props.onOpenSettings).toHaveBeenCalledOnce()
  })

  it('leaves hidden tabs out of the bar and the sheets', () => {
    render(<BottomNav {...baseProps()} groups={visibleTabGroups(TAB_GROUPS, new Set(['luisteren', 'taaleilanden', 'afbeeldingen', 'grammatica']))} />)

    expect(screen.queryByRole('button', { name: 'Luisteren' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Oefenen' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Fraselijst' })).toBeTruthy()
  })
})
