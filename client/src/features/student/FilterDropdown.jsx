import { SearchableSelect } from "../../components/ui/SearchableSelect";

export function FilterDropdown({
  label,
  value,
  options,
  placeholder,
  searchable = true,
  searchPlaceholder = "Tìm kiếm...",
  onChange,
}) {
  return (
    <SearchableSelect
      label={label}
      value={value}
      options={options}
      placeholder={placeholder}
      searchable={searchable}
      searchPlaceholder={searchPlaceholder}
      onChange={onChange}
    />
  );
}
