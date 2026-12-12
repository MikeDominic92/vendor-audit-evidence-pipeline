const paths = {
  folio: 'M8 5H5v14h3 M16 5h3v14h-3 M8 12h8 M12 8.5v7',
  workbench: 'M8 5H4v17h16V5h-4 M8 3h8v5H8z M8 14l3 3 5-6',
  injection: 'M9 3h6 M10 3v7L4 20q0 1 2 1h12q2 0 2-1l-6-10V3 M8 14h8',
  crosswalk: 'M3 5h7v14H3z M14 5h7v14h-7z M6 9h1 M6 13h1 M17 9h1 M17 13h1',
  policy: 'M3 4h18v13H9l-5 4v-4H3z M7 9h10 M7 13h6',
  shield: 'M12 2l8 3v6q0 7-8 11-8-4-8-11V5z M12 7v5 M12 16h.01',
  check: 'M4 12l5 5L20 6',
  down: 'M6 9l6 6 6-6',
  restore: 'M3 4v6h6 M4 10a8 8 0 1 1 1 7',
  quote: 'M4 16h6V9H4q0-4 5-5 M14 16h6V9h-6q0-4 5-5',
  cut: 'M5 7h14 M9 7V4h6v3 M7 7l1 14h8l1-14 M11 11v6 M14 11v6',
};

export function Icon({ name }: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>;
}
