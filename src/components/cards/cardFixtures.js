// What the tests of the cards' components share: a day, two cards and their expenses.
// On TODAY the December statement of Visa already closed (the 5th) and falls due the 20th,
// so it is the one to pay; Master has no closing day.
export const TODAY = '2026-12-10'

export const visa = { id: 'c1', name: 'Visa', limit: 1000000, color: '#60a5fa', last4: '0042', closingDay: 5, dueDay: 20 }
export const master = { id: 'c2', name: 'Master', limit: 500000, color: '#f87171' }

export const expenses = [
  { id: 'e1', cardId: 'c1', date: '2026-11-20', description: 'Heladera', amount: 100000, installments: 1 },
  { id: 'e2', cardId: 'c1', date: '2026-11-22', description: 'Pasajes', amount: 10, installments: 1, currency: 'USD' },
  { id: 'e3', cardId: 'c2', date: '2026-12-01', description: 'Súper', amount: 50000, installments: 1 },
]

export const dollars = { card: 1500, official: 1000 }
