import { redirect } from 'next/navigation'
import { auth } from '@/auth'
import { ModelChat } from '../components/ModelChat'

export default async function ModelChatPage() {
  if (!(await auth())) redirect('/')
  return (
    <main className="p-4 max-w-3xl mx-auto space-y-3">
      <a href="/" className="text-sm text-blue-600 hover:underline">← Terug naar de app</a>
      <h1 className="text-lg font-semibold text-gray-800">Chat met je eigen model</h1>
      <ModelChat />
    </main>
  )
}
