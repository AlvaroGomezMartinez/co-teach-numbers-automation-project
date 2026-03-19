# Design Document: CoTeach Monthly Report

## Overview

The CoTeach Monthly Report script is an unbound Google Apps Script (GAS) that runs on a monthly time-based trigger. It automates the end-to-end workflow of:

1. Searching Gmail for labeled Cognos notification emails received on the trigger date
2. Extracting and parsing CSV attachments from those emails
3. Filtering student rows by "Inst Set" values (40, 41, 42) and removing two columns
4. Writing filtered data into a new Google Sheets file (one tab per campus)
5. Sending a completion email with a link to the created file

The script is entirely self-contained in `Code.js` with no external dependencies. All GAS built-in services (`SpreadsheetApp`, `DriveApp`, `GmailApp`, `MailApp`, `Utilities`) are used directly.

---

## Architecture

The script follows a linear pipeline architecture with a single entry-point function (`generateCoTeachReport`) that orchestrates all phases in sequence. Each phase is implemented as a focused helper function.

```mermaid
flowchart TD
    A[Time-based Trigger] --> B[generateCoTeachReport]
    B --> C[fetchCognosEmails]
    C -->|none found| D[log + terminate]
    C -->|emails found| E[createReportFile]
    E --> F[processAttachments loop]
    F --> G[parseCsv]
    G --> H[deriveCampusName]
    H --> I[filterRows]
    I --> J[removeColumns]
    J --> K[writeToSheet]
    F --> L[trackMissingCampuses]
    L --> M[sendCompletionEmail]
    M --> N[logSummary]
```

### Key Design Decisions

- **Tab-separated parsing**: Despite the `.csv` extension, Cognos exports are tab-delimited (TSV). `parseTsv` splits on `\t` rather than commas.
- **Single file**: All logic lives in `Code.js` to keep the unbound script simple and deployable via clasp.
- **Fail-fast on file creation, skip-and-continue on per-campus errors**: If the Sheets file cannot be created, the script terminates. Errors on individual campus attachments are logged and skipped so other campuses are not affected.
- **Column indices resolved against original layout**: Row filtering happens first; column removal uses the original CSV column positions (U = index 20, V = index 21, 0-based).

---

## Components and Interfaces

### `generateCoTeachReport()` — Entry Point

The main function invoked by the time-based trigger. Orchestrates all phases.

```
generateCoTeachReport()
  → void
```

### `fetchCognosEmails(triggerDate: Date): GmailMessage[]`

Searches Gmail using the label query and a `after:`/`before:` date filter to scope results to the trigger date. Returns an array of `GmailMessage` objects that have CSV attachments.

```
fetchCognosEmails(triggerDate)
  → GmailMessage[]   // empty array if none found
```

Gmail search query pattern:
```
label:"A new version of My SE Student CY List - Active SE Students is available" after:YYYY/MM/DD before:YYYY/MM/DD+1
```

### `createReportFile(monthName: string): Spreadsheet`

Creates a new Google Sheets file in the Drive folder, pre-creates all 9 campus sheets, and removes the default blank sheet.

```
createReportFile(monthName)
  → Spreadsheet
```

### `parseTsv(tsvText: string): string[][]`

Parses raw TSV (tab-separated values) text into a 2D array of strings. Despite having a `.csv` extension, Cognos exports are tab-delimited. Handles quoted fields and CRLF/LF line endings. Returns rows as arrays of cell values.

```
parseTsv(tsvText)
  → string[][]
```

### `deriveCampusName(filename: string): string | null`

Extracts the Campus_Word from the filename (text before first hyphen, trimmed), then case-insensitively matches it against the leading word of each Campus_List entry.

```
deriveCampusName(filename)
  → string | null   // null if no match
```

### `filterAndCleanData(rows: string[][]): string[][]`

Applies row filtering (Inst Set column H = 40/41/42) and column removal (columns U and V, 0-based indices 20 and 21). Returns the header row plus all matching data rows.

```
filterAndCleanData(rows)
  → string[][]
```

### `writeToSheet(sheet: Sheet, data: string[][]): void`

Writes the 2D array to the sheet starting at cell A1 using `sheet.getRange(...).setValues(...)`.

```
writeToSheet(sheet, data)
  → void
```

