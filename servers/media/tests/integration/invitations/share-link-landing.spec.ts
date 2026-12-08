import * as fs from 'fs'
import * as path from 'path'
import * as vm from 'vm'

/*
 * The cloud's join page sends an invitee to `https://<server>/?invite=<code>`, and the web apps read
 * `?invite=` from the address they load at. The page served at `/` is what stands between the two.
 */
const ROOT_PAGE = path.join(__dirname, '..', '..', '..', 'public', 'index.html')

// Runs the root page's script against an address and returns where it sent the browser
function landFrom(address: string): string | undefined {
  const html = fs.readFileSync(ROOT_PAGE, 'utf8')
  const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((match) => match[1])
  const url = new URL(address)
  let destination: string | undefined

  const location = {
    origin: url.origin,
    pathname: url.pathname,
    search: url.search,
    hash: url.hash,
    get href() {
      return destination ?? url.href
    },
    set href(next: string) {
      destination = next
    },
    assign: (next: string) => {
      destination = next
    },
    replace: (next: string) => {
      destination = next
    },
  }

  const context = vm.createContext({ window: { location }, location, URLSearchParams })
  for (const script of scripts) {
    vm.runInContext(script, context)
  }

  return destination
}

describe('the page served at /', () => {
  it('sends a visitor to the Admin app', () => {
    expect(landFrom('https://media.example.com/')).toBe('https://media.example.com/admin/')
  })

  it('keeps the invitation code a share link arrives with', () => {
    expect(landFrom('https://media.example.com/?invite=buaflq')).toBe('https://media.example.com/admin/?invite=buaflq')
  })

  it('keeps every query parameter and the fragment', () => {
    expect(landFrom('https://media.example.com/?invite=buaflq&utm=mail#top'))
      .toBe('https://media.example.com/admin/?invite=buaflq&utm=mail#top')
  })
})
