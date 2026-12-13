import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  FileText,
  Gavel,
  Hourglass,
  Loader2,
  MapPin,
  MessageCircle,
  Search,
} from "lucide-react";

import Breadcrumbs from "../../../Components/Minor-Components/Breadcrumbs";
import ContractSignatureCard from "../../../Components/Minor-Components/ContractSignatureCard";
import Dropdown from "../../../Components/Minor-Components/Dropdown";
import PaginationControls from "../../../Components/Minor-Components/PaginationControls";
import SortByDropdown from "../../../Components/Minor-Components/SortByDropdown";
import Tabs from "../../../Components/Minor-Components/Tabs";
import ResponsiveFilterBar from "../../../Components/Minor-Components/ResponsiveFilterBar";
import Toast from "../../../Components/Modals/Toast";
import useToast from "../../../Components/hooks/useToast";
import useMillerContracts from "../../../Components/hooks/Miller/useMillerContracts";
import MillerContractOfferApplicationModal from "../../../Components/Modals/Miller/MillerContractOfferApplicationModal";
import PostingsTab from "./PostingTab";
import CurrentContractsTab from "./CurrentContactsTab";


// EXACTLY THREE SEGMENTS — NO Messages segment inside Contracts
const TABS = [
  { id: "bidding", label: "Bidding Offers" },
  { id: "postings", label: "Postings" },
  { id: "contracts", label: "Current Contracts" },
];

const PRODUCT_TYPES = [
  { value: "", label: "All Types" },
  { value: "unmilled_palay", label: "Unmilled Palay" },
  { value: "milled_rice", label: "Milled Rice" },
];

const SORT_OPTIONS = [
  { value: "deadline", label: "Deadline: Soonest" },
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
  { value: "quantity_high", label: "Quantity: High to Low" },
  { value: "quantity_low", label: "Quantity: Low to High" },
  { value: "nearest", label: "Nearest Location" },
];

const BIDDINGS_PER_PAGE = 8;

const STATUS_STYLES = {
  Open: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
  "Ending Soon": "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  Awarded: "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300",
  Closed: "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
  Cancelled: "border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300",
  Expired: "border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-800 dark:bg-orange-950/60 dark:text-orange-300",
};

const OFFER_STATUS_STYLES = {
  pending: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  submitted: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  accepted: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
  declined: "border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300",
  withdrawn: "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
};


// ============================================================
// FORMATTERS
// ============================================================

function formatDate(value, includeTime = false) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat("en-PH", {
    year: "numeric",
    month: "short",
    day: "numeric",
    ...(includeTime ? { hour: "numeric", minute: "2-digit" } : {}),
  }).format(date);
}

function formatQuantity(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "0 kg";
  return `${new Intl.NumberFormat("en-PH", { maximumFractionDigits: 2 }).format(number)} kg`;
}

function formatPeso(value) {
  if (value === null || value === undefined || value === "") return "—";
  const number = Number(value);
  if (!Number.isFinite(number)) return "—";
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(number);
}

function productTypeLabel(value) {
  if (value === "unmilled_palay") return "Unmilled Palay";
  if (value === "milled_rice") return "Milled Rice";
  return value || "—";
}