### `sendCompletionEmail(monthName: string, fileUrl: string, missingCampuses: string[]): void`

Composes and sends the completion email to `alvaro.gomez@nisd.net`.

```
sendCompletionEmail(monthName, fileUrl, missingCampuses)
  → void
```

---

## Data Models

### Campus_List (constant)

```js
const CAMPUS_LIST = [
  "Boone 125",
  "Cable 101",
  "Forester 141",
  "Galm 144",
  "Helotes 104",
  "Howsman 119",
  "Kuentz 191",
  "Los Reyes 236",
  "McDermott 158"
];
```

### Configuration Constants

```js
const DRIVE_FOLDER_ID = "17h5-BRQe36xdXF39Msg26iTjVfwt86B3";
const GMAIL_LABEL    = "A new version of My SE Student CY List - Active SE Students is available";
const RECIPIENT_EMAIL = "alvaro.gomez@nisd.net";
const INST_SET_COL   = 7;   // column H, 0-based
const VALID_INST_SETS = new Set(["40", "41", "42"]);
const COL_RPT_SORT   = 20;  // column U, 0-based
const COL_COUNT_STU  = 21;  // column V, 0-based
```

### Internal Processing State (within `generateCoTeachReport`)

```js
{
  triggerDate:      Date,
  monthName:        string,          // e.g. "November"
  spreadsheet:      Spreadsheet,
  processedCampuses: string[],       // campus names successfully written
  missingCampuses:  string[],        // campus names with no attachment
  skippedFiles:     string[]         // filenames that failed to parse or match
}
```

### CSV Row Representation

Raw CSV is parsed into `string[][]`. After `filterAndCleanData`, the array contains:
- `rows[0]` — header row (with columns U and V removed)
- `rows[1..n]` — filtered student rows (with columns U and V removed)

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Report file naming pattern

*For any* full English month name string, the name of the Report_File created by `createReportFile` should equal `"<monthName> CoTeach Numbers"`.

**Validates: Requirements 1.2**

---

### Property 2: Gmail search query includes trigger date

*For any* calendar date passed to `fetchCognosEmails`, the constructed Gmail search query string should contain both the `after:` and `before:` date tokens that bound the query to that single calendar day.

**Validates: Requirements 2.1**

---

### Property 3: All CSV attachments are collected from matching emails

*For any* collection of GmailMessage objects that each carry one CSV attachment, `fetchCognosEmails` (or the attachment-collection step) should return a list whose length equals the total number of CSV attachments across all messages.

**Validates: Requirements 2.4**

---

### Property 4: Campus_Word extraction and case-insensitive matching

*For any* CSV filename whose leading word (before the first hyphen, trimmed) matches a Campus_List entry under any casing variation, `deriveCampusName` should return the canonical Campus_Name from the Campus_List. For filenames with no matching leading word, it should return null.

**Validates: Requirements 3.1, 3.2**

---

### Property 5: Row filtering retains only valid Inst Set values

*For any* parsed CSV dataset (header + data rows), after `filterAndCleanData`, every data row in the result should have the value in column H equal to "40", "41", or "42". No row with any other Inst Set value should appear in the output.

**Validates: Requirements 4.1**

---

### Property 6: Column removal eliminates Rpt Sort and Count(Student Id)

*For any* parsed CSV dataset, after `filterAndCleanData`, neither the header "Rpt Sort" nor the header "Count(Student Id)" should appear in the header row of the result, and the result should have exactly two fewer columns than the original.

**Validates: Requirements 4.2, 4.3**

---

### Property 7: Written data layout preserves header-first ordering

*For any* filtered dataset produced by `filterAndCleanData`, the data written to a Campus_Sheet should have the header row at position 0 and all filtered student rows immediately following, with no gaps and no reordering.

**Validates: Requirements 5.1, 5.2**

---

### Property 8: Missing campus list is the complement of received campuses

*For any* subset of Campus_List entries for which CSV attachments were received, the set of Missing_Campuses tracked after processing should equal exactly the set difference between the full Campus_List and the received set.

**Validates: Requirements 6.2, 6.4**

---

### Property 9: Completion email body contains month name and file URL

*For any* month name string and file URL string passed to `sendCompletionEmail`, the composed email body should contain both the month name and the file URL as substrings.

