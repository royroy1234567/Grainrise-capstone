import datetime
from decimal import Decimal, InvalidOperation
import hashlib
import json
import logging
import os
import re
from zoneinfo import ZoneInfo

import requests
from django.core import signing
from django.core.cache import cache
from django.utils import timezone

from api.warehouse_function.encoder.dashboard.services import (
    _build_branch_display_name,
    _build_branch_location_label,
    _extract_three_month_climate_from_regional_dataset,
)

logger = logging.getLogger("grainrise.warehouse_encoder.request_order.forecasting")

PH_TZ = ZoneInfo("Asia/Manila")
FORECAST_SIGNING_SALT = "grainrise.warehouse_encoder.request_forecast.v1"
FORECAST_TOKEN_MAX_AGE_SECONDS = 7200  # 2 hours
FORECAST_CACHE_TTL_SECONDS = 900  # 15 minutes

MONTH_FULL_NAMES = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
]
MONTH_SHORT_NAMES = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
]


def _today_ph():
    return timezone.localtime(timezone.now(), PH_TZ).date()


def _next_month_date(today=None):
    today = today or _today_ph()
    if today.month == 12:
        return datetime.date(today.year + 1, 1, 1)
    return datetime.date(today.year, today.month + 1, 1)


def _clean_json_text(raw_text):
    if not raw_text:
        return ""
    text = raw_text.strip()
    match = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", text)
    if match:
        return match.group(1).strip()
    return text


