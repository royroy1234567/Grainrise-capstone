/**
 * Shared Philippine address parser for Supplier Management Edit screens.
 *
 * Saved addresses are typically composed as:
 *   [street, barangay, municipality, province, postalCode].filter(Boolean).join(", ")
 *
 * Handles:
 *   - 2, 3, 4, 5+ comma-separated segments
 *   - Optional trailing 4-digit Philippine postal code (e.g. "3100")
 *   - Optional street and/or optional barangay
 *   - Case-insensitive and whitespace-normalized matching against loaded province/municipality/barangay options
 *   - Never clears or destroys unresolvable/freeform addresses (returns matchedProvince: false + rawAddress)
 */

export function normalizeLocationName(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function getOptionLabel(opt) {
  if (typeof opt === "string") return opt;
  if (opt && typeof opt === "object") return String(opt.name || opt.label || "");
  return "";
}

export function findMatchingOption(options = [], candidate = "") {
  const norm = normalizeLocationName(candidate);
  if (!norm || !Array.isArray(options) || options.length === 0) return null;

  // 1. Exact normalized match
  const exact = options.find(
    (opt) => normalizeLocationName(getOptionLabel(opt)) === norm
  );
  if (exact) return exact;

  // 2. Fallback: match ignoring "City of " / " City" / "Municipality of " prefixes/suffixes
  const stripAdmin = (s) =>
    s
      .replace(/^city of\s+/i, "")
      .replace(/^municipality of\s+/i, "")
      .replace(/\s+city$/i, "")
      .trim();

  const strippedNorm = stripAdmin(norm);
  if (!strippedNorm) return null;

  return (
    options.find(
      (opt) => stripAdmin(normalizeLocationName(getOptionLabel(opt))) === strippedNorm
    ) || null
  );
}

export function parsePhilippineAddress(fullAddress, provinceOptions = []) {
  const rawAddress = String(fullAddress || "").trim();
  const empty = {
    street: "",
    barangay: "",
    municipality: "",
    province: "",
    postalCode: "",
    matchedProvince: false,
    rawAddress,
  };

  if (!rawAddress) return empty;

  const parts = rawAddress
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length === 0) return empty;

  // 1. Detect trailing 4-digit Philippine postal code
  let postalCode = "";
  const working = [...parts];
  if (working.length > 0 && /^\d{4}$/.test(working[working.length - 1])) {
    postalCode = working.pop();
  }

  if (working.length === 0) {
    return { ...empty, postalCode };
  }

  // 2. Locate province from right-to-left using loaded provinceOptions if available
  let provinceIdx = -1;
  let matchedProvinceOption = null;

  if (Array.isArray(provinceOptions) && provinceOptions.length > 0) {
    for (let i = working.length - 1; i >= 0; i--) {
      const match = findMatchingOption(provinceOptions, working[i]);
      if (match) {
        provinceIdx = i;
        matchedProvinceOption = match;
        break;
      }
    }
  } else {
    // Fallback heuristic when provinceOptions aren't loaded yet: last token is province
    provinceIdx = working.length - 1;
  }

  if (provinceIdx === -1) {
    // Could not match any province option — preserve rawAddress as street/manual fallback
    return {
      street: rawAddress,
      barangay: "",
      municipality: "",
      province: "",
      postalCode,
      matchedProvince: false,
      rawAddress,
    };
  }

  const province = matchedProvinceOption
    ? getOptionLabel(matchedProvinceOption)
    : working[provinceIdx];
  const beforeProvince = working.slice(0, provinceIdx);

  let municipality = "";
  let barangay = "";
  let street = "";

  if (beforeProvince.length === 1) {
    municipality = beforeProvince[0];
  } else if (beforeProvince.length === 2) {
    // Could be [barangay, municipality] OR [street, municipality]
    // Store in barangay and let prefill resolve against municipality's barangay list:
    // if it matches a barangay option -> barangay; otherwise -> street!
    barangay = beforeProvince[0];
    municipality = beforeProvince[1];
  } else if (beforeProvince.length >= 3) {
    municipality = beforeProvince[beforeProvince.length - 1];
    barangay = beforeProvince[beforeProvince.length - 2];
    street = beforeProvince.slice(0, beforeProvince.length - 2).join(", ");
  }

  return {
    street,
    barangay,
    municipality,
    province,
    postalCode,
    matchedProvince: Boolean(matchedProvinceOption),
    ambiguousLeadingSegment: beforeProvince.length === 2,
    rawAddress,
  };
}

