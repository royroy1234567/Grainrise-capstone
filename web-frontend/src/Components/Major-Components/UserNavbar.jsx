import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  useNavigate,
} from "react-router-dom";

import {
  PanelLeft,
  Search,
  Bell,
  ChevronDown,
  ChevronRight,
  CircleUserRound,
  Moon,
  CircleHelp,
  Languages,
  LogOut,
  Check,
} from "lucide-react";

import { translations, useLanguagePreference } from "../../lib/translations";
import useAuth, {
  getRoleProfilePath,
  resolveEffectiveRole,
} from "../hooks/useAuth";
import useToast from "../hooks/useToast";
import Toast from "../Modals/Toast";
import { openLogoutModal } from "../Modals/LogoutConfirmModal";
import useAdminNotifications from "../hooks/AccountAdmin/useAdminNotifications";
import useFarmerNotifications from "../hooks/Farmer/UseFarmerNotifications";
import useEncoderNotifications from "../hooks/MillerEncoder/useEncoderNotifications";
import useWarehouseEncoderNotifications from "../hooks/WarehouseEncoder/useWarehouseEncoderNotifications";
import useProcurementNotifications from "../hooks/MillerProcurement/useProcurementNotifications";
import useFinanceNotifications from "../hooks/MillerFinance/useFinanceNotifications";
import useSalesNotifications from "../hooks/MillerSales/useSalesNotifications";
import useLogisticsNotifications from "../hooks/MillerLogistics/useLogisticsNotifications";
import useDriverNotifications from "../hooks/MillerDriver/useDriverNotifications";
import NotificationsPage from "./NotificationsPage";



// ============================================================
// SHARED NAVBAR MENU ITEMS
// ============================================================

export const getUserNavbarMenuItems = (
  navigate,
  onLogout,
  role = ""
) => [
    {
      label: "Help Center",

      onClick: () => {
        navigate(role === "admin" ? "/admin/help-center" : "/contact-support");
      },
    },

    {
      label: "Logout",

      onClick: () => {
        if (onLogout) {
          onLogout();
          return;
        }

        openLogoutModal();
      },
    },
  ];


// ============================================================
// FALLBACK NOTIFICATIONS
// ============================================================
// Used only by other roles that do not yet have their
// own functional notification APIs.
//
// Account Admin and Farmer do NOT use these.
// ============================================================

export const getUserNavbarNotifications = () => [
  {
    id: "notif-1",
    title: "Low Stock Alert",
    description:
      "Dinorado Rice has reached the minimum stock level.",
    time: "15 mins",
    read: false,
    onView: () =>
      alert("Open stock details"),
  },

  {
    id: "notif-2",
    title: "Low Stock Alert",
    description:
      "Dinorado Rice has reached the minimum stock level.",
    time: "15 mins",
    read: false,
    onView: () =>
      alert("Open stock details"),
  },

  {
    id: "notif-3",
    title: "Low Stock Alert",
    description:
      "Dinorado Rice has reached the minimum stock level.",
    time: "15 mins",
    read: false,
    onView: () =>
      alert("Open stock details"),
  },

  {
    id: "notif-4",
    title: "Low Stock Alert",
    description:
      "Dinorado Rice has reached the minimum stock level.",
    time: "15 mins",
    read: false,
    onView: () =>
      alert("Open stock details"),
  },
];


// ============================================================
// HELPERS
// ============================================================

const formatNotificationTime = (
  value
) => {
  if (!value) {
    return "Recently";
  }


  const date =
    new Date(value);


  if (
    Number.isNaN(
      date.getTime()
    )
  ) {
    return "Recently";
  }


  const difference =
    Date.now() -
    date.getTime();


  if (difference < 0) {
    return "Just now";
  }


  const minute =
    60 * 1000;

  const hour =
    60 * minute;

  const day =
    24 * hour;

  const week =
    7 * day;


  if (
    difference < minute
  ) {
    return "Just now";
  }


  if (
    difference < hour
  ) {
    const minutes =
      Math.floor(
        difference /
        minute
      );


    return `${minutes} ${minutes === 1
        ? "min"
        : "mins"
      }`;
  }


  if (
    difference < day
  ) {
    const hours =
      Math.floor(
        difference /
        hour
      );


    return `${hours} ${hours === 1
        ? "hour"
        : "hours"
      }`;
  }


  if (
    difference < week
  ) {
    const days =
      Math.floor(
        difference /
        day
      );


    return `${days} ${days === 1
        ? "day"
        : "days"
      }`;
  }


  return date.toLocaleDateString(
    "en-PH",
    {
      month: "short",
      day: "numeric",
    }
  );
};


const isNotificationSeen = (item, usesDb) =>
  usesDb
    ? Boolean(item?.is_seen || item?.is_read || item?.status === "seen")
    : Boolean(item?.read);


// ============================================================
// USER NAVBAR
// ============================================================

