# Sprint 13: Forecasting & Decision Support

### User Story (13.1): Demand Forecasting

As a Farmer or Warehouse/Miller Encoder, I want to view predicted rice and palay demand charts generated from historical sales and receive demand-forecast suggestions inside restock requests, so that production and replenishment decisions are data-driven.

#### High-Level Requirement

The system shall train and run a scheduled demand forecasting model on historical POS (10.1) and online order (10.4) sales datasets, storing predicted demand outputs per rice variety and time horizon.

Authenticated Farmers and Warehouse/Miller Encoders must be able to view predicted demand charts on the Demand Forecasting page, with a clear 'Insufficient data for forecast' notice when historical sales are too sparse.

The demand forecast endpoint must integrate directly with Inventory Restocking Request (3.1) to populate suggested restock quantities per variety while degrading gracefully if forecast data is unavailable.

#### High-Level Scenario

A Warehouse Encoder opens Demand Forecasting to inspect predicted monthly demand for Dinorado and Jasmine rice based on historical sales. When they switch to New Restock Request (3.1) and select Dinorado, the forecast endpoint automatically suggests the recommended restock quantity.

> **[Insert UI Screenshot Here]**  
> *Figure 13.1: Demand Forecasting Chart & Restock Suggestion Screen*

```mermaid
flowchart TD
  Start([Historical Sales 10.1 / 10.4]) --> Model[Run Scheduled Demand Forecasting Model]
  Model --> Store[Store Predicted Demand per Variety]
  Store --> Chart[Display Forecast Charts to Farmer / Encoder]
  Store --> Restock[Supply Suggested Qty to Restock Form 3.1]
  Chart --> End([End])
  Restock --> End
```
*Figure 13.2: Demand Forecasting Flowchart*

**Acceptance Criteria 1**

The system shall display predicted demand charts per rice variety from historical sales and handle insufficient data gracefully.

**Acceptance Criteria 2**

The demand forecast endpoint shall supply accurate suggested restock quantities to Module 3.1 without blocking manual entry if unavailable.

**Acceptance Criteria 3**

Demand forecasting endpoints shall enforce organization and role access control.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Varieties with sufficient historical sales must plot forecast charts; sparse varieties must display an insufficient-data notice. | Test A: Dinorado (12 months sales); Test B: Brand-new variety (0 sales). | Dinorado renders forecast chart; new variety displays 'Insufficient data for forecast' cleanly. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Selecting a variety in Restock Request (3.1) must display its forecast suggestion or fall back gracefully. | Action: Select Dinorado in 3.1 with forecast available vs. forecast unavailable. | Forecast quantity displays accurately when available; manual entry remains functional on fallback. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Unauthorized roles or cross-organization forecast queries must be denied. | Action: Driver requests Warehouse demand forecast endpoint. | System returns 403 Forbidden. |

---

### User Story (13.2): Climate Forecasting

As a Farmer, I want to view localized weather forecasts for each of my registered farms and receive automated climate risk alerts, so that I can schedule planting and harvesting safely around severe weather.

#### High-Level Requirement

The system shall integrate with an external weather/climate data provider (caching responses) to display multi-day localized weather forecasts per registered farm using its stored map coordinates (9.3).

If the external climate provider is unavailable and no fresh cache exists, or if a farm lacks coordinates, the UI must display a clear fallback or location-update prompt without crashing.

The system must evaluate incoming weather forecasts against configured climate risk rules (e.g., heavy rainfall, typhoon, extreme heat) and display prominent climate risk alerts when thresholds are crossed, without showing false alerts during normal weather.

#### High-Level Scenario

A Farmer opens Climate Forecasting, selects their Nueva Ecija farm lot, and views the 7-day localized weather forecast. Because heavy typhoon rainfall is forecasted within 48 hours, the system displays a high-priority Climate Risk Alert advising protective harvest action.

> **[Insert UI Screenshot Here]**  
> *Figure 13.3: Farmer Climate Forecasting & Risk Alerts Screen*

