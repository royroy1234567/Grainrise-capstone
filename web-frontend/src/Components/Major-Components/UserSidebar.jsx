import React, { useEffect, useRef, useState } from "react";
import {
  LayoutDashboard,
  Truck,
  Car,
  Warehouse,
  Store,
  Users,
  FileBarChart,
  ShoppingCart,
  Package,
  CornerUpLeft,
  CreditCard,
  History,
  X,
  ClipboardList,
  PackageCheck,
  Wallet,
  BookOpen,
  Receipt,
  RefreshCcw,
  Archive,
  Mail,
  Newspaper,
  MessagesSquare,
  FileText,
  ClipboardCheck,
  SlidersHorizontal,
  CircleDollarSign,
  Tractor,
  Megaphone,
  ShieldAlert,
} from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { translations, useLanguagePreference } from "../../lib/translations";
import Logo from "../../assets/Logo.png";
import LogoMask from "../../assets/Logo mask.png";

export const getUserSidebarConfig = (role = "admin") => {
  const menuConfigs = {
    admin: {
      sections: [
        {
          title: "MAIN",
          items: [
            {
              label: "Dashboard",
              icon: LayoutDashboard,
              path: "/admin/dashboard",
            },
          ],
        },
        {
          title: "MANAGEMENT",
          items: [
            {
              label: "Miller Management",
              icon: Truck,
              path: "/admin/suppliers",
            },
            {
              label: "Warehouse Management",
              icon: Warehouse,
              path: "/admin/warehouses",
            },
            {
              label: "Retailer Management",
              icon: Store,
              path: "/admin/retailers",
            },
            {
              label: "Farmer Management",
              icon: Tractor,
              path: "/admin/farmers",
            },
            {
              label: "Profanity Management",
              icon: ShieldAlert,
              path: "/admin/profanity",
            },
          ],
        },
        {
          title: "COMMUNICATION",
          items: [
            {
              label: "Email",
              icon: Mail,
              path: "/admin/email-users",
            },

            {
              label: "News & Updates",
              icon: Newspaper,
              path: "/admin/news-updates",
            },
            {
              label: "Announcements",
              icon: Megaphone,
              path: "/admin/announcements",
            },
          ],
        },
      ],
    },

    supplier: {
      sections: [
        {
          title: "MAIN",
          items: [
            {
              label: "Dashboard",
              icon: LayoutDashboard,
              path: "/supplier/dashboard",
            },
          ],
        },
        {
          title: "MANAGEMENT",
          items: [
            {
              label: "Products",
              icon: Package,
              path: "/supplier/products",
            },
            {
              label: "Orders",
              icon: ShoppingCart,
              path: "/supplier/orders",
            },
          ],
        },
      ],
    },

    retailer: {
      sections: [
        {
          title: "MAIN",
          items: [
            {
              label: "Dashboard",
              icon: LayoutDashboard,
              path: "/retailer/dashboard",
            },
          ],
        },
        {
          title: "SALES",
          items: [
            {
              label: "Point of Sale",
              icon: CreditCard,
              path: "/retailer/point-of-sale",
            },
            {
              label: "Sales History",
              icon: History,
              path: "/retailer/sales-history",
            },
          ],
        },
        {
          title: "INVENTORY",
          items: [
            {
              label: "Inventory",
              icon: Package,
              path: "/retailer/inventory",
            },
            {
              label: "Warehouse Marketplace",
              icon: Warehouse,
              path: "/retailer/warehouse-marketplace",
            },
          ],
        },
        {
          title: "ORDERS",
          items: [
            {
              label: "Order Tracking",
              icon: Truck,
              path: "/retailer/order-tracking",
            },
            {
              label: "My Purchases",
              icon: ShoppingCart,
              path: "/retailer/my-purchases",
            },
          ],
        },
        {
          title: "SUPPORT",
          items: [
            {
              label: "Product Returns Issue",
              icon: CornerUpLeft,
              path: "/retailer/product-returns",
            },
            {
              label: "Messages",
              icon: MessagesSquare,
              path: "/retailer/messages",
            },
          ],
        },
        {
          title: "RESOURCES",
          items: [
            {
              label: "News & Updates",
              icon: Newspaper,
              path: "/retailer/news-updates",
            },
          ],
        },
      ],
    },

    warehouse_encoder: {
      sections: [
        {
          title: "MAIN",
          items: [
            {
              label: "Dashboard",
              icon: LayoutDashboard,
              path: "/warehouse-encoder/dashboard",
            },
          ],
        },
        {
          title: "MANAGEMENT",
          items: [
            {
              label: "Order History",
              icon: ShoppingCart,
              path: "/warehouse-encoder/orders",
            },
            {
              label: "Request Order",
              icon: CornerUpLeft,
              path: "/warehouse-encoder/requests",
            },
            {
              label: "Stock Management",
              icon: Package,
              path: "/warehouse-encoder/stock",
            },
          ],
        },
      ],
    },

    warehouse_sales: {
      sections: [
        {
          title: "MAIN",
          items: [
            {
              label: "Dashboard",
              icon: LayoutDashboard,
              path: "/warehouse-sales/dashboard",
            },
          ],
        },
        {
          title: "SALES",
          items: [
            {
              label: "Point of Sale",
              icon: CreditCard,
              path: "/warehouse-sales/point-of-sale",
            },
            {
              label: "Sales History",
              icon: History,
              path: "/warehouse-sales/sales-history",
            },
          ],
        },
        {
          title: "ORDERS",
          items: [
            {
              label: "Online Orders",
              icon: ShoppingCart,
              path: "/warehouse-sales/online-orders",
            },
          ],
        },
      ],
    },

    warehouse_logistics: {
      sections: [
        {
          title: "MAIN",
          items: [
            {
              label: "Dashboard",
              icon: LayoutDashboard,
              path: "/warehouse-logistics/dashboard",
            },
          ],
        },
        {
          title: "DELIVERY OPERATIONS",
          items: [
            {
              label: "Delivery Management",
              icon: Truck,
              path: "/warehouse-logistics/delivery-management",
            },
            {
              label: "Vehicle Assignment",
              icon: Car,
              path: "/warehouse-logistics/vehicle-assignee-management",
            },
            {
              label: "Product Returns",
              icon: CornerUpLeft,
              path: "/warehouse-logistics/product-returns",
            },
          ],
        },
        {
          title: "RECORDS",
          items: [
            {
              label: "Assigned History",
              icon: ClipboardList,
              path: "/warehouse-logistics/assigned-history",
            },
            {
              label: "Fulfillment History",
              icon: PackageCheck,
              path: "/warehouse-logistics/fulfillment-history",
            },
          ],
        },
        {
          title: "FINANCE",
          items: [
            {
              label: "Online Payment Accounts",
              icon: CreditCard,
              path: "/warehouse-logistics/payment-accounts",
            },
            {
              label: "Reimbursement",
              icon: Wallet,
              path: "/warehouse-logistics/reimbursement",
            },
            {
              label: "Reimbursement History",
              icon: History,
              path: "/warehouse-logistics/reimbursement-history",
            },
          ],
        },
      ],
    },

    warehouse_procurement: {
      sections: [
        {
          title: "MAIN",
          items: [
            {
              label: "Dashboard",
              icon: LayoutDashboard,
              path: "/warehouse-procurement/dashboard",
            },
          ],
        },
        {
          title: "OPERATIONS",
          items: [
            {
              label: "Receiving Orders",
              icon: Truck,
              path: "/warehouse-procurement/receiving-orders",
            },
            {
              label: "Goods Receipt",
              icon: Package,
              path: "/warehouse-procurement/goods-receipt",
            },
            {
              label: "Returns",
              icon: CornerUpLeft,
              path: "/warehouse-procurement/returns",
            },
            {
              label: "Receiving History",
              icon: History,
              path: "/warehouse-procurement/receiving-history",
            },
          ],
        },
        {
          title: "MASTER DATA",
          items: [
            {
              label: "Suppliers",
              icon: Truck,
              path: "/warehouse-procurement/suppliers",
            },
          ],
        },
        {
          title: "PAYMENT",
          items: [
            {
              label: "Procurement Payment History",
              icon: CreditCard,
              path: "/warehouse-procurement/payment-history",
            },
          ],
        },
      ],
    },

    warehouse_finance: {
      sections: [
        {
          title: "MAIN",
          items: [
            {
              label: "Dashboard",
              icon: LayoutDashboard,
              path: "/warehouse-finance/dashboard",
            },
          ],
        },
        {
          title: "FINANCE",
          items: [
            {
              label: "Payables",
              icon: BookOpen,
              path: "/warehouse-finance/payables",
            },
            {
              label: "Expenses",
              icon: Receipt,
              path: "/warehouse-finance/expenses",
            },
            {
              label: "Reimburse",
              icon: RefreshCcw,
              path: "/warehouse-finance/reimburse",
            },
          ],
        },
        {
          title: "RECORDS",
          items: [
            {
              label: "Payment History",
              icon: History,
              path: "/warehouse-finance/payment-history",
            },
          ],
        },
      ],
    },

    supplier_encoder: {
      sections: [
        {
          title: "MAIN",
          items: [
            {
              label: "Dashboard",
              icon: LayoutDashboard,
              path: "/supplier-encoder/dashboard",
            },
          ],
        },
        {
          title: "MANAGEMENT",
          items: [
            {
              label: "Order History",
              icon: History,
              path: "/supplier-encoder/orders",
            },
            {
              label: "Request Orders",
              icon: CornerUpLeft,
              path: "/supplier-encoder/requests",
            },
            {
              label: "Stock Management",
              icon: Archive,
              path: "/supplier-encoder/stock",
            },
          ],
        },
      ],
    },

    miller_sales: {
      sections: [
        {
          title: "MAIN",
          items: [
            {
              label: "Dashboard",
              icon: LayoutDashboard,
              path: "/miller-sales/dashboard",
            },
          ],
        },
        {
          title: "SALES",
          items: [
            {
              label: "Point of Sale",
              icon: CreditCard,
              path: "/miller-sales/point-of-sale",
            },
            {
              label: "Sales History",
              icon: History,
              path: "/miller-sales/sales-history",
            },
          ],
        },
        {
          title: "ORDERS",
          items: [
            {
              label: "Online Orders",
              icon: ShoppingCart,
              path: "/miller-sales/online-orders",
            },
          ],
        },
      ],
    },

    miller_logistics: {
      sections: [
        {
          title: "MAIN",
          items: [
            {
              label: "Dashboard",
              icon: LayoutDashboard,
              path: "/miller-logistics/dashboard",
            },
          ],
        },
        {
          title: "DELIVERY OPERATIONS",
          items: [
            {
              label: "Delivery Management",
              icon: Truck,
              path: "/miller-logistics/delivery-management",
            },
            {
              label: "Vehicle Assignment",
              icon: Car,
              path: "/miller-logistics/vehicle-assignee-management",
            },
            {
              label: "Product Returns",
              icon: CornerUpLeft,
              path: "/miller-logistics/product-returns",
            },
          ],
        },
        {
          title: "RECORDS",
          items: [
            {
              label: "Assigned History",
              icon: ClipboardList,
              path: "/miller-logistics/assigned-history",
            },
            {
              label: "Fulfillment History",
              icon: PackageCheck,
              path: "/miller-logistics/fulfillment-history",
            },
          ],
        },
        {
          title: "FINANCE",
          items: [
            {
              label: "Online Payment Accounts",
              icon: CreditCard,
              path: "/miller-logistics/payment-accounts",
            },
            {
              label: "Reimbursement",
              icon: Wallet,
              path: "/miller-logistics/reimbursement",
            },
            {
              label: "Reimbursement History",
              icon: History,
              path: "/miller-logistics/reimbursement-history",
            },
          ],
        },
      ],
    },

    miller_procurement: {
      sections: [
        {
          title: "MAIN",
          items: [
            {
              label: "Dashboard",
              icon: LayoutDashboard,
              path: "/miller-procurement/dashboard",
            },
          ],
        },
        {
          title: "OPERATIONS",
          items: [
            {
              label: "Receiving Orders",
              icon: Truck,
              path: "/miller-procurement/receiving-orders",
            },
            {
              label: "Goods Receipt",
              icon: Package,
              path: "/miller-procurement/goods-receipt",
            },
            {
              label: "Returns",
              icon: CornerUpLeft,
              path: "/miller-procurement/returns",
            },
            {
              label: "Receiving History",
              icon: History,
              path: "/miller-procurement/receiving-history",
            },
          ],
        },
        {
          title: "MASTER DATA",
          items: [
            {
              label: "Suppliers",
              icon: Truck,
              path: "/miller-procurement/suppliers",
            },
          ],
        },
        {
          title: "PAYMENT",
          items: [
            {
              label: "Procurement Payment History",
              icon: CreditCard,
              path: "/miller-procurement/payment-history",
            },
          ],
        },
      ],
    },

    miller_finance: {
      sections: [
        {
          title: "MAIN",
          items: [
            {
              label: "Dashboard",
              icon: LayoutDashboard,
              path: "/miller-finance/dashboard",
            },
          ],
        },
        {
          title: "FINANCE",
          items: [
            {
              label: "Payables",
              icon: BookOpen,
              path: "/miller-finance/payables",
            },
            {
              label: "Expenses",
              icon: Receipt,
              path: "/miller-finance/expenses",
            },
            {
              label: "Reimburse",
              icon: RefreshCcw,
              path: "/miller-finance/reimburse",
            },
          ],
        },
        {
          title: "RECORDS",
          items: [
            {
              label: "Payment History",
              icon: History,
              path: "/miller-finance/payment-history",
            },
          ],
        },
      ],
    },

    warehouse_manager: {
      sections: [
        {
          title: "MAIN",
          items: [
            {
              label: "Dashboard",
              icon: LayoutDashboard,
              path: "/warehouse-manager/dashboard",
            },
          ],
        },
        {
          title: "MANAGEMENT",
          items: [
            {
              label: "Branch Management",
              icon: Warehouse,
              path: "/warehouse-manager/branches",
            },
            {
              label: "Supplier Management",
              icon: Truck,
              path: "/warehouse-manager/suppliers",
            },
            {
              label: "Messages",
              icon: MessagesSquare,
              path: "/warehouse-manager/messages",
            },
            {
              label: "Order Approval",
              icon: ClipboardList,
              path: "/warehouse-manager/order-approval",
            },
            {
              label: "Payables",
              icon: BookOpen,
              path: "/warehouse-manager/payables",
            },
            {
              label: "Expense Management",
              icon: Receipt,
              path: "/warehouse-manager/expenses",
            },
            {
              label: "Fare Fee Management",
              icon: SlidersHorizontal,
              path: "/warehouse-manager/pass-fee",
            },
            {
              label: "Online Payment Accounts",
              icon: CreditCard,
              path: "/warehouse-manager/payment-accounts",
            },
            {
              label: "Vehicle Management",
              icon: Car,
              path: "/warehouse-manager/vehicle-management",
            },
          ],
        },
        {
          title: "ANALYTICS",
          items: [
            {
              label: "Performance Monitoring",
              icon: FileBarChart,
              path: "/warehouse-manager/performance",
            },
          ],
        },
        {
          title: "HISTORY",
          items: [
            {
              label: "Fulfillment History",
              icon: PackageCheck,
              path: "/warehouse-manager/fulfillment-history",
            },
            {
              label: "Sales History",
              icon: History,
              path: "/warehouse-manager/sales-history",
            },
            {
              label: "Procurement Receiving History",
              icon: Truck,
              path: "/warehouse-manager/procurement-history",
            },
            {
              label: "Finance Management History",
              icon: CreditCard,
              path: "/warehouse-manager/finance-history",
            },
          ],
        },
        {
          title: "RESOURCES",
          items: [
            {
              label: "News & Updates",
              icon: Newspaper,
              path: "/warehouse-manager/news-updates",
            },
          ],
        },
      ],
    },

    branch_manager: {
      sections: [
        {
          title: "MAIN",
          items: [
            {
              label: "Dashboard",
              icon: LayoutDashboard,
              path: "/branch-manager/dashboard",
            },
          ],
        },
        {
          title: "MANAGEMENT",
          items: [
            {
              label: "Order Approval",
              icon: ClipboardList,
              path: "/branch-manager/order-approval",
            },
          ],
        },
        {
          title: "ANALYTICS",
          items: [
            {
              label: "Performance Monitoring",
              icon: FileBarChart,
              path: "/branch-manager/performance",
            },
          ],
        },
        {
          title: "HISTORY",
          items: [
            {
              label: "Fulfillment History",
              icon: PackageCheck,
              path: "/branch-manager/fulfillment-history",
            },
            {
              label: "Sales History",
              icon: History,
              path: "/branch-manager/sales-history",
            },
            {
              label: "Procurement Receiving History",
              icon: Truck,
              path: "/branch-manager/procurement-history",
            },
            {
              label: "Finance Management History",
              icon: CreditCard,
              path: "/branch-manager/finance-history",
            },
          ],
        },
        {
          title: "RESOURCES",
          items: [
            {
              label: "News & Updates",
              icon: Newspaper,
              path: "/branch-manager/news-updates",
            },
          ],
        },
      ],
    },

    warehouse_driver: {
      sections: [
        {
          title: "MAIN",
          items: [
            {
              label: "Dashboard",
              icon: LayoutDashboard,
              path: "/warehouse-driver/dashboard",
            },
          ],
        },
        {
          title: "OPERATIONS",
          items: [
            {
              label: "My Duties",
              icon: ClipboardList,
              path: "/warehouse-driver/my-duties",
            },
          ],
        },
        {
          title: "COMMUNICATION",
          items: [
            {
              label: "Messages",
              icon: MessagesSquare,
              path: "/warehouse-driver/messages",
            },
          ],
        },
        {
          title: "FINANCE",
          items: [
            {
              label: "Payment Submission",
              icon: CreditCard,
              path: "/warehouse-driver/payment-submission",
            },
            {
              label: "Reimbursement",
              icon: Wallet,
              path: "/warehouse-driver/reimbursement",
            },
          ],
        },
        {
          title: "HISTORY",
          items: [
            {
              label: "Assigned History",
              icon: ClipboardList,
              path: "/warehouse-driver/assigned-history",
            },
            {
              label: "Reimbursement History",
              icon: History,
              path: "/warehouse-driver/reimbursement-history",
            },
          ],
        },
      ],
    },

    miller_driver: {
      sections: [
        {
          title: "MAIN",
          items: [
            {
              label: "Dashboard",
              icon: LayoutDashboard,
              path: "/miller-driver/dashboard",
            },
          ],
        },
        {
          title: "OPERATIONS",
          items: [
            {
              label: "My Duties",
              icon: ClipboardList,
              path: "/miller-driver/my-duties",
            },
          ],
        },
        {
          title: "COMMUNICATION",
          items: [
            {
              label: "Messages",
              icon: MessagesSquare,
              path: "/miller-driver/messages",
            },
          ],
        },
        {
          title: "FINANCE",
          items: [
            {
              label: "Payment Submission",
              icon: CreditCard,
              path: "/miller-driver/payment-submission",
            },
            {
              label: "Online Payment Accounts",
              icon: CreditCard,
              path: "/miller-driver/payment-accounts",
            },
            {
              label: "Reimbursement",
              icon: Wallet,
              path: "/miller-driver/reimbursement",
            },
          ],
        },
        {
          title: "HISTORY",
          items: [
            {
              label: "Assigned History",
              icon: ClipboardList,
              path: "/miller-driver/assigned-history",
            },
            {
              label: "Reimbursement History",
              icon: History,
              path: "/miller-driver/reimbursement-history",
            },
          ],
        },
      ],
    },

    miller_manager: {
      sections: [
        {
          title: "MAIN",
          items: [
            {
              label: "Dashboard",
              icon: LayoutDashboard,
              path: "/miller-manager/dashboard",
            },
          ],
        },
        {
          title: "MANAGEMENT",
          items: [
            {
              label: "Branch Management",
              icon: Warehouse,
              path: "/miller-manager/branches",
            },
            {
              label: "Supplier Management",
              icon: Truck,
              path: "/miller-manager/suppliers",
            },
            {
              label: "Contracts",
              icon: ClipboardList,
              path: "/miller-manager/contracts",
            },
            {
              label: "Messages",
              icon: MessagesSquare,
              path: "/miller-manager/messages",
            },
            {
              label: "Order Approval",
              icon: ClipboardCheck,
              path: "/miller-manager/order-approval",
            },
            {
              label: "Expense Management",
              icon: Receipt,
              path: "/miller-manager/expenses",
            },
            {
              label: "Fare Fee Management",
              icon: SlidersHorizontal,
              path: "/miller-manager/pass-fee",
            },
            {
              label: "Online Payment Accounts",
              icon: CreditCard,
              path: "/miller-manager/payment-accounts",
            },
            {
              label: "Vehicle Management",
              icon: Car,
              path: "/miller-manager/vehicle-management",
            },
          ],
        },
        {
          title: "ANALYTICS",
          items: [
            {
              label: "Performance Monitoring",
              icon: FileBarChart,
              path: "/miller-manager/performance",
            },
          ],
        },
        {
          title: "HISTORY",
          items: [
            {
              label: "Fulfillment History",
              icon: PackageCheck,
              path: "/miller-manager/fulfillment-history",
            },
            {
              label: "Sales History",
              icon: Receipt,
              path: "/miller-manager/sales-history",
            },
            {
              label: "Procurement Receiving History",
              icon: Package,
              path: "/miller-manager/procurement-history",
            },
            {
              label: "Finance Management History",
              icon: CircleDollarSign,
              path: "/miller-manager/finance-history",
            },
          ],
        },
        {
          title: "RESOURCES",
          items: [
            {
              label: "News & Updates",
              icon: Newspaper,
              path: "/miller-manager/news-updates",
            },
          ],
        },
      ],
    },

    miller_branch_manager: {
      sections: [
        {
          title: "MAIN",
          items: [
            {
              label: "Dashboard",
              icon: LayoutDashboard,
              path: "/miller-branch-manager/dashboard",
            },
          ],
        },
        {
          title: "MANAGEMENT",
          items: [
            {
              label: "Supplier Management",
              icon: Truck,
              path: "/miller-branch-manager/suppliers",
            },
            {
              label: "Messages",
              icon: MessagesSquare,
              path: "/miller-branch-manager/messages",
            },
            {
              label: "Order Approval",
              icon: ClipboardCheck,
              path: "/miller-branch-manager/order-approval",
            },
            {
              label: "Expense Management",
              icon: Receipt,
              path: "/miller-branch-manager/expenses",
            },
            {
              label: "Online Payment Accounts",
              icon: CreditCard,
              path: "/miller-branch-manager/payment-accounts",
            },
          ],
        },
        {
          title: "ANALYTICS",
          items: [
            {
              label: "Performance Monitoring",
              icon: FileBarChart,
              path: "/miller-branch-manager/performance",
            },
          ],
        },
        {
          title: "HISTORY",
          items: [
            {
              label: "Fulfillment History",
              icon: PackageCheck,
              path: "/miller-branch-manager/fulfillment-history",
            },
            {
              label: "Sales History",
              icon: Receipt,
              path: "/miller-branch-manager/sales-history",
            },
            {
              label: "Procurement Receiving History",
              icon: Package,
              path: "/miller-branch-manager/procurement-history",
            },
            {
              label: "Finance Management History",
              icon: CircleDollarSign,
              path: "/miller-branch-manager/finance-history",
            },
          ],
        },
        {
          title: "RESOURCES",
          items: [
            {
              label: "News & Updates",
              icon: Newspaper,
              path: "/miller-branch-manager/news-updates",
            },
          ],
        },
      ],
    },

    farmer: {
      sections: [
        {
          title: "MAIN",
          items: [
            {
              label: "Dashboard",
              icon: LayoutDashboard,
              path: "/farmer/dashboard",
            },
          ],
        },
        {
          title: "FARM",
          items: [
            {
              label: "Farm Management",
              icon: Tractor,
              path: "/farmer/farm-management",
            },
            {
              label: "Forecasting",
              icon: FileBarChart,
              path: "/farmer/forecasting",
            },
          ],
        },
        {
          title: "BUSINESS",
          items: [
            {
              label: "Contracts",
              icon: ClipboardList,
              path: "/farmer/contracts",
            },
            {
              label: "Miller Orders",
              icon: PackageCheck,
              path: "/farmer/miller-orders",
            },
            {
              label: "Messages",
              icon: MessagesSquare,
              path: "/farmer/messages",
            },
            {
              label: "Point of Sale",
              icon: ShoppingCart,
              path: "/farmer/point-of-sale",
            },
            {
              label: "Transaction History",
              icon: History,
              path: "/farmer/transaction-history",
            },
          ],
        },
        {
          title: "RESOURCES",
          items: [
            {
              label: "News & Updates",
              icon: Newspaper,
              path: "/farmer/news-updates",
            },
          ],
        },
      ],
    },
  };

  return menuConfigs[role] || menuConfigs.admin;
};

