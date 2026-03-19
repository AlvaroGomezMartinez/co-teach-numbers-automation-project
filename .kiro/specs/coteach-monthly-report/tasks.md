# Implementation Plan: CoTeach Monthly Report

## Overview

Implement a single Google Apps Script file (`Code.js`) that automates monthly CoTeach report generation. The pipeline fetches labeled Gmail messages, parses CSV attachments, filters student data, writes per-campus sheets, and sends a completion email. Tests run locally via Jest + fast-check against the pure helper functions.

## Tasks

- [x] 1. Set up project scaffolding and constants
  - Add all configuration constants to `Code.js`: `DRIVE_FOLDER_ID`, `GMAIL_LABEL`, `RECIPIENT_EMAIL`, `INST_SET_COL`, `VALID_INST_SETS`, `COL_RPT_SORT`, `COL_COUNT_STU`, and `CAMPUS_LIST`
  - Create `__tests__/coTeachReport.test.js` with Jest + fast-check imports and a placeholder test to confirm the test harness runs
  - _Requirements: 1.4, 3.2_

- [ ] 2. Implement `parseTsv(tsvText)`
  - Write a TSV parser that splits on tab characters (`\t`) and handles CRLF/LF line endings. Note: Cognos exports are tab-delimited despite the `.csv` extension.
  - Return a `string[][]` (rows × columns)
  - _Requirements: 2.4_

  - [ ]* 2.1 Write unit tests for `parseTsv`
    - Cover: tab-delimited fields, empty fields, single-row input, CRLF line endings, quoted fields
    - _Requirements: 2.4_

  - [ ]* 2.2 Write property test for `parseTsv` round-trip consistency
    - **Property 5 (partial): any TSV dataset parsed by `parseTsv` produces a 2D array where every row has the same column count as the header**
    - **Validates: Requirements 2.4**

- [ ] 3. Implement `deriveCampusName(filename)`
  - Extract the Campus_Word (text before first hyphen, trimmed) and case-insensitively match it against the leading word of each `CAMPUS_LIST` entry
  - Return the canonical Campus_Name string, or `null` if no match
  - _Requirements: 3.1, 3.2, 3.3_

  - [ ]* 3.1 Write unit tests for `deriveCampusName`
    - Cover: exact match, uppercase filename, lowercase filename, no match, filename with no hyphen, filename with leading/trailing spaces
    - _Requirements: 3.1, 3.2, 3.3_

  - [ ]* 3.2 Write property test for `deriveCampusName` — Property 4
    - **Property 4: Campus_Word extraction and case-insensitive matching**
    - Generate random casing variants of campus leading words → verify canonical name returned; generate random non-campus strings → verify `null`
    - **Validates: Requirements 3.1, 3.2**

- [ ] 4. Implement `filterAndCleanData(rows)`
  - Filter rows where column H (`INST_SET_COL`) value is in `VALID_INST_SETS` ("40", "41", "42"); always keep the header row
  - Remove columns at indices `COL_RPT_SORT` (20) and `COL_COUNT_STU` (21) from every row after filtering
  - Return header + matching data rows as `string[][]`
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_

  - [ ]* 4.1 Write unit tests for `filterAndCleanData`
    - Cover: all rows valid, no rows valid (header only), mixed rows, correct column removal, column indices resolved against original layout
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_

  - [ ]* 4.2 Write property test for row filtering — Property 5
    - **Property 5: Row filtering retains only valid Inst Set values**
    - Generate random CSV datasets with arbitrary Inst Set values → verify every output data row has Inst Set in {"40", "41", "42"}
    - **Validates: Requirements 4.1**

  - [ ]* 4.3 Write property test for column removal — Property 6
    - **Property 6: Column removal eliminates Rpt Sort and Count(Student Id)**
    - Generate random CSV datasets → verify output header contains neither "Rpt Sort" nor "Count(Student Id)" and has exactly 2 fewer columns than input
    - **Validates: Requirements 4.2, 4.3**

- [ ] 5. Checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 6. Implement `writeToSheet(sheet, data)`
  - Write the 2D array to the sheet starting at A1 using `sheet.getRange(1, 1, data.length, data[0].length).setValues(data)`
  - _Requirements: 5.1, 5.2_

  - [ ]* 6.1 Write property test for data layout — Property 7
    - **Property 7: Written data layout preserves header-first ordering**
    - Generate random filtered datasets → verify the array passed to `setValues` has the header at index 0 followed by all data rows in original order with no gaps
    - **Validates: Requirements 5.1, 5.2**