def _normalize_for_canonical_json(obj):
    """
    Recursively normalize values for cross-language (Python <-> JS) JSON
    canonicalization so equivalent numeric values (e.g., 0.0 vs 0, 250.0 vs 250,
    26.40 vs 26.4) always produce identical canonical bytes while any actual
    value change (e.g., 250 vs 250.01 or 251) produces a different hash.
    """
    if obj is None or isinstance(obj, bool):
        return obj
    if isinstance(obj, (int, float, Decimal)):
        try:
            dec = Decimal(str(obj))
        except (InvalidOperation, ValueError):
            return obj
        if not dec.is_finite():
            return None
        if dec == 0:
            return 0
        if dec == dec.to_integral_value():
            return int(dec)
        return float(dec.normalize())
    if isinstance(obj, dict):
        return {str(k): _normalize_for_canonical_json(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [_normalize_for_canonical_json(item) for item in obj]
    return obj


def _canonical_json_bytes(obj):
    normalized = _normalize_for_canonical_json(obj)
    return json.dumps(
        normalized,
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=False,
    ).encode("utf-8")


def build_persistable_forecast_payload(forecast, cds_climate, forecast_month_iso):
    """
    Build the exact deterministic subset of fields persisted to
    `warehouse_demand_forecasting_support_from_request_orders` and signed
    for server-side integrity verification.
    """
    return {
        "forecast_month": str(forecast_month_iso)[:10],
        "recommended_quantity": round(float(forecast["recommended_quantity"]), 2),
        "baseline_forecast_quantity": round(float(forecast["baseline_forecast_quantity"]), 2),
        "climate_snapshot": cds_climate if isinstance(cds_climate, dict) else {},
        "sales_competition_snapshot": forecast.get("sales_competition_snapshot") or {},
        "supply_competition_snapshot": forecast.get("supply_competition_snapshot") or {},
        "importation_snapshot": forecast.get("importation_snapshot") or {},
        "forecast_series": forecast.get("forecast_series") or {},
        "explanation": str(forecast.get("explanation") or "").strip(),
    }


def sign_forecast_snapshot(
    warehouse_profile_id,
    warehouse_employee_id,
    product_id,
    supplier_key,
    persistable_payload,
):
    """
    Create a compressed, stateless HMAC-signed token binding the exact
    server-generated authoritative forecast snapshot and canonical digest to
    `(warehouse_profile_id, warehouse_employee_id, product_id, supplier_key)`.
    Safe across Render multi-worker deployments without shared cache dependency.
    """
    canonical_payload = _normalize_for_canonical_json(persistable_payload)
    digest = hashlib.sha256(_canonical_json_bytes(canonical_payload)).hexdigest()
    claims = {
        "wid": int(warehouse_profile_id),
        "eid": int(warehouse_employee_id),
        "pid": int(product_id),
        "sk": str(supplier_key),
        "h": digest,
        "snap": canonical_payload,
    }
    return signing.dumps(claims, salt=FORECAST_SIGNING_SALT, compress=True)


def verify_forecast_snapshot(
    forecast_token,
    warehouse_profile_id,
    warehouse_employee_id,
    product_id,
    supplier_key,
    persistable_payload=None,
):
    """
    Verify that the submitted forecast token is valid, unexpired, and bound to
    the authenticated branch, employee, product, and supplier, and that any
    submitted forecast values match the server-generated snapshot without
    manipulation.

    Returns the verified server-generated authoritative snapshot dict for
    database persistence.
    """
    if not forecast_token or not isinstance(forecast_token, str):
        raise ValueError(
            "Valid server-generated demand forecast token is required. "
            "Please wait for demand forecasting to complete before submitting."
        )

    try:
        claims = signing.loads(
            forecast_token,
            salt=FORECAST_SIGNING_SALT,
            max_age=FORECAST_TOKEN_MAX_AGE_SECONDS,
        )
    except signing.SignatureExpired:
        raise ValueError(
            "The generated demand forecast has expired. Please refresh the forecast and try again."
        )
    except signing.BadSignature:
        raise ValueError(
            "Forecast data failed server integrity verification. Please regenerate the forecast."
        )

    if (
        int(claims.get("wid", -1)) != int(warehouse_profile_id)
        or int(claims.get("eid", -1)) != int(warehouse_employee_id)
        or int(claims.get("pid", -1)) != int(product_id)
        or str(claims.get("sk") or "") != str(supplier_key)
    ):
        raise ValueError(
            "Submitted forecast does not match the selected warehouse branch, employee, product, and supplier."
        )

    authoritative_snap = claims.get("snap")
    if not isinstance(authoritative_snap, dict):
        raise ValueError(
            "The generated demand forecast snapshot is outdated. Please refresh the forecast and try again."
        )

    auth_digest = hashlib.sha256(_canonical_json_bytes(authoritative_snap)).hexdigest()
    if claims.get("h") != auth_digest:
        raise ValueError(
            "Forecast data failed server integrity verification. Please regenerate the forecast."
        )

    if persistable_payload is not None:
        submitted_digest = hashlib.sha256(_canonical_json_bytes(persistable_payload)).hexdigest()
        if claims.get("h") != submitted_digest:
            raise ValueError(
                "Submitted forecast values do not match the server-generated forecast snapshot. "
                "Please regenerate the forecast without modifying forecast values."
            )

    return authoritative_snap


def fetch_warehouse_cds_climate_from_regional_dataset(branch_info):
    """
    STRICTLY reuse the existing 6-month Copernicus CDS regional climate dataset
    in `climate_regional_datasets` via the completed Warehouse Dashboard extractor.
    NEVER calls Copernicus CDS API, NEVER downloads a dataset, NEVER fabricates values.
    """
    location_label = _build_branch_location_label(branch_info)
    extracted = _extract_three_month_climate_from_regional_dataset(branch_info)

    if extracted.get("available") and isinstance(extracted.get("climate_data"), dict):
        climate_data = dict(extracted["climate_data"])
        climate_data["available"] = True
        return climate_data

    return {
        "source": "Copernicus Climate Data Store (CDS) Regional Grid",
        "location": location_label or "Warehouse Branch Location Unavailable",
        "province": str((branch_info or {}).get("province") or "").strip(),
        "city": str((branch_info or {}).get("municipality") or "").strip(),
        "barangay": str((branch_info or {}).get("barangay") or "").strip(),
        "months": [],
        "available": False,
        "reason": extracted.get("reason")
        or "Stored 6-month Copernicus CDS regional climate dataset is currently unavailable.",
    }


def _compute_baseline_and_recommended_fallback(product, historical_sales, current_month_sales):
    """
    Compute deterministic baseline monthly demand (`baseline_forecast_quantity`)
    and procurement recommendation (`recommended_quantity`) cleanly distinguished
    from each other without inventing synthetic series.
    """
    stock_qty = max(0.0, float(product.get("stock_quantity") or 0.0))
    expiry_status = product.get("expiry_status")
    status = str(product.get("status") or "active").strip().lower()

    # Usable stock excludes expired or archived stock.
    if status == "archived" or expiry_status == "Expired":
        usable_stock = 0.0
    elif expiry_status == "Near Expiry":
        # Conservative usable carryover for near-expiry stock (50% assumed sellable before expiry)
        usable_stock = round(stock_qty * 0.5, 2)
    else:
        usable_stock = stock_qty

    curr_actual = max(0.0, float((current_month_sales or {}).get("total_actual_sales") or 0.0))
    hist_values = [
        float(item["total_sold"])
        for item in (historical_sales or [])
        if float(item.get("total_sold") or 0.0) > 0
    ]

    if hist_values:
        # Weighted average placing slightly higher weight on most recent active months
        if len(hist_values) >= 3:
            recent_avg = sum(hist_values[-3:]) / 3.0
            overall_avg = sum(hist_values) / len(hist_values)
            baseline = round((recent_avg * 0.6) + (overall_avg * 0.4), 2)
        else:
            baseline = round(sum(hist_values) / len(hist_values), 2)
        used_zero_history_fallback = False
    elif curr_actual > 0:
        baseline = round(curr_actual, 2)
        used_zero_history_fallback = False
    else:
        # Transparent minimum replenishment baseline when no historical sales exist:
        # bring warehouse stock cleanly above the 200 kg low-stock threshold (e.g. 250 kg).
        baseline = 250.0
        used_zero_history_fallback = True

    baseline = max(0.0, round(baseline, 2))
    # Recommended procurement covers forecasted demand + 15% safety buffer minus usable stock,
    # floored at a sensible positive procurement minimum (> 0).
    target_stock = baseline * 1.15
    net_needed = max(target_stock - usable_stock, max(100.0, baseline * 0.5))
    recommended = round(max(25.0, net_needed), 2)

    return baseline, recommended, usable_stock, used_zero_history_fallback


def _build_authentic_forecast_series(current_month_sales, baseline_qty, recommended_qty, historical_sales):
    """
    Build structured series strictly from real data points without inventing
    fake weekly breakdowns or arbitrary future multi-month trajectories.
    """
    today = _today_ph()
    next_m = _next_month_date(today)
    curr_label = f"{MONTH_FULL_NAMES[today.month - 1]} {today.year}"
    next_label = f"{MONTH_FULL_NAMES[next_m.month - 1]} {next_m.year}"

    return {
        "current_month": {
            "month": curr_label,
            "actual_sales_kg": round(float((current_month_sales or {}).get("total_actual_sales") or 0.0), 2),
        },
        "next_month": {
            "month": next_label,
            "forecasted_demand_kg": round(float(baseline_qty), 2),
            "recommended_procurement_kg": round(float(recommended_qty), 2),
        },
        "historical_months_count": len(historical_sales or []),
    }


def _build_warehouse_forecasting_prompt(
    product,
    branch_info,
    historical_sales,
    current_month_sales,
    cds_climate,
    computed_baseline,
    computed_recommended,
    usable_stock,
):
    today = _today_ph()
    next_m = _next_month_date(today)
    next_month_label = f"{MONTH_FULL_NAMES[next_m.month - 1]} {next_m.year}"

    p_name = product.get("product_name") or "Milled Rice"
    stock_qty = float(product.get("stock_quantity") or 0.0)
    exp_date = product.get("expiry_date") or "Not specified"
    exp_status = product.get("expiry_status") or "No active expiry warning"
    status = product.get("status") or "active"
    eligibility_reason = product.get("eligibility_reason") or "Low Stock"
    supplier_name = product.get("supplier_display_name") or "Selected Supplier"
    supplier_source_label = product.get("supplier_source_label") or "Supplier"
    shelf_loc = product.get("shelf_location") or "Main Warehouse"

    b_name = _build_branch_display_name(branch_info)
    province = str((branch_info or {}).get("province") or "").strip()
    municipality = str((branch_info or {}).get("municipality") or "").strip()
    barangay = str((branch_info or {}).get("barangay") or "").strip()
    location_parts = [p for p in [barangay, municipality, province, "Philippines"] if p]
    full_loc = ", ".join(location_parts) if location_parts else "Philippines (Branch location incomplete)"
    short_loc = ", ".join([p for p in [municipality, province] if p]) or full_loc

    if historical_sales:
        hist_lines = [f"- {item['month']}: {item['total_sold']:,.2f} kg" for item in historical_sales]
        hist_text = "\n".join(hist_lines)
        total_hist_qty = round(sum(float(item["total_sold"]) for item in historical_sales), 2)
    else:
        hist_text = "No historical sales recorded in the past 12 months for this product and supplier combination."
        total_hist_qty = 0.0

    curr_actual = round(float((current_month_sales or {}).get("total_actual_sales") or 0.0), 2)
    curr_ftf = round(float((current_month_sales or {}).get("ftf_sales") or 0.0), 2)
    curr_online = round(float((current_month_sales or {}).get("online_sales") or 0.0), 2)

    if cds_climate.get("available") and cds_climate.get("months"):
        cds_lines = []
        for m in cds_climate["months"]:
            wind_part = (
                f", Avg Wind {m['average_wind_speed_kmh']} km/h"
                if m.get("average_wind_speed_kmh") is not None
                else ""
            )
            cds_lines.append(
                f"- {m.get('month')}: Total Rainfall {m.get('total_precipitation_mm')} mm, "
                f"Avg Temperature {m.get('average_temperature_c')} °C{wind_part}"
            )
        cds_summary = "\n".join(cds_lines)
    else:
        cds_summary = (
            f"Regional Copernicus CDS climate data unavailable: "
            f"{cds_climate.get('reason') or 'No active regional dataset found.'} "
            f"(Do NOT invent rainfall or temperature figures.)"
        )

    # 6-month importation window: previous 2 months, current month, upcoming 3 months
    window_months = []
    for offset in range(-2, 4):
        m_idx = (today.month - 1 + offset) % 12 + 1
        y_val = today.year + ((today.month - 1 + offset) // 12)
        window_months.append(f"{MONTH_SHORT_NAMES[m_idx - 1]} {y_val}")

    system_instruction = (
        "You are GrainRise AI, an agricultural demand forecasting and rice market intelligence engine "
        "built specifically for Philippine rice distribution warehouses procuring milled rice from "
        "GRAINRISE Millers and Non-GRAINRISE suppliers.\n\n"
        "STRICT RULES:\n"
        "1. Return ONLY valid JSON matching the exact schema below without markdown fences.\n"
        "2. Distinguish clearly between `baseline_forecast_quantity` (forecasted monthly demand for "
        f"{next_month_label}, >= 0) and `recommended_quantity` (recommended procurement quantity > 0 "
        "accounting for current usable warehouse stock, expiry condition, climate, and supply risk).\n"
        "3. Do NOT fabricate historical sales, competitors, sales figures, rainfall/temperature values, "
        "import volumes, or future import arrival schedules. Clearly distinguish verified market "
        "context from analytical inference, and explicitly note data limitations when evidence is limited.\n"
        "4. Examine TWO distinct competition perspectives around the Warehouse branch locality:\n"
        "   - Local rice sales competition (competing rice wholesalers, public market rice retailers, "
        "     supermarkets, and distribution outlets competing for retailer/consumer buyers).\n"
        "   - Local rice supply competition (competing rice warehouses, distributors, traders, and bulk "
        "     buyers competing for milled rice supply from commercial millers).\n"
        "5. Examine Philippine rice importation across the 6-month window (previous 2 months, current month, "
        "   and upcoming 3 months): reported DA-BPI / BOC trends, tariff environment, and discharge port "
        "   relevance (e.g., Port of Manila, Subic, Batangas) while explicitly noting uncertainty for "
        "   future months.\n"
        "6. The `explanation` (Forecast Guide) MUST be EXACTLY THREE detailed paragraphs separated by "
        "   blank lines (`\\n\\n`):\n"
        "   - Paragraph 1: Discuss the actual Warehouse business name, location, historical sales patterns "
        "     (or lack thereof), current inventory quantity, expiry condition, and the actual 3-month "
        "     Copernicus CDS monthly rainfall and temperature figures (with units) and their implications "
        "     for milled rice supply, logistics, storage, and demand.\n"
        "   - Paragraph 2: Discuss local rice sales competition, supply competition among rice buyers and "
        "     distributors, and Philippine rice importation across the 6-month window. Include identifiable "
        "     local businesses/markets only where verifiable; clearly distinguish verified facts from "
        "     inference and state visibility limitations.\n"
        "   - Paragraph 3: Explicitly justify the exact `recommended_quantity` (in kg) compared to "
        "     `baseline_forecast_quantity`, explaining how usable inventory, expiry risk, climate outlook, "
        "     competition, importation pressures, and stockout vs. overstocking risks shaped the number "
        "     for this specific product, supplier, and warehouse branch. State fallback assumptions clearly "
        "     if historical sales or market visibility are limited."
    )

    user_prompt = f"""
Generate a Warehouse milled-rice demand forecast and procurement recommendation for:

1. WAREHOUSE BRANCH & LOCATION:
- Warehouse Business Name: {b_name}
- Full Location: {full_loc}
- Municipality / Province: {short_loc}

2. SELECTED PRODUCT & SUPPLIER:
- Product Variant: {p_name}
- Supplier: {supplier_name} ({supplier_source_label})
- Current Inventory Quantity: {stock_qty:,.2f} kg (Usable carryover estimate: {usable_stock:,.2f} kg)
- Inventory Status: {status}
- Eligibility Reason: {eligibility_reason}
- Expiration Date: {exp_date} (Expiry Status: {exp_status})
- Shelf Location: {shelf_loc}

3. ACTUAL HISTORICAL WAREHOUSE SALES (Last 12 Months, FTF + Delivered Online):
{hist_text}
- Total 12-Month Historical Sales: {total_hist_qty:,.2f} kg
- Current Month Actual Sales ({MONTH_FULL_NAMES[today.month - 1]} {today.year}): {curr_actual:,.2f} kg (FTF: {curr_ftf:,.2f} kg, Delivered Online: {curr_online:,.2f} kg)
- Deterministic Statistical Reference Baseline: {computed_baseline:,.2f} kg
- Deterministic Reference Procurement Suggestion: {computed_recommended:,.2f} kg

4. 3-MONTH COPERNICUS CDS CLIMATE FORECAST (Stored Regional Dataset):
{cds_summary}

5. MARKET & IMPORTATION RESEARCH SCOPE:
- Target Forecast Month: {next_month_label}
- 6-Month Importation Window (Prev 2, Current, Next 3): {', '.join(window_months)}
- Locality: {short_loc}

OUTPUT JSON SCHEMA:
{{
  "baseline_forecast_quantity": <float >= 0 representing forecasted demand for {next_month_label}>,
  "recommended_quantity": <float > 0 representing recommended procurement quantity to order>,
  "sales_competition_snapshot": {{
    "identifiable_competitors_count": "<int or 'Limited online visibility'>",
    "categories": ["Rice Retailers", "Rice Wholesalers", "Public Market Dealers"],
    "competitors_list": [
      {{"name": "<verifiable business/market name only, omit if none verified>", "type": "<category>", "location": "<location>", "notes": "<evidence or relevance>"}}
    ],
    "location_relevance": "<text>",
    "source_references": "<text>",
    "limitations": "<text>"
  }},
  "supply_competition_snapshot": {{
    "identifiable_competitors_count": "<int or 'Limited online visibility'>",
    "categories": ["Rice Warehouses", "Wholesale Rice Distributors", "Commercial Rice Buyers"],
    "competitors_list": [
      {{"name": "<verifiable business/hub name only, omit if none verified>", "type": "<category>", "location": "<location>", "notes": "<evidence or relevance>"}}
    ],
    "location_relevance": "<text>",
    "source_references": "<text>",
    "limitations": "<text>"
  }},
  "importation_snapshot": {{
    "window_covered": "{window_months[0]} to {window_months[-1]}",
    "recent_import_volume_trends": "<text distinguishing reported info vs inference>",
    "scheduled_or_reported_arrivals": "<text without fabricating future shipments>",
    "port_and_regional_relevance": "<text>",
    "tariff_and_market_impact": "<text>",
    "limitations": "<text>"
  }},
  "explanation": "<EXACTLY 3 detailed paragraphs separated by \\n\\n>"
}}
"""
    return system_instruction, user_prompt


def _execute_ai_completion(system_instruction, user_prompt):
    """
    Invoke GrainRise Gemini AI endpoint with candidate model fallbacks,
    preserving Miller Encoder's integration pattern and Render timeouts.
    """
    api_key = os.getenv("GRAINRISE_AI_API_KEY")
    if not api_key:
        logger.warning("GRAINRISE_AI_API_KEY not configured; falling back to deterministic forecast.")
        return None

    configured_model = (os.getenv("GRAINRISE_AI_MODEL") or "gemini-flash-lite-latest").strip()
    candidate_models = []
    for m in [configured_model, "gemini-2.5-flash", "gemini-flash-latest", "gemini-flash-lite-latest"]:
        if m and m not in candidate_models:
            candidate_models.append(m)

    base_endpoint = (os.getenv("GRAINRISE_AI_ENDPOINT") or "").strip()
    headers = {
        "Content-Type": "application/json",
        "X-goog-api-key": api_key,
    }
    payload = {
        "systemInstruction": {
            "parts": [{"text": system_instruction}],
        },
        "contents": [
            {
                "role": "user",
                "parts": [{"text": user_prompt}],
            }
        ],
        "generationConfig": {
            "temperature": 0.25,
            "responseMimeType": "application/json",
        },
    }

    for model_name in candidate_models:
        if base_endpoint and ":generateContent" in base_endpoint and model_name == configured_model:
            url = base_endpoint
        else:
            url = (
                f"https://generativelanguage.googleapis.com/v1beta/models/"
                f"{model_name}:generateContent"
            )
        try:
            resp = requests.post(url, headers=headers, json=payload, timeout=28)
            if resp.status_code in (429, 500, 502, 503, 504):
                logger.warning(
                    "Gemini model %s returned HTTP %s; trying fallback model.",
                    model_name,
                    resp.status_code,
                )
                continue
            if resp.status_code != 200:
                logger.warning(
                    "Gemini model %s failed with HTTP %s: %s",
                    model_name,
                    resp.status_code,
                    resp.text[:250],
                )
                continue

            body = resp.json()
            candidates = body.get("candidates") or []
            if not candidates:
                continue
            parts = ((candidates[0].get("content") or {}).get("parts")) or []
            raw_text = "".join(str(p.get("text") or "") for p in parts).strip()
            cleaned = _clean_json_text(raw_text)
            parsed = json.loads(cleaned)
            if isinstance(parsed, dict):
                return parsed
        except Exception as exc:
            logger.warning("Gemini model %s request failed: %s", model_name, exc)
            continue

    return None


def _build_deterministic_fallback_forecast(
    product,
    branch_info,
    historical_sales,
    current_month_sales,
    cds_climate,
    baseline,
    recommended,
    usable_stock,
    used_zero_history_fallback,
):
    today = _today_ph()
    next_m = _next_month_date(today)
    next_month_label = f"{MONTH_FULL_NAMES[next_m.month - 1]} {next_m.year}"

    b_name = _build_branch_display_name(branch_info)
    location_label = _build_branch_location_label(branch_info) or "the warehouse branch locality"
    p_name = product.get("product_name") or "Milled Rice"
    supplier_name = product.get("supplier_display_name") or "the selected supplier"
    supplier_source_label = product.get("supplier_source_label") or "Supplier"
    stock_qty = float(product.get("stock_quantity") or 0.0)
    exp_date = product.get("expiry_date")
    exp_status = product.get("expiry_status")
    eligibility_reason = product.get("eligibility_reason") or "Low Stock"
    curr_actual = float((current_month_sales or {}).get("total_actual_sales") or 0.0)

    window_months = []
    for offset in range(-2, 4):
        m_idx = (today.month - 1 + offset) % 12 + 1
        y_val = today.year + ((today.month - 1 + offset) // 12)
        window_months.append(f"{MONTH_SHORT_NAMES[m_idx - 1]} {y_val}")

    if historical_sales:
        total_hist = sum(float(item["total_sold"]) for item in historical_sales)
        hist_sentence = (
            f"Over the past 12 months, {b_name} recorded {total_hist:,.2f} kg of verified sales across "
            f"{len(historical_sales)} active sales month(s) for {p_name} supplied by {supplier_name}, "
            f"with {curr_actual:,.2f} kg sold so far in {MONTH_FULL_NAMES[today.month - 1]} {today.year}."
        )
    else:
        hist_sentence = (
            f"No historical face-to-face or delivered online sales were recorded in the past 12 months "
            f"for {p_name} supplied by {supplier_name} at {b_name} (current-month sales: {curr_actual:,.2f} kg)."
        )

    expiry_phrase = (
        f"with an expiration date of {exp_date} ({exp_status})"
        if exp_date and exp_status
        else (f"with an expiration date of {exp_date}" if exp_date else "with no recorded expiry date")
    )

    if cds_climate.get("available") and cds_climate.get("months"):
        climate_parts = [
            f"{m['month']} ({m['total_precipitation_mm']} mm rainfall, {m['average_temperature_c']} °C avg temp)"
            for m in cds_climate["months"][:3]
        ]
        climate_sentence = (
            f"Stored Copernicus CDS regional climate data for {location_label} indicates "
            f"{'; '.join(climate_parts)}. Wetter or warmer periods may increase inbound transport "
            f"delays, ambient moisture exposure during storage, and retailer restocking volatility."
        )
    else:
        climate_sentence = (
            f"Regional Copernicus CDS climate data for {location_label} is currently unavailable "
            f"({cds_climate.get('reason') or 'dataset pending refresh'}), so climate-adjusted risk "
            f"cannot be quantified from meteorological values at this time."
        )

    para_1 = (
        f"{b_name} in {location_label} currently holds {stock_qty:,.2f} kg of {p_name} "
        f"({eligibility_reason}, {expiry_phrase}). {hist_sentence} {climate_sentence}"
    )

    para_2 = (
        f"In {location_label}, milled rice distribution faces ongoing sales competition from local "
        f"public-market rice retailers, wholesale grain dealers, and supermarket outlets competing for "
        f"retailer and household buyers, alongside supply competition from neighboring rice warehouses "
        f"and bulk distributors sourcing milled rice from commercial millers. Because live online market "
        f"listings and private wholesale volumes are not fully visible in this fallback mode, specific "
        f"competitor names and local market shares are treated as unverified rather than assumed. "
        f"Across the {window_months[0]} to {window_months[-1]} national importation window, Philippine "
        f"commercial rice imports entering through major Luzon ports (such as the Port of Manila and Subic) "
        f"continue to influence wholesale price ceilings, though exact future shipment schedules and "
        f"branch-level allocations remain uncertain."
    )

    if used_zero_history_fallback:
        assumption_note = (
            f"Because 12-month sales history is currently unavailable for this product-and-supplier pair, "
            f"this deterministic fallback applies a conservative baseline demand estimate of "
            f"{baseline:,.2f} kg for {next_month_label} to restore healthy stock above the 200 kg low-stock threshold."
        )
    else:
        assumption_note = (
            f"Based on verified historical sales trends, next-month forecasted demand for {next_month_label} "
            f"is estimated at {baseline:,.2f} kg."
        )

    para_3 = (
        f"For {p_name} sourced from {supplier_name} ({supplier_source_label}), the recommended "
        f"procurement quantity is {recommended:,.2f} kg. {assumption_note} Accounting for an estimated "
        f"{usable_stock:,.2f} kg of usable carryover inventory (adjusting for the current "
        f"{eligibility_reason} condition and expiry risk), ordering {recommended:,.2f} kg provides a "
        f"controlled replenishment buffer to prevent stockouts during upcoming demand while avoiding "
        f"excessive overstocking that could deteriorate under regional weather and import-price pressure."
    )

    explanation = f"{para_1}\n\n{para_2}\n\n{para_3}"

    return {
        "baseline_forecast_quantity": round(float(baseline), 2),
        "recommended_quantity": round(float(recommended), 2),
        "forecast_series": _build_authentic_forecast_series(
            current_month_sales, baseline, recommended, historical_sales
        ),
        "sales_competition_snapshot": {
            "identifiable_competitors_count": "Limited visibility",
            "categories": ["Public Market Rice Retailers", "Wholesale Rice Dealers", "Supermarket Outlets"],
            "competitors_list": [],
            "location_relevance": location_label,
            "source_references": "Deterministic fallback (live AI web/market synthesis unavailable)",
            "limitations": "Specific local competitors and sales volumes could not be verified without live market synthesis.",
        },
        "supply_competition_snapshot": {
            "identifiable_competitors_count": "Limited visibility",
            "categories": ["Regional Rice Warehouses", "Wholesale Grain Distributors", "Bulk Rice Traders"],
            "competitors_list": [],
            "location_relevance": location_label,
            "source_references": "Deterministic fallback (private wholesale procurement operates offline)",
            "limitations": "Direct competing warehouse procurement volumes are not publicly disclosed.",
        },
        "importation_snapshot": {
            "window_covered": f"{window_months[0]} to {window_months[-1]}",
            "recent_import_volume_trends": (
                "Fallback summary: exact recent import volume statistics were not retrieved live; "
                "monitor official DA-BPI and BOC bulletins."
            ),
            "scheduled_or_reported_arrivals": (
                "Future import arrival schedules are not fabricated and remain subject to official announcements."
            ),
            "port_and_regional_relevance": (
                f"Major Luzon ports (Port of Manila, Subic, Batangas) influence wholesale supply entering {location_label}."
            ),
            "tariff_and_market_impact": (
                "Imported commercial rice can cap wholesale selling margins during high-arrival periods."
            ),
            "limitations": "Live importation research was unavailable during deterministic fallback.",
        },
        "explanation": explanation,
    }


def generate_warehouse_demand_forecast(
    warehouse_profile_id,
    warehouse_employee_id,
    product,
    branch_info,
    historical_sales,
    current_month_sales,
    *,
    force_refresh=False,
):
    """
    Orchestrate Warehouse Encoder demand forecasting:
    1. Strictly extract 3-month climate from stored `climate_regional_datasets` (NO CDS API calls).
    2. Compute deterministic statistical reference baseline & recommended procurement quantity.
    3. Reuse short-TTL cache for identical `(warehouse_profile_id, warehouse_employee_id, product_id, supplier_key)`
       unless `force_refresh=True`.
    4. Invoke Gemini AI with Warehouse-specific context; fall back cleanly on failure.
    5. Attach authentic `forecast_series` (NO invented weekly/multi-month points) and an
       HMAC-signed `forecast_token` carrying the verified authoritative snapshot for submission.
    """
    today = _today_ph()
    next_m = _next_month_date(today)
    forecast_month_iso = next_m.isoformat()

    cache_key = (
        f"grainrise:wh_enc:req_forecast_cache:v2:"
        f"{int(warehouse_profile_id)}:{int(warehouse_employee_id)}:"
        f"{int(product['product_id'])}:{product['supplier_key']}"
    )
    if not force_refresh:
        try:
            cached = cache.get(cache_key)
            if isinstance(cached, dict) and cached.get("forecast_token") and cached.get("forecast"):
                return cached
        except Exception:
            pass

    # 1. Extract 3-month climate strictly from stored regional dataset
    cds_climate = fetch_warehouse_cds_climate_from_regional_dataset(branch_info)

    # 2. Deterministic statistical baseline & recommendation reference
    det_baseline, det_recommended, usable_stock, used_zero_history_fallback = (
        _compute_baseline_and_recommended_fallback(product, historical_sales, current_month_sales)
    )

    # 3. Call Gemini AI
    sys_prompt, user_prompt = _build_warehouse_forecasting_prompt(
        product=product,
        branch_info=branch_info,
        historical_sales=historical_sales,
        current_month_sales=current_month_sales,
        cds_climate=cds_climate,
        computed_baseline=det_baseline,
        computed_recommended=det_recommended,
        usable_stock=usable_stock,
    )
    ai_result = _execute_ai_completion(sys_prompt, user_prompt)

    is_fallback = False
    validated_forecast = None

    if isinstance(ai_result, dict):
        try:
            rec_qty = float(ai_result.get("recommended_quantity"))
        except (TypeError, ValueError):
            rec_qty = None

        try:
            base_qty = float(ai_result.get("baseline_forecast_quantity"))
        except (TypeError, ValueError):
            base_qty = det_baseline

        explanation_text = str(ai_result.get("explanation") or "").strip()

        if (
            rec_qty is not None
            and rec_qty > 0
            and base_qty is not None
            and base_qty >= 0
            and len(explanation_text) >= 80
        ):
            rec_qty = round(rec_qty, 2)
            base_qty = round(base_qty, 2)
            validated_forecast = {
                "forecast_month": forecast_month_iso,
                "baseline_forecast_quantity": base_qty,
                "recommended_quantity": rec_qty,
                "forecast_series": _build_authentic_forecast_series(
                    current_month_sales, base_qty, rec_qty, historical_sales
                ),
                "climate_snapshot": cds_climate,
                "sales_competition_snapshot": (
                    ai_result.get("sales_competition_snapshot")
                    if isinstance(ai_result.get("sales_competition_snapshot"), dict)
                    else {}
                ),
                "supply_competition_snapshot": (
                    ai_result.get("supply_competition_snapshot")
                    if isinstance(ai_result.get("supply_competition_snapshot"), dict)
                    else {}
                ),
                "importation_snapshot": (
                    ai_result.get("importation_snapshot")
                    if isinstance(ai_result.get("importation_snapshot"), dict)
                    else {}
                ),
                "explanation": explanation_text,
            }

    if validated_forecast is None:
        is_fallback = True
        fallback = _build_deterministic_fallback_forecast(
            product=product,
            branch_info=branch_info,
            historical_sales=historical_sales,
            current_month_sales=current_month_sales,
            cds_climate=cds_climate,
            baseline=det_baseline,
            recommended=det_recommended,
            usable_stock=usable_stock,
            used_zero_history_fallback=used_zero_history_fallback,
        )
        fallback["forecast_month"] = forecast_month_iso
        fallback["climate_snapshot"] = cds_climate
        validated_forecast = fallback

    persistable = build_persistable_forecast_payload(
        validated_forecast,
        cds_climate,
        forecast_month_iso,
    )
    forecast_token = sign_forecast_snapshot(
        warehouse_profile_id=warehouse_profile_id,
        warehouse_employee_id=warehouse_employee_id,
        product_id=product["product_id"],
        supplier_key=product["supplier_key"],
        persistable_payload=persistable,
    )

    result_payload = {
        "forecast": validated_forecast,
        "cds_climate": cds_climate,
        "forecast_month": forecast_month_iso,
        "forecast_token": forecast_token,
        "is_fallback": is_fallback,
        "generated_at": timezone.now().isoformat(),
    }

    try:
        cache.set(cache_key, result_payload, timeout=FORECAST_CACHE_TTL_SECONDS)
    except Exception:
        pass

    return result_payload