export const userSidebarRoles = [
  "admin",
  "supplier",
  "retailer",
  "warehouse_encoder",
  "warehouse_sales",
  "warehouse_logistics",
  "warehouse_procurement",
  "warehouse_finance",
  "warehouse_manager",
  "branch_manager",
  "warehouse_driver",
  "miller_driver",
  "supplier_encoder",
  "miller_sales",
  "miller_logistics",
  "miller_procurement",
  "miller_finance",
  "miller_manager",
  "miller_branch_manager",
  "farmer",
];

const UserSidebar = ({
  role = "admin",
  sections,
  logo = Logo,
  isMinimized = false,
  isOpen = false,
  onClose,
}) => {
  const location = useLocation();
  const currentPath = location.pathname;
  const [isSidebarScrolling, setIsSidebarScrolling] = useState(false);
  const [sidebarThumb, setSidebarThumb] = useState({ height: 0, top: 0 });
  const sidebarNavigationRef = useRef(null);
  const sidebarScrollbarTrackRef = useRef(null);
  const sidebarScrollTimeout = useRef(null);
  const sidebarScrollbarDrag = useRef(null);
  const [language] = useLanguagePreference();
  const t = translations[language]?.farmer ?? translations.en.farmer;

  const updateSidebarThumb = () => {
    const navigation = sidebarNavigationRef.current;
    const track = sidebarScrollbarTrackRef.current;
    if (!navigation || !track) return;

    const trackHeight = track.clientHeight;
    const maxScroll = navigation.scrollHeight - navigation.clientHeight;
    if (trackHeight <= 0 || maxScroll <= 0) {
      setSidebarThumb({ height: 0, top: 0 });
      return;
    }

    const height = Math.min(
      trackHeight,
      Math.max(22, (navigation.clientHeight / navigation.scrollHeight) * trackHeight)
    );
    const maxThumbTop = trackHeight - height;
    const top = (navigation.scrollTop / maxScroll) * maxThumbTop;
    setSidebarThumb({ height, top });
  };

  const handleSidebarScroll = () => {
    setIsSidebarScrolling(true);
    updateSidebarThumb();
    window.clearTimeout(sidebarScrollTimeout.current);
    sidebarScrollTimeout.current = window.setTimeout(() => {
      if (!sidebarScrollbarDrag.current) {
        setIsSidebarScrolling(false);
      }
    }, 800);
  };

  const handleScrollbarPointerDown = (event) => {
    const navigation = sidebarNavigationRef.current;
    if (!navigation) return;

    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    sidebarScrollbarDrag.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startScrollTop: navigation.scrollTop,
    };
    handleSidebarScroll();
  };

  const handleScrollbarPointerMove = (event) => {
    const drag = sidebarScrollbarDrag.current;
    const navigation = sidebarNavigationRef.current;
    const track = sidebarScrollbarTrackRef.current;
    if (
      !drag ||
      drag.pointerId !== event.pointerId ||
      !navigation ||
      !track
    ) {
      return;
    }

    const scrollRange = navigation.scrollHeight - navigation.clientHeight;
    const thumbRange = track.clientHeight - sidebarThumb.height;
    if (scrollRange <= 0 || thumbRange <= 0) return;

    navigation.scrollTop =
      drag.startScrollTop +
      ((event.clientY - drag.startY) / thumbRange) * scrollRange;
  };

  const handleScrollbarPointerUp = (event) => {
    if (sidebarScrollbarDrag.current?.pointerId !== event.pointerId) return;

    sidebarScrollbarDrag.current = null;
    handleSidebarScroll();
  };

  useEffect(() => {
    return () => {
      window.clearTimeout(sidebarScrollTimeout.current);
    };
  }, []);

  const sidebarConfig = getUserSidebarConfig(role);
  const resolvedSections = sections ?? (
    role === "farmer"
      ? sidebarConfig.sections.map((section) => ({
          ...section,
          title: section.title === "MAIN" ? t.sidebar.main :
                 section.title === "FARM" ? t.sidebar.farm :
                 section.title === "BUSINESS" ? t.sidebar.business :
                 t.sidebar.resources,
          items: section.items.map((item) => ({
            ...item,
            label:
              item.path === "/farmer/dashboard" ? t.sidebar.dashboard :
              item.path === "/farmer/farm-management" ? t.sidebar.farmManagement :
              item.path === "/farmer/forecasting" ? t.sidebar.forecasting :
              item.path === "/farmer/contracts" ? t.sidebar.contracts :
              item.path === "/farmer/miller-orders" ? (t.sidebar.millerOrders || "Miller Orders") :
              item.path === "/farmer/messages" ? t.sidebar.messages :
              item.path === "/farmer/point-of-sale" ? t.sidebar.pointOfSale :
              item.path === "/farmer/transaction-history" ? t.sidebar.transactionHistory :
              item.path === "/farmer/news-updates" ? t.sidebar.newsUpdates : item.label,
          })),
        }))
      : sidebarConfig.sections
  );

  return (
    <aside
      className={`dark-readable-sidebar fixed md:relative inset-y-0 left-0 h-screen bg-white border-r border-gray-200 flex flex-col shrink-0 z-[80] md:z-30 transition-[width,transform] duration-300 ease-in-out will-change-transform select-none
        ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        } md:translate-x-0 overflow-hidden
        ${isMinimized ? "md:w-20" : "md:w-72"} w-72
      `}
    >
    {/* Header Container - Height matched to Navbar (h-16) */}
      <div
        className={`h-16 flex items-center border-b border-gray-200 px-5 transition-all duration-300 ease-in-out shrink-0 ${
          isMinimized
            ? "md:justify-center md:gap-0 md:px-0"
            : "justify-start"
        }`}
      >
        <picture>
          {isMinimized && (
            <source media="(min-width: 768px)" srcSet={LogoMask} />
          )}
          <img
            src={logo}
            alt="GrainRise Logo"
            className={`object-contain transition-all duration-300 ease-in-out ${
              isMinimized
                ? "h-7 w-auto md:h-10 md:w-auto"
                : "h-10 md:h-10 w-auto max-h-11"
            }`}
          />
        </picture>

        <button
          onClick={onClose}
          aria-label="Close sidebar"
          className="md:hidden ml-auto -mr-2 p-2 rounded-md text-slate-600 hover:bg-slate-100 cursor-pointer"
        >
          <X size={16} />
        </button>
      </div>

      {/* Navigation */}
      <div className="relative min-h-0 flex-1">
        <nav
          ref={sidebarNavigationRef}
          className="user-sidebar-scrollbar h-full overflow-y-auto py-4"
          onScroll={handleSidebarScroll}
        >
          {resolvedSections.map((section) => (
            <div key={section.title} className="mb-5">
              {/* Section Title */}
              <div
                className={`px-5 mb-1.5 transition-all duration-300 ease-in-out overflow-hidden ${
                  isMinimized
                    ? "md:h-0 md:mb-0 md:opacity-0"
                    : "h-4 opacity-100"
                }`}
              >
                <p className="text-[11px] font-bold text-amber-500 tracking-wider uppercase whitespace-nowrap">
                  {section.title}
                </p>
              </div>

              {/* Menu Items */}
              <div className="flex flex-col gap-1 px-3">
                {section.items.map((item) => {
                  const Icon = item.icon;

                  const isActive =
                    currentPath === item.path ||
                    (item.path === "/warehouse-manager/pass-fee" &&
                      (currentPath === "/warehouse-manager/fare-fee" ||
                        currentPath === "/warehouse-manager/fare-fee-management")) ||
                    (item.path === "/warehouse-manager/fare-fee" &&
                      currentPath === "/warehouse-manager/pass-fee") ||
                    (item.path === "/warehouse-manager/vehicle-management" &&
                      currentPath === "/warehouse-manager/vehicles") ||
                    (item.path === "/warehouse-manager/payment-accounts" &&
                      currentPath === "/warehouse-manager/online-payment-accounts") ||
                    (item.path === "/warehouse-manager/expenses" &&
                      currentPath === "/warehouse-manager/expense-management") ||
                    (item.path === "/warehouse-manager/suppliers" &&
                      currentPath === "/warehouse-manager/supplier-management") ||
                    (item.path === "/warehouse-manager/payables" &&
                      currentPath === "/warehouse-manager/payables-management") ||
                    (item.path === "/warehouse-manager/performance" &&
                      currentPath === "/warehouse-manager/performance-monitoring");

                  return (
                    <Link
                      key={item.path}
                      to={item.path}
                      onClick={onClose}
                      title={isMinimized ? item.label : ""}
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-300 ease-in-out ${
                        isMinimized
                          ? "md:justify-center md:gap-0 md:px-0"
                          : "justify-start"
                      } ${
                        isActive
                          ? "bg-[#0B5D1E] text-white shadow-sm"
                          : "text-gray-600 hover:bg-gray-100"
                      }`}
                    >
                      {Icon && <Icon size={19} className="shrink-0" />}

                      <span
                        className={`whitespace-nowrap max-w-full overflow-hidden transition-[max-width,opacity] duration-300 ease-in-out ${
                          isMinimized
                            ? "md:max-w-0 md:opacity-0"
                            : "opacity-100"
                        }`}
                      >
                        {item.label}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div
          ref={sidebarScrollbarTrackRef}
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-1 right-1 z-10 w-[5px] transition-opacity duration-300 ease-in-out ${
            isSidebarScrolling && sidebarThumb.height > 0
              ? "opacity-100"
              : "opacity-0"
          }`}
        >
          <div
            className="user-sidebar-custom-scrollbar-thumb pointer-events-auto absolute inset-x-0 cursor-pointer rounded-full"
            style={{
              height: `${sidebarThumb.height}px`,
              transform: `translateY(${sidebarThumb.top}px)`,
            }}
            onPointerDown={handleScrollbarPointerDown}
            onPointerMove={handleScrollbarPointerMove}
            onPointerUp={handleScrollbarPointerUp}
            onPointerCancel={handleScrollbarPointerUp}
          />
        </div>
      </div>

    </aside>
  );
};

export default UserSidebar;