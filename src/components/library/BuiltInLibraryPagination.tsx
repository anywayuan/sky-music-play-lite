// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { useEffect, useRef, useState } from "react";
import type { UiText } from "../../i18n/uiText";
import {
  isLibraryPageInputOutOfRange,
  parseLibraryPageInput,
} from "../../lib/libraryPagination";
import type { BuiltInLibraryPaginationState } from "./libraryPanelTypes";

type BuiltInLibraryPaginationProps = {
  hasSearchQuery: boolean;
  onPaginationNotice: (message: string) => void;
  pagination: BuiltInLibraryPaginationState;
  text: UiText["library"];
};

export function BuiltInLibraryPagination({
  hasSearchQuery,
  onPaginationNotice,
  pagination,
  text,
}: BuiltInLibraryPaginationProps) {
  const [pageDraft, setPageDraft] = useState(String(pagination.page));
  const skipNextBlurRef = useRef(false);

  useEffect(() => {
    setPageDraft(String(pagination.page));
  }, [pagination.page]);

  const commitPageDraft = () => {
    const parsedPage = parseLibraryPageInput(
      pageDraft,
      pagination.pageCount,
    );

    if (parsedPage === null) {
      if (
        isLibraryPageInputOutOfRange(pageDraft, pagination.pageCount)
      ) {
        onPaginationNotice(
          text.paginationPageOutOfRange.replace(
            "{pageCount}",
            String(pagination.pageCount),
          ),
        );
      }

      setPageDraft(String(pagination.page));
      return;
    }

    pagination.onPageChange(parsedPage);
    setPageDraft(String(parsedPage));
  };

  return (
    <div className="library-pagination" aria-label={text.paginationAria}>
      {hasSearchQuery ? (
        <span>
          {text.paginationSearchResults.replace(
            "{total}",
            String(pagination.total),
          )}
        </span>
      ) : null}
      <button
        type="button"
        disabled={pagination.page <= 1}
        onClick={pagination.onPreviousPage}
      >
        {text.paginationPrevious}
      </button>
      <span className="library-pagination-page">
        {text.paginationPagePrefix}
        <input
          className="library-pagination-page-input"
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          spellCheck={false}
          autoComplete="off"
          aria-label={text.paginationJumpAria}
          value={pageDraft}
          onChange={(event) => setPageDraft(event.target.value)}
          onBlur={() => {
            if (skipNextBlurRef.current) {
              skipNextBlurRef.current = false;
              return;
            }

            commitPageDraft();
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) {
              return;
            }

            if (event.key === "Enter") {
              event.preventDefault();
              commitPageDraft();
              skipNextBlurRef.current = true;
              event.currentTarget.blur();
            } else if (event.key === "Escape") {
              event.preventDefault();
              setPageDraft(String(pagination.page));
              skipNextBlurRef.current = true;
              event.currentTarget.blur();
            }
          }}
        />
        <span aria-hidden="true">/</span>
        <span>{pagination.pageCount}</span>
        {text.paginationPageSuffix ? (
          <span>{text.paginationPageSuffix}</span>
        ) : null}
      </span>
      <span>
        {text.paginationShowing
          .replace("{start}", String(pagination.start))
          .replace("{end}", String(pagination.end))
          .replace("{total}", String(pagination.total))}
      </span>
      <button
        type="button"
        disabled={pagination.page >= pagination.pageCount}
        onClick={pagination.onNextPage}
      >
        {text.paginationNext}
      </button>
    </div>
  );
}
