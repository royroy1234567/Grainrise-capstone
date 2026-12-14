import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  Building2,
  CalendarDays,
  Eye,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
} from "lucide-react";

import useMillerCurrentContracts from "../../../Components/hooks/Miller/useMillerCurrentContracts";
import Dropdown from "../../../Components/Minor-Components/Dropdown";
import SortByDropdown from "../../../Components/Minor-Components/SortByDropdown";
import Toast from "../../../Components/Modals/Toast";
import useToast from "../../../Components/hooks/useToast";

import MillerCurrentContractDetailsModal from "../../../Components/Modals/Miller/MillerCurrentContractDetailsModal";


const STATUS_OPTIONS = [
  {
    value: "",
    label: "All Statuses",
  },

  {
    value: "active",
    label: "Active",
  },

  {
    value: "void_requested",
    label: "Void Requested",
  },

  {
    value: "voided",
    label: "Voided",
  },
];


const PRODUCT_TYPE_OPTIONS = [
  {
    value: "",
    label: "All Product Types",
  },

  {
    value: "unmilled_palay",
    label: "Unmilled Palay",
  },

  {
    value: "milled_rice",
    label: "Milled Rice",
  },
];


const BASE_VARIETIES = [
  "Dinorado",
  "Sinandomeng",
  "Jasmine",
  "NSIC Rc 216",
  "NSIC Rc 222",
  "NSIC Rc 238",
  "NSIC Rc 402",
  "NSIC Rc 480",
  "PSB Rc 18",
];


const MONTH_OPTIONS = [
  {
    value: "",
    label: "All Months",
  },

  {
    value: "1",
    label: "January",
  },

  {
    value: "2",
    label: "February",
  },

  {
    value: "3",
    label: "March",
  },

  {
    value: "4",
    label: "April",
  },

  {
    value: "5",
    label: "May",
  },

  {
    value: "6",
    label: "June",
  },

  {
    value: "7",
    label: "July",
  },

  {
    value: "8",
    label: "August",
  },

  {
    value: "9",
    label: "September",
  },

  {
    value: "10",
    label: "October",
  },

  {
    value: "11",
    label: "November",
  },

  {
    value: "12",
    label: "December",
  },
];


const SORT_OPTIONS = [
  {
    value: "newest",
    label: "Newest",
  },

  {
    value: "oldest",
    label: "Oldest",
  },

  {
    value: "fulfillment",
    label: "Nearest Fulfillment Date",
  },
];


const STATUS_STYLES = {
  active:
    "bg-emerald-100 text-emerald-700",

  void_requested:
    "bg-amber-100 text-amber-700",

  completed:
    "bg-blue-100 text-blue-700",

  voided:
    "bg-red-100 text-red-700",
};


// ============================================================
// HELPERS
// ============================================================

function titleCase(
  value
) {
  return String(
    value || ""
  )
    .replaceAll(
      "_",
      " "
    )
    .replace(
      /\b\w/g,
      (
        character
      ) =>
        character.toUpperCase()
    );
}


function productTypeLabel(
  value
) {
  if (
    value
    === "unmilled_palay"
  ) {
    return "Unmilled Palay";
  }


  if (
    value
    === "milled_rice"
  ) {
    return "Milled Rice";
  }


  return titleCase(
    value
  ) || "—";
}


function contractSourceLabel(
  value
) {
  if (
    value
    === "posting_application"
  ) {
    return "Posting Application";
  }


  if (
    value
    === "bidding_offer"
  ) {
    return "Bidding Offer";
  }


  return titleCase(
    value
  ) || "—";
}


function formatDate(
  value
) {
  if (!value) {
    return "—";
  }


  const parsed =
    new Date(
      value
    );


  if (
    Number.isNaN(
      parsed.getTime()
    )
  ) {
    return String(
      value
    );
  }


  return new Intl.DateTimeFormat(
    "en-PH",
    {
      year: "numeric",
      month: "short",
      day: "numeric",
    }
  ).format(
    parsed
  );
}


function formatQuantity(
  value
) {
  const number =
    Number(
      value
    );


  if (
    !Number.isFinite(
      number
    )
  ) {
    return "0 kg";
  }


  return `${new Intl.NumberFormat(
    "en-PH",
    {
      maximumFractionDigits:
        2,
    }
  ).format(
    number
  )} kg`;
}


