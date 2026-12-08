import { HTTPMethod, MixedAppEnv, getCloudServiceURL, CloudService, Endpoint } from '../../cloudEdge'
import { getBearerToken } from '../../bearerToken'

type FetchCatalogAPIOptions = {
  headers?: HeadersInit,
  body?: Record<string, unknown>,
  returnRawResponse?: boolean,
  // Attaches the logged-in cloud user's token, as supplied by the registered bearer token provider
  accessToken?: boolean,
  // 'manual' hands back an image download's 302, so the caller can fetch the signed URL without its token
  redirect?: RequestRedirect,
}

const defaultOptions: FetchCatalogAPIOptions = {
  headers: {},
  body: {},
  returnRawResponse: false,
}

export async function fetchCatalogAPI<T>(
  endpoint: Endpoint,
  method: HTTPMethod = 'GET',
  env: MixedAppEnv,
  options?: FetchCatalogAPIOptions,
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

  const url = getCloudServiceURL(env, CloudService.CATALOG)

  return new Promise((resolve, reject) => {
    fetch(`${url}${endpoint}`, {
      method: method,
      headers: options.headers,
      body: options?.body && Object.keys(options.body).length ? JSON.stringify(options.body) : undefined,
      ...(options.redirect ? { redirect: options.redirect } : {}),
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
