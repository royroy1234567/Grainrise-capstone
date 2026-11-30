import json
import logging
import os
import re

from urllib.parse import (
    urlencode,
)

from urllib.request import (
    Request,
    urlopen,
)

from django.core.cache import cache

from .climate_service import (
    InvalidClimateAreaError,
    normalize_cds_area,
)


logger = logging.getLogger(
    "grainrise.announcements.climate.location"
)


# ============================================================
# GEOCODING CONFIG
# ============================================================

GEOCODER_BASE_URL = os.getenv(
    "GRAINRISE_GEOCODER_URL",
    "https://nominatim.openstreetmap.org/search",
)


GEOCODER_USER_AGENT = os.getenv(
    "GRAINRISE_GEOCODER_USER_AGENT",
    "GrainRise-Capstone/1.0",
)


GEOCODER_TIMEOUT_SECONDS = int(
    os.getenv(
        "GRAINRISE_GEOCODER_TIMEOUT",
        "12",
    )
)


# ============================================================
# CACHE
#
# Geocoding results do not need to be requested repeatedly.
#
# 30 days is appropriate because city coordinates/bounds rarely
# change and this reduces external API calls on Render.
# ============================================================

LOCATION_CACHE_SECONDS = int(
    os.getenv(
        "GRAINRISE_LOCATION_CACHE_SECONDS",
        str(60 * 60 * 24 * 30),
    )
)


# ============================================================
# FORECAST BOX SETTINGS
#
# We intentionally DO NOT request a whole province.
#
# Seasonal forecasts are relatively coarse, so an extremely
# tiny city box is also unnecessary.
#
# Default half-span 0.25 degrees:
#
# center latitude +/- 0.25
# center longitude +/- 0.25
#
# This produces a compact ~0.5 x 0.5 degree box.
# ============================================================

DEFAULT_HALF_SPAN = float(
    os.getenv(
        "GRAINRISE_CLIMATE_HALF_SPAN",
        "0.25",
    )
)


MIN_HALF_SPAN = 0.10
MAX_HALF_SPAN = 0.50


# ============================================================
# EXCEPTIONS
# ============================================================

class ClimateLocationError(
    RuntimeError
):
    pass


class ClimateLocationNotFoundError(
    ClimateLocationError
):
    pass


# ============================================================
# STRING HELPERS
# ============================================================

def _clean_text(
    value,
):
    return str(
        value or ""
    ).strip()


def _strip_parentheticals(value):
    """Remove parenthetical qualifiers like '(NCR)', '(Capital)', '(North Cotabato)'."""
    text = re.sub(r"\s*\([^)]*\)", "", _clean_text(value))
    return re.sub(r"\s+", " ", text).strip(" ,-")


def _extract_parenthetical_alias(value):
    """Extract text inside parentheses if it looks like an alternate place name (e.g. 'North Cotabato')."""
    match = re.search(r"\(([^)]+)\)", _clean_text(value))
    if not match:
        return ""
    alias = re.sub(r"\s+", " ", match.group(1)).strip()
    # Ignore generic administrative tags that are not place names
    if alias.lower() in ("capital", "pob.", "pob", "ncr", "car", "barmm", "armm"):
        return ""
    return alias


def _strip_locality_designators(value):
    """
    Normalize general Philippine PSGC locality naming conventions for geocoding:
    - Strip leading 'City of ' / 'Municipality of '
    - Strip trailing Roman-numeral or slash-separated district/sub-municipality suffixes
      (e.g. 'Tondo I/II' -> 'Tondo', 'District I/II' -> 'District')
    - Expand common PSGC abbreviations ('Sta.' -> 'Santa', 'Sto.' -> 'Santo')
    """
    text = _strip_parentheticals(value)
    text = re.sub(r"^(?:city|municipality)\s+of\s+", "", text, flags=re.IGNORECASE).strip()
    text = re.sub(r"\bSta\.\s*", "Santa ", text, flags=re.IGNORECASE)
    text = re.sub(r"\bSto\.\s*", "Santo ", text, flags=re.IGNORECASE)
    # Strip trailing Roman numeral or slash-joined Roman numerals (e.g., 'I/II', 'I / II', 'III')
    text = re.sub(
        r"\s+[IVXLCDM]+(?:\s*/\s*[IVXLCDM]+)*$",
        "",
        text,
        flags=re.IGNORECASE,
    ).strip(" ,-/")
    return re.sub(r"\s+", " ", text).strip()


