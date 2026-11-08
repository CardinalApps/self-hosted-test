import { DatabaseService } from '../database/database.service'
import { OPTIONS } from '../../utils/options'

// The owner's personal provider keys, { [providerId]: key }. An unreadable row reads as no keys.
export async function readProviderKeys(databaseService: DatabaseService): Promise<Record<string, string>> {
  const raw = await databaseService.getOption(OPTIONS.CATALOG_PROVIDER_KEYS.name)

  if (!raw) {
    return {}
  }

  try {
    const parsed = JSON.parse(raw as string)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {}
  }
}