/**
 * Sequential cascading prefill step for usePhilippineAddress() inside Edit modals.
 * Preserves saved locations across 2/3/4/5+ segment addresses without clearing on lookup miss.
 */
export async function runPhilippineAddressPrefill({
  pendingPrefill,
  address,
  setPendingPrefill,
  onStreetFallback,
  onUnmatchedAddress,
}) {
  if (!pendingPrefill || !address) return;

  // 0. If opened before provinceOptions loaded, re-parse once provinces arrive
  if (!pendingPrefill.matchedProvince && pendingPrefill.rawAddress) {
    if (address.loading?.provinces || !address.provinceOptions?.length) return;
    const reparsed = parsePhilippineAddress(
      pendingPrefill.rawAddress,
      address.provinceOptions
    );
    if (reparsed.matchedProvince) {
      if (reparsed.street !== pendingPrefill.street) {
        onStreetFallback?.(reparsed.street, true);
      }
      setPendingPrefill(reparsed);
    } else {
      onUnmatchedAddress?.(pendingPrefill.rawAddress);
      setPendingPrefill(null);
    }
    return;
  }

  // 1. Select Province
  if (
    pendingPrefill.province &&
    normalizeLocationName(address.province) !==
      normalizeLocationName(pendingPrefill.province)
  ) {
    if (address.loading?.provinces || !address.provinceOptions?.length) return;
    const match = findMatchingOption(
      address.provinceOptions,
      pendingPrefill.province
    );
    if (match) {
      await address.selectProvince(match);
    } else {
      onUnmatchedAddress?.(pendingPrefill.rawAddress);
      setPendingPrefill(null);
    }
    return;
  }

  // 2. Select Municipality
  if (
    pendingPrefill.municipality &&
    address.province &&
    normalizeLocationName(address.municipality) !==
      normalizeLocationName(pendingPrefill.municipality)
  ) {
    if (address.loading?.municipalities || !address.municipalityOptions?.length) {
      return;
    }
    const match = findMatchingOption(
      address.municipalityOptions,
      pendingPrefill.municipality
    );
    if (match) {
      await address.selectMunicipality(match);
    } else {
      onUnmatchedAddress?.(pendingPrefill.rawAddress);
      setPendingPrefill(null);
    }
    return;
  }

  // 3. Select Barangay & Postal Code
  if (
    pendingPrefill.barangay &&
    address.municipality &&
    normalizeLocationName(address.barangay) !==
      normalizeLocationName(pendingPrefill.barangay)
  ) {
    if (address.loading?.barangays) return;
    const match = findMatchingOption(
      address.barangayOptions,
      pendingPrefill.barangay
    );
    if (match) {
      address.selectBarangay(match);
    } else if (pendingPrefill.ambiguousLeadingSegment) {
      onStreetFallback?.(pendingPrefill.barangay, false);
    }
    if (pendingPrefill.postalCode) {
      address.updatePostalCode(pendingPrefill.postalCode);
    }
    setPendingPrefill(null);
    return;
  }

  // 4. Finalize postal code when no barangay segment was saved
  if (
    address.province &&
    (!pendingPrefill.municipality || address.municipality) &&
    !address.loading?.municipalities &&
    !address.loading?.barangays
  ) {
    if (pendingPrefill.postalCode && address.postalCode !== pendingPrefill.postalCode) {
      address.updatePostalCode(pendingPrefill.postalCode);
    }
    setPendingPrefill(null);
  }
}
