export interface McpConfig {
  /** Media Server origin, without a trailing slash. */
  baseUrl: string
  /** Personal access token, sent verbatim in the Authorization header. */
  token: string
}

export interface ParseConfigInput {
  argv: string[]
  env: Record<string, string | undefined>
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ConfigError'
  }
}

const TOKEN_PREFIX = 'cardinal_pat_'

const USAGE = [
  'Configure the server with environment variables or CLI flags:',
  '  CARDINAL_MCP_URL   / --url    Base URL of the Media Server, e.g. http://localhost:3080',
  '  CARDINAL_MCP_TOKEN / --token  Personal access token, starting with cardinal_pat_',
].join('\n')

function readFlag(argv: string[], flag: string): string | undefined {
  const inline = argv.find((arg) => arg.startsWith(`${flag}=`))
  if (inline) return inline.slice(flag.length + 1)

  const index = argv.indexOf(flag)
  if (index === -1) return undefined

  const value = argv[index + 1]
  if (value === undefined || value.startsWith('--')) {
    throw new ConfigError(`${flag} was given without a value.\n\n${USAGE}`)
  }

  return value
}

export function parseConfig({ argv, env }: ParseConfigInput): McpConfig {
  const rawUrl = readFlag(argv, '--url') ?? env.CARDINAL_MCP_URL
  const rawToken = readFlag(argv, '--token') ?? env.CARDINAL_MCP_TOKEN

  if (!rawUrl) {
    throw new ConfigError(`Missing the Media Server URL (CARDINAL_MCP_URL or --url).\n\n${USAGE}`)
  }
  if (!rawToken) {
    throw new ConfigError(`Missing the access token (CARDINAL_MCP_TOKEN or --token).\n\n${USAGE}`)
  }

  let parsed: URL
  try {
    parsed = new URL(rawUrl)
  } catch {
    throw new ConfigError(
      `Invalid Media Server URL "${rawUrl}". It must be an absolute http:// or https:// URL.\n\n${USAGE}`,
    )
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new ConfigError(
      `Invalid Media Server URL "${rawUrl}". Only http:// and https:// are supported.\n\n${USAGE}`,
    )
  }

  if (!rawToken.startsWith(TOKEN_PREFIX)) {
    throw new ConfigError(
      `Invalid access token. A personal access token starts with "${TOKEN_PREFIX}". ` +
      'Issue one from the Admin app under your user profile.',
    )
  }

  return {
    baseUrl: rawUrl.replace(/\/+$/, ''),
    token: rawToken,
  }
}
