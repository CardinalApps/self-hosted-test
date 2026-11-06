import { describe, test, expect } from '@jest/globals'

import { namesOneShow } from './show-names'

describe('namesOneShow', () => {
  test.each([
    ['Show Name', 'Show Name'],
    ['Craig Ferguson', 'The Late Late Show with Craig Ferguson'],
    ['conan', "Late Night with Conan O'Brien"],
    ['Formula 1 Drive to Survive', 'Drive to Survive'],
    ['The Continental 2023', 'The Continental From the World of John Wick'],
    ['Life Larry', 'Life, Larry and the Pursuit of Unhappiness'],
  ])('a shortened or longer form: %s and %s', (a, b) => {
    expect(namesOneShow(a, b)).toBe(true)
  })

  test.each([
    ['The.Office.US', 'The Office'],
    ['Whose Line Is It Anyway', 'Whose Line Is It Anyway (US)'],
    ['Hells.Kitchen.US', "Hell's Kitchen"],
    ['Big.Brother.Australia', 'Big Brother (AU)'],
    ['Survivor.Australia', 'Australian Survivor'],
    ['Doctor.Who.2005', 'Dr. Who'],
    ['Goosebumps 2023', 'Goosebumps'],
    ['The.Powerpuff.Girls', 'Powerpuff Girls'],
  ])('articles, years and regions: %s and %s', (a, b) => {
    expect(namesOneShow(a, b)).toBe(true)
  })

  test.each([
    ['Star Trek Deep Space Nine', 'Star Trek DS9'],
    ['Startrek.TOS', 'Star Trek The Original Series'],
    ['Dexters Lab', "Dexter's Laboratory"],
    ['Kevin.Can.Fuck.Himself', 'Kevin Can Fk Himself'],
    ['Agents.of.S.H.I.E.L.D', "Marvel's Agents of S.H.I.E.L.D"],
  ])('abbreviations: %s and %s', (a, b) => {
    expect(namesOneShow(a, b)).toBe(true)
  })

  test.each([
    ['SpongBob Squarepants', 'SpongeBob SquarePants'],
    ['The Twilight Zone', 'The Twight Zone'],
    ['Your.Friends.and.Neighbors', 'Your Friends & Neighbours'],
    ['The.End.of.the.Fxxxing.World', 'The End of the Fucking World'],
  ])('typos and censored words: %s and %s', (a, b) => {
    expect(namesOneShow(a, b)).toBe(true)
  })

  test.each([
    ['aaf-murdoch.mysteries', 'Murdoch Mysteries'],
    ['flhd-mm', 'Murdoch Mysteries'],
  ])('a release group in front: %s and %s', (a, b) => {
    expect(namesOneShow(a, b)).toBe(true)
  })

  test('a franchise whose seasons have their own names', () => {
    expect(namesOneShow('Gordon.Gino.and.Fred.Go.Greek', "Gordon, Gino and Fred's Road Trip")).toBe(true)
  })

  test.each([
    ['Douglas.Is.Cancelled', 'Doom Patrol'],
    ['The.Last.of.Us', 'The Last Man on Earth'],
    ['Mythic.Quest', 'Mummies Alive!'],
    ['Punkd', 'Pinky and the Brain'],
    ['Tonight Show with Jay Leno', 'The Late Show with Jay Leno'],
    ['Star Trek The Next Generation', 'Star Trek Deep Space Nine'],
    ['Big Brother', 'Big Bang Theory'],
    ['Other Show', 'Show Name'],
  ])('different shows: %s and %s', (a, b) => {
    expect(namesOneShow(a, b)).toBe(false)
  })
})
