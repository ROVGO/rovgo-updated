(function (root) {
  const PROMO_CONFIG = {
    enabled: true,
    free_trial_days: 90,
    total_spots_per_country: 199,
    max_business_spots_per_country: 100,
    max_private_spots_per_country: 99,
    commission_percent: 0,
    auto_renew_after_trial: false,
    require_credit_card_for_trial: false,
    herzensprojekt_active: true
  };

  const PRICING_TIERS = {
    TIER_1_CH: {
      id: "TIER_1_CH",
      currency: "CHF",
      countries: ["CH", "LI", "NO", "LU"],
      private: { monthly: 14.90, yearly: 99.00 },
      business: { monthly: 29.00, yearly: 249.00 }
    },
    TIER_2_EU_GULF_US: {
      id: "TIER_2_EU_GULF_US",
      currency: "EUR",
      countries: ["DE", "FR", "AT", "IT", "NL", "BE", "ES", "PT", "SE", "DK", "FI", "IE", "GB", "US", "CA", "AU", "AE", "SA", "QA", "KW"],
      private: { monthly: 7.90, yearly: 59.00 },
      business: { monthly: 14.90, yearly: 129.00 }
    },
    TIER_3_EMERGING: {
      id: "TIER_3_EMERGING",
      currency: "USD",
      countries: ["TR", "PL", "RO", "BG", "HR", "GR", "BR", "MX", "AR", "CL", "CO", "JO", "LB", "MA", "DZ", "TN", "MY", "TH"],
      private: { monthly: 3.90, yearly: 29.00 },
      business: { monthly: 7.90, yearly: 69.00 }
    },
    TIER_4_DEVELOPING_DEFAULT: {
      id: "TIER_4_DEVELOPING_DEFAULT",
      currency: "USD",
      countries: ["DEFAULT"],
      private: { monthly: 1.90, yearly: 15.00 },
      business: { monthly: 3.90, yearly: 35.00 },
      recommendYearly: true
    }
  };

  function normalizeCountryCode(countryCode) {
    let iso = String(countryCode || "").trim().toUpperCase();
    if (iso === "UK") iso = "GB";
    return iso;
  }

  function tierIdForCountry(countryCode) {
    const iso = normalizeCountryCode(countryCode);
    const ids = Object.keys(PRICING_TIERS);
    for (let i = 0; i < ids.length; i += 1) {
      const tier = PRICING_TIERS[ids[i]];
      if (tier.countries.indexOf(iso) !== -1) return ids[i];
    }
    return "TIER_4_DEVELOPING_DEFAULT";
  }

  function clonePlan(plan) {
    return { monthly: plan.monthly, yearly: plan.yearly };
  }

  function getPricingForCountry(countryCode, counts) {
    const safeCounts = counts && typeof counts === "object" ? counts : { business: 0, private: 0 };
    const businessCount = Math.max(0, Number(safeCounts.business) || 0);
    const privateCount = Math.max(0, Number(safeCounts.private) || 0);
    const iso = normalizeCountryCode(countryCode);
    const tierId = tierIdForCountry(iso);
    const tier = PRICING_TIERS[tierId];
    const remainingBusiness = Math.max(0, PROMO_CONFIG.max_business_spots_per_country - businessCount);
    const remainingPrivate = Math.max(0, PROMO_CONFIG.max_private_spots_per_country - privateCount);
    const remainingTotal = Math.max(0, PROMO_CONFIG.total_spots_per_country - (businessCount + privateCount));
    const eligible = Boolean(
      PROMO_CONFIG.enabled &&
      remainingTotal > 0 &&
      (remainingBusiness > 0 || remainingPrivate > 0)
    );

    return {
      countryCode: iso || "DEFAULT",
      tierId: tierId,
      currency: tier.currency,
      privatePlan: clonePlan(tier.private),
      businessPlan: clonePlan(tier.business),
      recommendYearly: Boolean(tier.recommendYearly),
      commissionRate: 0,
      founderOffer: {
        eligible: eligible,
        freeDays: 90,
        totalSpots: 199,
        remainingBusiness: remainingBusiness,
        remainingPrivate: remainingPrivate,
        remainingTotal: remainingTotal,
        autoRenew: false,
        requireCreditCard: false
      }
    };
  }

  const api = {
    PROMO_CONFIG: PROMO_CONFIG,
    PRICING_TIERS: PRICING_TIERS,
    getPricingForCountry: getPricingForCountry
  };

  root.ROVGO_PRICING = api;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