**Validates: Requirements 7.2, 7.3**

---

### Property 10: Completion email lists all missing campus names

*For any* non-empty list of Missing_Campus names passed to `sendCompletionEmail`, every campus name in that list should appear as a substring in the composed email body.

**Validates: Requirements 7.5**

---

## Error Handling

| Failure Point | Behavior |
|---|---|
| No emails found on trigger date | Log descriptive message; terminate without creating Report_File |
| Report_File creation fails (DriveApp/SpreadsheetApp error) | Log error with stack trace; terminate |
| CSV attachment blob read fails | Log filename + error; skip attachment; continue |
| CSV parse error (malformed content) | Log filename + error; skip attachment; continue |
| Campus name not matched from filename | Log warning with filename; skip attachment; continue |
| Sheet write error | Log campus name + error; continue to next campus |
| Completion email send fails | Log error; do not re-throw (report was already created) |

All errors are surfaced via `console.error` / `Logger.log` so they appear in the GAS execution log and Stackdriver (as configured in `appsscript.json` with `"exceptionLogging": "STACKDRIVER"`).

The script uses a try/catch at the top level of `generateCoTeachReport` only for the file-creation phase. Per-campus processing uses individual try/catch blocks so one campus failure does not abort others.

---

## Testing Strategy

Because GAS runs in a sandboxed cloud environment, tests are written as pure unit tests against the helper functions using extracted/mockable logic. The recommended approach is to test the pure functions (CSV parsing, campus name derivation, data filtering, email body composition) in isolation using a local JavaScript test runner (e.g., Jest with Node.js) by keeping GAS API calls confined to thin wrapper functions.

### Unit Tests

Unit tests cover specific examples, edge cases, and error conditions:

- `parseCsv`: quoted fields, embedded commas, empty fields, single-row input, CRLF line endings
- `deriveCampusName`: exact match, uppercase filename, lowercase filename, no match, filename with no hyphen, filename with leading/trailing spaces
- `filterAndCleanData`: all rows valid, no rows valid (header only), mixed rows, correct column removal, column indices resolved against original layout
- `sendCompletionEmail` body builder: all campuses present message, one missing campus, multiple missing campuses
- Gmail query string builder: correct `after:`/`before:` date formatting for start of month, end of month, leap day

### Property-Based Tests

Property tests use a PBT library. For GAS/JavaScript projects the recommended library is **fast-check** (run locally against the pure helper functions via Jest).

Each property test must run a minimum of **100 iterations**.

Each test must include a comment tag in the format:
`// Feature: coteach-monthly-report, Property <N>: <property_text>`

| Property | Test Description |
|---|---|
| Property 1 | Generate random month name strings → verify file name equals `"<month> CoTeach Numbers"` |
| Property 2 | Generate random Date objects → verify query string contains correct `after:` and `before:` tokens |
| Property 3 | Generate random arrays of mock GmailMessage objects with varying attachment counts → verify total collected equals sum of all CSV attachments |
| Property 4 | Generate random casing variants of campus leading words → verify deriveCampusName returns canonical name; generate random non-campus strings → verify null |
| Property 5 | Generate random CSV datasets with arbitrary Inst Set values → verify every output row has Inst Set in {40, 41, 42} |
| Property 6 | Generate random CSV datasets → verify output header contains neither "Rpt Sort" nor "Count(Student Id)" and has exactly 2 fewer columns |
| Property 7 | Generate random filtered datasets → verify written array has header at index 0 followed by all data rows in original order |
| Property 8 | Generate random subsets of Campus_List → verify missing set equals Campus_List minus received set |
| Property 9 | Generate random month names and URLs → verify both appear in composed email body |
| Property 10 | Generate random non-empty subsets of campus names → verify each name appears in composed email body |

### Integration / Manual Verification

Because GAS API calls (SpreadsheetApp, DriveApp, GmailApp) cannot be unit-tested without a live GAS environment, the following should be verified manually or via a GAS test harness on a staging account:

- Report_File is created in the correct Drive folder with the correct name
- All 9 campus sheets are present and the default sheet is removed
- Emails are correctly retrieved for the trigger date
- End-to-end run with real Cognos emails produces correct output
- Completion email is received at the correct address with correct content
