// A shelf's name: the ochre label, the only heading a shelf has.
export const shelfLabel = 'm-0 min-w-0 truncate type-label text-label'

/*
  Columns of four track rows on a Shelf, a part of the next column showing so the rail reads as one
  that scrolls; two columns side by side once the page is wide enough for both. The gaps are the
  Shelf's own.
*/
export const trackColumns = [
  'auto-cols-[calc((100%-var(--cb-space-xs))/1.08)]',
  'md:auto-cols-[calc((100%-var(--cb-space-s))/1.08)]',
  '2xl:auto-cols-[calc((100%-2*var(--cb-space-s))/2.08)]',
].join(' ')
