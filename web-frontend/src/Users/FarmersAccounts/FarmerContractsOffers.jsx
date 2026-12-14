import {
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  ArrowLeft,
  FileText,
  Gavel,
  Hourglass,
  Loader2,
  PlusCircle,
  Search,
} from "lucide-react";

import useFarmerContracts from "../../Components/hooks/Farmer/useFarmerContracts";
import useFarmerInventory from "../../Components/hooks/Farmer/useFarmerInventory";
import Dropdown from "../../Components/Minor-Components/Dropdown";
import PaginationControls from "../../Components/Minor-Components/PaginationControls";
import SortByDropdown from "../../Components/Minor-Components/SortByDropdown";

import FarmerContractOpenBiddingModal from "../../Components/Modals/FarmerContractOpenBiddingModal";
import FarmerContractOfferDetailsModal from "../../Components/Modals/FarmerContractOfferDetailsModal";
import Toast from "../../Components/Modals/Toast";
import useToast from "../../Components/hooks/useToast";


// ============================================================
// CONSTANTS
// ============================================================

const MONTHS = [
  { value: "1", label: "January" },
  { value: "2", label: "February" },
  { value: "3", label: "March" },
  { value: "4", label: "April" },
  { value: "5", label: "May" },
  { value: "6", label: "June" },
  { value: "7", label: "July" },
  { value: "8", label: "August" },
  { value: "9", label: "September" },
  { value: "10", label: "October" },
  { value: "11", label: "November" },
  { value: "12", label: "December" },
];

const BIDDING_STATUS_LABELS = {
  open: "Open",
  awarded: "Awarded",
  closed: "Closed",
  cancelled: "Cancelled",
  expired: "Expired",
};


const OFFER_STATUS_LABELS = {
  submitted: "Submitted",
  accepted: "Accepted",
  declined: "Declined",
  withdrawn: "Withdrawn",
};

const BIDDINGS_PER_PAGE = 8;


// ============================================================
// HELPERS
// ============================================================

const formatDate = (
  value
) => {
  if (!value) {
    return "—";
  }

  const date =
    new Date(value);

  if (
    Number.isNaN(
      date.getTime()
    )
  ) {
    return value;
  }

  return new Intl.DateTimeFormat(
    "en-PH",
    {
      year: "numeric",
      month: "short",
      day: "numeric",
    }
  ).format(date);
};


const formatQuantity = (
  value
) => {
  const number =
    Number(value);

  if (
    !Number.isFinite(number)
  ) {
    return "0 kg";
  }

  return `${new Intl.NumberFormat(
    "en-PH",
    {
      maximumFractionDigits: 2,
    }
  ).format(number)} kg`;
};


const formatPeso = (
  value
) => {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return "—";
  }

  const number =
    Number(value);

  if (
    !Number.isFinite(number)
  ) {
    return "—";
  }

  return new Intl.NumberFormat(
    "en-PH",
    {
      style: "currency",
      currency: "PHP",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }
  ).format(number);
};


const formatProductType = (value) => {
  if (!value) return "Unmilled Palay";
  const normalized = String(value).trim().toLowerCase();
  if (normalized === "unmilled_palay") return "Unmilled Palay";
  if (normalized === "milled_rice") return "Milled Rice";
  return value;
};


const getBiddingDisplayStatus = (bidding) => {
  const status = String(bidding?.bidding_status || "open").toLowerCase();
  if (status === "open" && bidding?.bidding_deadline) {
    const deadlineMs = new Date(bidding.bidding_deadline).getTime();
    const hoursLeft = (deadlineMs - Date.now()) / 36e5;
    if (hoursLeft > 0 && hoursLeft <= 24) {
      return {
        label: "Ending Soon",
        urgent: true,
        badgeClass:
          "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
      };
    }
  }
  return {
    label: BIDDING_STATUS_LABELS[status] || status,
    urgent: false,
    badgeClass: getBiddingBadgeStyle(status),
  };
};


const getBiddingBadgeStyle = (
  status
) => {
  switch (status) {
    case "open":
      return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300";

    case "awarded":
      return "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300";

    case "closed":
      return "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300";

    case "cancelled":
      return "border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300";

    case "expired":
      return "border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-800 dark:bg-orange-950/60 dark:text-orange-300";

    default:
      return "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300";
  }
};


const getOfferBadgeStyle = (
  status
) => {
  switch (status) {
    case "submitted":
      return "border-amber-200 bg-amber-50 text-amber-700";

    case "accepted":
      return "border-green-200 bg-green-50 text-green-700";

    case "declined":
      return "border-red-200 bg-red-50 text-red-700";

    case "withdrawn":
      return "border-slate-200 bg-slate-100 text-slate-600";

    default:
      return "border-slate-200 bg-slate-100 text-slate-600";
  }
};


// ============================================================
// NORMALIZE BIDDING DETAILS
// Supports both:
//
// {
//   bidding: {...},
//   offers: [...]
// }
//
// and:
//
// {
//   ...bidding fields,
//   offers: [...]
// }
// ============================================================

const normalizeBiddingDetails = (
  data
) => {
  if (
    !data ||
    typeof data !== "object"
  ) {
    return null;
  }


  if (data.bidding) {
    return {
      bidding:
        data.bidding,

      offers:
        Array.isArray(
          data.offers
        )
          ? data.offers
          : Array.isArray(
              data.bidding?.offers
            )
            ? data.bidding.offers
            : [],
    };
  }


  const {
    offers = [],
    ...bidding
  } = data;


  return {
    bidding,

    offers:
      Array.isArray(offers)
        ? offers
        : [],
  };
};


