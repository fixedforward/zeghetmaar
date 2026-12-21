import { describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { ListeningTree } from '../components/ListeningTree'

const tree = {
  id: 'root1',
  name: '',
  files: [],
  folders: [{
    id: 'f1',
    name: 'Les 14',
    folders: [],
    files: [
      { id: 'v1', name: 'Les 14.mp4', hasSubtitles: true },
      { id: 'a1', name: 'Les 14 audio.mp3', hasSubtitles: false },
    ],
  }],
}

describe('ListeningTree', () => {
  it('shows folders and links each file to the player with its folder', () => {
    render(<ListeningTree folder={tree} />)

    expect(screen.getByText('Les 14')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Les 14.mp4' })).toHaveAttribute('href', '/luisteren-test?folder=f1&file=v1')
    expect(screen.getByRole('link', { name: 'Les 14 audio.mp3' })).toHaveAttribute('href', '/luisteren-test?folder=f1&file=a1')
  })

  it('marks files that have no .srt with the same name', () => {
    render(<ListeningTree folder={tree} />)

    expect(screen.getAllByText('geen ondertitels')).toHaveLength(1)
  })

  it('shows + Ondertitels only for a file without subtitles, and only when it can be used', () => {
    const { rerender } = render(<ListeningTree folder={tree} />)
    expect(screen.queryByText('+ Ondertitels')).toBeNull()

    rerender(<ListeningTree folder={tree} onAddSubtitles={vi.fn()} />)
    expect(screen.getAllByText('+ Ondertitels')).toHaveLength(1)
    expect(screen.getByLabelText('Ondertitels voor Les 14 audio.mp3')).toBeInTheDocument()
  })

  it('sends the picked .srt with the id of that file', () => {
    const onAddSubtitles = vi.fn()
    render(<ListeningTree folder={tree} onAddSubtitles={onAddSubtitles} />)
    const srt = new File(['srt'], 'les.srt')

    fireEvent.change(screen.getByLabelText('Ondertitels voor Les 14 audio.mp3'), { target: { files: [srt] } })

    expect(onAddSubtitles).toHaveBeenCalledWith('a1', srt)
  })

  it('shows no ✕ Verwijderen without onDelete', () => {
    render(<ListeningTree folder={tree} />)

    expect(screen.queryByText('✕ Verwijderen')).toBeNull()
  })

  it('deletes the file with its id after confirming', () => {
    const onDelete = vi.fn()
    render(<ListeningTree folder={tree} onDelete={onDelete} />)

    fireEvent.click(screen.getAllByText('✕ Verwijderen')[1])
    expect(onDelete).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Verwijderen' }))

    expect(onDelete).toHaveBeenCalledOnce()
    expect(onDelete).toHaveBeenCalledWith('a1')
  })

  it('does not delete when cancelled', () => {
    const onDelete = vi.fn()
    render(<ListeningTree folder={tree} onDelete={onDelete} />)

    fireEvent.click(screen.getAllByText('✕ Verwijderen')[0])
    fireEvent.click(screen.getByRole('button', { name: 'Annuleren' }))

    expect(onDelete).not.toHaveBeenCalled()
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })
})
