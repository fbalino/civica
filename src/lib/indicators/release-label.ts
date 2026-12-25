/**
 * Rows captured before Civica tracked publisher releases carry an internal
 * migration note in `upstream_release` ("vdem historical series retained
 * before DAT-033"). It names no publisher release, so readers are told that.
 */
const RETAINED_WITHOUT_RELEASE = /historical series retained before DAT-\d+$/;

export const RELEASE_NOT_RECORDED = "Publisher release not recorded";

export function readerReleaseLabel(stored: string | null | undefined): string {
  return !stored || RETAINED_WITHOUT_RELEASE.test(stored)
    ? RELEASE_NOT_RECORDED
    : stored;
}