- [ ] 7. Implement `createReportFile(monthName)`
  - Create a new Google Sheets file in `DRIVE_FOLDER_ID` named `"<monthName> CoTeach Numbers"`
  - Pre-create all 9 campus sheets from `CAMPUS_LIST` and delete the default blank sheet
  - Return the `Spreadsheet` object
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_

  - [ ]* 7.1 Write property test for report file naming — Property 1
    - **Property 1: Report file naming pattern**
    - Generate random month name strings → verify the name passed to file creation equals `"<month> CoTeach Numbers"`
    - **Validates: Requirements 1.2**

- [ ] 8. Implement `fetchCognosEmails(triggerDate)`
  - Build the Gmail search query with `label:` and `after:`/`before:` date tokens bounding the query to the single trigger calendar day
  - Search using `GmailApp.search(query)`, collect all messages from matching threads, and return only those with at least one CSV attachment
  - Return `GmailMessage[]` (empty array if none found)
  - _Requirements: 2.1, 2.2, 2.3, 2.4_

  - [ ]* 8.1 Write unit tests for Gmail query string builder
    - Cover: correct `after:`/`before:` date formatting for start of month, end of month, leap day
    - _Requirements: 2.1, 2.2_

  - [ ]* 8.2 Write property test for Gmail query date tokens — Property 2
    - **Property 2: Gmail search query includes trigger date**
    - Generate random `Date` objects → verify constructed query string contains correct `after:` and `before:` tokens bounding that single calendar day
    - **Validates: Requirements 2.1**

  - [ ]* 8.3 Write property test for attachment collection — Property 3
    - **Property 3: All CSV attachments are collected from matching emails**
    - Generate random arrays of mock `GmailMessage` objects with varying CSV attachment counts → verify total collected equals sum of all CSV attachments across all messages
    - **Validates: Requirements 2.4**

- [ ] 9. Implement `sendCompletionEmail(monthName, fileUrl, missingCampuses)`
  - Compose and send the completion email to `RECIPIENT_EMAIL`
  - Body must include the month name, the file URL as a clickable link, and either an "all campuses processed" message or a list of each missing campus name
  - Use `MailApp.sendEmail` (or `GmailApp.sendEmail`)
  - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_

  - [ ]* 9.1 Write unit tests for email body builder
    - Cover: all campuses present message, one missing campus, multiple missing campuses
    - _Requirements: 7.4, 7.5_

  - [ ]* 9.2 Write property test for email body content — Property 9
    - **Property 9: Completion email body contains month name and file URL**
    - Generate random month name strings and URL strings → verify both appear as substrings in the composed email body
    - **Validates: Requirements 7.2, 7.3**

  - [ ]* 9.3 Write property test for missing campus listing — Property 10
    - **Property 10: Completion email lists all missing campus names**
    - Generate random non-empty subsets of campus names → verify every campus name appears as a substring in the composed email body
    - **Validates: Requirements 7.5**

- [ ] 10. Checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 11. Implement `generateCoTeachReport()` entry point
  - Determine `triggerDate` (today) and derive `monthName`
  - Call `fetchCognosEmails`; if empty, log and return
  - Call `createReportFile(monthName)` inside a try/catch; terminate on failure
  - Loop over all retrieved messages and attachments: call `parseTsv`, `deriveCampusName`, `filterAndCleanData`, `writeToSheet` — each campus in its own try/catch so one failure does not abort others
  - Track `processedCampuses`, `missingCampuses` (Campus_List minus received), and `skippedFiles`
  - Log per-campus row counts and a completion summary
  - Call `sendCompletionEmail(monthName, spreadsheet.getUrl(), missingCampuses)`
  - _Requirements: 1.1, 2.3, 5.3, 5.4, 6.1, 6.2, 6.3, 6.4, 7.1, 8.1, 8.2, 8.3, 8.4_

  - [ ]* 11.1 Write property test for missing campus complement — Property 8
    - **Property 8: Missing campus list is the complement of received campuses**
    - Generate random subsets of `CAMPUS_LIST` as "received" → verify `missingCampuses` equals `CAMPUS_LIST` minus the received set
    - **Validates: Requirements 6.2, 6.4**

- [ ] 12. Final checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Each task references specific requirements for traceability
- Property tests use fast-check with a minimum of 100 iterations each
- Every property test must include a comment: `// Feature: coteach-monthly-report, Property <N>: <property_text>`
- GAS API calls (SpreadsheetApp, DriveApp, GmailApp, MailApp) must be verified manually in a live GAS environment after unit/property tests pass
