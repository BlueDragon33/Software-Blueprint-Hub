type SelectionVisibility = "on-page" | "other-page" | "filtered-out";

/** Pagination does not change filter membership or the selected item's source. */
export function graphSelectionVisibility(
  onCurrentPage: boolean,
  matchesFilters: () => boolean
): SelectionVisibility {
  if (onCurrentPage) return "on-page";
  return matchesFilters() ? "other-page" : "filtered-out";
}
