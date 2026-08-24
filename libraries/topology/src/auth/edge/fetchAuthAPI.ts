import { HTTPMethod, MixedAppEnv, getCloudServiceURL, CloudService, Endpoint } from '../../cloudEdge'

type FetchAuthAPIOptions = {
  headers?: HeadersInit,
  body?: Record<string, unknown>,
  returnRawResponse?: boolean,
}

const defaultsOptions = {
  headers: {},
  body: {},
  returnRawResponse: false,
}

export function fetchAuthAPI<T>(
  endpoint: Endpoint,
  method: HTTPMethod = 'GET',
  env: MixedAppEnv,
  options?: FetchAuthAPIOptions,
): Promise<T> {
  return new Promise((resolve, reject) => {
    options = { ...defaultsOptions, ...options }

    if (method === 'POST' || method === 'DELETE' || method === 'PUT' || method === 'PATCH') {
      options.headers = {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
        ...options.headers,
      }
    }

    const url = getCloudServiceURL(env, CloudService.AUTH)

    fetch(`${url}${endpoint}`, {
      method: method,
      headers: options.headers,
      credentials: 'include',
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
          /*
           * Read the body once and parse it here. Cloning to hold a text fallback leaves the clone
           * unread whenever the JSON parse succeeds, and an unread body keeps its connection
           * checked out, so a server that answers enough refusals stops being able to call out.
           */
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
