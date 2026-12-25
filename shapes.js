// Every product is a drawing on a 64x80 grid standing on y=76, tinted with the user's color.
const INK = '#2B1045', MILK = '#FBF8FF';
const shade = (d) => `<path d="${d}" fill="${INK}" opacity=".2"/>`;
const ART = {
  can: (c) => `<path d="M19 6h26l5 8v54l-5 8H19l-5-8V14z" fill="${c}"/><path d="M19 6h26l5 8H14z" fill="#D8CBEF"/><path d="M14 68h36l-5 8H19z" fill="#D8CBEF"/><path d="M14 52 50 26v16L14 60z" fill="${MILK}"/>${shade('M42 14h8v54h-8z')}`,
  bottle: (c) => `<path d="M26 4h12v8H26z" fill="${MILK}"/><path d="M27 12h10v10l9 12v36a6 6 0 0 1-6 6H24a6 6 0 0 1-6-6V34l9-12z" fill="${c}"/><path d="M18 42h28v18H18z" fill="${MILK}"/><circle cx="32" cy="51" r="5" fill="${c}"/>${shade('M39 25l7 9v36a6 6 0 0 1-6 6h-1z')}`,
  cup: (c) => `<path d="M13 22h38l-5 50a4 4 0 0 1-4 4H22a4 4 0 0 1-4-4z" fill="${MILK}"/><path d="M14.800 38h34.400l-2 22H16.800z" fill="${c}"/><path d="M10 14h44v9H10z" fill="${INK}"/><path d="M15 7h34l3 7H12z" fill="${c}"/>${shade('M43 23h8l-5 49a4 4 0 0 1-4 4h-4z')}`,
  burger: (c) => `<path d="M6 44C6 26 18 20 32 20s26 6 26 24z" fill="${c}"/><path d="M4 44h56l-5 7-7-4-7 6-8-6-8 6-7-5-8 4z" fill="#2FBF8F"/><path d="M6 53h52v9H6z" fill="#7A3B2E"/><path d="M6 62h52v6a8 8 0 0 1-8 8H14a8 8 0 0 1-8-8z" fill="${c}"/><path d="M20 30l4-2M31 27h4M42 31l4 2" stroke="${MILK}" stroke-width="3" stroke-linecap="round"/>`,
  snack: (c) => `<path d="M12 8l5 4 5-4 5 4 5-4 5 4 5-4 5 4 5-4-3 34 3 34-5-4-5 4-5-4-5 4-5-4-5 4-5-4-5 4 3-34z" fill="${c}"/><circle cx="32" cy="42" r="13" fill="${MILK}"/><path d="M25 45c4-9 10-9 14-3-3 7-9 9-14 3z" fill="${c}"/>${shade('M42 12l5-4 5 4-3 30 3 34-5-4-5 4z')}`,
  ticket: (c) => `<g transform="rotate(-14 32 46)"><path d="M16 14h32v18a6 6 0 0 0 0 12v32H16V44a6 6 0 0 0 0-12z" fill="${c}"/><path d="M24 38h16" stroke="${INK}" stroke-width="2.500" stroke-dasharray="3 3.500"/><path d="M23 52h18v5H23zM23 62h11v5H23zM23 21h18v7H23z" fill="${MILK}"/></g>`,
  fuel: (c) => `<path d="M10 14a6 6 0 0 1 6-6h20a6 6 0 0 1 6 6v58H10z" fill="${c}"/><path d="M6 70h40v6H6z" fill="${MILK}"/><path d="M16 16h20v16H16z" fill="${MILK}"/><path d="M42 40h4a4 4 0 0 1 4 4v14a4 4 0 0 0 8 0V30l-8-10" fill="none" stroke="${MILK}" stroke-width="4" stroke-linejoin="round"/><path d="M26 40c5 6 7 9 7 12a7 7 0 0 1-14 0c0-3 2-6 7-12z" fill="${INK}"/>`,
  shop: (c) => `<path d="M22 30V20a10 10 0 0 1 20 0v10" fill="none" stroke="${MILK}" stroke-width="4"/><path d="M10 26h44l4 50H6z" fill="${c}"/><circle cx="22" cy="35" r="3" fill="${INK}"/><circle cx="42" cy="35" r="3" fill="${INK}"/>${shade('M44 26h10l4 50H46z')}`,
  game: (c) => `<path d="M18 34h28c10 0 14 12 15 26 1 10-8 14-14 7l-5-6H22l-5 6C11 74 2 70 3 60c1-14 5-26 15-26z" fill="${c}"/><path d="M17 42h6v5h5v6h-5v5h-6v-5h-5v-6h5z" fill="${MILK}"/><circle cx="44" cy="45" r="4" fill="${MILK}"/><circle cx="50" cy="54" r="4" fill="${INK}"/><path d="M32 34V22" stroke="${MILK}" stroke-width="4"/>`,
  med: (c) => `<path d="M16 8h32v13H16z" fill="${MILK}"/><path d="M12 25a4 4 0 0 1 4-4h32a4 4 0 0 1 4 4v45a6 6 0 0 1-6 6H18a6 6 0 0 1-6-6z" fill="${c}"/><path d="M12 34h40v30H12z" fill="${MILK}"/><path d="M28 38h8v7h7v8h-7v7h-8v-7h-7v-8h7z" fill="${c}"/>`,
  bill: (c) => `<path d="M12 8h40v68l-5-5-5 5-5-5-5 5-5-5-5 5-5-5-5 5z" fill="${MILK}"/><path d="M12 8h40v14H12z" fill="${c}"/><path d="M19 32h26M19 41h26M19 50h14" stroke="${INK}" stroke-width="4"/><path d="M38 48h7v8h-7z" fill="${c}"/>`,
  box: (c) => `<path d="M6 34h52v42H6z" fill="${c}"/><path d="M12 22h40l6 12H6z" fill="${c}"/>${shade('M12 22h40l6 12H6z')}<path d="M27 22h10l1 12v14H26V34z" fill="${MILK}"/>`,
};
export const art = (shape, color, cls = '') =>
  `<svg class="art ${cls}" viewBox="0 0 64 80" aria-hidden="true">${(ART[shape] || ART.box)(color)}</svg>`;
export const SHAPE_NAMES = { can: 'Can', bottle: 'Bottle', cup: 'Coffee cup', burger: 'Burger', snack: 'Snack bag', ticket: 'Ticket', fuel: 'Fuel pump', shop: 'Shopping bag', game: 'Gamepad', med: 'Medicine', bill: 'Bill', box: 'Box' };