def _normalize_key_part(
    value,
):
    return (
        _clean_text(
            value
        )
        .lower()
        .replace(
            " ",
            "_",
        )
        .replace(
            "/",
            "_",
        )
    )


# ============================================================
# LOCATION VALIDATION
# ============================================================

def normalize_location(
    location,
):
    """
    Expected input from ClimateForecastModal:

    {
        "country": "Philippines",
        "country_code": "PH",

        "province": "Bulacan",
        "province_code": "...",

        "city": "City of Malolos",
        "city_code": "...",

        "display_name":
            "City of Malolos, Bulacan, Philippines"
    }
    """

    if not isinstance(
        location,
        dict,
    ):
        raise ClimateLocationError(
            "Forecast location is required."
        )


    country = _clean_text(
        location.get(
            "country"
        )
    )


    country_code = (
        _clean_text(
            location.get(
                "country_code"
            )
        )
        .upper()
    )


    province = _clean_text(
        location.get(
            "province"
        )
    )


    province_code = _clean_text(
        location.get(
            "province_code"
        )
    )


    city = _clean_text(
        location.get(
            "city"
        )
    )


    city_code = _clean_text(
        location.get(
            "city_code"
        )
    )


    if not country:
        country = (
            "Philippines"
        )


    if not country_code:
        country_code = (
            "PH"
        )


    # Current GrainRise location hook is Philippine PSGC based.
    if (
        country_code != "PH"
        and country.lower()
        != "philippines"
    ):
        raise ClimateLocationError(
            (
                "The current GrainRise forecast "
                "location selector supports "
                "Philippine locations only."
            )
        )


    if not province:
        raise ClimateLocationError(
            "Province is required."
        )


    if not city:
        raise ClimateLocationError(
            "City or municipality is required."
        )


    display_name = _clean_text(
        location.get(
            "display_name"
        )
    )


    if not display_name:
        display_name = (
            f"{city}, "
            f"{province}, "
            f"{country}"
        )


    return {
        "country":
            country,

        "country_code":
            country_code,

        "province":
            province,

        "province_code":
            province_code,

        "city":
            city,

        "city_code":
            city_code,

        "display_name":
            display_name,
    }


# ============================================================
# CACHE KEY
#
# Use canonical normalized (province, city) key so Admin (with PSGC
# codes) and Farmer (with names) share the same 30-day geocoding cache.
# ============================================================

def _location_cache_key(
    location,
):
    province_part = _normalize_key_part(
        _strip_parentheticals(location.get("province"))
        or location.get("province")
    )
    city_part = _normalize_key_part(
        _strip_parentheticals(location.get("city"))
        or location.get("city")
    )
    return (
        "grainrise:"
        "climate_location:v2:"
        f"{province_part}:"
        f"{city_part}"
    )


# ============================================================
# GEOCODER QUERY (GENERAL PSGC PROGRESSIVE RESOLUTION)
# ============================================================

def _build_geocoder_queries(
    location,
):
    """
    Build an ordered, deduplicated list of general Nominatim query candidates
    that handle Philippine PSGC naming conventions (parenthetical region/province
    qualifiers, 'City of ...' prefixes, compound slash/Roman-numeral sub-municipality
    names like 'Tondo I/II', and 'Sta./Sto.' abbreviations) without hardcoding
    location-specific exceptions.
    """
    raw_city = _clean_text(location.get("city"))
    raw_province = _clean_text(location.get("province"))
    country = _clean_text(location.get("country")) or "Philippines"

    clean_city = _strip_parentheticals(raw_city) or raw_city
    clean_province = _strip_parentheticals(raw_province) or raw_province
    base_city = _strip_locality_designators(raw_city) or clean_city
    province_alias = _extract_parenthetical_alias(raw_province)

    candidates = []

    def _add(query_str):
        cleaned = re.sub(r"\s+", " ", query_str).strip(" ,")
        if cleaned and cleaned not in candidates:
            candidates.append(cleaned)

    # 1. Clean PSGC locality + clean province/region (handles 'Metro Manila (NCR)' -> 'Metro Manila')
    _add(f"{clean_city}, {clean_province}, {country}")

    # 2. Normalized base locality (handles 'Tondo I/II' -> 'Tondo', 'City of Malolos' -> 'Malolos', 'Sta.' -> 'Santa')
    if base_city.lower() != clean_city.lower():
        _add(f"{base_city}, {clean_province}, {country}")

    # 3. If locality contains a slash separator (e.g. compound names), try the primary segment
    if "/" in clean_city:
        primary_segment = _strip_locality_designators(clean_city.split("/", 1)[0])
        if primary_segment and primary_segment.lower() not in (clean_city.lower(), base_city.lower()):
            _add(f"{primary_segment}, {clean_province}, {country}")

    # 4. Alternate province name inside parentheses (e.g. 'Cotabato (North Cotabato)')
    if province_alias:
        _add(f"{clean_city}, {province_alias}, {country}")
        if base_city.lower() != clean_city.lower():
            _add(f"{base_city}, {province_alias}, {country}")

    # 5. Raw original query as final fallback if different
    _add(f"{raw_city}, {raw_province}, {country}")

    return candidates