const UserNavbar = ({
  user = {
    name: "",
    email: "",
    avatarUrl: "",
  },

  role: propRole,

  notificationCount = 0,

  onToggleSidebar,

  onSearch,

  menuItems = [],

  notificationItems = [],

  onMarkAllAsRead,

  onProfileClick,
}) => {
  const navigate =
    useNavigate();


  // =========================================================
  // AUTHENTICATED SESSION
  // =========================================================

  const {
    user: authenticatedUser,
    role,
    logout,
  } = useAuth();


  const isAdmin =
    role === "admin";


  const isFarmer =
    role === "farmer";


  const isEncoder =
    propRole === "supplier_encoder" ||
    role === "supplier_encoder" ||
    role === "miller_encoder" ||
    (authenticatedUser?.account_type === "supplier_employee" &&
      authenticatedUser?.position === "encoder") ||
    (authenticatedUser?.role === "supplier_employee" &&
      authenticatedUser?.position === "encoder");

  const isWarehouseEncoder =
    !isEncoder &&
    (propRole === "warehouse_encoder" ||
      role === "warehouse_encoder" ||
      location.pathname.startsWith("/warehouse-encoder") ||
      (authenticatedUser?.account_type === "warehouse_employee" &&
        authenticatedUser?.position === "encoder") ||
      (authenticatedUser?.role === "warehouse_employee" &&
        authenticatedUser?.position === "encoder"));


  const isProcurement =
    propRole === "supplier_procurement" ||
    propRole === "miller_procurement" ||
    role === "supplier_procurement" ||
    role === "miller_procurement" ||
    (authenticatedUser?.account_type === "supplier_employee" &&
      authenticatedUser?.position === "procurement") ||
    (authenticatedUser?.role === "supplier_employee" &&
      authenticatedUser?.position === "procurement");

  const isWarehouseFinance =
    propRole === "warehouse_finance" ||
    role === "warehouse_finance" ||
    location.pathname.startsWith("/warehouse-finance") ||
    (authenticatedUser?.account_type === "warehouse_employee" &&
      authenticatedUser?.position === "finance") ||
    (authenticatedUser?.role === "warehouse_employee" &&
      authenticatedUser?.position === "finance");

  const isFinance =
    propRole === "supplier_finance" ||
    propRole === "miller_finance" ||
    role === "supplier_finance" ||
    role === "miller_finance" ||
    isWarehouseFinance ||
    (authenticatedUser?.account_type === "supplier_employee" &&
      authenticatedUser?.position === "finance") ||
    (authenticatedUser?.role === "supplier_employee" &&
      authenticatedUser?.position === "finance");

  const isWarehouseSales =
    propRole === "warehouse_sales" ||
    role === "warehouse_sales" ||
    location.pathname.startsWith("/warehouse-sales") ||
    (authenticatedUser?.account_type === "warehouse_employee" &&
      (authenticatedUser?.position === "sales" || authenticatedUser?.position === "seller")) ||
    (authenticatedUser?.role === "warehouse_employee" &&
      (authenticatedUser?.position === "sales" || authenticatedUser?.position === "seller"));

  const isSales =
    propRole === "supplier_sales" ||
    propRole === "miller_sales" ||
    propRole === "warehouse_sales" ||
    role === "supplier_sales" ||
    role === "miller_sales" ||
    role === "warehouse_sales" ||
    isWarehouseSales ||
    (authenticatedUser?.account_type === "supplier_employee" &&
      (authenticatedUser?.position === "sales" ||
        authenticatedUser?.position === "seller")) ||
    (authenticatedUser?.role === "supplier_employee" &&
      (authenticatedUser?.position === "sales" ||
        authenticatedUser?.position === "seller"));

  const isMillerDriver =
    propRole === "miller_driver" ||
    propRole === "supplier_driver" ||
    role === "miller_driver" ||
    role === "supplier_driver" ||
    (authenticatedUser?.account_type === "supplier_employee" &&
      (authenticatedUser?.position === "driver" ||
        authenticatedUser?.position === "delivery_driver")) ||
    (authenticatedUser?.role === "supplier_employee" &&
      (authenticatedUser?.position === "driver" ||
        authenticatedUser?.position === "delivery_driver")) ||
    (authenticatedUser?.role === "miller_driver");

  const isWarehouseDriver =
    !isMillerDriver &&
    (propRole === "warehouse_driver" ||
      role === "warehouse_driver" ||
      location.pathname.startsWith("/warehouse-driver") ||
      (authenticatedUser?.account_type === "warehouse_employee" &&
        (authenticatedUser?.position === "driver" ||
          authenticatedUser?.position === "delivery_driver")) ||
      (authenticatedUser?.role === "warehouse_employee" &&
        (authenticatedUser?.position === "driver" ||
          authenticatedUser?.position === "delivery_driver")) ||
      (authenticatedUser?.role === "warehouse_driver"));

  const isDriver = isMillerDriver || isWarehouseDriver;

  const isMillerLogistics =
    propRole === "supplier_logistics" ||
    propRole === "miller_logistics" ||
    propRole === "miller_flc" ||
    role === "supplier_logistics" ||
    role === "miller_logistics" ||
    role === "miller_flc" ||
    (authenticatedUser?.account_type === "supplier_employee" &&
      (authenticatedUser?.position === "logistics" ||
        authenticatedUser?.position === "fulfillment_logistics_coordinator" ||
        authenticatedUser?.position === "fulfillment & logistics" ||
        authenticatedUser?.position === "fulfillment and logistics" ||
        authenticatedUser?.position === "flc")) ||
    (authenticatedUser?.role === "supplier_employee" &&
      (authenticatedUser?.position === "logistics" ||
        authenticatedUser?.position === "fulfillment_logistics_coordinator" ||
        authenticatedUser?.position === "fulfillment & logistics" ||
        authenticatedUser?.position === "fulfillment and logistics" ||
        authenticatedUser?.position === "flc"));

  const isWarehouseLogistics =
    !isMillerLogistics &&
    (propRole === "warehouse_logistics" ||
      propRole === "warehouse_flc" ||
      role === "warehouse_logistics" ||
      role === "warehouse_flc" ||
      location.pathname.startsWith("/warehouse-logistics") ||
      (authenticatedUser?.account_type === "warehouse_employee" &&
        (authenticatedUser?.position === "fulfillment_logistics_coordinator" ||
          authenticatedUser?.position === "fulfillment & logistics" ||
          authenticatedUser?.position === "fulfillment and logistics" ||
          authenticatedUser?.position === "logistics" ||
          authenticatedUser?.position === "flc")) ||
      (authenticatedUser?.role === "warehouse_employee" &&
        (authenticatedUser?.position === "fulfillment_logistics_coordinator" ||
          authenticatedUser?.position === "fulfillment & logistics" ||
          authenticatedUser?.position === "fulfillment and logistics" ||
          authenticatedUser?.position === "logistics" ||
          authenticatedUser?.position === "flc")));

  const isLogistics = isMillerLogistics || isWarehouseLogistics;




  // =========================================================
  // ACTUAL LOGGED-IN USER DISPLAY
  // =========================================================

  const authenticatedName =
    [
      authenticatedUser
        ?.first_name,

      authenticatedUser
        ?.last_name,
    ]
      .filter(
        (
          value
        ) =>
          String(
            value || ""
          ).trim()
      )
      .join(" ")
      .trim();


  const displayUser = {
    name:
      authenticatedName ||
      authenticatedUser
        ?.full_name ||
      authenticatedUser
        ?.name ||
      authenticatedUser
        ?.username ||
      user?.name ||
      "User",

    email:
      authenticatedUser
        ?.email ||
      user?.email ||
      "",

    avatarUrl:
      authenticatedUser
        ?.avatarUrl ||
      authenticatedUser
        ?.avatar_url ||
      user?.avatarUrl ||
      "",
  };


  // =========================================================
  // ACCOUNT ADMIN NOTIFICATIONS
  // =========================================================

  const {
    notifications:
    adminNotifications,

    unreadCount:
    adminUnreadCount,

    isLoading:
    isLoadingAdminNotifications,

    isUpdating:
    isUpdatingAdminNotifications,

    error:
    adminNotificationError,

    loadUnreadCount,

    refreshNotifications,

    openNotification:
    openAdminNotification,

    markAllAsRead:
    markAllAdminNotificationsAsRead,
  } = useAdminNotifications({
    enabled:
      isAdmin,
  });


  // =========================================================
  // FARMER NOTIFICATIONS
  // =========================================================

  const {
    notifications:
    farmerNotifications,

    unreadCount:
    farmerUnreadCount,

    isLoading:
    isLoadingFarmerNotifications,

    isUpdating:
    isUpdatingFarmerNotifications,

    error:
    farmerNotificationError,

    loadUnreadCount:
    loadFarmerUnreadCount,

    refreshNotifications:
    refreshFarmerNotifications,

    openNotification:
    openFarmerNotification,

    markAllAsRead:
    markAllFarmerNotificationsAsRead,
  } = useFarmerNotifications({
    enabled:
      isFarmer,
  });


  // =========================================================
  // MILLER ENCODER NOTIFICATIONS
  // =========================================================

  const {
    notifications:
    encoderNotifications,

    unseenCount:
    encoderUnseenCount,

    isLoading:
    isLoadingEncoderNotifications,

    isUpdating:
    isUpdatingEncoderNotifications,

    error:
    encoderNotificationError,

    loadUnseenCount:
    loadEncoderUnseenCount,

    refreshNotifications:
    refreshEncoderNotifications,

    openNotification:
    openEncoderNotification,
  } = useEncoderNotifications({
    enabled:
      isEncoder,
  });


  // =========================================================
  // WAREHOUSE ENCODER NOTIFICATIONS
  // =========================================================

  const {
    notifications:
    warehouseEncoderNotifications,

    unseenCount:
    warehouseEncoderUnseenCount,

    isLoading:
    isLoadingWarehouseEncoderNotifications,

    isUpdating:
    isUpdatingWarehouseEncoderNotifications,

    error:
    warehouseEncoderNotificationError,

    loadUnseenCount:
    loadWarehouseEncoderUnseenCount,

    refreshNotifications:
    refreshWarehouseEncoderNotifications,

    openNotification:
    openWarehouseEncoderNotification,
  } = useWarehouseEncoderNotifications({
    enabled:
      isWarehouseEncoder,
  });

  const [notificationFilter, setNotificationFilter] = useState("all");


  // =========================================================
  // MILLER PROCUREMENT NOTIFICATIONS
  // =========================================================

  const {
    notifications:
    procurementNotifications,

    unseenCount:
    procurementUnseenCount,

    isLoading:
    isLoadingProcurementNotifications,

    isUpdating:
    isUpdatingProcurementNotifications,

    error:
    procurementNotificationError,

    loadUnseenCount:
    loadProcurementUnseenCount,

    refreshNotifications:
    refreshProcurementNotifications,

    openNotification:
    openProcurementNotification,

    markAllAsRead:
    markAllProcurementNotificationsAsRead,
  } = useProcurementNotifications({
    enabled:
      isProcurement,
  });


  // =========================================================
  // MILLER FINANCE NOTIFICATIONS
  // =========================================================

  const {
    notifications:
    financeNotifications,

    unseenCount:
    financeUnseenCount,

    isLoading:
    isLoadingFinanceNotifications,

    isUpdating:
    isUpdatingFinanceNotifications,

    error:
    financeNotificationError,

    loadUnseenCount:
    loadFinanceUnseenCount,

    refreshNotifications:
    refreshFinanceNotifications,

    openNotification:
    openFinanceNotification,

    markAllAsRead:
    markAllFinanceNotificationsAsRead,
  } = useFinanceNotifications({
    enabled:
      isFinance,
    baseUrl:
      isWarehouseFinance
        ? "/warehouse/finance/notifications"
        : "/miller-employees/finance/notifications",
  });


  // =========================================================
  // MILLER SALES NOTIFICATIONS
  // =========================================================

  const {
    notifications:
    salesNotifications,

    unseenCount:
    salesUnseenCount,

    isLoading:
    isLoadingSalesNotifications,

    isUpdating:
    isUpdatingSalesNotifications,

    error:
    salesNotificationError,

    loadUnseenCount:
    loadSalesUnseenCount,

    refreshNotifications:
    refreshSalesNotifications,

    openNotification:
    openSalesNotification,

    markAllAsRead:
    markAllSalesNotificationsAsRead,
  } = useSalesNotifications({
    enabled:
      isSales,
    baseUrl:
      isWarehouseSales
        ? "/warehouse/sales/notifications"
        : "/miller-employees/sales/notifications",
  });


  // =========================================================
  // MILLER LOGISTICS NOTIFICATIONS
  // =========================================================

  const {
    notifications:
    logisticsNotifications,

    unseenCount:
    logisticsUnseenCount,

    isLoading:
    isLoadingLogisticsNotifications,

    isUpdating:
    isUpdatingLogisticsNotifications,

    error:
    logisticsNotificationError,

    loadUnseenCount:
    loadLogisticsUnseenCount,

    refreshNotifications:
    refreshLogisticsNotifications,

    openNotification:
    openLogisticsNotification,

    markAllAsRead:
    markAllLogisticsNotificationsAsRead,
  } = useLogisticsNotifications({
    enabled:
      isLogistics,
    baseUrl:
      isWarehouseLogistics
        ? "/warehouse/logistics/notifications"
        : "/miller-employees/logistics/notifications",
  });

  // =========================================================
  // DRIVER NOTIFICATIONS
  // =========================================================

  const {
    notifications: driverNotifications,
    unseenCount: driverUnseenCount,
    isLoading: isLoadingDriverNotifications,
    isUpdating: isUpdatingDriverNotifications,
    error: driverNotificationError,
    loadUnseenCount: loadDriverUnseenCount,
    refreshNotifications: refreshDriverNotifications,
    openNotification: openDriverNotification,
    markAllAsRead: markAllDriverNotificationsAsRead,
  } = useDriverNotifications({
    enabled: isDriver,
    baseUrl:
      isWarehouseDriver
        ? "/warehouse/driver/notifications"
        : "/miller-employees/driver/notifications",
  });




  // =========================================================
  // NAVBAR STATE
  // =========================================================

  const [
    menuOpen,
    setMenuOpen,
  ] = useState(false);

  const [isAccountMenuMounted, setIsAccountMenuMounted] = useState(false);
  const [isAccountMenuVisible, setIsAccountMenuVisible] = useState(false);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      setIsAccountMenuVisible(menuOpen);
    });

    return () => window.cancelAnimationFrame(frame);
  }, [menuOpen]);

  useEffect(() => {
    if (menuOpen || !isAccountMenuMounted) return undefined;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    const timeout = window.setTimeout(
      () => setIsAccountMenuMounted(false),
      prefersReducedMotion ? 0 : 180
    );

    return () => window.clearTimeout(timeout);
  }, [menuOpen, isAccountMenuMounted]);


  const [langMenuOpen, setLangMenuOpen] = useState(false);


  const [
    notificationOpen,
    setNotificationOpen,
  ] = useState(false);

  const [
    isNotificationMounted,
    setIsNotificationMounted,
  ] = useState(false);

  useEffect(() => {
    if (notificationOpen || !isNotificationMounted) return undefined;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    const isDesktopViewport = window.matchMedia("(min-width: 640px)").matches;
    const timeout = window.setTimeout(
      () => setIsNotificationMounted(false),
      prefersReducedMotion ? 0 : isDesktopViewport ? 180 : 300
    );

    return () => window.clearTimeout(timeout);
  }, [notificationOpen, isNotificationMounted]);

  const [isDesktopNotificationVisible, setIsDesktopNotificationVisible] =
    useState(false);

  useEffect(() => {
    if (notificationOpen && isNotificationMounted) {
      const frame = window.requestAnimationFrame(() => {
        setIsDesktopNotificationVisible(true);
      });

      return () => window.cancelAnimationFrame(frame);
    }

    const frame = window.requestAnimationFrame(() => {
      setIsDesktopNotificationVisible(false);
    });

    return () => window.cancelAnimationFrame(frame);
  }, [notificationOpen, isNotificationMounted]);

  const [isNotificationScrolling, setIsNotificationScrolling] = useState(false);
  const [notificationThumb, setNotificationThumb] = useState({ height: 0, top: 0 });


  const [
    darkModeEnabled,
    setDarkModeEnabled,
  ] = useState(false);

  const [language, setLanguage] = useLanguagePreference();
  const { toasts, showToast, removeToast } = useToast();

  const languageOptions = [
    { code: "en", label: "English", flag: "🇺🇸" },
    { code: "tl", label: "Tagalog", flag: "🇵🇭" },
    { code: "ceb", label: "Cebuano", flag: "🇵🇭" },
    { code: "hil", label: "Hiligaynon", flag: "🇵🇭" },
    { code: "ilo", label: "Ilokano", flag: "🇵🇭" },
  ];

  const currentLanguageOption =
    languageOptions.find((opt) => opt.code === language) ||
    languageOptions[0];


  // =========================================================
  // FALLBACK NOTIFICATION STATE
  // =========================================================

  const [
    notifications,
    setNotifications,
  ] = useState(
    notificationItems.length > 0
      ? notificationItems
      : getUserNavbarNotifications()
  );


  const menuRef =
    useRef(null);


  const notificationRef =
    useRef(null);

  const notificationListRef = useRef(null);
  const notificationScrollbarTrackRef = useRef(null);
  const notificationScrollTimeout = useRef(null);
  const notificationScrollbarDrag = useRef(null);

  const updateNotificationThumb = () => {
    const list = notificationListRef.current;
    const track = notificationScrollbarTrackRef.current;
    if (!list || !track) return;

    const trackHeight = track.clientHeight;
    const maxScroll = list.scrollHeight - list.clientHeight;
    if (trackHeight <= 0 || maxScroll <= 0) {
      setNotificationThumb({ height: 0, top: 0 });
      return;
    }

    const height = Math.min(
      trackHeight,
      Math.max(22, (list.clientHeight / list.scrollHeight) * trackHeight)
    );
    const maxThumbTop = trackHeight - height;
    const top = (list.scrollTop / maxScroll) * maxThumbTop;
    setNotificationThumb({ height, top });
  };

  const handleNotificationScroll = () => {
    setIsNotificationScrolling(true);
    updateNotificationThumb();
    window.clearTimeout(notificationScrollTimeout.current);
    notificationScrollTimeout.current = window.setTimeout(() => {
      if (!notificationScrollbarDrag.current) {
        setIsNotificationScrolling(false);
      }
    }, 800);
  };

  const handleNotificationScrollbarPointerDown = (event) => {
    const list = notificationListRef.current;
    if (!list) return;

    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    notificationScrollbarDrag.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startScrollTop: list.scrollTop,
    };
    handleNotificationScroll();
  };

  const handleNotificationScrollbarPointerMove = (event) => {
    const drag = notificationScrollbarDrag.current;
    const list = notificationListRef.current;
    const track = notificationScrollbarTrackRef.current;
    if (
      !drag ||
      drag.pointerId !== event.pointerId ||
      !list ||
      !track
    ) {
      return;
    }

    const scrollRange = list.scrollHeight - list.clientHeight;
    const thumbRange = track.clientHeight - notificationThumb.height;
    if (scrollRange <= 0 || thumbRange <= 0) return;

    list.scrollTop =
      drag.startScrollTop +
      ((event.clientY - drag.startY) / thumbRange) * scrollRange;
  };

  const handleNotificationScrollbarPointerUp = (event) => {
    if (notificationScrollbarDrag.current?.pointerId !== event.pointerId) return;

    notificationScrollbarDrag.current = null;
    handleNotificationScroll();
  };

  useEffect(() => {
    return () => {
      window.clearTimeout(notificationScrollTimeout.current);
    };
  }, []);

  // =========================================================
  // SYNC EXTERNAL NOTIFICATIONS
  // =========================================================

  useEffect(
    () => {
      if (
        notificationItems.length >
        0
      ) {
        setNotifications(
          notificationItems
        );
      }
    },
    [
      notificationItems,
    ]
  );


  // =========================================================
  // DATABASE NOTIFICATION BADGE REFRESH
  // =========================================================

  useEffect(
    () => {
      if (
        !isAdmin &&
        !isFarmer &&
        !isEncoder &&
        !isWarehouseEncoder &&
        !isProcurement &&
        !isFinance &&
        !isSales &&
        !isLogistics &&
        !isDriver
      ) {
        return undefined;
      }


      const getRefreshCount = () => {
        return isAdmin
          ? loadUnreadCount
          : isFarmer
            ? loadFarmerUnreadCount
            : isEncoder
              ? loadEncoderUnseenCount
              : isWarehouseEncoder
                ? loadWarehouseEncoderUnseenCount
                : isProcurement
                  ? loadProcurementUnseenCount
                  : isFinance
                    ? loadFinanceUnseenCount
                    : isSales
                      ? loadSalesUnseenCount
                      : isLogistics
                        ? loadLogisticsUnseenCount
                        : loadDriverUnseenCount;
      };

      const triggerRefresh = () => {
        const refreshCount = getRefreshCount();
        if (refreshCount) {
          refreshCount().catch(() => { });
        }
      };

      const interval = window.setInterval(triggerRefresh, 15000);
      window.addEventListener("focus", triggerRefresh);

      return () => {
        window.clearInterval(interval);
        window.removeEventListener("focus", triggerRefresh);
      };
    },
    [
      isAdmin,
      isFarmer,
      isEncoder,
      isWarehouseEncoder,
      isProcurement,
      isFinance,
      isSales,
      isLogistics,
      isDriver,
      loadDriverUnseenCount,
      loadUnreadCount,
      loadFarmerUnreadCount,
      loadEncoderUnseenCount,
      loadWarehouseEncoderUnseenCount,
      loadProcurementUnseenCount,
      loadFinanceUnseenCount,
      loadSalesUnseenCount,
      loadLogisticsUnseenCount,
    ]
  );



  // =========================================================
  // THEME INITIALIZATION
  // =========================================================

  useEffect(
    () => {
      try {
        const saved =
          localStorage.getItem(
            "theme"
          );


        if (
          saved === "light"
        ) {
          document
            .documentElement
            .classList
            .add("light");
          document
            .documentElement
            .classList
            .remove("dark");

          setDarkModeEnabled(
            false
          );

        } else if (
          saved === "dark"
        ) {
          document
            .documentElement
            .classList
            .add("dark");
          document
            .documentElement
            .classList
            .remove("light");

          setDarkModeEnabled(
            true
          );

        } else {
          document
            .documentElement
            .classList
            .add("light");
          document
            .documentElement
            .classList
            .remove("dark");

          localStorage.setItem(
            "theme",
            "light"
          );

          setDarkModeEnabled(
            false
          );
        }

      } catch {
        // Ignore unavailable localStorage.
      }
    },
    []
  );


  // =========================================================
  // TOGGLE THEME
  // =========================================================

  const toggleTheme = () => {
    setDarkModeEnabled(
      (
        previous
      ) => {
        const next =
          !previous;


        try {
          if (next) {
            document
              .documentElement
              .classList
              .add("dark");
            document
              .documentElement
              .classList
              .remove("light");

            localStorage.setItem(
              "theme",
              "dark"
            );

          } else {
            document
              .documentElement
              .classList
              .add("light");
            document
              .documentElement
              .classList
              .remove("dark");

            localStorage.setItem(
              "theme",
              "light"
            );
          }

        } catch {
          // Ignore unavailable localStorage.
        }

        const isTagalog = language === "tl";
        showToast({
          type: "success",
          title: next
            ? (isTagalog ? "Dark mode na" : "Dark mode enabled")
            : (isTagalog ? "Light mode na" : "Light mode enabled"),
          message: next
            ? (isTagalog ? "Nakabukas na ang dark mode." : "Dark mode is now active.")
            : (isTagalog ? "Nakabukas na ang light mode." : "Light mode is now active."),
          duration: 2200,
        });

        return next;
      }
    );
  };

  const handleLanguageChange = (nextLanguage) => {
    if (nextLanguage === language) return;

    const languageLabels = {
      en: "English",
      tl: "Tagalog",
      ceb: "Cebuano",
      hil: "Hiligaynon",
      ilo: "Ilokano",
    };
    const nextLabel = languageLabels[nextLanguage] || "English";

    setLanguage(nextLanguage);
    showToast({
      type: "success",
      title:
        language === "tl"
          ? "Binago ang wika"
          : language === "ceb"
          ? "Giusab ang pinulongan"
          : language === "hil"
          ? "Gin-islan ang pulong"
          : language === "ilo"
          ? "Nasukat ti pagsasao"
          : "Language updated",
      message: `Language set to ${nextLabel}.`,
      duration: 2200,
    });
  };


  // =========================================================
  // CLICK OUTSIDE
  // =========================================================

  useEffect(
    () => {
      const handleClickOutside =
        (
          event
        ) => {
          if (
            menuRef.current &&
            !menuRef.current.contains(
              event.target
            )
          ) {
            setMenuOpen(false);
            setLangMenuOpen(false);
          }


          if (
            notificationRef.current &&
            !notificationRef.current.contains(
              event.target
            )
          ) {
            setNotificationOpen(
              false
            );
          }
        };


      document.addEventListener(
        "mousedown",
        handleClickOutside
      );


      return () => {
        document.removeEventListener(
          "mousedown",
          handleClickOutside
        );
      };
    },
    []
  );


  // =========================================================
  // LOGOUT
  // =========================================================

  const handleLogout = () => {
    setMenuOpen(false);
    setNotificationOpen(false);
    openLogoutModal();
  };


  // =========================================================
  // EFFECTIVE MENU ITEMS
  // =========================================================

  const effectiveMenuItems =
    menuItems.length > 0
      ? menuItems
      : getUserNavbarMenuItems(
        navigate,
        handleLogout
      );


  // =========================================================
  // EFFECTIVE NOTIFICATIONS
  // =========================================================

  const usesDatabaseNotifications =
    isAdmin ||
    isFarmer ||
    isEncoder ||
    isWarehouseEncoder ||
    isProcurement ||
    isFinance ||
    isSales ||
    isLogistics ||
    isDriver;

  const rawNotifications =
    isAdmin
      ? adminNotifications
      : isFarmer
        ? farmerNotifications
        : isEncoder
          ? encoderNotifications
          : isWarehouseEncoder
            ? warehouseEncoderNotifications
            : isProcurement
              ? procurementNotifications
              : isFinance
                ? financeNotifications
                : isSales
                  ? salesNotifications
                  : isLogistics
                    ? logisticsNotifications
                    : isDriver
                      ? driverNotifications
                      : notifications;

  const effectiveNotifications =
    notificationFilter === "unseen"
      ? rawNotifications.filter(
          (item) => !isNotificationSeen(item, usesDatabaseNotifications)
        )
      : notificationFilter === "seen"
        ? rawNotifications.filter((item) =>
            isNotificationSeen(item, usesDatabaseNotifications)
          )
        : rawNotifications;

  useEffect(() => {
    if (!notificationOpen) return undefined;

    const frame = window.requestAnimationFrame(updateNotificationThumb);
    return () => window.cancelAnimationFrame(frame);
  }, [notificationOpen, effectiveNotifications.length, notificationFilter]);



  const isLoadingDatabaseNotifications =
    isAdmin
      ? isLoadingAdminNotifications
      : isFarmer
        ? isLoadingFarmerNotifications
        : isEncoder
          ? isLoadingEncoderNotifications
          : isWarehouseEncoder
            ? isLoadingWarehouseEncoderNotifications
            : isProcurement
              ? isLoadingProcurementNotifications
              : isFinance
                ? isLoadingFinanceNotifications
                : isSales
                  ? isLoadingSalesNotifications
                  : isLogistics
                    ? isLoadingLogisticsNotifications
                    : isDriver
                      ? isLoadingDriverNotifications
                      : false;


  const isUpdatingDatabaseNotifications =
    isAdmin
      ? isUpdatingAdminNotifications
      : isFarmer
        ? isUpdatingFarmerNotifications
        : isEncoder
          ? isUpdatingEncoderNotifications
          : isWarehouseEncoder
            ? isUpdatingWarehouseEncoderNotifications
            : isProcurement
              ? isUpdatingProcurementNotifications
              : isFinance
                ? isUpdatingFinanceNotifications
                : isSales
                  ? isUpdatingSalesNotifications
                  : isLogistics
                    ? isUpdatingLogisticsNotifications
                    : isDriver
                      ? isUpdatingDriverNotifications
                      : false;


  const databaseNotificationError =
    isAdmin
      ? adminNotificationError
      : isFarmer
        ? farmerNotificationError
        : isEncoder
          ? encoderNotificationError
          : isWarehouseEncoder
            ? warehouseEncoderNotificationError
            : isProcurement
              ? procurementNotificationError
              : isFinance
                ? financeNotificationError
                : isSales
                  ? salesNotificationError
                  : isLogistics
                    ? logisticsNotificationError
                    : isDriver
                      ? driverNotificationError
                      : "";



  // =========================================================
  // BADGE COUNT
  // =========================================================

  const localUnreadCount =
    notifications.filter(
      (
        item
      ) =>
        !item.read
    ).length;


  const badgeCount =
    isAdmin
      ? adminUnreadCount
      : isFarmer
        ? farmerUnreadCount
        : isEncoder
          ? encoderUnseenCount
          : isWarehouseEncoder
            ? warehouseEncoderUnseenCount
            : isProcurement
              ? procurementUnseenCount
              : isFinance
                ? financeUnseenCount
                : isSales
                  ? salesUnseenCount
                  : isLogistics
                    ? logisticsUnseenCount
                    : isDriver
                      ? driverUnseenCount
                      : (
                        notificationCount ||
                        localUnreadCount
                      );




  // =========================================================
  // TOGGLE NOTIFICATIONS
  // =========================================================

  const handleNotificationToggle =
    () => {
      const willOpen =
        !notificationOpen;

      if (willOpen) {
        setIsNotificationMounted(true);
      }

      setNotificationOpen(
        willOpen
      );


      setMenuOpen(
        false
      );


      if (
        willOpen &&
        isAdmin
      ) {
        refreshNotifications().catch(
          () => {
            // Hook already stores error.
          }
        );

        return;
      }


      if (
        willOpen &&
        isFarmer
      ) {
        refreshFarmerNotifications().catch(
          () => {
            // Hook already stores error.
          }
        );

        return;
      }


      if (
        willOpen &&
        isEncoder
      ) {
        refreshEncoderNotifications().catch(
          () => {
            // Hook already stores error.
          }
        );

        return;
      }


      if (
        willOpen &&
        isWarehouseEncoder
      ) {
        refreshWarehouseEncoderNotifications().catch(
          () => {
            // Hook already stores error.
          }
        );

        return;
      }


      if (
        willOpen &&
        isProcurement
      ) {
        refreshProcurementNotifications().catch(
          () => {
            // Hook already stores error.
          }
        );
        return;
      }

      if (
        willOpen &&
        isFinance
      ) {
        refreshFinanceNotifications().catch(
          () => {
            // Hook already stores error.
          }
        );
        return;
      }

      if (
        willOpen &&
        isSales
      ) {
        refreshSalesNotifications().catch(
          () => {
            // Hook already stores error.
          }
        );
        return;
      }

      if (
        willOpen &&
        isLogistics
      ) {
        refreshLogisticsNotifications().catch(
          () => {
            // Hook already stores error.
          }
        );
        return;
      }

      if (
        willOpen &&
        isDriver
      ) {
        refreshDriverNotifications().catch(
          () => {
            // Hook already stores error.
          }
        );
        return;
      }
    };




  // =========================================================
  // MARK ALL AS READ
  // =========================================================

  const handleMarkAllAsRead =
    async () => {
      if (isAdmin) {
        if (
          adminUnreadCount <= 0 ||
          isUpdatingAdminNotifications
        ) {
          return;
        }


        try {
          await markAllAdminNotificationsAsRead();

        } catch {
          // Error remains available from hook.
        }


        return;
      }


      if (isFarmer) {
        if (
          farmerUnreadCount <= 0 ||
          isUpdatingFarmerNotifications
        ) {
          return;
        }


        try {
          await markAllFarmerNotificationsAsRead();

        } catch {
          // Error remains available from hook.
        }


        return;
      }


      if (isProcurement) {
        if (
          procurementUnseenCount <= 0 ||
          isUpdatingProcurementNotifications
        ) {
          return;
        }

        try {
          await markAllProcurementNotificationsAsRead();
        } catch {
          // Error remains available from hook.
        }

        return;
      }

      if (isFinance) {
        if (
          financeUnseenCount <= 0 ||
          isUpdatingFinanceNotifications
        ) {
          return;
        }

        try {
          await markAllFinanceNotificationsAsRead();
        } catch {
          // Error remains available from hook.
        }

        return;
      }

      if (isSales) {
        if (
          salesUnseenCount <= 0 ||
          isUpdatingSalesNotifications
        ) {
          return;
        }

        try {
          await markAllSalesNotificationsAsRead();
        } catch {
          // Error remains available from hook.
        }

        return;
      }

      if (isLogistics) {
        if (
          logisticsUnseenCount <= 0 ||
          isUpdatingLogisticsNotifications
        ) {
          return;
        }

        try {
          await markAllLogisticsNotificationsAsRead();
        } catch {
          // Error remains available from hook.
        }

        return;
      }

      if (isDriver) {
        if (
          driverUnseenCount <= 0 ||
          isUpdatingDriverNotifications
        ) {
          return;
        }

        try {
          await markAllDriverNotificationsAsRead();
        } catch {
          // Error remains available from hook.
        }

        return;
      }




      setNotifications(
        (
          previous
        ) =>
          previous.map(
            (
              item
            ) => ({
              ...item,
              read: true,
            })
          )
      );


      onMarkAllAsRead?.();
    };


  // =========================================================
  // OPEN NOTIFICATION
  // =========================================================

  const handleNotificationView =
    async (
      item
    ) => {
      if (isAdmin) {
        const notificationId =
          item?.notification_id;


        if (!notificationId) {
          return;
        }


        try {
          const result =
            await openAdminNotification(
              notificationId
            );


          setNotificationOpen(
            false
          );


          navigate(
            result?.targetPath ||
            "/admin/dashboard"
          );

        } catch {
          // Error displayed inside notification panel.
        }


        return;
      }


      if (isFarmer) {
        const notificationId =
          item?.notification_id;


        if (!notificationId) {
          return;
        }


        try {
          const result =
            await openFarmerNotification(
              notificationId
            );


          setNotificationOpen(
            false
          );


          let targetPath =
            result?.targetPath ||
            "/farmer/dashboard";


          if (
            targetPath ===
            "/farmer/account-settings"
          ) {
            targetPath =
              "/farmer/profile";
          }


          navigate(
            targetPath
          );

        } catch {
          // Error displayed inside notification panel.
        }


        return;
      }


      if (isEncoder) {
        try {
          const result =
            await openEncoderNotification(
              item
            );


          setNotificationOpen(
            false
          );


          const targetPath =
            result?.targetPath ||
            item?.action_url ||
            "/supplier-encoder/stock";


          navigate(
            targetPath
          );

        } catch {
          // Error displayed inside notification panel.
        }


        return;
      }


      if (isWarehouseEncoder) {
        try {
          const result =
            await openWarehouseEncoderNotification(
              item
            );

          setNotificationOpen(
            false
          );

          const targetPath =
            result?.targetPath ||
            item?.action_url ||
            "/warehouse-encoder/stock";

          navigate(
            targetPath
          );
        } catch {
          // Error displayed inside notification panel.
        }

        return;
      }


      if (isProcurement) {
        try {
          const result =
            await openProcurementNotification(
              item
            );

          setNotificationOpen(
            false
          );

          const targetPath =
            result?.targetPath ||
            item?.action_url ||
            "/miller-procurement/dashboard";

          navigate(
            targetPath
          );
        } catch {
          // Error displayed inside notification panel.
        }

        return;
      }

      if (isFinance) {
        try {
          const result =
            await openFinanceNotification(
              item
            );

          setNotificationOpen(
            false
          );

          const targetPath =
            result?.targetPath ||
            item?.action_url ||
            (isWarehouseFinance ? "/warehouse-finance/dashboard" : "/miller-finance/dashboard");

          navigate(
            targetPath
          );
        } catch {
          // Error displayed inside notification panel.
        }

        return;
      }

      if (isSales) {
        try {
          const result =
            await openSalesNotification(
              item
            );

          setNotificationOpen(
            false
          );

          const targetPath =
            result?.targetPath ||
            item?.action_url ||
            (isWarehouseSales
              ? "/warehouse-sales/dashboard"
              : "/miller-sales/dashboard");

          navigate(
            targetPath
          );
        } catch {
          // Error displayed inside notification panel.
        }

        return;
      }

      if (isLogistics) {
        try {
          const result =
            await openLogisticsNotification(
              item
            );

          setNotificationOpen(
            false
          );

          const targetPath =
            result?.targetPath ||
            item?.action_url ||
            (isWarehouseLogistics
              ? "/warehouse-logistics/dashboard"
              : "/miller-logistics/delivery-management");

          navigate(
            targetPath
          );
        } catch {
          // Error displayed inside notification panel.
        }

        return;
      }

      if (isDriver) {
        try {
          const result =
            await openDriverNotification(
              item
            );

          setNotificationOpen(
            false
          );

          const targetPath =
            result?.targetPath ||
            item?.action_url ||
            (isWarehouseDriver
              ? "/warehouse-driver/dashboard"
              : "/miller-driver/my-duties");

          navigate(
            targetPath
          );
        } catch {
          // Error displayed inside notification panel.
        }

        return;
      }




      if (item?.id !== undefined) {
        setNotifications((previous) =>
          previous.map((entry) =>
            entry?.id === item.id ? { ...entry, read: true } : entry
          )
        );
      }

      item?.onView?.(
        item
      );
    };


  // =========================================================
  // MY ACCOUNT
  // =========================================================

  const handleMyAccountClick =
    () => {
      setMenuOpen(
        false
      );


      if (onProfileClick) {
        onProfileClick();
        return;
      }


      if (isAdmin) {
        navigate(
          "/admin/profile"
        );

        return;
      }


      const effectiveRole =
        propRole && propRole !== "auto"
          ? propRole
          : resolveEffectiveRole(authenticatedUser);

      navigate(
        getRoleProfilePath(effectiveRole)
      );
    };


  // =========================================================
  // RENDER
  // =========================================================

  return (
    <>
      {toasts.length > 0 && toasts.map((toast) => (
        <Toast
          key={toast.id}
          isOpen={true}
          type={toast.type}
          title={toast.title}
          message={toast.message}
          duration={3000}
          onClose={() => removeToast(toast.id)}
          position="top-right"
          zIndex={20}
        />
      ))}

      <header className="dark-readable-navbar h-16 w-full bg-white border-b border-gray-200 flex items-center gap-2 sm:gap-3 px-3 sm:px-5 z-30">

      {/* =====================================================
          SIDEBAR TOGGLE
      ===================================================== */}

      <button
        type="button"
        onClick={
          onToggleSidebar
        }
        className="w-9 h-9 flex items-center justify-center rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 transition shrink-0 cursor-pointer"
        aria-label="Toggle sidebar"
      >
        <PanelLeft
          size={16}
        />
      </button>


      {/* =====================================================
          SEARCH
      ===================================================== */}

      <div className="relative flex-1 max-w-xl hidden sm:flex">

        <Search
          size={16}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
        />

        <input
          type="text"
          placeholder="Search"
          onChange={(
            event
          ) =>
            onSearch?.(
              event.target.value
            )
          }
          className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:ring-1 focus:ring-green-600 focus:border-green-600 outline-none bg-white h-[38px]"
        />

      </div>


      <div className="flex-1" />


      {/* =====================================================
          NOTIFICATION BUTTON & PANEL
      ===================================================== */}

      <div
        className="relative"
        ref={
          notificationRef
        }
      >

        <button
          type="button"
          onClick={
            handleNotificationToggle
          }
          className="relative w-9 h-9 flex items-center justify-center rounded-full border border-gray-200 text-gray-600 hover:bg-gray-50 transition shrink-0 cursor-pointer"
          aria-label="Notifications"
        >

          <Bell
            size={16}
          />


          {
            badgeCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-4.5 h-4.5 px-1 flex items-center justify-center rounded-full bg-red-500 text-white text-[10px] font-bold">

                {
                  badgeCount > 99
                    ? "99+"
                    : badgeCount
                }

              </span>
            )
          }

        </button>


        {
          isNotificationMounted && (
            <NotificationsPage
              notifications={rawNotifications}
              badgeCount={badgeCount}
              usesDatabaseNotifications={usesDatabaseNotifications}
              isLoading={isLoadingDatabaseNotifications}
              isUpdating={isUpdatingDatabaseNotifications}
              error={databaseNotificationError}
              showMarkAllAsRead={!isEncoder && !isWarehouseEncoder}
              showSeenFilter={true}
              isOpen={notificationOpen}
              formatTime={formatNotificationTime}
              onClose={() => setNotificationOpen(false)}
              onMarkAllAsRead={handleMarkAllAsRead}
              onNotificationView={handleNotificationView}
            />
          )
        }

        {
          isNotificationMounted && (
            <div
              aria-hidden={!notificationOpen}
              className={`dark-readable-notifications hidden sm:block absolute right-0 mt-2 w-[min(88vw,21rem)] rounded-xl border border-slate-200 bg-white shadow-2xl z-50 overflow-hidden transition-opacity duration-150 ease-in-out motion-reduce:transition-none ${
                notificationOpen && isDesktopNotificationVisible
                  ? "opacity-100"
                  : "opacity-0 pointer-events-none"
              }`}
            >

              {/* =============================================
                  HEADER
              ============================================= */}

              <div className="flex items-center justify-between gap-3 border-b border-gray-200 px-3 py-2.5">

                <div className="flex items-center gap-2">

                  <h3 className="text-sm leading-none font-bold text-gray-900">
                    Notifications
                  </h3>


                  {
                    badgeCount > 0 && (
                      <span className="inline-flex min-w-5 h-5 items-center justify-center rounded-full bg-red-50 px-1.5 text-[10px] font-bold text-red-600">

                        {
                          badgeCount > 99
                            ? "99+"
                            : badgeCount
                        }

                      </span>
                    )
                  }

                </div>


                {
                  !isEncoder && !isWarehouseEncoder && (
                    <button
                      type="button"
                      onClick={
                        handleMarkAllAsRead
                      }
                      disabled={
                        badgeCount <= 0 ||
                        (
                          usesDatabaseNotifications &&
                          isUpdatingDatabaseNotifications
                        )
                      }
                      className="dark-readable-notification-header-action rounded-full px-2 py-1 text-[11px] font-semibold text-[#0B7A2A] transition hover:bg-emerald-50 hover:text-[#096322] cursor-pointer disabled:text-gray-300 disabled:cursor-not-allowed"
                    >

                      {
                        usesDatabaseNotifications &&
                          isUpdatingDatabaseNotifications
                          ? "Updating..."
                          : "Mark all as read"
                      }

                    </button>
                  )
                }
              </div>

              <div
                className="dark-readable-notification-filters flex items-center gap-1.5 border-b border-gray-200 bg-slate-50/60 px-3 py-1.5"
                role="tablist"
                aria-label="Filter notifications"
              >
                {[
                  { id: "all", label: "All" },
                  { id: "unseen", label: "Unseen" },
                  { id: "seen", label: "Seen" },
                ].map((tab) => {
                  const isActive = notificationFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setNotificationFilter(tab.id)}
                      className={`dark-readable-notification-filter-tab rounded-full px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                        isActive
                          ? "bg-[#0B7A2A] text-white"
                          : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {tab.label}
                      {tab.id === "unseen" && badgeCount > 0
                        ? ` (${badgeCount > 99 ? "99+" : badgeCount})`
                        : ""}
                    </button>
                  );
                })}
              </div>

              {/* =============================================
                  NOTIFICATION LIST
              ============================================= */}

              <div className="relative">
                <div
                  ref={notificationListRef}
                  onScroll={handleNotificationScroll}
                  className="user-notification-scrollbar max-h-80 overflow-y-auto space-y-2 px-2 py-2 pr-3"
                >

                {
                  usesDatabaseNotifications &&
                    isLoadingDatabaseNotifications &&
                    rawNotifications.length === 0 ? (

                    <div className="flex items-center justify-center py-8">

                      <div className="text-center">

                        <div className="mx-auto mb-2 h-6 w-6 animate-spin rounded-full border-2 border-gray-200 border-t-[#0B7A2A]" />

                        <p className="text-xs text-gray-500">
                          Loading notifications...
                        </p>

                      </div>

                    </div>

                  ) : effectiveNotifications.length > 0 ? (

                    effectiveNotifications.map(
                      (
                        item
                      ) => {
                        const itemId =
                          usesDatabaseNotifications
                            ? (item?.notification_id || item?.id)
                            : item?.id;


                        const itemRead = isNotificationSeen(
                          item,
                          usesDatabaseNotifications
                        );


                        const itemTitle =
                          item?.notification_title ||
                          item?.title ||
                          "Notification";


                        const itemDescription =
                          usesDatabaseNotifications
                            ? (item?.notification_content ||
                              item?.message ||
                              item?.content)
                            : item?.description;


                        const itemTime =
                          usesDatabaseNotifications
                            ? formatNotificationTime(
                              item?.created_at
                            )
                            : item?.time;

                        const seenByName =
                          item?.seen_by_name;


                        return (
                          <div
                            key={
                              itemId
                            }
                            data-read={itemRead}
                            onClick={() =>
                              handleNotificationView(
                                item
                              )
                            }
                            className={`dark-readable-notification-item rounded-xl border p-3 shadow-sm cursor-pointer transition-colors ${itemRead
                                ? "border-slate-200 bg-white"
                                : "border-emerald-200 bg-emerald-50/80"
                              }`}
                          >

                            <div className="flex items-start gap-3">

                              <div
                                data-read={itemRead}
                                className={`dark-readable-notification-icon mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                                  itemRead
                                    ? "bg-slate-100 text-slate-500"
                                    : "bg-emerald-100 text-emerald-700"
                                }`}
                              >

                                <Bell
                                  size={18}
                                />

                              </div>


                              <div className="flex-1 min-w-0">

                                <div className="flex items-start justify-between gap-2">

                                  <div className="flex min-w-0 items-start gap-1.5">

                                    {
                                      !itemRead && (
                                        <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0B7A2A]" />
                                      )
                                    }


                                    <p className="text-[13px] leading-5 font-bold text-gray-900">
                                      {
                                        itemTitle
                                      }
                                    </p>

                                  </div>


                                  <span className="dark-readable-notification-time shrink-0 pt-0.5 text-[11px] font-medium text-gray-500 whitespace-nowrap">
                                    {
                                      itemTime
                                    }
                                  </span>

                                </div>


                                <p className="dark-readable-notification-description mt-1 text-xs leading-4 text-gray-600">

                                  {
                                    itemDescription ||
                                    "No additional details."
                                  }

                                </p>


                                {
                                  seenByName && (
                                    <div className="mt-1.5 flex items-center gap-1.5 text-[10px] font-medium text-emerald-700">
                                      <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                      <span>Seen by {seenByName}</span>
                                    </div>
                                  )
                                }


                                <button
                                  type="button"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    handleNotificationView(
                                      item
                                    );
                                  }}
                                  disabled={
                                    usesDatabaseNotifications &&
                                    isUpdatingDatabaseNotifications
                                  }
                                  className="dark-readable-notification-action mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 transition hover:text-emerald-900 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                                >

                                  {
                                    usesDatabaseNotifications
                                      ? "View notification"
                                      : (
                                        item?.actionLabel ||
                                        "View Stock"
                                      )

                                  }
                                  <ChevronRight size={14} />

                                </button>

                              </div>

                            </div>

                          </div>
                        );
                      }
                    )

                  ) : (

                    <div className="px-4 py-8 text-center">

                      <Bell
                        size={24}
                        className="mx-auto text-gray-300"
                      />

                      <p className="mt-2 text-xs font-semibold text-gray-600">
                        {notificationFilter === "unseen"
                          ? "You're all caught up."
                          : notificationFilter === "seen"
                            ? "No seen notifications yet."
                            : "No notifications yet."}
                      </p>

                      <p className="mt-1 text-[11px] text-gray-400">
                        {notificationFilter === "unseen"
                          ? "You don't have any unseen notifications."
                          : notificationFilter === "seen"
                            ? "Notifications you view will appear here."
                            : "New activity will appear here."}
                      </p>

                    </div>

                  )
                }

                </div>

                <div
                  ref={notificationScrollbarTrackRef}
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-y-2 right-1 z-10 w-[5px] transition-opacity duration-300 ease-in-out ${
                    isNotificationScrolling && notificationThumb.height > 0
                      ? "opacity-100"
                      : "opacity-0"
                  }`}
                >
                  <div
                    className="user-sidebar-custom-scrollbar-thumb pointer-events-auto absolute inset-x-0 cursor-pointer rounded-full"
                    style={{
                      height: `${notificationThumb.height}px`,
                      transform: `translateY(${notificationThumb.top}px)`,
                    }}
                    onPointerDown={handleNotificationScrollbarPointerDown}
                    onPointerMove={handleNotificationScrollbarPointerMove}
                    onPointerUp={handleNotificationScrollbarPointerUp}
                    onPointerCancel={handleNotificationScrollbarPointerUp}
                  />
                </div>
              </div>


              {/* =============================================
                  ERROR
              ============================================= */}

              {
                usesDatabaseNotifications &&
                databaseNotificationError && (

                  <div className="border-t border-red-100 bg-red-50 px-3 py-2">

                    <p className="text-[11px] text-red-600">
                      {
                        databaseNotificationError
                      }
                    </p>

                  </div>

                )
              }

            </div>
          )
        }

      </div>


      {/* =====================================================
          USER DROPDOWN
      ===================================================== */}

      <div
        className="relative"
        ref={
          menuRef
        }
      >

        <button
          type="button"
          onClick={() => {
            const willOpen = !menuOpen;
            if (willOpen) setIsAccountMenuMounted(true);
            setMenuOpen(willOpen);

            setNotificationOpen(
              false
            );
          }}
          className="flex items-center gap-2 sm:gap-2.5 pl-1.5 pr-1 py-1 rounded-full hover:bg-gray-50 transition cursor-pointer"
        >

          {
            displayUser.avatarUrl ? (

              <img
                src={
                  displayUser.avatarUrl
                }
                alt={
                  displayUser.name
                }
                className="w-8 h-8 rounded-full object-cover"
              />

            ) : (

              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-green-600 to-yellow-400 flex items-center justify-center text-white text-[13px] font-bold">

                {
                  displayUser.name
                    ?.charAt(0)
                    ?.toUpperCase() ||
                  "U"
                }

              </div>

            )
          }


          <div className="text-left hidden sm:block">

            <p className="text-[13px] font-semibold text-gray-800 leading-tight">
              {
                displayUser.name
              }
            </p>

            <p className="text-[11px] text-gray-500 leading-tight">
              {
                displayUser.email
              }
            </p>

          </div>


          <ChevronDown
            size={14}
            className={`text-gray-400 transition-transform hidden sm:block ${menuOpen
                ? "rotate-180"
                : ""
              }`}
          />

        </button>


        {
          isAccountMenuMounted && (
            <div
              aria-hidden={!menuOpen}
              className={`dark-readable-account absolute right-0 mt-2 w-[min(80vw,15rem)] rounded-xl border border-gray-200 bg-white shadow-2xl z-50 overflow-hidden p-2.5 transition-opacity duration-150 ease-in-out motion-reduce:transition-none ${
                menuOpen && isAccountMenuVisible
                  ? "opacity-100"
                  : "opacity-0 pointer-events-none"
              }`}
            >

              {/* =============================================
                  MY ACCOUNT
              ============================================= */}

              <button
                type="button"
                onClick={
                  handleMyAccountClick
                }
                className="w-full rounded-lg bg-gray-100 hover:bg-gray-200 px-2.5 py-2 flex items-center gap-2 text-[#006A1E] mb-2 transition cursor-pointer"
              >

                <CircleUserRound
                  size={18}
                  className="shrink-0"
                />

                <span className="text-sm leading-none font-bold">
                  My Account
                </span>

              </button>


              {/* =============================================
                  DARK MODE
              ============================================= */}

              <div className="w-full flex items-center justify-between px-2.5 py-2 text-left text-gray-500">

                <span className="flex items-center gap-1.5 text-sm leading-none">

                  <Moon
                    size={16}
                  />

                  <span className="text-sm">
                    Dark Mode
                  </span>

                </span>


                <button
                  type="button"
                  aria-label="Toggle dark mode"
                  onClick={
                    toggleTheme
                  }
                  className={`relative inline-flex h-5 w-9 items-center rounded-full transition cursor-pointer ${darkModeEnabled
                      ? "bg-[#0B7A2A]"
                      : "bg-gray-300"
                    }`}
                >

                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition ${darkModeEnabled
                        ? "translate-x-4.5"
                        : "translate-x-1"
                      }`}
                  />

                </button>

              </div>


              {isFarmer && (
                <div className="w-full px-2.5 py-1 text-left text-gray-500">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs text-gray-700">
                      <Languages size={15} />
                      <span>Language</span>
                    </span>

                    <button
                      type="button"
                      onClick={() => setLangMenuOpen((prev) => !prev)}
                      className="flex h-6 items-center gap-1.5 rounded-md border border-gray-200 bg-white px-2 text-[11px] font-medium text-gray-700 hover:border-[#0B7A2A] hover:bg-gray-50 transition cursor-pointer shadow-2xs"
                      aria-label="Select language"
                    >
                      <span>{currentLanguageOption.flag}</span>
                      <span className="max-w-[70px] truncate">{currentLanguageOption.label}</span>
                      <ChevronDown
                        size={11}
                        className={`text-gray-400 transition-transform ${langMenuOpen ? "rotate-180" : ""}`}
                      />
                    </button>
                  </div>

                  {langMenuOpen && (
                    <div className="mt-1.5 space-y-0.5 rounded-lg border border-gray-200 bg-white p-1 shadow-inner">
                      {languageOptions.map((opt) => {
                        const isSelected = language === opt.code;
                        return (
                          <button
                            key={opt.code}
                            type="button"
                            onClick={() => {
                              handleLanguageChange(opt.code);
                              setLangMenuOpen(false);
                            }}
                            className={`w-full flex items-center justify-between px-2 py-1 rounded text-left text-[11px] transition cursor-pointer ${
                              isSelected
                                ? "bg-[#0B7A2A]/10 text-[#0B7A2A] font-bold"
                                : "text-gray-700 hover:bg-gray-100 font-medium"
                            }`}
                          >
                            <span className="flex items-center gap-1.5 truncate">
                              <span>{opt.flag}</span>
                              <span>{opt.label}</span>
                            </span>
                            {isSelected && <Check size={12} className="text-[#0B7A2A] shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}


              {/* =============================================
                  MENU ITEMS
              ============================================= */}

              <div className="space-y-1">

                {
                  effectiveMenuItems.map(
                    (
                      item
                    ) => {
                      const normalizedLabel =
                        String(
                          item?.label ||
                          ""
                        )
                          .trim()
                          .toLowerCase();


                      const isLogout =
                        normalizedLabel.includes(
                          "logout"
                        ) ||
                        normalizedLabel.includes(
                          "log out"
                        );


                      return (
                        <button
                          key={
                            item.label
                          }
                          type="button"
                          onClick={() => {
                            if (
                              isLogout
                            ) {
                              handleLogout();
                              return;
                            }


                            item.onClick?.();


                            setMenuOpen(
                              false
                            );
                          }}
                          className={`w-full flex items-center gap-1.5 px-2.5 py-2 text-left transition cursor-pointer ${isLogout
                              ? "mt-1 pt-2 border-t border-gray-300 text-red-600 hover:text-red-700"
                              : "text-gray-500 hover:text-gray-700"
                            }`}
                        >

                          {
                            isLogout ? (

                              <LogOut
                                size={16}
                              />

                            ) : (

                              <CircleHelp
                                size={16}
                              />

                            )
                          }


                          <span className="text-sm leading-none">
                            {
                              item.label
                            }
                          </span>

                        </button>
                      );
                    }
                  )
                }

              </div>

            </div>
          )
        }

      </div>

    </header>
    </>
  );
};


export default UserNavbar;