function titleCase(value) {
  return String(value || "")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function farmAddress(item) {
  return [
    item?.farm_street_address,
    item?.farm_barangay,
    item?.farm_municipality,
    item?.farm_province,
    item?.farm_postal_code,
  ]
    .filter(Boolean)
    .join(", ");
}

function biddingStatusLabel(item) {
  const status = item?.bidding_status || "open";
  if (status === "open" && item?.bidding_deadline) {
    const deadline = new Date(item.bidding_deadline).getTime();
    const hoursLeft = (deadline - Date.now()) / 36e5;
    if (hoursLeft > 0 && hoursLeft <= 24) return "Ending Soon";
    if (hoursLeft <= 0) return "Expired";
  }
  return titleCase(status);
}

function isBiddingOpen(item) {
  if (item?.bidding_status !== "open") return false;
  if (!item?.bidding_deadline) return true;
  const deadline = new Date(item.bidding_deadline).getTime();
  return Number.isFinite(deadline) && deadline > Date.now();
}

function isPendingOfferStatus(status) {
  const clean = String(status || "").trim().toLowerCase();
  return clean === "pending" || clean === "submitted";
}


// ============================================================
// SMALL UI HELPERS
// ============================================================

function InfoItem({ label, value }) {
  return (
    <div>
      <p className="text-xs font-medium text-slate-400">{label}</p>
      <p className="mt-1 break-words text-sm font-semibold text-slate-800 dark:text-slate-100">
        {value || "—"}
      </p>
    </div>
  );
}

function EmptyState({ title, description, hasFilters = false, onClearFilters }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center dark:border-slate-700 dark:bg-slate-900">
      <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-[#0B5D1E] dark:bg-emerald-950/60 dark:text-emerald-300">
        <Gavel size={20} />
      </div>
      <p className="text-base font-bold text-slate-800 dark:text-slate-100">
        {title}
      </p>
      {description ? (
        <p className="mx-auto mt-1.5 max-w-md text-sm leading-6 text-slate-500 dark:text-slate-400">
          {description}
        </p>
      ) : null}
      {hasFilters && onClearFilters ? (
        <button
          type="button"
          onClick={onClearFilters}
          className="mt-4 inline-flex items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          Clear Filters
        </button>
      ) : null}
    </div>
  );
}


// ============================================================
// BIDDING CARD
// ============================================================

function BiddingOfferCard({ offer, onView }) {
  const statusLabel = biddingStatusLabel(offer);
  const urgent = statusLabel === "Ending Soon";
  const offersCount = Number(offer.offers_count ?? offer.offers_received ?? 0);

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:border-slate-300 hover:shadow-md dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600">
      {/* MAIN CONTENT */}
      <div className="flex flex-1 flex-col gap-4 p-4">
        {/* ID + STATUS */}
        <div className="flex items-center justify-between gap-2">
          <span className="truncate rounded-md bg-emerald-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-[#0B5D1E] dark:bg-emerald-950/60 dark:text-emerald-300">
            {offer.bidding_code || `BID-${offer.bidding_id}`}
          </span>
          <span
            className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${
              STATUS_STYLES[statusLabel] || STATUS_STYLES.Closed
            }`}
          >
            {statusLabel}
          </span>
        </div>

        {/* PRODUCT */}
        <div className="flex items-center gap-3">
          {offer.product_image ? (
            <img
              src={offer.product_image}
              alt={offer.rice_variety || "Bidding product"}
              className="h-12 w-12 shrink-0 rounded-xl border border-slate-200 object-cover dark:border-slate-700"
            />
          ) : (
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 px-1 text-center text-[9px] font-medium text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500">
              No Photo
            </div>
          )}
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              {productTypeLabel(offer.product_type)}
            </p>
            <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
              {offer.rice_variety || "Rice Product"}
            </p>
            {offer.product_grade ? (
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                {offer.product_grade}
              </p>
            ) : null}
          </div>
        </div>

        {/* FARMER & FARM */}
        <div className="space-y-0.5">
          <p className="truncate text-xs font-bold text-slate-800 dark:text-slate-200">
            {offer.farmer_name || "Farmer"}
          </p>
          <p className="flex items-start gap-1 text-xs text-slate-500 dark:text-slate-400">
            <MapPin size={12} className="mt-0.5 shrink-0 text-slate-400" />
            <span className="line-clamp-2">
              {offer.farm_name || "Registered Farm"}
              {farmAddress(offer) ? ` • ${farmAddress(offer)}` : ""}
            </span>
          </p>
        </div>

        {/* QUANTITY + MIN PRICE */}
        <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/70">
          <div>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Open for Bidding
            </p>
            <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-slate-100">
              {formatQuantity(offer.quantity_open_for_bidding_kg)}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Min. Price / kg
            </p>
            <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-slate-100">
              {offer.minimum_acceptable_price_per_kg
                ? formatPeso(offer.minimum_acceptable_price_per_kg)
                : "—"}
            </p>
          </div>
          <div className="col-span-2 flex items-center justify-between gap-2 border-t border-slate-200/80 pt-2 dark:border-slate-700">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Available Stock
            </span>
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
              {formatQuantity(offer.available_quantity_kg)}
            </span>
          </div>
        </div>

        {/* DATES */}
        <div className="mt-auto space-y-1.5 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
          <div className="flex items-center justify-between gap-3">
            <span className="text-slate-500 dark:text-slate-400">Availability</span>
            <span className="text-right font-semibold text-slate-800 dark:text-slate-200">
              {formatDate(offer.expected_availability_date)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span
              className={`flex items-center gap-1 ${
                urgent
                  ? "font-semibold text-red-600 dark:text-red-400"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              <Hourglass size={11} />
              Deadline
            </span>
            <span
              className={`text-right font-semibold ${
                urgent
                  ? "text-red-600 dark:text-red-400"
                  : "text-slate-800 dark:text-slate-200"
              }`}
            >
              {formatDate(offer.bidding_deadline, true)}
            </span>
          </div>
        </div>
      </div>

      {/* FOOTER */}
      <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/70 px-4 py-3 dark:border-slate-700 dark:bg-slate-800/40">
        {offer.own_offer_status ? (
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Your Offer
            </span>
            <span
              className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
                OFFER_STATUS_STYLES[offer.own_offer_status] || OFFER_STATUS_STYLES.withdrawn
              }`}
            >
              {titleCase(offer.own_offer_status)}
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-1.5">
            <FileText
              size={14}
              className={
                offersCount > 0
                  ? "text-[#0B5D1E] dark:text-emerald-400"
                  : "text-slate-400"
              }
            />
            <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
              {offersCount} {offersCount === 1 ? "Offer" : "Offers"}
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={() => onView(offer)}
          className="shrink-0 rounded-lg border border-[#0B5D1E] bg-white px-3.5 py-1.5 text-xs font-bold text-[#0B5D1E] transition hover:bg-emerald-50 cursor-pointer dark:border-emerald-500 dark:bg-slate-900 dark:text-emerald-300 dark:hover:bg-emerald-950/50"
        >
          View Details
        </button>
      </div>
    </article>
  );
}


// ============================================================
// BIDDING DETAILS VIEW
// ============================================================

function BiddingDetailsView({
  data,
  isSaving,
  onBack,
  onSubmitOffer,
  onEditOffer,
  onWithdrawOffer,
  onMessageFarmer,
}) {
  const bidding = data?.bidding;
  const competingOffers = Array.isArray(data?.competing_offers) ? data.competing_offers : [];

  const [withdrawConfirm, setWithdrawConfirm] = useState(false);
  const [withdrawReason, setWithdrawReason] = useState("");

  if (!bidding) return null;

  const open = isBiddingOpen(bidding);
  const hasActiveOffer =
    Boolean(bidding.own_offer_id) &&
    (isPendingOfferStatus(bidding.own_offer_status) || bidding.own_offer_status === "accepted");
  const canEditOrWithdraw = open && isPendingOfferStatus(bidding.own_offer_status);
  const canSubmit = open && !hasActiveOffer;

  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm font-semibold text-green-700 transition hover:text-green-800 cursor-pointer"
      >
        <ArrowLeft size={17} />
        Back to Bidding Offers
      </button>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            {bidding.product_image ? (
              <img
                src={bidding.product_image}
                alt={bidding.rice_variety || "Bidding product"}
                className="h-24 w-24 shrink-0 rounded-xl border border-slate-200 object-cover"
              />
            ) : (
              <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 px-2 text-center text-xs text-slate-400">
                No Photo
              </div>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-xl font-bold text-slate-900">
                  {bidding.bidding_code || `BID-${bidding.bidding_id}`}
                </h3>
                <span
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold uppercase ${
                    STATUS_STYLES[biddingStatusLabel(bidding)] || STATUS_STYLES.Closed
                  }`}
                >
                  {biddingStatusLabel(bidding)}
                </span>
              </div>
              <p className="mt-1 text-sm font-semibold text-slate-700">
                {bidding.rice_variety || "Rice Product"}
                {bidding.product_grade ? ` • ${bidding.product_grade}` : ""}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {productTypeLabel(bidding.product_type)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {canSubmit ? (
              <button
                type="button"
                onClick={onSubmitOffer}
                className="rounded-xl bg-[#0B5D1E] px-4 py-2 text-sm font-bold text-white transition hover:bg-[#094d19] cursor-pointer"
              >
                Submit Offer
              </button>
            ) : null}

            {canEditOrWithdraw ? (
              <>
                <button
                  type="button"
                  onClick={onEditOffer}
                  className="rounded-xl border border-[#0B5D1E] px-4 py-2 text-sm font-bold text-[#0B5D1E] transition hover:bg-emerald-50 cursor-pointer"
                >
                  Edit Offer
                </button>
                <button
                  type="button"
                  onClick={() => setWithdrawConfirm(true)}
                  className="rounded-xl border border-red-200 px-4 py-2 text-sm font-bold text-red-600 transition hover:bg-red-50 cursor-pointer"
                >
                  Withdraw Offer
                </button>
              </>
            ) : null}

            <button
              type="button"
              onClick={() => onMessageFarmer(bidding)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-700 transition hover:bg-slate-50 cursor-pointer"
            >
              <MessageCircle size={16} />
              Message Farmer
            </button>
          </div>
        </div>

        {withdrawConfirm ? (
          <div className="mt-5 space-y-3 rounded-xl border border-red-200 bg-red-50 p-4">
            <div>
              <p className="text-sm font-bold text-red-700">Withdraw your submitted offer?</p>
              <p className="mt-0.5 text-xs text-red-600">
                You can only withdraw while the Farmer bidding remains open before its deadline.
              </p>
            </div>
            <input
              type="text"
              value={withdrawReason}
              onChange={(e) => setWithdrawReason(e.target.value)}
              placeholder="Optional reason for withdrawal (e.g. Revised procurement plan)"
              className="w-full rounded-xl border border-red-200 bg-white px-3.5 py-2 text-sm text-slate-700 outline-none focus:border-red-400"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setWithdrawConfirm(false);
                  setWithdrawReason("");
                }}
                disabled={isSaving}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 disabled:opacity-50 cursor-pointer"
              >
                Keep Offer
              </button>
              <button
                type="button"
                onClick={async () => {
                  const ok = await onWithdrawOffer(withdrawReason);
                  if (ok) {
                    setWithdrawConfirm(false);
                    setWithdrawReason("");
                  }
                }}
                disabled={isSaving}
                className="rounded-xl bg-red-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
              >
                {isSaving ? "Withdrawing..." : "Confirm Withdraw"}
              </button>
            </div>
          </div>
        ) : null}
      </section>

      <div className="grid gap-5 xl:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h4 className="text-sm font-bold text-slate-900">Bidding Information</h4>
          <div className="mt-4 grid grid-cols-2 gap-4">
            <InfoItem label="Bidding Start Date" value={formatDate(bidding.bidding_start_date, true)} />
            <InfoItem label="Bidding Deadline" value={formatDate(bidding.bidding_deadline, true)} />
            <InfoItem label="Quantity Open" value={formatQuantity(bidding.quantity_open_for_bidding_kg)} />
            <InfoItem label="Remaining Open Qty" value={formatQuantity(bidding.remaining_quantity_kg ?? bidding.quantity_open_for_bidding_kg)} />
            <InfoItem label="Available Farm Stock" value={formatQuantity(bidding.available_quantity_kg)} />
            <InfoItem
              label="Minimum Acceptable Price"
              value={
                bidding.minimum_acceptable_price_per_kg
                  ? `${formatPeso(bidding.minimum_acceptable_price_per_kg)}/kg`
                  : "No minimum price"
              }
            />
            <InfoItem label="Expected Availability" value={formatDate(bidding.expected_availability_date)} />
            <InfoItem label="Preferred Fulfillment Date" value={formatDate(bidding.preferred_fulfillment_date)} />
            <InfoItem label="Fulfillment Method" value={titleCase(bidding.fulfillment_method)} />
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h4 className="text-sm font-bold text-slate-900">Farmer & Farm Information</h4>
          <div className="mt-4 grid grid-cols-2 gap-4">
            <InfoItem label="Farmer Name" value={bidding.farmer_name} />
            <InfoItem label="Farm / Farm Lot" value={bidding.farm_name || "Registered Farm"} />
            <InfoItem label="Contact Number" value={bidding.farmer_contact_number} />
            <InfoItem label="Email" value={bidding.farmer_email} />
            <div className="col-span-2">
              <InfoItem label="Farm Location" value={farmAddress(bidding)} />
            </div>
          </div>
        </section>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h4 className="text-sm font-bold text-slate-900">Product & Bidding Terms</h4>
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <InfoItem label="Product Code" value={bidding.product_code} />
          <InfoItem label="Product Type" value={productTypeLabel(bidding.product_type)} />
          <InfoItem label="Rice Variety" value={bidding.rice_variety} />
          <InfoItem label="Grade / Classification" value={bidding.product_grade} />
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-3">
          <div className="rounded-xl bg-slate-50 p-4">
            <p className="text-xs font-medium text-slate-400">Product Description</p>
            <p className="mt-2 text-sm leading-6 text-slate-700">
              {bidding.product_description || "No product description provided."}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-4">
            <p className="text-xs font-medium text-slate-400">Additional Terms</p>
            <p className="mt-2 text-sm leading-6 text-slate-700">
              {bidding.additional_terms || "No additional terms provided."}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-4">
            <p className="text-xs font-medium text-slate-400">Notes to Millers</p>
            <p className="mt-2 text-sm leading-6 text-slate-700">
              {bidding.notes_to_millers || "No additional notes provided."}
            </p>
          </div>
        </div>
      </section>

      {bidding.own_offer_id ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-bold text-slate-900">Your Submitted Offer</h4>
              {bidding.own_offer_branch_name ? (
                <p className="mt-0.5 text-xs text-slate-500">
                  Receiving Branch: {bidding.own_offer_branch_name}
                </p>
              ) : null}
            </div>
            <span
              className={`rounded-full border px-2.5 py-1 text-[11px] font-bold uppercase ${
                OFFER_STATUS_STYLES[bidding.own_offer_status] || OFFER_STATUS_STYLES.withdrawn
              }`}
            >
              {titleCase(bidding.own_offer_status)}
            </span>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <InfoItem label="Offer ID" value={bidding.own_offer_code} />
            <InfoItem
              label="Offered Price"
              value={`${formatPeso(bidding.offered_buying_price_per_kg)}/kg`}
            />
            <InfoItem label="Offered Quantity" value={formatQuantity(bidding.offered_quantity_kg)} />
            <InfoItem label="Estimated Value" value={formatPeso(bidding.estimated_offer_value)} />
            <InfoItem label="Proposed Fulfillment" value={formatDate(bidding.proposed_fulfillment_date)} />
            <InfoItem label="Fulfillment Method" value={titleCase(bidding.own_offer_fulfillment_method)} />
            <InfoItem label="Offer Date" value={formatDate(bidding.own_offer_date, true)} />
            <InfoItem label="Last Signed / Updated" value={formatDate(bidding.miller_signed_at, true)} />
          </div>

          <div className="mt-4 max-w-md">
            <ContractSignatureCard
              label="Miller Electronic Signature"
              partyName={bidding.own_offer_branch_name || "Your Submitted Offer"}
              signatureUrl={bidding.miller_signature_path || bidding.miller_signature}
              signatureStatus={bidding.miller_signature_status}
              signedAt={bidding.miller_signed_at}
              resetKey={`${bidding.bidding_id}-${bidding.own_offer_id}`}
            />
          </div>

          {bidding.own_offer_withdrawal_reason ? (
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
              <strong className="text-slate-700">Status Note:</strong>{" "}
              {bidding.own_offer_withdrawal_reason}
            </div>
          ) : null}
        </section>
      ) : null}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-bold text-slate-900">Competing Offers</h4>
            <p className="mt-0.5 text-xs text-slate-500">
              Only business name, location, and offered price are shown.
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600">
            {competingOffers.length}
          </span>
        </div>

        {competingOffers.length ? (
          <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {competingOffers.map((offer) => (
              <div
                key={offer.offer_id}
                className={`rounded-xl border p-4 ${
                  offer.is_own_offer
                    ? "border-emerald-200 bg-emerald-50/50"
                    : "border-slate-200 bg-slate-50"
                }`}
              >
                <p className="text-sm font-bold text-slate-900">
                  {offer.business_name || offer.organization_name || "Miller Business"}
                  {offer.is_own_offer ? " (You)" : ""}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {[offer.business_municipality, offer.business_province]
                    .filter(Boolean)
                    .join(", ") || "Location unavailable"}
                </p>
                <p className="mt-3 text-sm font-bold text-[#0B5D1E]">
                  {formatPeso(offer.offered_buying_price_per_kg)}/kg
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-4 text-sm text-slate-500">No competing offers submitted yet.</p>
        )}
      </section>
    </div>
  );
}


// ============================================================
// MAIN MILLER MANAGER CONTRACTS PAGE (3 SEGMENTS ONLY)
// ============================================================

export default function MillerContracts() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { toasts, showToast, removeToast } = useToast();

  const {
    biddingOffers,
    branches,
    isLoading,
    isSaving,
    error,
    clearError,
    loadBranches,
    loadBiddingOffers,
    loadBiddingDetails,
    submitOffer,
    editOffer,
    withdrawOffer,
  } = useMillerContracts();

  const initialTab = useMemo(() => {
    const raw = String(searchParams.get("tab") || "").toLowerCase();
    if (raw === "postings" || raw === "contracts" || raw === "bidding") return raw;
    if (raw === "offers") return "bidding";
    return "bidding";
  }, [searchParams]);

  const [activeTab, setActiveTab] = useState(initialTab);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [productType, setProductType] = useState("");
  const [variety, setVariety] = useState("");
  const [farmerLocation, setFarmerLocation] = useState("");
  const [deadline, setDeadline] = useState("");
  const [sortBy, setSortBy] = useState("deadline");
  const [branchFilter, setBranchFilter] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  const [biddingDetails, setBiddingDetails] = useState(null);
  const [offerModal, setOfferModal] = useState({ open: false, mode: "create" });
  const [visitedTabs, setVisitedTabs] = useState(() => ({
    bidding: initialTab === "bidding",
    postings: initialTab === "postings",
    contracts: initialTab === "contracts",
  }));
  const [contractsRefreshKey, setContractsRefreshKey] = useState(0);

  const biddingsDirtyRef = useRef(true);
  const lastBiddingsFilterKeyRef = useRef("");

  useEffect(() => {
    loadBranches();
  }, [loadBranches]);

  useEffect(() => {
    const raw = String(searchParams.get("tab") || "").toLowerCase();
    const resolved =
      raw === "postings" || raw === "contracts" || raw === "bidding"
        ? raw
        : raw === "offers"
        ? "bidding"
        : null;
    if (resolved) {
      setActiveTab(resolved);
      setVisitedTabs((prev) => (prev[resolved] ? prev : { ...prev, [resolved]: true }));
    }
  }, [searchParams]);

  const activeTabLabel = TABS.find((tab) => tab.id === activeTab)?.label ?? "Contracts";

  useEffect(() => {
    const trimmed = search.trim();
    if (trimmed === debouncedSearch) return undefined;
    const timer = window.setTimeout(() => setDebouncedSearch(trimmed), 280);
    return () => window.clearTimeout(timer);
  }, [search, debouncedSearch]);

  useEffect(() => {
    if (activeTab !== "bidding" || biddingDetails) return;
    const filterKey = JSON.stringify([
      branchFilter,
      debouncedSearch,
      productType,
      variety,
      farmerLocation,
      deadline,
      sortBy,
    ]);
    if (!biddingsDirtyRef.current && lastBiddingsFilterKeyRef.current === filterKey) {
      return;
    }
    biddingsDirtyRef.current = false;
    lastBiddingsFilterKeyRef.current = filterKey;
    setCurrentPage(1);

    loadBiddingOffers({
      branch_id: branchFilter,
      search: debouncedSearch,
      product_type: productType,
      rice_variety: variety,
      farmer_location: farmerLocation,
      bidding_deadline: deadline,
      sort_by: sortBy,
    });
  }, [
    activeTab,
    biddingDetails,
    branchFilter,
    debouncedSearch,
    productType,
    variety,
    farmerLocation,
    deadline,
    sortBy,
    loadBiddingOffers,
  ]);

  const varietyOptions = useMemo(() => {
    const values = new Set(biddingOffers.map((item) => item.rice_variety).filter(Boolean));
    if (variety) values.add(variety);
    return [
      { value: "", label: "All Varieties" },
      ...Array.from(values)
        .sort((a, b) => a.localeCompare(b))
        .map((v) => ({ value: v, label: v })),
    ];
  }, [biddingOffers, variety]);

  const locationOptions = useMemo(() => {
    const values = new Set(
      biddingOffers
        .flatMap((item) => [item.farm_province, item.farm_municipality])
        .filter(Boolean)
    );
    if (farmerLocation) values.add(farmerLocation);
    return [
      { value: "", label: "All Locations" },
      ...Array.from(values)
        .sort((a, b) => a.localeCompare(b))
        .map((v) => ({ value: v, label: v })),
    ];
  }, [biddingOffers, farmerLocation]);

  const branchOptions = useMemo(() => {
    if (!branches || branches.length <= 1) return [];
    return [
      { value: "", label: "All Branches" },
      ...branches.map((b) => ({
        value: String(b.supplier_profile_id),
        label: b.business_name || `Branch #${b.supplier_profile_id}`,
      })),
    ];
  }, [branches]);

  const hasActiveFilters = Boolean(
    search.trim() ||
      debouncedSearch ||
      branchFilter ||
      productType ||
      variety ||
      farmerLocation ||
      deadline
  );

  const handleClearFilters = () => {
    setSearch("");
    setDebouncedSearch("");
    setBranchFilter("");
    setProductType("");
    setVariety("");
    setFarmerLocation("");
    setDeadline("");
    setSortBy("deadline");
    setCurrentPage(1);
    biddingsDirtyRef.current = true;
  };

  const totalPages = Math.max(1, Math.ceil(biddingOffers.length / BIDDINGS_PER_PAGE));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedBiddingOffers = useMemo(() => {
    const startIndex = (safeCurrentPage - 1) * BIDDINGS_PER_PAGE;
    return biddingOffers.slice(startIndex, startIndex + BIDDINGS_PER_PAGE);
  }, [biddingOffers, safeCurrentPage]);

  const refreshDetails = async (biddingId) => {
    const data = await loadBiddingDetails(biddingId);
    if (data) setBiddingDetails(data);
    return data;
  };

  const handleViewDetails = async (offer) => {
    clearError();
    await refreshDetails(offer.bidding_id);
  };

  const handleSaveOffer = async (payload) => {
    const bidding = biddingDetails?.bidding;
    if (!bidding) return null;

    const isEdit = offerModal.mode === "edit";
    const result = isEdit
      ? await editOffer(bidding.own_offer_id, payload, bidding.bidding_id, { skipRefresh: true })
      : await submitOffer(bidding.bidding_id, payload, { skipRefresh: true });

    if (result && !result.blocked) {
      biddingsDirtyRef.current = true;
      setOfferModal({ open: false, mode: "create" });
      showToast({
        type: "success",
        title: isEdit ? "Offer Updated" : "Offer Submitted",
        message: isEdit
          ? "Your bidding offer has been updated successfully."
          : "Your bidding offer has been submitted to the Farmer.",
      });
      await refreshDetails(bidding.bidding_id);
    }
    return result;
  };

  const handleWithdrawOffer = async (reason = "") => {
    const bidding = biddingDetails?.bidding;
    if (!bidding?.own_offer_id) return null;

    const result = await withdrawOffer(
      bidding.own_offer_id,
      bidding.bidding_id,
      reason,
      { skipRefresh: true }
    );
    if (result) {
      biddingsDirtyRef.current = true;
      showToast({
        type: "success",
        title: "Offer Withdrawn",
        message: "Your offer has been withdrawn successfully.",
      });
      await refreshDetails(bidding.bidding_id);
    }
    return result;
  };

  const handleMessageFarmer = (target) => {
    if (!target?.farmer_user_id) {
      navigate("/miller-manager/messages");
      return;
    }
    navigate("/miller-manager/messages", {
      state: {
        participant_type: "user",
        participant_id: target.farmer_user_id,
        name: target.farmer_name || "Farmer",
        role: "Farmer",
        subtitle: target.farm_name || "Farmer",
      },
    });
  };

  const handleTabChange = (tabId) => {
    setActiveTab(tabId);
    setVisitedTabs((prev) => (prev[tabId] ? prev : { ...prev, [tabId]: true }));
    clearError();
    setSearchParams({ tab: tabId }, { replace: true });
  };

  return (
    <div className="space-y-6">
      <Toast toasts={toasts} removeToast={removeToast} zIndex={100050} />

      {/* HEADER */}
      <div className="space-y-1">
        <Breadcrumbs
          items={[
            { label: "Management" },
            { label: "Contracts" },
            { label: activeTabLabel },
          ]}
        />
        <h2 className="text-[clamp(2rem,3vw,2.5rem)] font-extrabold tracking-[-0.03em] text-slate-900 dark:text-slate-100">
          Contracts
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Review Farmer biddings, publish procurement postings, and track active supply contracts.
        </p>
      </div>

      {/* THREE-SEGMENT NAVIGATION */}
      <Tabs tabs={TABS} activeTab={activeTab} onTabChange={handleTabChange} />

      {/* ERROR BANNER */}
      {error && activeTab === "bidding" ? (
        <div className="flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
          <span>{error}</span>
          <button type="button" onClick={clearError} className="font-bold cursor-pointer">
            ×
          </button>
        </div>
      ) : null}

      {/* SEGMENT 1: BIDDING OFFERS LIST */}
      {activeTab === "bidding" && !biddingDetails ? (
        <div className="flex flex-col gap-6">
          <ResponsiveFilterBar
            activeFilterCount={[
              branchFilter,
              productType,
              variety,
              farmerLocation,
              deadline,
              sortBy !== "deadline" ? sortBy : "",
            ].filter(Boolean).length}
            onReset={handleClearFilters}
            className="w-full"
            search={
              <div className="relative w-full md:min-w-[220px] md:max-w-sm md:flex-1">
                <Search
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  size={16}
                />
                <input
                  type="text"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search farmer, farm, product, or rice variety"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-800 outline-none placeholder:text-slate-400 focus:border-[#0B5D1E] focus:ring-1 focus:ring-[#0B5D1E] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
            }
            filters={
              <>
                {branchOptions.length > 0 ? (
                  <div className="w-full md:min-w-[140px] md:w-44">
                    <Dropdown
                      options={branchOptions}
                      value={branchFilter}
                      onChange={setBranchFilter}
                      placeholder="All Branches"
                    />
                  </div>
                ) : null}
                <div className="w-full md:min-w-[130px] md:w-36">
                  <Dropdown
                    options={PRODUCT_TYPES}
                    value={productType}
                    onChange={setProductType}
                    placeholder="All Types"
                  />
                </div>
                <div className="w-full md:min-w-[140px] md:w-40">
                  <Dropdown
                    options={varietyOptions}
                    value={variety}
                    onChange={setVariety}
                    placeholder="All Varieties"
                  />
                </div>
                <div className="w-full md:min-w-[140px] md:w-40">
                  <Dropdown
                    options={locationOptions}
                    value={farmerLocation}
                    onChange={setFarmerLocation}
                    placeholder="All Locations"
                  />
                </div>
                <div className="w-full md:min-w-[160px] md:w-auto">
                  <SortByDropdown
                    options={SORT_OPTIONS}
                    value={sortBy}
                    onChange={setSortBy}
                    placeholder="Sort By"
                  />
                </div>
                <input
                  type="date"
                  value={deadline}
                  onChange={(event) => setDeadline(event.target.value)}
                  aria-label="Filter by bidding deadline"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none transition focus:border-[#0B5D1E] focus:ring-1 focus:ring-[#0B5D1E] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 md:min-w-[150px] md:w-auto"
                />
              </>
            }
          />

          {isLoading && biddingOffers.length === 0 ? (
            <div className="flex min-h-60 items-center justify-center rounded-2xl border border-slate-200 bg-white px-6 py-12 dark:border-slate-700 dark:bg-slate-900">
              <div className="text-center">
                <Loader2 size={26} className="mx-auto animate-spin text-[#0B5D1E]" />
                <p className="mt-3 text-sm font-medium text-slate-500 dark:text-slate-400">
                  Loading active open biddings...
                </p>
              </div>
            </div>
          ) : biddingOffers.length > 0 ? (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {paginatedBiddingOffers.map((offer) => (
                  <BiddingOfferCard
                    key={offer.bidding_id}
                    offer={offer}
                    onView={handleViewDetails}
                  />
                ))}
              </div>

              {totalPages > 1 ? (
                <PaginationControls
                  currentPage={safeCurrentPage}
                  totalPages={totalPages}
                  onPageChange={setCurrentPage}
                  pageLabel={`Showing ${(safeCurrentPage - 1) * BIDDINGS_PER_PAGE + 1}–${Math.min(
                    safeCurrentPage * BIDDINGS_PER_PAGE,
                    biddingOffers.length
                  )} of ${biddingOffers.length} active biddings`}
                  className="rounded-xl border border-slate-200 dark:border-slate-700"
                />
              ) : null}
            </>
          ) : (
            <EmptyState
              title="No active open biddings found."
              description={
                hasActiveFilters
                  ? "No active open biddings match your current search or filter criteria."
                  : "Active Farmer biddings available for your Miller branches will appear here."
              }
              hasFilters={hasActiveFilters}
              onClearFilters={handleClearFilters}
            />
          )}
        </div>
      ) : null}

      {/* SEGMENT 1: BIDDING DETAILS */}
      {activeTab === "bidding" && biddingDetails ? (
        <BiddingDetailsView
          data={biddingDetails}
          isSaving={isSaving}
          onBack={() => {
            biddingsDirtyRef.current = true;
            setBiddingDetails(null);
          }}
          onSubmitOffer={() => setOfferModal({ open: true, mode: "create" })}
          onEditOffer={() => setOfferModal({ open: true, mode: "edit" })}
          onWithdrawOffer={handleWithdrawOffer}
          onMessageFarmer={handleMessageFarmer}
        />
      ) : null}

      {/* SEGMENT 2: POSTINGS (lazy-mounted & kept alive while switching tabs) */}
      {visitedTabs.postings ? (
        <div className={activeTab === "postings" ? "" : "hidden"}>
          <PostingsTab
            branches={branches}
            onMessageFarmer={handleMessageFarmer}
            onContractCreated={() => setContractsRefreshKey((k) => k + 1)}
          />
        </div>
      ) : null}

      {/* SEGMENT 3: CURRENT CONTRACTS (lazy-mounted & kept alive while switching tabs) */}
      {visitedTabs.contracts ? (
        <div className={activeTab === "contracts" ? "" : "hidden"}>
          <CurrentContractsTab
            branches={branches}
            refreshKey={contractsRefreshKey}
            isActive={activeTab === "contracts"}
            onMessageFarmer={handleMessageFarmer}
          />
        </div>
      ) : null}

      {/* SUBMIT / EDIT OFFER MODAL */}
      {offerModal.open ? (
        <MillerContractOfferApplicationModal
          open={offerModal.open}
          mode={offerModal.mode}
          bidding={biddingDetails?.bidding || null}
          branches={branches}
          isSaving={isSaving}
          error={error}
          onClose={() => {
            if (!isSaving) {
              setOfferModal({ open: false, mode: "create" });
              clearError();
            }
          }}
          onSubmit={handleSaveOffer}
        />
      ) : null}
    </div>
  );
}
