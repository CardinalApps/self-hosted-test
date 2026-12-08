export enum SubscriptionTierSlug {
  FREE = 'free',
  EARLY_ADOPTER = 'early_adopter',
  STARTER = 'starter',
  PRO = 'pro',
  ULTIMATE = 'ultimate',
}

type localizedStrings = {
  [lang: string]: string,
}

/**
 * A single subscription as advertised on https://cardinalapps.io/pricing
 */
export type SubscriptionTier = {
  name: localizedStrings,
  slug: string,
  provides: {
    seats: number,
    popularity_data_pool: boolean,
    // How many Media Servers may hold an active Remote Access credential.
    remote_access_slots: number,
    /* Relay bandwidth included per billing period, in bytes (decimal GB). The relayQuotaBytes
       per-account override replaces it when set. */
    relay_quota_bytes: number,
    /* Cloud backup storage included, in bytes (decimal GB). A level, not a monthly flow: it is
       how much may be stored at once, so there is no period to reset. The backupQuotaBytes
       per-account override replaces it when set. */
    backup_quota_bytes: number,
    // Multiplies the monthly restore-coverage accrual minted by a paid invoice.
    backup_coverage_accrual_multiplier: number,
    // Whether the tier may point a Media Server at the Uptime monitoring service.
    uptime: boolean,
    // Whether the tier may create and change notes in Cardinal Notes.
    notes: boolean,
    /* Older note revisions the tier keeps, in bytes (decimal MB). The current version of every
       note is never counted against it. */
    notes_history_quota_bytes: number,
  },
  prices: {
    /*
     * Keys of STRIPE_PRICES in the auth server, which is what resolves them to
     * a Stripe price ID. Deliberately not Stripe's own lookup keys: those are
     * dated per repricing, and these are the app's stable internal identifier.
     */
    monthly?: string,
    yearly?: string,
  },
}

/**
 * All subscriptions with their final values.
 * 
 * Use underscores for slugs.
 */
export const SUBSCRIPTIONS = {
  free: {
    name: {
      en: "Free",
    },
    slug: "free",
    provides: {
      seats: 1,
      popularity_data_pool: true,
      remote_access_slots: 1,
      relay_quota_bytes: 0,
      backup_quota_bytes: 0,
      backup_coverage_accrual_multiplier: 1.0,
      uptime: true,
      notes: false,
      notes_history_quota_bytes: 0,
    },
    prices: {},
  },
  /**
   * Now retired
   */
  early_adopter: {
    name: {
      en: "Early Adopter",
    },
    slug: "early_adopter",
    provides: {
      seats: 10,
      popularity_data_pool: true,
      remote_access_slots: 1,
      relay_quota_bytes: 0,
      backup_quota_bytes: 0,
      backup_coverage_accrual_multiplier: 1.0,
      uptime: true,
      notes: true,
      notes_history_quota_bytes: 20_000_000,
    },
    prices: {
      monthly: 'early_adopter',
    },
  },
  starter: {
    name: {
      en: "Starter",
    },
    slug: "starter",
    provides: {
      seats: 2,
      popularity_data_pool: true,
      remote_access_slots: 1,
      relay_quota_bytes: 35_000_000_000,
      backup_quota_bytes: 100_000_000_000,
      backup_coverage_accrual_multiplier: 1.0,
      uptime: true,
      notes: true,
      notes_history_quota_bytes: 20_000_000,
    },
    prices: {
      monthly: 'starter_monthly',
      yearly: 'starter_yearly',
    },
  },
  pro: {
    name: {
      en: "Pro",
    },
    slug: "pro",
    provides: {
      seats: 6,
      popularity_data_pool: true,
      remote_access_slots: 1,
      relay_quota_bytes: 100_000_000_000,
      backup_quota_bytes: 500_000_000_000,
      backup_coverage_accrual_multiplier: 1.0,
      uptime: true,
      notes: true,
      notes_history_quota_bytes: 100_000_000,
    },
    prices: {
      monthly: 'pro_monthly',
      yearly: 'pro_yearly',
    },
  },
  ultimate: {
    name: {
      en: "Ultimate",
    },
    slug: "ultimate",
    provides: {
      seats: 12,
      popularity_data_pool: true,
      remote_access_slots: 1,
      relay_quota_bytes: 200_000_000_000,
      backup_quota_bytes: 1_000_000_000_000,
      backup_coverage_accrual_multiplier: 1.2,
      uptime: true,
      notes: true,
      notes_history_quota_bytes: 500_000_000,
    },
    prices: {
      monthly: 'ultimate_monthly',
      yearly: 'ultimate_yearly',
    },
  },
} as Record<SubscriptionTierSlug, SubscriptionTier>

/**
 * Primary API for getting a subscription.
 */
export const getSubscription = (slug: `${SubscriptionTierSlug}`): SubscriptionTier | null => {
  if (slug in SUBSCRIPTIONS) {
    return SUBSCRIPTIONS[slug as SubscriptionTierSlug]
  } else {
    return null
  }
}

export default SUBSCRIPTIONS
