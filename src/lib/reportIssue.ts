export const REPORT_ISSUE_EVENT = 'paperstack:report-issue';

/** Opens the existing student feedback form. */
export function openReportIssue(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(REPORT_ISSUE_EVENT));
}
