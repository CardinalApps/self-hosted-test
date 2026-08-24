import { HTTPMethod, MixedAppEnv, getCloudServiceURL, CloudService, Endpoint } from '../../cloudEdge'
import { getBearerToken } from '../../bearerToken'

type FetchFeedbackAPIOptions = {
  headers?: HeadersInit,
  body?: Record<string, unknown>,
  // Attaches the logged-in cloud user's token, as supplied by the registered bearer token provider
  accessToken?: boolean,
}

const defaultOptions: FetchFeedbackAPIOptions = {
  headers: {},
  body: {},
}

export async function fetchFeedbackAPI<T>(
  endpoint: Endpoint,
  method: HTTPMethod = 'GET',
  env: MixedAppEnv,
  options?: FetchFeedbackAPIOptions,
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

  const url = getCloudServiceURL(env, CloudService.FEEDBACK)

  return new Promise((resolve, reject) => {
    fetch(`${url}${endpoint}`, {
      method: method,
      headers: options.headers,
      body: options?.body && Object.keys(options.body).length ? JSON.stringify(options.body) : undefined,
    })
      .then((res) => {
        if (res.ok) {
          res.json()
            .then((data) => resolve(data))
            .catch((e) => resolve(e))
        } else {
          const rateLimitReset = res.headers.get('RateLimit-Reset')
          const retryAfterSeconds = rateLimitReset ? parseInt(rateLimitReset, 10) : undefined

          /*
           * Read the body once and parse it here. Cloning to hold a text fallback leaves the clone
           * unread whenever the JSON parse succeeds, and an unread body keeps its connection
           * checked out, so a server that answers enough refusals stops being able to call out.
           */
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
