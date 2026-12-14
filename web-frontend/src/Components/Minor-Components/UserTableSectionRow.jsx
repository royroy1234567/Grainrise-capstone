import "./UserTableSectionRow.css";

const defaultClassName =
  "bg-[#F0FDF4] border-y border-emerald-100/70 px-4 py-1.5 text-center text-[12px] font-semibold text-emerald-700";

export default function UserTableSectionRow({ label, colSpan, className }) {
  return (
    <tr>
      <td
        colSpan={colSpan}
        className={`user-table-section ${className || defaultClassName}`}
      >
        {label}
      </td>
    </tr>
  );
}
