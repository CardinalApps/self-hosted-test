import { HTTPMethod, MixedAppEnv, getCloudServiceURL, CloudService, Endpoint } from '../../cloudEdge'
import { getBearerToken } from '../../bearerToken'

type FetchUptimeAPIOptions = {
  headers?: HeadersInit,
  body?: Record<string, unknown>,
  // Hands back the untouched Response, which is the only way a caller can read the status of a refusal
  returnRawResponse?: boolean,
  // Attaches the logged-in cloud user's token, as supplied by the registered bearer token provider
  accessToken?: boolean,
}

const defaultOptions: FetchUptimeAPIOptions = {
  headers: {},
  body: {},
  returnRawResponse: false,
}

// Uptime is served by the intake server, under /uptime/*.
export async function fetchUptimeAPI<T>(
  endpoint: Endpoint,
  method: HTTPMethod = 'GET',
  env: MixedAppEnv,
  options?: FetchUptimeAPIOptions,
): Promise<T> {
  options = { ...defaultOptions, ...options }

  if (options.accessToken) {
    const token = await getBearerToken()

    if (token) {
      options.headers = {
        'Authorization': `Bearer ${token}`,
        ...options.headers,
      }
    }
  }

  if (method === 'POST' || method === 'DELETE' || method === 'PUT' || method === 'PATCH') {
    options.headers = {
      'Accept': 'application/json',
      'Content-Type': 'application/json',
      ...options.headers,
    }
  }

  const url = getCloudServiceURL(env, CloudService.INTAKE)

  return new Promise((resolve, reject) => {
    fetch(`${url}${endpoint}`, {
      method: method,
      headers: options.headers,
      body: options?.body && Object.keys(options.body).length ? JSON.stringify(options.body) : undefined,
    })
      .then((res) => {
        if (options.returnRawResponse) {
          return resolve(res as T)
        }
        if (res.ok) {
          res.json()
            .then((data) => resolve(data))
            .catch((e) => resolve(e))
        } else {
          const rateLimitReset = res.headers.get('RateLimit-Reset')
          const retryAfterSeconds = rateLimitReset ? parseInt(rateLimitReset, 10) : undefined

          res.text()
            .then((body) => {
              if (!body) {
                return reject({ message: res.statusText, retryAfterSeconds })
              }

              try {
                const parsed = JSON.parse(body)
                reject({ message: parsed ? parsed : res.statusText, retryAfterSeconds })
              } catch {
                reject({ message: body, retryAfterSeconds })
              }
            })
            .catch(() => reject({ message: res.statusText, retryAfterSeconds }))
        }
      })
      .catch((err) => {
        reject(err)
      })
  })
}