function formatPeso(
  value
) {
  const number =
    Number(
      value
    );


  if (
    !Number.isFinite(
      number
    )
  ) {
    return "—";
  }


  return new Intl.NumberFormat(
    "en-PH",
    {
      style:
        "currency",

      currency:
        "PHP",

      minimumFractionDigits:
        2,

      maximumFractionDigits:
        2,
    }
  ).format(
    number
  );
}


// ============================================================
// CONTRACT CARD
// ============================================================

function ContractCard({
  contract,
  onView,
  showBranch = false,
}) {
  const status =
    String(
      contract.contract_status
      || "active"
    ).toLowerCase();


  const farmLocation =
    [
      contract.farm_municipality,
      contract.farm_province,
    ]
      .filter(Boolean)
      .join(", ")
      || "Location unavailable";


  return (
    <article
      className="
        flex
        min-h-[420px]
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
      "
    >
      {/* PRODUCT PHOTO */}

      <div
        className="
          relative
          h-40
          overflow-hidden
          bg-slate-100
        "
      >
        {contract.product_image ? (
          <img
            src={
              contract.product_image
            }
            alt={
              contract.rice_variety
              || "Contract product"
            }
            className="
              h-full
              w-full
              object-cover
            "
          />

        ) : (
          <div
            className="
              flex
              h-full
              items-center
              justify-center
              text-sm
              text-slate-400
            "
          >
            No Product Photo
          </div>
        )}


        <span
          className={`
            absolute
            right-3
            top-3
            rounded-full
            px-2.5
            py-1
            text-[10px]
            font-bold
            uppercase
            shadow-sm

            ${
              STATUS_STYLES[
                status
              ]
              || "bg-slate-100 text-slate-600"
            }
          `}
        >
          {titleCase(
            status
          )}
        </span>
      </div>


      {/* BODY */}

      <div
        className="
          flex
          flex-1
          flex-col
          p-5
        "
      >
        <div>
          <p
            className="
              text-xs
              font-semibold
              uppercase
              tracking-wide
              text-[#0B5D1E]
            "
          >
            {contract.contract_code
              || `CON-${contract.contract_id}`}
          </p>


          <h3
            className="
              mt-1
              truncate
              text-lg
              font-bold
              text-slate-900
            "
          >
            {contract.farmer_name
              || "Farmer"}
          </h3>


          <p
            className="
              mt-1
              text-sm
              font-medium
              text-slate-600
            "
          >
            {contract.farm_name
              || "Registered Farm"}
          </p>


          <p
            className="
              mt-1
              flex
              items-start
              gap-1.5
              text-xs
              text-slate-500
            "
          >
            <MapPin
              size={13}
              className="
                mt-0.5
                shrink-0
              "
            />

            {farmLocation}
          </p>
        </div>


        <div
          className="
            mt-4
            rounded-xl
            bg-slate-50
            p-3
          "
        >
          <p
            className="
              text-[10px]
              font-semibold
              uppercase
              tracking-wide
              text-slate-400
            "
          >
            {productTypeLabel(
              contract.product_type
            )}
          </p>

          <p
            className="
              mt-1
              text-base
              font-bold
              text-slate-900
            "
          >
            {contract.rice_variety
              || "Rice Variety"}
          </p>
        </div>


        <div
          className="
            mt-4
            grid
            grid-cols-2
            gap-3
          "
        >
          <div>
            <p
              className="
                text-[11px]
                text-slate-400
              "
            >
              Contracted Quantity
            </p>

            <p
              className="
                mt-1
                text-sm
                font-semibold
                text-slate-800
              "
            >
              {formatQuantity(
                contract.contracted_quantity_kg
              )}
            </p>
          </div>


          <div>
            <p
              className="
                text-[11px]
                text-slate-400
              "
            >
              Agreed Price
            </p>

            <p
              className="
                mt-1
                text-sm
                font-semibold
                text-slate-800
              "
            >
              {formatPeso(
                contract.agreed_price_per_kg
              )}
              <span
                className="
                  ml-0.5
                  text-[10px]
                  font-normal
                  text-slate-400
                "
              >
                /kg
              </span>
            </p>
          </div>


          <div>
            <p
              className="
                text-[11px]
                text-slate-400
              "
            >
              Contract Value
            </p>

            <p
              className="
                mt-1
                text-sm
                font-semibold
                text-slate-800
              "
            >
              {formatPeso(
                contract.total_contract_value
              )}
            </p>
          </div>


          <div>
            <p
              className="
                text-[11px]
                text-slate-400
              "
            >
              Fulfillment Date
            </p>

            <p
              className="
                mt-1
                flex
                items-center
                gap-1
                text-sm
                font-semibold
                text-slate-800
              "
            >
              <CalendarDays
                size={13}
              />

              {formatDate(
                contract.fulfillment_date
              )}
            </p>
          </div>
        </div>


        <div
          className="
            mt-4
            mb-4
            border-t
            border-slate-100
            pt-3
          "
        >
          <p
            className="
              text-[11px]
              text-slate-400
            "
          >
            Contract Source
          </p>

          <p
            className="
              mt-1
              text-sm
              font-semibold
              text-slate-700
            "
          >
            {contractSourceLabel(
              contract.contract_source
            )}
          </p>

          {showBranch && contract.business_name && (
            <p className="mt-2 inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
              <Building2 size={11} />
              {contract.business_name}
            </p>
          )}

          {status === "completed" && contract.receivable_batch_no && (
            <p className="mt-2 truncate rounded-lg bg-blue-50 px-2 py-1 text-[11px] font-medium text-blue-700" title={`Receivable Batch: ${contract.receivable_batch_no}`}>
              Receivable: {contract.receivable_batch_no}
            </p>
          )}
        </div>


        <button
          type="button"
          onClick={
            () =>
              onView(
                contract.contract_id
              )
          }
          className="
            mt-auto
            flex
            w-full
            items-center
            justify-center
            gap-2
            rounded-xl
            border
            border-[#0B5D1E]
            py-2.5
            text-sm
            font-normal
            text-[#0B5D1E]
            transition
            hover:bg-emerald-50
          "
        >
          <Eye
            size={15}
          />

          View Details
        </button>
      </div>
    </article>
  );
}


// ============================================================
// MAIN TAB
// ============================================================

export default function CurrentContractsTab({
  branches = [],
  refreshKey = 0,
  isActive = true,
  onMessageFarmer,
  onOpenMessages,
}) {
  const { toasts, showToast, removeToast } = useToast();

  const {
    contracts,
    isContractsLoading,
    contractsError,

    selectedContract,
    isContractLoading,
    contractError,

    isActionLoading,
    actionError,

    loadContracts,
    loadContractDetails,

    signContract,
    requestVoid,

    clearSelectedContract,
    clearActionError,
  } = useMillerCurrentContracts();

  // Completed contracts belong in Miller Manager -> Contracts History
  const safeContracts = useMemo(
    () =>
      (Array.isArray(contracts) ? contracts : []).filter(
        (c) => String(c?.contract_status || "").toLowerCase() !== "completed"
      ),
    [contracts]
  );


  // ==========================================================
  // FILTER STATE
  // ==========================================================

  const [
    search,
    setSearch,
  ] = useState("");

  const [
    debouncedSearch,
    setDebouncedSearch,
  ] = useState("");


  const [
    statusFilter,
    setStatusFilter,
  ] = useState("");


  const [
    productType,
    setProductType,
  ] = useState("");


  const [
    riceVariety,
    setRiceVariety,
  ] = useState("");


  const [
    year,
    setYear,
  ] = useState("");


  const [
    month,
    setMonth,
  ] = useState("");


  const [
    sortBy,
    setSortBy,
  ] = useState(
    "newest"
  );


  const [
    branchId,
    setBranchId,
  ] = useState("");


  const [
    detailModalOpen,
    setDetailModalOpen,
  ] = useState(false);

  const [
    activeContractId,
    setActiveContractId,
  ] = useState(null);

  const lastContractsQueryKeyRef = useRef("");
  const lastRefreshKeyRef = useRef(refreshKey);
  const contractsDirtyRef = useRef(true);


  const branchOptions = useMemo(
    () => [
      { value: "", label: "All Branches" },
      ...(branches || []).map((branch) => ({
        value: String(branch.supplier_profile_id),
        label: branch.business_name || `Branch #${branch.supplier_profile_id}`,
      })),
    ],
    [branches]
  );


  // ==========================================================
  // QUERY OBJECT
  // ==========================================================

  useEffect(() => {
    const trimmed = search.trim();
    if (trimmed === debouncedSearch) {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setDebouncedSearch(trimmed);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search, debouncedSearch]);

  const currentFilters =
    useMemo(
      () => ({
        search: debouncedSearch,
        status:
          statusFilter,

        productType,
        riceVariety,
        year,
        month,
        sortBy,
        branchId,
      }),
      [
        debouncedSearch,
        statusFilter,
        productType,
        riceVariety,
        year,
        month,
        sortBy,
        branchId,
      ]
    );


  // ==========================================================
  // LOAD CONTRACTS
  // ==========================================================

  useEffect(() => {
    if (refreshKey !== lastRefreshKeyRef.current) {
      lastRefreshKeyRef.current = refreshKey;
      contractsDirtyRef.current = true;
    }

    if (!isActive) {
      return;
    }

    const queryKey = JSON.stringify(currentFilters);
    if (!contractsDirtyRef.current && lastContractsQueryKeyRef.current === queryKey) {
      return;
    }

    contractsDirtyRef.current = false;
    lastContractsQueryKeyRef.current = queryKey;

    loadContracts(currentFilters).catch(() => {});
  }, [currentFilters, refreshKey, isActive, loadContracts]);


  // ==========================================================
  // DYNAMIC VARIETIES
  // ==========================================================

  const varietyOptions =
    useMemo(
      () => {
        const values =
          new Set(
            BASE_VARIETIES
          );


        safeContracts.forEach(
          (
            contract
          ) => {
            if (
              contract.rice_variety
            ) {
              values.add(
                contract.rice_variety
              );
            }
          }
        );


        return [
          {
            value: "",
            label: "All Varieties",
          },

          ...Array.from(
            values
          )
            .sort(
              (
                a,
                b
              ) =>
                a.localeCompare(
                  b
                )
            )
            .map(
              (
                value
              ) => ({
                value,
                label:
                  value,
              })
            ),
        ];
      },
      [
        safeContracts,
      ]
    );


  // ==========================================================
  // YEARS
  // ==========================================================

  const yearOptions =
    useMemo(
      () => {
        const years =
          new Set([
            new Date()
              .getFullYear(),
          ]);


        safeContracts.forEach(
          (
            contract
          ) => {
            const value =
              contract.created_at;


            if (!value) {
              return;
            }


            const parsed =
              new Date(
                value
              );


            if (
              !Number.isNaN(
                parsed.getTime()
              )
            ) {
              years.add(
                parsed.getFullYear()
              );
            }
          }
        );


        return [
          {
            value: "",
            label: "All Years",
          },

          ...Array.from(
            years
          )
            .sort(
              (
                a,
                b
              ) =>
                b - a
            )
            .map(
              (
                value
              ) => ({
                value:
                  String(
                    value
                  ),

                label:
                  String(
                    value
                  ),
              })
            ),
        ];
      },
      [
        safeContracts,
      ]
    );


  // ==========================================================
  // VIEW
  // ==========================================================

  const handleViewContract =
    async (
      contractId
    ) => {
      setActiveContractId(contractId);
      clearSelectedContract();

      setDetailModalOpen(
        true
      );


      try {
        await loadContractDetails(
          contractId
        );

      } catch {
        // Modal displays hook error with retry option.
      }
    };


  const handleRetryContractDetails = async () => {
    if (!activeContractId) {
      return;
    }
    try {
      await loadContractDetails(activeContractId);
    } catch {
      // Modal displays hook error.
    }
  };


  const handleCloseModal =
    () => {
      if (isActionLoading) {
        return;
      }


      setDetailModalOpen(
        false
      );

      setActiveContractId(null);
      clearSelectedContract();
    };


  // ==========================================================
  // REFRESH BOTH DETAIL + LIST
  // ==========================================================

  const refreshCurrentContract =
    async () => {
      await Promise.all([
        selectedContract?.contract_id
          ? loadContractDetails(selectedContract.contract_id)
          : Promise.resolve(),
        loadContracts(currentFilters),
      ]);
    };


  // ==========================================================
  // SIGN
  // ==========================================================

  const handleSign =
    async (
      signature
    ) => {
      if (
        !selectedContract?.contract_id
      ) {
        return false;
      }


      try {
        await signContract(
          selectedContract.contract_id,
          signature
        );


        await refreshCurrentContract();
        showToast({
          type: "success",
          title: "Contract Signed",
          message: "Contract signed successfully.",
        });

        return true;

      } catch (err) {
        showToast({
          type: "error",
          title: "Signature Failed",
          message: err?.message || "Failed to sign contract.",
        });
        return false;
      }
    };


  // ==========================================================
  // VOID
  // ==========================================================

  const handleRequestVoid =
    async ({
      reason,
      remarks,
    }) => {
      if (
        !selectedContract?.contract_id
      ) {
        return false;
      }


      try {
        await requestVoid(
          selectedContract.contract_id,
          {
            reason,
            remarks,
          }
        );


        await refreshCurrentContract();
        showToast({
          type: "success",
          title: "Void Request Submitted",
          message: "Void request submitted to the Farmer.",
        });

        return true;

      } catch (err) {
        showToast({
          type: "error",
          title: "Void Request Failed",
          message: err?.message || "Failed to submit void request.",
        });
        return false;
      }
    };


  // ==========================================================
  // OPEN DEDICATED MESSAGES MODULE
  // ==========================================================

  const handleMessageFarmer =
    () => {
      if (!selectedContract) {
        return;
      }


      const target = {
        farmer_user_id:
          selectedContract.farmer_user_id,

        farmer_name:
          selectedContract.farmer_name
          || "Farmer",

        farm_name:
          selectedContract.farm_name
          || "Registered Farm",

        reference_type:
          "contract",

        reference_id:
          selectedContract.contract_id,

        reference_code:
          selectedContract.contract_code
          || null,
      };


      setDetailModalOpen(
        false
      );

      clearSelectedContract();

      if (onMessageFarmer) {
        onMessageFarmer(target);
      } else {
        onOpenMessages?.(target);
      }
    };

  return (
    <>
      <div
        className="
          space-y-5
        "
      >
        {/* ==================================================
            SEARCH + FILTERS (SINGLE ROW ON DESKTOP)
        ================================================== */}

        <div
          className="
            flex
            flex-col
            gap-2.5
            xl:flex-row
            xl:items-center
          "
        >
          <div
            className="
              relative
              w-full
              min-w-[180px]
              xl:flex-1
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
                search
              }
              onChange={
                (
                  event
                ) =>
                  setSearch(
                    event.target.value
                  )
              }
              placeholder="Search Contract ID, Farmer, product, or rice variety"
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
                transition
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

          <div
            className="
              flex
              flex-wrap
              items-center
              gap-2
              xl:shrink-0
              xl:flex-nowrap
            "
          >
            <div className="min-w-[120px] flex-1 sm:flex-none sm:w-32">
              <Dropdown
                value={statusFilter}
                onChange={setStatusFilter}
                options={STATUS_OPTIONS}
                placeholder="Status"
              />
            </div>

            <div className="min-w-[124px] flex-1 sm:flex-none sm:w-36">
              <Dropdown
                value={productType}
                onChange={setProductType}
                options={PRODUCT_TYPE_OPTIONS}
                placeholder="Type"
              />
            </div>

            <div className="min-w-[120px] flex-1 sm:flex-none sm:w-32">
              <Dropdown
                value={riceVariety}
                onChange={setRiceVariety}
                options={varietyOptions}
                placeholder="Variety"
              />
            </div>

            <div className="min-w-[96px] flex-1 sm:flex-none sm:w-26">
              <Dropdown
                value={year}
                onChange={setYear}
                options={yearOptions}
                placeholder="Year"
              />
            </div>

            <div className="min-w-[110px] flex-1 sm:flex-none sm:w-28">
              <Dropdown
                value={month}
                onChange={setMonth}
                options={MONTH_OPTIONS}
                placeholder="Month"
              />
            </div>

            {branches.length > 1 && (
              <div className="min-w-[128px] flex-1 sm:flex-none sm:w-36">
                <Dropdown
                  value={branchId}
                  onChange={setBranchId}
                  options={branchOptions}
                  placeholder="All Branches"
                />
              </div>
            )}

            <div className="min-w-[124px] flex-1 sm:flex-none sm:w-auto">
              <SortByDropdown
                value={sortBy}
                onChange={setSortBy}
                options={SORT_OPTIONS}
                placeholder="Sort By"
              />
            </div>

            <button
              type="button"
              onClick={
                () =>
                  loadContracts(
                    currentFilters
                  ).catch(
                    () => {}
                  )
              }
              disabled={
                isContractsLoading
              }
              title="Refresh Current Contracts"
              aria-label="Refresh Current Contracts"
              className="
                inline-flex
                h-10
                shrink-0
                items-center
                justify-center
                gap-1.5
                rounded-lg
                border
                border-slate-200
                bg-white
                px-3
                text-sm
                font-medium
                text-slate-600
                transition
                hover:bg-slate-50
                disabled:opacity-50
                cursor-pointer
                dark:border-slate-700
                dark:bg-slate-900
                dark:text-slate-200
                dark:hover:bg-slate-800
              "
            >
              <RefreshCw
                size={14}
                className={
                  isContractsLoading
                    ? "animate-spin"
                    : ""
                }
              />
              <span className="xl:hidden 2xl:inline">Refresh</span>
            </button>
          </div>
        </div>


        {/* ==================================================
            ERROR
        ================================================== */}

        {contractsError && (
          <div
            className="
              flex
              flex-wrap
              items-center
              justify-between
              gap-3
              rounded-xl
              border
              border-red-200
              bg-red-50
              px-4
              py-3
              text-sm
              text-red-700
            "
          >
            <span>{contractsError}</span>
            <button
              type="button"
              onClick={() => loadContracts(currentFilters).catch(() => {})}
              className="rounded-lg border border-red-300 bg-white px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}


        {/* ==================================================
            LOADING
        ================================================== */}

        {isContractsLoading && safeContracts.length === 0 && (
          <div
            className="
              flex
              min-h-[260px]
              items-center
              justify-center
              rounded-2xl
              border
              border-slate-200
              bg-white
            "
          >
            <div
              className="
                text-center
              "
            >
              <Loader2
                size={26}
                className="
                  mx-auto
                  animate-spin
                  text-[#0B5D1E]
                "
              />

              <p
                className="
                  mt-3
                  text-sm
                  text-slate-500
                "
              >
                Loading Current Contracts...
              </p>
            </div>
          </div>
        )}


        {/* ==================================================
            EMPTY
        ================================================== */}

        {!isContractsLoading
          && !contractsError
          && safeContracts.length === 0 && (
          <div
            className="
              rounded-2xl
              border
              border-dashed
              border-slate-200
              bg-white
              px-6
              py-16
              text-center
            "
          >
            <p
              className="
                text-sm
                font-semibold
                text-slate-600
              "
            >
              No Current Contracts found.
            </p>

            <p
              className="
                mx-auto
                mt-2
                max-w-xl
                text-xs
                leading-5
                text-slate-400
              "
            >
              Approved Farmer applications and accepted Miller bidding offers will appear here as shared Current Contracts.
            </p>
          </div>
        )}


        {/* ==================================================
            CONTRACT CARDS
        ================================================== */}

        {safeContracts.length > 0 && (
          <div
            className={`
              grid
              grid-cols-1
              gap-4
              md:grid-cols-2
              xl:grid-cols-3
              transition-opacity
              ${isContractsLoading ? "opacity-60" : ""}
            `}
          >
            {safeContracts.map(
              (
                contract
              ) => (
                <ContractCard
                  key={
                    contract.contract_id
                  }
                  contract={
                    contract
                  }
                  showBranch={branches.length > 1}
                  onView={
                    handleViewContract
                  }
                />
              )
            )}
          </div>
        )}
      </div>


      {/* ====================================================
          DETAILS MODAL
      ==================================================== */}

      <MillerCurrentContractDetailsModal
        open={
          detailModalOpen
        }

        contract={
          selectedContract
        }

        isLoading={
          isContractLoading
        }

        contractError={
          contractError
        }

        isActionLoading={
          isActionLoading
        }

        actionError={
          actionError
        }

        onClose={
          handleCloseModal
        }

        onSign={
          handleSign
        }

        onRequestVoid={
          handleRequestVoid
        }

        onMessageFarmer={
          handleMessageFarmer
        }

        onClearActionError={
          clearActionError
        }

        onRetryDetails={
          handleRetryContractDetails
        }
      />

      <Toast
        toasts={toasts}
        removeToast={removeToast}
        zIndex={100050}
      />
    </>
  );
}