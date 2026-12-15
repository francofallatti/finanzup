// The color tokens of App.css (`:root`), for what is drawn outside the stylesheet: the
// charts. They are the CSS variables themselves, so a color changes in one place.
export const THEME = {
  surface: 'var(--surface)',
  surface2: 'var(--surface-2)',
  border: 'var(--border)',
  muted: 'var(--muted)',
  text: 'var(--text)',
  up: 'var(--up)',
  down: 'var(--down)',
  accent2: 'var(--accent-2)',
}

// The box of a Recharts tooltip.
export const TOOLTIP_STYLE = {
  background: THEME.surface2,
  border: `1px solid ${THEME.border}`,
  borderRadius: 8,
}
