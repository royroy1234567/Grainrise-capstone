import FilterDropdown from "./FilterDropdown";

const defaultOptions = [
  { value: "date-desc", label: "Newest First" },
  { value: "date-asc", label: "Oldest First" },
  { value: "batch-asc", label: "Batch ID (A-Z)" },
  { value: "status", label: "Status" },
];

const SortByDropdown = ({ value, onChange, options = defaultOptions, placeholder = "Sort By" }) => {
  return (
    <FilterDropdown
      label={placeholder}
      options={options}
      value={value}
      onChange={onChange}
      emptyValueUsesPlaceholder={false}
    />
  );
};

export default SortByDropdown;