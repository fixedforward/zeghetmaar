import { store } from '@/app/lib/store'
import { titleTextRoutes } from '@/app/lib/titleTextRoutes'

export const { GET, POST, PUT, DELETE } = titleTextRoutes(() => store.notes, 'notes', '/api/notes', {
  empty: 'Schrijf een notitie.',
  load: 'Kon notities niet laden.',
  add: 'Kon notitie niet opslaan.',
  update: 'Kon notitie niet bijwerken.',
  delete: 'Kon notitie niet verwijderen.',
})
