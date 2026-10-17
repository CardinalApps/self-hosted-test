import { HTTPMethod, MixedAppEnv, getCloudServiceURL, CloudService, Endpoint } from '../../cloudEdge'
import { getBearerToken } from '../../bearerToken'

type FetchUptimeServerAPIOptions = {
  headers?: HeadersInit,
  body?: Record<string, unknown>,
  returnRawResponse?: boolean,
  // Attaches the logged-in cloud user's token, as supplied by the registered bearer token provider
  accessToken?: boolean,
}

const defaultOptions: FetchUptimeServerAPIOptions = {
  headers: {},
  body: {},
  returnRawResponse: false,
}

/*
 * Reaches the uptime server (servers/uptime). The Media Server heartbeats on BEV's Uptime page are
 * served by intake and reached through fetchUptimeAPI instead.
 */
export async function fetchUptimeServerAPI<T>(
  endpoint: Endpoint,
  method: HTTPMethod = 'GET',
  env: MixedAppEnv,
  options?: FetchUptimeServerAPIOptions,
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

  const url = getCloudServiceURL(env, CloudService.UPTIME)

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
            .then((thing) => resolve(thing))
            .catch((e) => resolve(e))
        } else {
          res.text()
            .then((body) => {
              if (!body) {
                return reject(res.statusText)
              }

              try {
                const parsed = JSON.parse(body)
                reject(parsed ? parsed : res.statusText)
              } catch {
                reject(body)
              }
            })
            .catch(() => reject(res.statusText))
        }
      })
      .catch((err) => {
        reject(err)
      })
  })
}
