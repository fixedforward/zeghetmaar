import { describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { FolderSelect } from '../components/FolderSelect'

describe('FolderSelect', () => {
  it('suggests the options and reports what is typed', () => {
    const onChange = vi.fn()
    const { container } = render(<FolderSelect label="Map" value="" onChange={onChange} options={['Series', 'Series/Seizoen 1']} />)

    expect(Array.from(container.querySelectorAll('option')).map(o => o.getAttribute('value'))).toEqual(['Series', 'Series/Seizoen 1'])
    fireEvent.change(screen.getByLabelText('Map'), { target: { value: 'Nieuwe map' } })
    expect(onChange).toHaveBeenCalledWith('Nieuwe map')
  })
})