// ============================================================
// COMPONENT
// ============================================================

export default function FarmerContractsOffers() {
  const {
    biddings,
    selectedOffer,

    isLoading,
    isSaving,
    error,
    clearError,

    loadBiddings,
    createBidding,
    loadBiddingDetails,
    loadOfferDetails,
    acceptOffer,
    declineOffer,
  } = useFarmerContracts();

  const { toasts, showToast, removeToast } = useToast();


  const {
    products,
    farmOptions,

    isLoadingProducts,
    isLoadingFarmOptions,

    error: inventoryError,

    loadProducts,
    loadFarmOptions,
  } = useFarmerInventory();


  // ==========================================================
  // FILTERS
  // ==========================================================

  const [
    search,
    setSearch,
  ] = useState("");

  const [
    yearFilter,
    setYearFilter,
  ] = useState("");

  const [
    monthFilter,
    setMonthFilter,
  ] = useState("");

  const [
    sortBy,
    setSortBy,
  ] = useState("newest");

  const [
    currentPage,
    setCurrentPage,
  ] = useState(1);

  const [
    hiddenCreatedNotice,
    setHiddenCreatedNotice,
  ] = useState(null);


  // ==========================================================
  // DETAIL VIEW
  // ==========================================================

  const [
    biddingDetails,
    setBiddingDetails,
  ] = useState(null);


  // ==========================================================
  // RECEIVED OFFER FILTERS
  // ==========================================================

  const [
    offerSearch,
    setOfferSearch,
  ] = useState("");

  const [
    offerStatusFilter,
    setOfferStatusFilter,
  ] = useState("");

  const [
    offerSort,
    setOfferSort,
  ] = useState(
    "highest_price"
  );


  // ==========================================================
  // MODAL STATES
  // ==========================================================

  const [
    isCreateOpen,
    setIsCreateOpen,
  ] = useState(false);

  const [
    isOfferOpen,
    setIsOfferOpen,
  ] = useState(false);


  // ==========================================================
  // LOAD FARMER BIDDINGS
  // ==========================================================

  useEffect(
    () => {
      setCurrentPage(1);
      const timeout =
        setTimeout(
          () => {
            loadBiddings({
              search,

              year:
                yearFilter,

              month:
                monthFilter,

              sortBy,
            }).catch(
              () => {}
            );
          },
          300
        );


      return () => {
        clearTimeout(
          timeout
        );
      };
    },
    [
      search,
      yearFilter,
      monthFilter,
      sortBy,
      loadBiddings,
    ]
  );

  const hasActiveFilters = Boolean(
    search.trim() ||
      yearFilter ||
      monthFilter
  );

  useEffect(() => {
    if (!hasActiveFilters && hiddenCreatedNotice) {
      setHiddenCreatedNotice(null);
    }
  }, [hasActiveFilters, hiddenCreatedNotice]);

  const totalPages = Math.max(
    1,
    Math.ceil(biddings.length / BIDDINGS_PER_PAGE)
  );

  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedBiddings = useMemo(() => {
    const startIndex = (safeCurrentPage - 1) * BIDDINGS_PER_PAGE;
    return biddings.slice(startIndex, startIndex + BIDDINGS_PER_PAGE);
  }, [biddings, safeCurrentPage]);

  const handleClearFilters = () => {
    setSearch("");
    setYearFilter("");
    setMonthFilter("");
    setSortBy("newest");
    setCurrentPage(1);
    setHiddenCreatedNotice(null);
  };


  // ==========================================================
  // REFRESH ELIGIBLE INVENTORY ON EXTERNAL INVENTORY UPDATES
  // ==========================================================

  useEffect(() => {
    const handleInventoryUpdated = () => {
      loadProducts({
        status: "active",
        search: "",
        sortBy: "newest",
      }).catch(() => {});
    };

    window.addEventListener(
      "grainrise:farmer-inventory-updated",
      handleInventoryUpdated
    );

    return () => {
      window.removeEventListener(
        "grainrise:farmer-inventory-updated",
        handleInventoryUpdated
      );
    };
  }, [loadProducts]);


  // ==========================================================
  // OPEN CREATE BIDDING
  // ==========================================================

  const handleOpenCreateBidding =
    async () => {
      clearError();
      setIsCreateOpen(
        true
      );


      try {
        await Promise.all([
          loadProducts({
            status: "active",
            search: "",
            sortBy: "newest",
          }),

          loadFarmOptions(),
        ]);
      } catch {
        // Inventory hook already handles the error.
      }
    };


  // ==========================================================
  // CREATE BIDDING
  // ==========================================================

  const handleCreateBidding =
    async (
      payload
    ) => {
      const activeFilters = {
        search,
        year: yearFilter,
        month: monthFilter,
        sortBy,
      };

      const result = await createBidding(
        payload,
        activeFilters
      );

      setIsCreateOpen(
        false
      );
      setCurrentPage(1);

      const createdId = result?.data?.bidding_id;
      const createdCode = result?.data?.bidding_code || "New bidding";
      const refreshedList = Array.isArray(result?.biddings)
        ? result.biddings
        : [];
      const isVisibleInFilteredList = refreshedList.some(
        (item) => Number(item.bidding_id) === Number(createdId)
      );

      if (!isVisibleInFilteredList && hasActiveFilters) {
        setHiddenCreatedNotice({
          biddingCode: createdCode,
        });
      } else {
        setHiddenCreatedNotice(null);
      }

      window.dispatchEvent(
        new CustomEvent("grainrise:farmer-inventory-updated", {
          detail: { source: "open_bidding_created" },
        })
      );

      showToast({
        type: "success",
        title: "Bidding Created",
        message: !isVisibleInFilteredList && hasActiveFilters
          ? `Open bidding ${createdCode} was created. Clear your active filters to view it.`
          : "Open bidding listing created successfully.",
        duration: 4000,
      });
    };


  // ==========================================================
  // VIEW BIDDING
  // ==========================================================

  const handleViewBidding =
    async (
      biddingId
    ) => {
      try {
        const response =
          await loadBiddingDetails(
            biddingId
          );


        setBiddingDetails(
          normalizeBiddingDetails(
            response
          )
        );


        setOfferSearch("");
        setOfferStatusFilter("");
        setOfferSort(
          "highest_price"
        );
      } catch {
        // Contracts hook handles the error.
      }
    };


  // ==========================================================
  // REFRESH CURRENT BIDDING DETAILS
  // ==========================================================

  const refreshCurrentBidding =
    async () => {
      const biddingId =
        biddingDetails?.bidding
          ?.bidding_id;


      if (!biddingId) {
        return;
      }


      const response =
        await loadBiddingDetails(
          biddingId
        );


      setBiddingDetails(
        normalizeBiddingDetails(
          response
        )
      );
    };


  // ==========================================================
  // VIEW OFFER
  // ==========================================================

  const handleViewOffer =
    async (
      offerId
    ) => {
      try {
        await loadOfferDetails(
          offerId
        );

        setIsOfferOpen(
          true
        );
      } catch {
        // Contracts hook handles the error.
      }
    };




  // ==========================================================
  // DECLINE OFFER
  // ==========================================================

  const handleDeclineOffer =
    async (reason) => {
      if (
        !selectedOffer
          ?.offer_id
      ) {
        return;
      }


      try {
        const activeFilters = {
          search,
          year: yearFilter,
          month: monthFilter,
          sortBy,
        };

        const result = await declineOffer(
          selectedOffer
            .offer_id,
          reason,
          activeFilters
        );


        setIsOfferOpen(
          false
        );

        const biddingId = biddingDetails?.bidding?.bidding_id;
        const refreshedBidding = Array.isArray(result?.biddings)
          ? result.biddings.find(
              (item) => Number(item.bidding_id) === Number(biddingId)
            )
          : null;

        if (refreshedBidding) {
          setBiddingDetails(normalizeBiddingDetails(refreshedBidding));
        } else {
          setBiddingDetails(null);
        }

        showToast({
          type: "success",
          title: "Offer Declined",
          message: "Buyer offer has been declined.",
          duration: 4000,
        });
      } catch {
        // Contracts hook handles the error.
      }
    };


  // ==========================================================
  // CONFIRM / ACCEPT OFFER
  // ==========================================================

  const handleConfirmOffer =
    async (farmerSignature) => {
      if (
        !selectedOffer
          ?.offer_id
      ) {
        return;
      }


      try {
        const activeFilters = {
          search,
          year: yearFilter,
          month: monthFilter,
          sortBy,
        };

        await acceptOffer(
          selectedOffer
            .offer_id,
          farmerSignature,
          activeFilters
        );


        setIsOfferOpen(
          false
        );

        // The awarded bidding is no longer an active open bidding; return to
        // the refreshed active Offers list (resulting contract is in Current Contracts).
        setBiddingDetails(null);
        setCurrentPage(1);

        window.dispatchEvent(
          new CustomEvent("grainrise:farmer-inventory-updated", {
            detail: { source: "bidding_offer_accepted" },
          })
        );

        showToast({
          type: "success",
          title: "Offer Accepted",
          message: "Miller offer accepted and contract created in Current Contracts.",
          duration: 4000,
        });
      } catch {
        // Contracts hook handles the error.
      }
    };


  // ==========================================================
  // FILTER RECEIVED OFFERS
  // ==========================================================

  const visibleOffers =
    useMemo(
      () => {
        const source =
          Array.isArray(
            biddingDetails?.offers
          )
            ? [
                ...biddingDetails.offers,
              ]
            : [];


        const keyword =
          offerSearch
            .trim()
            .toLowerCase();


        const filtered =
          source.filter(
            (
              offer
            ) => {
              if (
                offerStatusFilter &&
                offer.offer_status !==
                  offerStatusFilter
              ) {
                return false;
              }


              if (keyword) {
                const searchable =
                  [
                    offer.offer_code,
                    offer.miller_name,
                    offer.business_name,
                    offer.organization_name,
                  ]
                    .filter(Boolean)
                    .join(" ")
                    .toLowerCase();


                if (
                  !searchable.includes(
                    keyword
                  )
                ) {
                  return false;
                }
              }


              return true;
            }
          );


        filtered.sort(
          (
            first,
            second
          ) => {
            if (
              offerSort ===
              "highest_price"
            ) {
              return (
                Number(
                  second.offered_buying_price_per_kg ||
                    0
                ) -
                Number(
                  first.offered_buying_price_per_kg ||
                    0
                )
              );
            }


            if (
              offerSort ===
              "lowest_price"
            ) {
              return (
                Number(
                  first.offered_buying_price_per_kg ||
                    0
                ) -
                Number(
                  second.offered_buying_price_per_kg ||
                    0
                )
              );
            }


            const firstDate =
              new Date(
                first.created_at ||
                  first.offer_date ||
                  0
              ).getTime();


            const secondDate =
              new Date(
                second.created_at ||
                  second.offer_date ||
                  0
              ).getTime();


            if (
              offerSort ===
              "oldest"
            ) {
              return (
                firstDate -
                secondDate
              );
            }


            return (
              secondDate -
              firstDate
            );
          }
        );


        return filtered;
      },
      [
        biddingDetails,
        offerSearch,
        offerStatusFilter,
        offerSort,
      ]
    );


  // ==========================================================
  // YEAR OPTIONS
  // ==========================================================

  const currentYear =
    new Date().getFullYear();


  const yearOptions =
    Array.from(
      {
        length: 5,
      },
      (
        _,
        index
      ) =>
        currentYear -
        index
    );


  // ==========================================================
  // BIDDING DETAILS VIEW
  // ==========================================================

  if (
    biddingDetails?.bidding
  ) {
    const bidding =
      biddingDetails.bidding;


    return (
      <>
        <div
          className="
            flex
            flex-col
            gap-6
          "
        >

          {/* ================================================
              ERROR
          ================================================ */}

          {error &&
            !isOfferOpen && (
              <div
                className="
                  rounded-lg
                  border
                  border-red-200
                  bg-red-50
                  px-4
                  py-3
                  text-sm
                  text-red-700
                "
              >
                {error}
              </div>
            )}


          {/* ================================================
              BACK
          ================================================ */}

          <div>
            <button
              type="button"
              onClick={() =>
                setBiddingDetails(
                  null
                )
              }
              className="
                inline-flex
                items-center
                gap-2
                text-sm
                font-semibold
                text-green-700
                transition
                hover:text-green-800
              "
            >
              <ArrowLeft
                size={17}
              />

              Back to Offers
            </button>
          </div>


          {/* ================================================
              BIDDING SUMMARY
          ================================================ */}

          <section
            className="
              rounded-xl
              border
              border-slate-200
              bg-white
              p-5
              shadow-sm
            "
          >
            <div
              className="
                flex
                flex-col
                gap-5
                lg:flex-row
                lg:items-start
                lg:justify-between
              "
            >

              {/* PRODUCT */}

              <div
                className="
                  flex
                  min-w-0
                  items-start
                  gap-4
                "
              >

                {bidding.product_image ? (
                  <img
                    src={
                      bidding.product_image
                    }
                    alt={
                      bidding.rice_variety ||
                      "Bidding product"
                    }
                    className="
                      h-24
                      w-24
                      shrink-0
                      rounded-xl
                      border
                      border-slate-200
                      object-cover
                    "
                  />
                ) : (
                  <div
                    className="
                      flex
                      h-24
                      w-24
                      shrink-0
                      items-center
                      justify-center
                      rounded-xl
                      border
                      border-slate-200
                      bg-slate-100
                      px-2
                      text-center
                      text-xs
                      text-slate-400
                    "
                  >
                    No Photo
                  </div>
                )}


                <div
                  className="
                    min-w-0
                  "
                >
                  <div
                    className="
                      mb-2
                      flex
                      flex-wrap
                      items-center
                      gap-2
                    "
                  >
                    <span
                      className="
                        rounded-md
                        bg-green-100
                        px-2.5
                        py-1
                        text-xs
                        font-bold
                        text-green-700
                      "
                    >
                      {bidding.bidding_code}
                    </span>


                    <span
                      className={`
                        rounded-full
                        border
                        px-2.5
                        py-1
                        text-xs
                        font-bold
                        ${getBiddingBadgeStyle(
                          bidding.bidding_status
                        )}
                      `}
                    >
                      {BIDDING_STATUS_LABELS[
                        bidding.bidding_status
                      ] ||
                        bidding.bidding_status}
                    </span>
                  </div>


                  <h3
                    className="
                      text-xl
                      font-bold
                      text-slate-900
                    "
                  >
                    {bidding.rice_variety ||
                      "Rice Product"}
                  </h3>


                  <p
                    className="
                      mt-1
                      text-sm
                      text-slate-500
                    "
                  >
                    {bidding.product_grade ||
                      "No product grade"}
                  </p>
                </div>
              </div>


              {/* SUMMARY NUMBERS */}

              <div
                className="
                  grid
                  grid-cols-2
                  gap-x-6
                  gap-y-4
                  sm:grid-cols-4
                "
              >
                <div>
                  <p
                    className="
                      text-xs
                      text-slate-500
                    "
                  >
                    Quantity Open
                  </p>

                  <p
                    className="
                      mt-1
                      font-bold
                      text-slate-900
                    "
                  >
                    {formatQuantity(
                      bidding.quantity_open_for_bidding_kg
                    )}
                  </p>
                </div>


                <div>
                  <p
                    className="
                      text-xs
                      text-slate-500
                    "
                  >
                    Minimum Price
                  </p>

                  <p
                    className="
                      mt-1
                      font-bold
                      text-slate-900
                    "
                  >
                    {bidding.minimum_acceptable_price_per_kg
                      ? `${formatPeso(
                          bidding.minimum_acceptable_price_per_kg
                        )}/kg`
                      : "Not Set"}
                  </p>
                </div>


                <div>
                  <p
                    className="
                      text-xs
                      text-slate-500
                    "
                  >
                    Deadline
                  </p>

                  <p
                    className="
                      mt-1
                      font-bold
                      text-slate-900
                    "
                  >
                    {formatDate(
                      bidding.bidding_deadline
                    )}
                  </p>
                </div>


                <div>
                  <p
                    className="
                      text-xs
                      text-slate-500
                    "
                  >
                    Offers Received
                  </p>

                  <p
                    className="
                      mt-1
                      font-bold
                      text-slate-900
                    "
                  >
                    {bidding.offers_received ??
                      biddingDetails.offers.length}
                  </p>
                </div>
              </div>

            </div>
          </section>


          {/* ================================================
              OFFER FILTERS
          ================================================ */}

          <div
            className="
              flex
              flex-col
              gap-3
              lg:flex-row
              lg:items-center
              lg:justify-between
            "
          >
            <div
              className="
                relative
                w-full
                lg:max-w-sm
              "
            >
              <Search
                size={16}
                className="
                  absolute
                  left-3
                  top-1/2
                  -translate-y-1/2
                  text-slate-400
                "
              />

              <input
                type="text"
                value={
                  offerSearch
                }
                onChange={(
                  event
                ) =>
                  setOfferSearch(
                    event.target.value
                  )
                }
                placeholder="Search Miller / Buyer"
                className="
                  w-full
                  rounded-lg
                  border
                  border-slate-300
                  bg-white
                  py-2.5
                  pl-9
                  pr-3
                  text-sm
                  outline-none
                  focus:border-green-600
                  focus:ring-1
                  focus:ring-green-600
                "
              />
            </div>


            <div className="flex flex-wrap gap-3">
              <div className="w-40">
                <Dropdown
                  options={[
                    { label: "All Offer Status", value: "" },
                    { label: "Submitted", value: "submitted" },
                    { label: "Accepted", value: "accepted" },
                    { label: "Declined", value: "declined" },
                    { label: "Withdrawn", value: "withdrawn" },
                  ]}
                  value={offerStatusFilter}
                  onChange={setOfferStatusFilter}
                  placeholder="Offer Status"
                />
              </div>

              <div className="w-40">
                <SortByDropdown
                  options={[
                    { label: "Highest Price", value: "highest_price" },
                    { label: "Lowest Price", value: "lowest_price" },
                    { label: "Newest", value: "newest" },
                    { label: "Oldest", value: "oldest" },
                  ]}
                  value={offerSort}
                  onChange={setOfferSort}
                />
              </div>
            </div>
          </div>


          {/* ================================================
              EMPTY RECEIVED OFFERS
          ================================================ */}

          {visibleOffers.length ===
            0 && (
            <div
              className="
                rounded-xl
                border
                border-dashed
                border-slate-300
                bg-white
                px-6
                py-12
                text-center
              "
            >
              <p
                className="
                  font-bold
                  text-slate-700
                "
              >
                No Offers Available
              </p>

              <p
                className="
                  mt-1
                  text-sm
                  text-slate-500
                "
              >
                Miller offers for this bidding will appear here.
              </p>
            </div>
          )}


          {/* ================================================
              OFFER CARDS
          ================================================ */}

          {visibleOffers.length >
            0 && (
            <div
              className="
                grid
                grid-cols-1
                gap-4
                md:grid-cols-2
                xl:grid-cols-3
              "
            >
              {visibleOffers.map(
                (
                  offer
                ) => {
                  const millerName =
                    offer.business_name ||
                    offer.organization_name ||
                    offer.miller_name ||
                    "Miller / Buyer";


                  return (
                    <article
                      key={
                        offer.offer_id
                      }
                      className="
                        flex
                        flex-col
                        overflow-hidden
                        rounded-xl
                        border
                        border-slate-200
                        bg-white
                        shadow-sm
                        transition
                        hover:border-slate-300
                        hover:shadow-md
                      "
                    >
                      <div
                        className="
                          flex
                          flex-1
                          flex-col
                          gap-4
                          p-4
                        "
                      >

                        {/* HEADER */}

                        <div
                          className="
                            flex
                            items-start
                            justify-between
                            gap-3
                          "
                        >
                          <div
                            className="
                              min-w-0
                            "
                          >
                            <h4
                              className="
                                truncate
                                text-sm
                                font-bold
                                text-slate-900
                              "
                              title={
                                millerName
                              }
                            >
                              {millerName}
                            </h4>

                            <p
                              className="
                                mt-1
                                text-xs
                                text-slate-500
                              "
                            >
                              {offer.offer_code}
                            </p>
                          </div>


                          <span
                            className={`
                              shrink-0
                              rounded-full
                              border
                              px-2.5
                              py-1
                              text-[10px]
                              font-bold
                              ${getOfferBadgeStyle(
                                offer.offer_status
                              )}
                            `}
                          >
                            {OFFER_STATUS_LABELS[
                              offer.offer_status
                            ] ||
                              offer.offer_status}
                          </span>
                        </div>


                        {/* PRICE + QUANTITY */}

                        <div
                          className="
                            grid
                            grid-cols-2
                            gap-3
                            rounded-xl
                            border
                            border-green-100
                            bg-green-50/50
                            p-3
                          "
                        >
                          <div>
                            <p
                              className="
                                text-[10px]
                                font-medium
                                text-slate-500
                              "
                            >
                              Buying Price
                            </p>

                            <p
                              className="
                                mt-1
                                text-sm
                                font-bold
                                text-slate-900
                              "
                            >
                              {formatPeso(
                                offer.offered_buying_price_per_kg
                              )}
                              /kg
                            </p>
                          </div>


                          <div>
                            <p
                              className="
                                text-[10px]
                                font-medium
                                text-slate-500
                              "
                            >
                              Offered Quantity
                            </p>

                            <p
                              className="
                                mt-1
                                text-sm
                                font-bold
                                text-slate-900
                              "
                            >
                              {formatQuantity(
                                offer.offered_quantity_kg
                              )}
                            </p>
                          </div>
                        </div>


                        {/* VALUE */}

                        <div>
                          <p
                            className="
                              text-[10px]
                              font-medium
                              text-slate-400
                            "
                          >
                            Estimated Offer Value
                          </p>

                          <p
                            className="
                              mt-1
                              text-sm
                              font-bold
                              text-slate-800
                            "
                          >
                            {formatPeso(
                              offer.estimated_offer_value
                            )}
                          </p>
                        </div>


                        {/* FULFILLMENT */}

                        <div
                          className="
                            mt-auto
                            border-t
                            border-slate-100
                            pt-3
                          "
                        >
                          <p
                            className="
                              text-[10px]
                              font-medium
                              text-slate-400
                            "
                          >
                            Proposed Fulfillment
                          </p>

                          <p
                            className="
                              mt-1
                              text-xs
                              font-semibold
                              text-slate-700
                            "
                          >
                            {formatDate(
                              offer.proposed_fulfillment_date
                            )}
                          </p>
                        </div>
                      </div>


                      {/* ACTION */}

                      <div
                        className="
                          border-t
                          border-slate-200
                          bg-slate-50/60
                          p-3
                        "
                      >
                        <button
                          type="button"
                          onClick={() =>
                            handleViewOffer(
                              offer.offer_id
                            )
                          }
                          className="
                            w-full
                            rounded-lg
                            border
                            border-green-600
                            bg-white
                            py-2
                            text-sm
                            font-semibold
                            text-green-700
                            transition
                            hover:bg-green-50
                          "
                        >
                          View Offer
                        </button>
                      </div>
                    </article>
                  );
                }
              )}
            </div>
          )}

        </div>


        {/* ================================================
            SEPARATE OFFER DETAILS MODAL
        ================================================ */}

        <FarmerContractOfferDetailsModal
          open={
            isOfferOpen
          }
          offer={
            selectedOffer
          }
          isLoading={
            isLoading
          }
          isSaving={
            isSaving
          }
          error={
            isOfferOpen
              ? error
              : ""
          }
          onClose={() =>
            setIsOfferOpen(
              false
            )
          }
          onDecline={
            handleDeclineOffer
          }
          onConfirm={
            handleConfirmOffer
          }
        />

      </>
    );
  }


  // ==========================================================
  // MAIN OFFERS / BIDDINGS LIST
  // ==========================================================

  return (
    <>
      <div
        className="
          flex
          flex-col
          gap-6
        "
      >

        {/* ==================================================
            ERROR
        ================================================== */}

        {(error ||
          inventoryError) &&
          !isCreateOpen && (
            <div
              className="
                rounded-lg
                border
                border-red-200
                bg-red-50
                px-4
                py-3
                text-sm
                text-red-700
              "
            >
              {error ||
                inventoryError}
            </div>
          )}

        {hiddenCreatedNotice && (
          <div
            role="status"
            className="
              flex
              flex-col
              gap-2
              rounded-lg
              border
              border-amber-200
              bg-amber-50
              px-4
              py-3
              text-sm
              text-amber-800
              sm:flex-row
              sm:items-center
              sm:justify-between
            "
          >
            <span>
              <strong>{hiddenCreatedNotice.biddingCode}</strong> was created
              successfully, but it is currently hidden by your active filters.
            </span>

            <button
              type="button"
              onClick={handleClearFilters}
              className="
                shrink-0
                self-start
                rounded-md
                border
                border-amber-300
                bg-white
                px-3
                py-1.5
                text-xs
                font-semibold
                text-amber-800
                transition
                hover:bg-amber-100
                sm:self-auto
              "
            >
              Clear Filters
            </button>
          </div>
        )}


        {/* ==================================================
            TOP BAR
        ================================================== */}

        <div
          className="
            flex
            flex-col
            gap-3
            lg:flex-row
            lg:items-center
            lg:justify-between
          "
        >

          <div
            className="
              flex
              flex-1
              flex-col
              gap-2.5
              lg:flex-row
              lg:flex-wrap
              lg:items-center
            "
          >

            {/* SEARCH */}

            <div
              className="
                relative
                w-full
                min-w-[220px]
                lg:max-w-sm
                lg:flex-1
              "
            >
              <Search
                size={16}
                className="
                  absolute
                  left-3
                  top-1/2
                  -translate-y-1/2
                  text-slate-400
                "
              />

              <input
                type="text"
                value={search}
                onChange={(
                  event
                ) =>
                  setSearch(
                    event.target.value
                  )
                }
                placeholder="Search open biddings"
                className="
                  h-10
                  w-full
                  rounded-lg
                  border
                  border-slate-200
                  bg-white
                  pl-9
                  pr-3
                  text-sm
                  text-slate-800
                  outline-none
                  placeholder:text-slate-400
                  focus:border-[#0B5D1E]
                  focus:ring-1
                  focus:ring-[#0B5D1E]
                  dark:border-slate-700
                  dark:bg-slate-900
                  dark:text-slate-100
                "
              />
            </div>


            {/* FILTERS */}

            <div className="flex flex-wrap items-center gap-2.5">
              {/* YEAR */}
              <div className="min-w-[112px] flex-1 sm:flex-none sm:w-32">
                <Dropdown
                  options={[
                    { label: "All Years", value: "" },
                    ...yearOptions.map((year) => ({
                      label: String(year),
                      value: String(year),
                    })),
                  ]}
                  value={yearFilter}
                  onChange={setYearFilter}
                  placeholder="Year"
                />
              </div>

              {/* MONTH */}
              <div className="min-w-[128px] flex-1 sm:flex-none sm:w-36">
                <Dropdown
                  options={[
                    { label: "All Months", value: "" },
                    ...MONTHS.map((m) => ({
                      label: m.label,
                      value: m.value,
                    })),
                  ]}
                  value={monthFilter}
                  onChange={setMonthFilter}
                  placeholder="Month"
                />
              </div>

              {/* SORT */}
              <div className="min-w-[130px] flex-1 sm:flex-none sm:w-36">
                <SortByDropdown
                  options={[
                    { label: "Newest", value: "newest" },
                    { label: "Oldest", value: "oldest" },
                  ]}
                  value={sortBy}
                  onChange={setSortBy}
                />
              </div>
            </div>
          </div>


          {/* CREATE */}

          <button
            type="button"
            onClick={
              handleOpenCreateBidding
            }
            className="
              inline-flex
              h-10
              w-full
              shrink-0
              items-center
              justify-center
              gap-2
              rounded-lg
              bg-[#0B5D1E]
              px-4
              text-sm
              font-semibold
              text-white
              transition
              hover:bg-[#094a18]
              cursor-pointer
              lg:w-auto
            "
          >
            <PlusCircle
              size={16}
            />

            Create Open Bidding
          </button>

        </div>


        {/* ==================================================
            LOADING
        ================================================== */}

        {isLoading &&
          biddings.length ===
            0 && (
            <div
              className="
                flex
                min-h-60
                items-center
                justify-center
                rounded-2xl
                border
                border-slate-200
                bg-white
                px-6
                py-12
                dark:border-slate-700
                dark:bg-slate-900
              "
            >
              <div className="text-center">
                <Loader2
                  size={26}
                  className="mx-auto animate-spin text-[#0B5D1E]"
                />
                <p className="mt-3 text-sm font-medium text-slate-500 dark:text-slate-400">
                  Loading active open biddings...
                </p>
              </div>
            </div>
          )}


        {/* ==================================================
            EMPTY
        ================================================== */}

        {!isLoading &&
          biddings.length ===
            0 && (
            <div
              className="
                rounded-2xl
                border
                border-dashed
                border-slate-300
                bg-white
                px-6
                py-14
                text-center
                dark:border-slate-700
                dark:bg-slate-900
              "
            >
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-[#0B5D1E] dark:bg-emerald-950/60 dark:text-emerald-300">
                <Gavel size={20} />
              </div>

              <p
                className="
                  text-base
                  font-bold
                  text-slate-800
                  dark:text-slate-100
                "
              >
                No active open biddings found.
              </p>

              <p
                className="
                  mx-auto
                  mt-1.5
                  max-w-md
                  text-sm
                  leading-6
                  text-slate-500
                  dark:text-slate-400
                "
              >
                {hasActiveFilters
                  ? "No active open biddings match your current search or filter criteria."
                  : "Create an open bidding from one of your available Farm Inventory products to receive offers from Millers."}
              </p>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="
                    mt-4
                    inline-flex
                    items-center
                    rounded-lg
                    border
                    border-slate-300
                    bg-white
                    px-4
                    py-2
                    text-xs
                    font-semibold
                    text-slate-700
                    transition
                    hover:bg-slate-50
                    cursor-pointer
                    dark:border-slate-600
                    dark:bg-slate-800
                    dark:text-slate-200
                    dark:hover:bg-slate-700
                  "
                >
                  Clear Filters
                </button>
              )}
            </div>
          )}


        {/* ==================================================
            BIDDING CARDS
        ================================================== */}

        {biddings.length >
          0 && (
          <>
          <div
            className="
              grid
              grid-cols-1
              gap-4
              sm:grid-cols-2
              lg:grid-cols-3
              xl:grid-cols-4
            "
          >
            {paginatedBiddings.map(
              (
                bidding
              ) => {
                const statusMeta = getBiddingDisplayStatus(bidding);
                return (
                <article
                  key={
                    bidding.bidding_id
                  }
                  className="
                    flex
                    flex-col
                    overflow-hidden
                    rounded-2xl
                    border
                    border-slate-200
                    bg-white
                    shadow-sm
                    transition
                    hover:border-slate-300
                    hover:shadow-md
                    dark:border-slate-700
                    dark:bg-slate-900
                    dark:hover:border-slate-600
                  "
                >

                  {/* MAIN CONTENT */}

                  <div
                    className="
                      flex
                      flex-1
                      flex-col
                      gap-4
                      p-4
                    "
                  >

                    {/* ID + STATUS */}

                    <div
                      className="
                        flex
                        items-center
                        justify-between
                        gap-2
                      "
                    >
                      <span
                        className="
                          truncate
                          rounded-md
                          bg-emerald-50
                          px-2.5
                          py-1
                          text-[11px]
                          font-bold
                          uppercase
                          tracking-wide
                          text-[#0B5D1E]
                          dark:bg-emerald-950/60
                          dark:text-emerald-300
                        "
                      >
                        {bidding.bidding_code}
                      </span>


                      <span
                        className={`
                          shrink-0
                          rounded-full
                          border
                          px-2.5
                          py-0.5
                          text-[10px]
                          font-bold
                          uppercase
                          ${statusMeta.badgeClass}
                        `}
                      >
                        {statusMeta.label}
                      </span>
                    </div>


                    {/* PRODUCT */}

                    <div className="flex items-center gap-3">
                      {bidding.product_image ? (
                        <img
                          src={bidding.product_image}
                          alt={bidding.rice_variety || "Bidding product"}
                          className="h-12 w-12 shrink-0 rounded-xl border border-slate-200 object-cover dark:border-slate-700"
                        />
                      ) : (
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 px-1 text-center text-[9px] font-medium text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500">
                          No Photo
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                          {formatProductType(bidding.product_type)}
                        </p>
                        <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                          {bidding.rice_variety || "—"}
                        </p>
                        {bidding.product_grade ? (
                          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                            {bidding.product_grade}
                          </p>
                        ) : null}
                      </div>
                    </div>


                    {/* QUANTITY + MIN PRICE */}

                    <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/70">
                      <div>
                        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          Open for Bidding
                        </p>
                        <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-slate-100">
                          {formatQuantity(
                            bidding.quantity_open_for_bidding_kg
                          )}
                        </p>
                      </div>

                      <div>
                        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          Min. Price / kg
                        </p>
                        <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-slate-100">
                          {bidding.minimum_acceptable_price_per_kg
                            ? formatPeso(bidding.minimum_acceptable_price_per_kg)
                            : "—"}
                        </p>
                      </div>
                    </div>


                    {/* DATES */}

                    <div
                      className="
                        mt-auto
                        space-y-1.5
                        border-t
                        border-slate-100
                        pt-3
                        text-xs
                        dark:border-slate-800
                      "
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-slate-500 dark:text-slate-400">
                          Start Date
                        </span>
                        <span className="text-right font-semibold text-slate-800 dark:text-slate-200">
                          {formatDate(bidding.created_at)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <span
                          className={`flex items-center gap-1 ${
                            statusMeta.urgent
                              ? "font-semibold text-red-600 dark:text-red-400"
                              : "text-slate-500 dark:text-slate-400"
                          }`}
                        >
                          <Hourglass size={11} />
                          Deadline
                        </span>
                        <span
                          className={`text-right font-semibold ${
                            statusMeta.urgent
                              ? "text-red-600 dark:text-red-400"
                              : "text-slate-800 dark:text-slate-200"
                          }`}
                        >
                          {formatDate(bidding.bidding_deadline)}
                        </span>
                      </div>
                    </div>

                  </div>


                  {/* FOOTER */}

                  <div
                    className="
                      flex
                      items-center
                      justify-between
                      gap-3
                      border-t
                      border-slate-200
                      bg-slate-50/70
                      px-4
                      py-3
                      dark:border-slate-700
                      dark:bg-slate-800/40
                    "
                  >
                    <div
                      className="
                        flex
                        items-center
                        gap-1.5
                      "
                    >
                      <FileText
                        size={14}
                        className={
                          Number(
                            bidding.offers_received
                          ) > 0
                            ? "text-[#0B5D1E] dark:text-emerald-400"
                            : "text-slate-400"
                        }
                      />

                      <span
                        className="
                          text-xs
                          font-bold
                          text-slate-700
                          dark:text-slate-200
                        "
                      >
                        {bidding.offers_received ||
                          0}{" "}
                        {Number(
                          bidding.offers_received
                        ) === 1
                          ? "Offer"
                          : "Offers"}
                      </span>
                    </div>


                    <button
                      type="button"
                      onClick={() =>
                        handleViewBidding(
                          bidding.bidding_id
                        )
                      }
                      className="
                        rounded-lg
                        border
                        border-[#0B5D1E]
                        bg-white
                        px-3.5
                        py-1.5
                        text-xs
                        font-bold
                        text-[#0B5D1E]
                        transition
                        hover:bg-emerald-50
                        cursor-pointer
                        dark:border-emerald-500
                        dark:bg-slate-900
                        dark:text-emerald-300
                        dark:hover:bg-emerald-950/50
                      "
                    >
                      View Offers
                    </button>
                  </div>

                </article>
                );
              }
            )}
          </div>

          {totalPages > 1 && (
            <PaginationControls
              currentPage={safeCurrentPage}
              totalPages={totalPages}
              onPageChange={setCurrentPage}
              pageLabel={`Showing ${(safeCurrentPage - 1) * BIDDINGS_PER_PAGE + 1}–${Math.min(
                safeCurrentPage * BIDDINGS_PER_PAGE,
                biddings.length
              )} of ${biddings.length} active biddings`}
              className="rounded-xl border border-slate-200 dark:border-slate-700"
            />
          )}
          </>
        )}

      </div>


      {/* ====================================================
          SEPARATE CREATE OPEN BIDDING MODAL
      ==================================================== */}

      <FarmerContractOpenBiddingModal
        open={
          isCreateOpen
        }
        products={
          products
        }
        farmOptions={
          farmOptions
        }
        isLoadingProducts={
          isLoadingProducts
        }
        isLoadingFarmOptions={
          isLoadingFarmOptions
        }
        isSaving={
          isSaving
        }
        error={
          isCreateOpen
            ? (
                error ||
                inventoryError
              )
            : ""
        }
        onClose={() => {
          clearError();
          setIsCreateOpen(
            false
          );
        }}
        onSubmit={
          handleCreateBidding
        }
      />

      <Toast toasts={toasts} removeToast={removeToast} />

    </>
  );
}