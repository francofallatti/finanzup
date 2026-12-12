// The releases of the app, on GitHub: where a newer executable is downloaded from.
import { APP_REPO } from '../screens.js'
import { isVersion } from '../utils/version.js'

export const LATEST_RELEASE_URL = `https://github.com/${APP_REPO}/releases/latest`

// The version of the last release published ('v2026.12.12'). Throws when GitHub doesn't
// answer or answers something else.
export async function fetchLatestVersion() {
  const response = await fetch(`https://api.github.com/repos/${APP_REPO}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json' },
  })
  if (!response.ok) throw new Error(`GitHub respondió ${response.status}`)
  const { tag_name: version } = await response.json()
  if (!isVersion(version)) throw new Error('GitHub no informó la versión')
  return version
}