def _build_geocoder_query(
    location,
):
    queries = _build_geocoder_queries(location)
    return queries[0] if queries else f"{location['city']}, {location['province']}, {location['country']}"


# ============================================================
# GEOCODER REQUEST
# ============================================================

def _query_nominatim(query):
    params = urlencode(
        {
            "q": query,
            "format": "jsonv2",
            "limit": "1",
            "countrycodes": "ph",
            "addressdetails": "1",
        }
    )
    url = f"{GEOCODER_BASE_URL}?{params}"
    request = Request(
        url,
        headers={
            "User-Agent": GEOCODER_USER_AGENT,
            "Accept": "application/json",
        },
    )
    try:
        with urlopen(request, timeout=GEOCODER_TIMEOUT_SECONDS) as response:
            raw = response.read(64 * 1024)
    except Exception as exc:
        logger.exception("Unable to resolve climate forecast location.")
        raise ClimateLocationError(
            "Unable to resolve the selected location for climate forecasting."
        ) from exc

    try:
        payload = json.loads(raw.decode("utf-8"))
    except (json.JSONDecodeError, UnicodeDecodeError) as exc:
        raise ClimateLocationError(
            "The location service returned an invalid response."
        ) from exc

    if isinstance(payload, list) and payload:
        return payload[0]
    return None


def _request_geocoder(
    location,
):
    queries = _build_geocoder_queries(location)
    for idx, query in enumerate(queries, start=1):
        result = _query_nominatim(query)
        if result is not None:
            if idx > 1:
                logger.info(
                    "Resolved PSGC location '%s, %s' on fallback query %d/%d: '%s'.",
                    location.get("city"),
                    location.get("province"),
                    idx,
                    len(queries),
                    query,
                )
            return result

    raise ClimateLocationNotFoundError(
        "The selected city or municipality could not be located."
    )


# ============================================================
# COORDINATES
# ============================================================

def _extract_coordinates(
    geocoder_result,
):
    try:

        latitude = float(
            geocoder_result[
                "lat"
            ]
        )


        longitude = float(
            geocoder_result[
                "lon"
            ]
        )


    except (
        KeyError,
        TypeError,
        ValueError,
    ) as exc:

        raise ClimateLocationError(
            (
                "Coordinates for the selected "
                "location are unavailable."
            )
        ) from exc


    if not (
        -90 <= latitude <= 90
    ):
        raise ClimateLocationError(
            "Invalid location latitude."
        )


    if not (
        -180 <= longitude <= 180
    ):
        raise ClimateLocationError(
            "Invalid location longitude."
        )


    return (
        latitude,
        longitude,
    )


# ============================================================
# COMPACT CDS AREA
# ============================================================

def _snap_to_grid(value, step=0.5):
    """Snap coordinate center to ECMWF-compatible 0.5-degree grid alignment."""
    return round(round(float(value) / step) * step, 4)


