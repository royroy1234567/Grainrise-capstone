import React from "react";
import MillerPOSSalesReceiptModal from "../MillerSales/POSSalesReceiptModal";

export default function WarehousePOSSalesReceiptModal({
  isOpen,
  onClose,
  receiptData,
}) {
  return (
    <MillerPOSSalesReceiptModal
      isOpen={isOpen}
      onClose={onClose}
      receiptData={receiptData}
      receiptContextLabel="GrainRise Warehouse POS"
    />
  );
}
