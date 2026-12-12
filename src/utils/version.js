// The versions of the app are the tags of its releases: 'v2026.12.12', or 'v2026.12.12.3'
// for the third of that day.
const parts = (version) => version.replace(/^v/, '').split('.').map(Number)

export const isVersion = (version) => typeof version === 'string' && /^v\d+(\.\d+)*$/.test(version)

// Negative when `a` is older than `b`, positive when newer, 0 when they are the same. A
// part that is missing counts as 0, so 'v2026.12.12' is older than 'v2026.12.12.2'.
export function compareVersions(a, b) {
  const [left, right] = [parts(a), parts(b)]
  for (let index = 0; index < Math.max(left.length, right.length); index++) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0)
    if (difference) return difference
  }
  return 0
}
