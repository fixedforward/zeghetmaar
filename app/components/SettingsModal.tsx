import { MODEL_OPTIONS } from '../config/models'
import { TAB_LABELS } from '../config/tabs'
import type { useTabSettings } from '../hooks/useTabSettings'
import type { useSettingsModal } from '../hooks/useSettingsModal'
import { THEME_CHOICES, type ThemeChoice } from '../lib/theme'
import { useHealthCheck } from '../hooks/useHealthCheck'
import { BedrockSettings } from './BedrockSettings'
import { DriveSettings } from './DriveSettings'
import { UsersSettings } from './UsersSettings'
import { PasswordSettings } from './PasswordSettings'

interface SessionLike {
  user?: {
    name?: string | null
    image?: string | null
  }
}

type Props = ReturnType<typeof useSettingsModal> & {
  activeModel: string
  setActiveModel: (model: string) => void
  theme: ThemeChoice
  setTheme: (theme: ThemeChoice) => void
  session: SessionLike | null
  isAdmin: boolean
  hasPassword: boolean
  onPasswordSaved?: () => void
  onSignIn: () => void
  onSignOut: () => void
  tabSettings: ReturnType<typeof useTabSettings>
}

export function SettingsModal(props: Props) {
  const { isOpen, close, activeModel, setActiveModel, theme, setTheme, session, isAdmin, hasPassword, onPasswordSaved, onSignIn, onSignOut, tabSettings } = props
  const mongoCheck = useHealthCheck('/api/health/mongo')

  if (!isOpen) return null

  const showAdmin = !!session && isAdmin

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      onClick={close}
    >
      <div
        className="bg-white rounded-lg shadow-xl w-full max-w-sm mx-4 p-6 space-y-5 max-h-[90vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex justify-between items-start">
          <h2 className="font-semibold text-gray-900">Instellingen</h2>
          <button onClick={close} title="Sluiten" className="text-gray-400 hover:text-gray-600 leading-none shrink-0">✕</button>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Account</p>
          {session ? (
            <div className="flex items-center gap-2">
              {session.user?.image && (
                <img src={session.user.image} alt="avatar" className="w-7 h-7 rounded-full" />
              )}
              <span className="text-sm text-gray-700 flex-1">{session.user?.name}</span>
              <button
                onClick={onSignOut}
                className="text-sm border rounded px-2 py-1 bg-white text-gray-700 hover:bg-gray-100"
              >
                Uitloggen
              </button>
            </div>
          ) : (
            <button
              onClick={onSignIn}
              className="text-sm border rounded px-2 py-1 bg-white text-gray-700 hover:bg-gray-100"
            >
              Log in om frases te beheren
            </button>
          )}
        </div>

        {session && <PasswordSettings hasPassword={hasPassword} onSaved={onPasswordSaved} />}

        {showAdmin && (
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Database</p>
            <button
              onClick={mongoCheck.checkAsync}
              disabled={mongoCheck.checking}
              className="text-sm border rounded px-2 py-1 bg-white text-gray-700 hover:bg-gray-100 disabled:opacity-50"
            >
              {mongoCheck.checking ? 'Bezig met testen…' : 'Test MongoDB-verbinding'}
            </button>
            {mongoCheck.result && (
              <p role="status" className={`text-sm ${mongoCheck.result.ok ? 'text-green-700' : 'text-red-600'}`}>
                {mongoCheck.result.ok
                  ? `✓ Verbonden in ${mongoCheck.result.ms} ms`
                  : `✗ ${mongoCheck.result.error}`}
              </p>
            )}
          </div>
        )}

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Weergave</p>
          <div role="radiogroup" aria-label="Weergave" className="flex gap-1">
            {THEME_CHOICES.map(({ value, label }) => (
              <button
                key={value}
                role="radio"
                aria-checked={theme === value}
                onClick={() => setTheme(value)}
                className={`flex-1 text-sm border rounded px-2 py-1 ${theme === value ? 'bg-blue-500 text-white border-blue-500' : 'bg-white text-gray-700 hover:bg-gray-100'}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">AI-model</p>
          <select
            value={activeModel}
            onChange={e => setActiveModel(e.target.value)}
            className="w-full text-sm border rounded px-2 py-1 bg-white text-gray-700"
          >
            {MODEL_OPTIONS.map(({ label, value }) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Menu</p>
          <p className="text-xs text-gray-500">Vink een tab uit om hem te verbergen; ↑/↓ verandert de volgorde in zijn groep.</p>
          {tabSettings.groups.map(group => (
            <div key={group.id} className="space-y-1">
              <p className="text-xs text-gray-500">{group.label}</p>
              <ul className="space-y-1">
                {group.tabs.map((tab, i) => (
                  <li key={tab} className="flex items-center gap-2 border rounded px-2 py-1.5">
                    <label className="flex flex-1 items-center gap-2">
                      <input
                        type="checkbox"
                        checked={!tabSettings.hidden.has(tab)}
                        onChange={() => tabSettings.toggleHidden(tab)}
                        aria-label={`${TAB_LABELS[tab]} tonen`}
                        className="shrink-0"
                      />
                      <span className={`text-sm ${tabSettings.hidden.has(tab) ? 'text-gray-400' : 'text-gray-800'}`}>{TAB_LABELS[tab]}</span>
                    </label>
                    <button
                      onClick={() => tabSettings.moveUp(tab)}
                      disabled={i === 0}
                      title="Omhoog"
                      aria-label={`${TAB_LABELS[tab]} omhoog`}
                      className="text-gray-400 hover:text-gray-700 disabled:opacity-30 disabled:cursor-not-allowed text-xs px-1"
                    >
                      ↑
                    </button>
                    <button
                      onClick={() => tabSettings.moveDown(tab)}
                      disabled={i === group.tabs.length - 1}
                      title="Omlaag"
                      aria-label={`${TAB_LABELS[tab]} omlaag`}
                      className="text-gray-400 hover:text-gray-700 disabled:opacity-30 disabled:cursor-not-allowed text-xs px-1"
                    >
                      ↓
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {showAdmin && (
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Eigen model</p>
            <p className="text-xs text-gray-500">
              Een eigen server (bijv. Qwen 3 via Tailscale) staat in config.json onder aiProviders.selfHosted. Staat die er, dan
              gebruikt de app hem in plaats van Amazon Bedrock.
            </p>
            <a href="/model-chat" className="text-sm text-blue-600 hover:underline">Chat met je eigen model →</a>
          </div>
        )}

        {showAdmin && <BedrockSettings />}

        {showAdmin && <DriveSettings />}

        {showAdmin && <UsersSettings />}
      </div>
    </div>
  )
}