```mermaid
flowchart TD
  Start([Start]) --> Farm[Select Registered Farm with Coordinates 9.3]
  Farm --> Fetch[Fetch External Weather API / Cache]
  Fetch --> Avail{Weather Data Available?}
  Avail -- No --> Fallback[Display Fallback / Update-Coordinates Notice]
  Avail -- Yes --> Render[Render Multi-Day Farm Weather Forecast]
  Render --> Rules{Crosses Climate Risk Rules?}
  Rules -- Yes --> Alert[Display Prominent Climate Risk Alerts]
  Rules -- No --> Normal[Display Normal Forecast]
  Alert --> End([End])
  Normal --> End
  Fallback --> End
```
*Figure 13.4: Climate Forecasting Flowchart*

**Acceptance Criteria 1**

The system shall display localized multi-day weather forecasts for farms with valid coordinates using cached external provider data.

**Acceptance Criteria 2**

The system shall handle missing farm coordinates and unavailable external weather APIs gracefully.

**Acceptance Criteria 3**

The system shall evaluate forecasts against climate risk rules and display alerts only when risk thresholds are exceeded.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Selecting a farm with valid coordinates must display its multi-day weather forecast cleanly. | Farm with valid lat/lng coordinates and reachable weather API. | Multi-day localized weather forecast renders accurately for that farm. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Missing coordinates or external API outage must display an informative fallback without crashing. | Test A: Farm without coordinates; Test B: Simulated weather API timeout. | Test A prompts to update farm location; Test B shows fallback message. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Severe weather forecasts must trigger risk alerts; normal forecasts must show zero false alerts. | Test A: Heavy rainfall/typhoon forecast; Test B: Clear mild forecast. | Test A displays Climate Risk Alert; Test B shows no risk alerts. |

---

### User Story (13.3): Price Trend & Yield Forecasting

As a Farmer, I want to view historical and forecasted rice/palay market price trends, my farm's harvest yield history and yield forecast, and a consolidated Forecast Insights summary panel, so that I can plan seasonal output and sell at optimal prices.

#### High-Level Requirement

The system shall display interactive market price trend charts for authenticated Farmers filterable by rice/palay variety and timeframe, with a clean empty state when no price data matches.

The system shall compute and chart forecasted harvest yields from the Farmer's recorded harvest history (9.3), displaying an informative notice when harvest history is insufficient for forecasting.

The system shall provide a Forecast Insights panel summarizing key takeaways across demand, climate, price, and yield forecasts, rendering available insights even if one underlying source is temporarily unavailable.

#### High-Level Scenario

A Farmer reviews Price Trend Forecasting to see Dinorado palay prices trending upward next month, checks their Yield History & Forecast chart computed from past harvests, and reads the consolidated Forecast Insights panel before scheduling their next bidding listing.

> **[Insert UI Screenshot Here]**  
> *Figure 13.5: Farmer Price Trend, Yield Forecast & Insights Screen*

```mermaid
flowchart TD
  Start([Start]) --> Price[Render Filterable Market Price Trend Chart]
  Start --> Yield[Compute Yield Forecast from Harvest History 9.3]
  Price --> Insights[Aggregate Consolidated Forecast Insights Panel]
  Yield --> Insights
  Insights --> End([End])
```
*Figure 13.6: Price Trend & Yield Forecasting Flowchart*

**Acceptance Criteria 1**

The system shall render filterable market price trend charts with empty-state handling.

**Acceptance Criteria 2**

The system shall compute and chart yield history and forecasted yield from recorded farm harvests, handling sparse history gracefully.

**Acceptance Criteria 3**

The Forecast Insights panel shall summarize available signals resiliently even if one forecast source is temporarily unavailable.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Selecting variety/timeframe must render accurate price trend charts; unmatched filter must show empty state. | Filter: Variety = Dinorado, Last 6 Months; then unmatched variety. | Price chart plots accurately; unmatched filter displays empty-state notice. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Sufficient harvest logs must display yield history + forecast; insufficient logs must show an informative notice. | Test A: Farmer with 4+ harvest records; Test B: New Farmer with 0 harvests. | Test A renders history and forecast; Test B informs Farmer more harvest records are needed. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Insights panel must render highlights and remain resilient if one underlying source fails. | Action: Open Forecast Insights while weather API is temporarily unavailable. | Demand, price, and yield insights still display while indicating climate data is unavailable. |

---
