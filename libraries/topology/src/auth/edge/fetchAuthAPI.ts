import { HTTPMethod, MixedAppEnv, getCloudServiceURL, CloudService, Endpoint } from '../../cloudEdge'

type FetchAuthAPIOptions = {
  headers?: HeadersInit,
  body?: Record<string, unknown>,
  returnRawResponse?: boolean,
  /* The IDP address to dial instead of the server-facing one. A page has to reach the IDP on the
     address that is same-site to it, or the browser withholds the refresh cookie. */
  baseUrl?: string,
  /* An already-encoded application/x-www-form-urlencoded body, sent exactly as given. The OAuth
     endpoints that take a form read repeated parameters as an error, so re-encoding is not safe. */
  formBody?: string,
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
        'Content-Type': options.formBody === undefined ? 'application/json' : 'application/x-www-form-urlencoded',
        ...options.headers,
      }
    }

    const body = options.formBody !== undefined
      ? options.formBody
      : options?.body && Object.keys(options.body).length ? JSON.stringify(options.body) : undefined

    const url = options.baseUrl ?? getCloudServiceURL(env, CloudService.AUTH)

    fetch(`${url}${endpoint}`, {
      method: method,
      headers: options.headers,
      credentials: 'include',
      body,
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