def _build_compact_area(
    *,
    latitude,
    longitude,
):
    """
    Build a 1.0 x 1.0 degree CDS bounding box snapped to a 0.5-degree grid center.

    ECMWF System 51 seasonal-monthly-single-levels operates on a 1.0-degree (~111 km)
    spatial grid. Snapping the 1.0-degree box center to 0.5-degree increments guarantees
    at least one valid ECMWF grid point (avoiding MIR empty-area failures) while allowing
    adjacent districts/municipalities within the same coarse grid cell (e.g., Binondo and
    Tondo in Metro Manila) to safely reuse the identical CDS forecast dataset without
    triggering redundant multi-minute downloads.
    """
    half_span = max(
        0.50,
        min(
            max(DEFAULT_HALF_SPAN, 0.50),
            MAX_HALF_SPAN,
        ),
    )

    center_lat = _snap_to_grid(latitude, step=0.5)
    center_lon = _snap_to_grid(longitude, step=0.5)

    north = min(
        90.0,
        center_lat + half_span,
    )

    south = max(
        -90.0,
        center_lat - half_span,
    )

    west = max(
        -180.0,
        center_lon - half_span,
    )

    east = min(
        180.0,
        center_lon + half_span,
    )

    try:
        return normalize_cds_area(
            [
                north,
                west,
                south,
                east,
            ]
        )
    except InvalidClimateAreaError as exc:
        raise ClimateLocationError(
            (
                "Unable to build a valid climate "
                "forecast area for this location."
            )
        ) from exc


# ============================================================
# SERIALIZABLE RESULT
# ============================================================

def _build_resolved_location(
    *,
    location,
    latitude,
    longitude,
    area,
):
    return {
        "location": {
            **location,

            "latitude":
                round(
                    latitude,
                    6,
                ),

            "longitude":
                round(
                    longitude,
                    6,
                ),
        },

        "coordinates": {
            "latitude":
                round(
                    latitude,
                    6,
                ),

            "longitude":
                round(
                    longitude,
                    6,
                ),
        },

        "area": [
            round(
                float(value),
                6,
            )
            for value in area
        ],
    }


# ============================================================
# PUBLIC SELECTOR
# ============================================================

def resolve_forecast_location(
    location,
):
    """
    Convert the Admin's PSGC location selection into:

        location metadata
        latitude
        longitude
        compact CDS bounding box

    This function is intentionally lightweight.

    It:
        - does NOT call CDS
        - does NOT open xarray
        - does NOT download climate files
        - does NOT use pandas

    It may call the geocoder once.

    The resolved result is cached so repeated forecast requests
    for the same city do not repeatedly hit the geocoding
    service.
    """

    normalized_location = (
        normalize_location(
            location
        )
    )


    cache_key = (
        _location_cache_key(
            normalized_location
        )
    )


    cached = cache.get(
        cache_key
    )


    if isinstance(
        cached,
        dict,
    ):

        cached_area = (
            cached.get(
                "area"
            )
        )


        cached_location = (
            cached.get(
                "location"
            )
        )


        if (
            cached_area
            and cached_location
        ):
            return cached


    geocoder_result = (
        _request_geocoder(
            normalized_location
        )
    )


    latitude, longitude = (
        _extract_coordinates(
            geocoder_result
        )
    )


    area = (
        _build_compact_area(
            latitude=
                latitude,

            longitude=
                longitude,
        )
    )


    resolved = (
        _build_resolved_location(
            location=
                normalized_location,

            latitude=
                latitude,

            longitude=
                longitude,

            area=
                area,
        )
    )


    try:

        cache.set(
            cache_key,
            resolved,
            timeout=
                LOCATION_CACHE_SECONDS,
        )


    except Exception:

        # Cache failure must never prevent forecasting.
        logger.warning(
            (
                "Unable to cache resolved "
                "forecast location."
            ),
            exc_info=True,
        )


    return resolved


# ============================================================
# FORECAST CACHE KEY
# ============================================================

def build_forecast_cache_key(
    *,
    location,
    initialization_year,
    initialization_month,
):
    """
    Used later by admin_views / forecast orchestration.

    Example:

    grainrise:climate_forecast:
        031410000:
        2026:
        10
    """

    normalized = (
        normalize_location(
            location
        )
    )


    location_identifier = (
        normalized.get(
            "city_code"
        )
        or (
            f"{normalized['city']}-"
            f"{normalized['province']}"
        )
    )


    location_identifier = (
        _normalize_key_part(
            location_identifier
        )
    )


    return (
        "grainrise:"
        "climate_forecast:v2:"
        f"{location_identifier}:"
        f"{int(initialization_year)}:"
        f"{int(initialization_month):02d}"
    )