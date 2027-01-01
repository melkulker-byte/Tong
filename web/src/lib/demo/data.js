export const modes = [
  ['Talk', 'Try a Spanish conversation with a simulated partner.', 'Find a partner'],
  ['Solo', 'Practice a phrase from your last chat. No mic needed.', 'Start practice'],
  ['Puzzles', 'Answer a prompt using the target phrase.', 'Play a puzzle'],
  ['Duels', 'Trade voice notes with a partner, one reply at a time.', 'Open duels'],
  ['Ranked', 'Take turns in a three-minute practice match.', 'Play ranked'],
]
export const people = ['Alex', 'Noor', 'Maya', 'Kai']
export const moments = [
  [
    'Es muy caro. Yo…',
    'Se sale de mi presupuesto. ¿Buscamos otro?',
    'The price is beyond my budget. Shall we look for another one?',
    'The hotel is over your budget. Suggest looking for another.',
    ['Es muy caro.', 'Se sale de mi presupuesto. ¿Buscamos otro?', 'Me gusta el hotel.'],
  ],
  [
    'La playa es cerca.',
    'La playa está cerca.',
    'The beach is nearby. Use estar for location.',
    'Tell someone the beach is nearby.',
    ['La playa está cerca.', 'La playa es cerca.', 'La playa está lejos.'],
  ],
  [
    '¿Qué tiempo sale el tren?',
    '¿A qué hora sale el tren?',
    'Ask for the departure time with “a qué hora”.',
    'Ask what time the train leaves.',
    ['¿Qué tiempo sale el tren?', '¿Dónde está el tren?', '¿A qué hora sale el tren?'],
  ],
  [
    'Yo gusto este lugar.',
    'Me gusta este lugar.',
    'I like this place. The place is the subject.',
    'Say you like this place.',
    ['Yo gusto este lugar.', 'Me gusta este lugar.', 'Te gusta este lugar.'],
  ],
  [
    'Yo voy con bus.',
    'Voy en autobús.',
    'I take the bus. Use en with transport.',
    'Tell a friend you take the bus.',
    ['Voy en autobús.', 'Voy a pie.', 'Voy con bus.'],
  ],
  [
    'Necesito ayuda por favor.',
    '¿Me echas una mano?',
    'An informal way of asking for a hand.',
    'Ask a friend for a hand without saying ayuda.',
    ['Te veo mañana.', 'Necesito ayuda.', '¿Me echas una mano?'],
  ],
  [
    '¿A las ocho?',
    '¿Podemos quedar antes, a las siete?',
    'Offer a specific earlier time.',
    'Ask to meet earlier using “antes”.',
    ['Antes de salir, como.', '¿Podemos quedar antes, a las siete?', '¿Nos vemos mañana?'],
  ],
  [
    'No puedo a las ocho.',
    'No puedo a menos que cambie de tren. ¿Qué tal mañana?',
    'A menos que means unless. Follow it with the subjunctive.',
    'Explain that you could only meet at eight by changing trains. Offer another day.',
    [
      'No puedo hoy.',
      'No puedo a menos que cambie de tren. ¿Qué tal mañana?',
      'Nos vemos a las ocho.',
    ],
  ],
]
export const initial = {
  level: 'B1',
  mic: true,
  video: true,
  consent: false,
  interest: 'Travel',
  search: 'Auto',
  xp: 1850,
  elo: 1240,
  puzzle: 960,
  saved: [3, 4, 5],
  done: [],
  friends: [2, 3],
  blocked: [],
  dates: {},
  duels: [],
  mentor: false,
  minutes: 18,
  assist: 3,
  streak: 6,
}
export const time = (n) =>
  Math.floor(n / 60)
    .toString()
    .padStart(2, '0') +
  ':' +
  Math.floor(n % 60)
    .toString()
    .padStart(2, '0')
