/*
  Display names shared by the music search specs. Each case lists exactly the names the term must
  return, so a wildcard that leaks or a fold that misses shows up as a set mismatch.
*/
export const SEARCH_NAMES = [
  'Hello World',
  'HELLO Again',
  'Say hello',
  'Goodbye',
  '100% Pure',
  '100 Percent',
  'snake_case',
  'snakeXcase',
  'AC\\DC Live',
  'ACxDC Live',
  'wow!',
  'Éclair',
  'ÉCLAIR NOIR',
  'Ünïcödé',
]

export const SEARCH_CASES: [string, string[]][] = [
  ['hello', ['Hello World', 'HELLO Again', 'Say hello']],
  ['HELLO', ['Hello World', 'HELLO Again', 'Say hello']],
  ['  hello  ', ['Hello World', 'HELLO Again', 'Say hello']],
  ['%', ['100% Pure']],
  ['100%', ['100% Pure']],
  ['_', ['snake_case']],
  ['e_c', ['snake_case']],
  ['\\', ['AC\\DC Live']],
  ['!', ['wow!']],
  ['éclair', ['Éclair', 'ÉCLAIR NOIR']],
  ['ÉCLAIR', ['Éclair', 'ÉCLAIR NOIR']],
  ['ÜNÏ', ['Ünïcödé']],
  ['nothing matches this', []],
]
