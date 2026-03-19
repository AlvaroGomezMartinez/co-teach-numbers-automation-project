# Design Document: Updated Target Ratios Sheet

## Overview

This feature adds a `generateUpdatedTargetRatiosSheet` function to the existing Google Apps Script project (`Code.js`). The function creates a sheet named "Updated Target Ratios" in the active spreadsheet, positions it as the first tab, and populates it with:

- Two styled header rows stating the staffing ratio policies
- A column header row (row 4)
- A campus data table (rows 5–13) with live `=count()` formulas for filtered student counts (column B), derived ratio formulas (columns D and F), and static raw Total SE counts (column G)

The function follows the same structural patterns as the existing `generateCoTeachReport` function and is exported via the `module.exports` guard for Jest compatibility.

---

## Architecture

The function is a single, self-contained GAS function added to `Code.js`. It has no external dependencies and uses only the GAS `SpreadsheetApp`, `Sheet`, and `Range` services.

### Integration with `generateCoTeachReport`

`generateUpdatedTargetRatiosSheet` is called from within `generateCoTeachReport` after campus sheets are populated (after step 3 — processing all campus attachments and writing to campus sheets) but before step 4 (determining missing campuses). This ordering is required because the Total SE column (G) reads raw data from the campus sheets, which must already be populated at call time. The call operates on the same spreadsheet that `generateCoTeachReport` created via `createReportFile`.

```mermaid
flowchart TD
    A[generateUpdatedTargetRatiosSheet called] --> B{Sheet named\n'Updated Target Ratios'\nalready exists?}
    B -- Yes --> C[Delete existing sheet]
    B -- No --> D[Insert new sheet at position 0]
    C --> D
    D --> E[Write header rows 1 and 2\nmerge A1:G1, A2:G2\nfont 18, bold]
    E --> F[Write column headers to row 4\ncenter-align B4:G4]
    F --> G[For each campus in CAMPUS_CONFIG\nwrite campus name to col A]
    G --> H[Write =count formula to col B]
    H --> I[Write =Bn/15 formula to col D]
    I --> J[Write =Bn/30 formula to col F]
    J --> K[Read raw col B from campus sheet\ncount non-empty values\nwrite static number to col G]
    K --> L[Done]
```

---

## Components and Interfaces

### `generateUpdatedTargetRatiosSheet()`

**Signature:** `function generateUpdatedTargetRatiosSheet()`

**Dependencies (GAS services):**
- `SpreadsheetApp.getActiveSpreadsheet()` — access the active workbook
- `Spreadsheet.getSheetByName(name)` — check for existing sheet
- `Spreadsheet.deleteSheet(sheet)` — remove existing sheet
- `Spreadsheet.insertSheet(name, {before: firstSheet})` — create and position new sheet
- `Sheet.getRange(a1Notation)` — access cell ranges
- `Range.merge()`, `Range.setValue()`, `Range.setFontSize()`, `Range.setFontWeight()`, `Range.setHorizontalAlignment()` — formatting
- `Sheet.getRange(row, col, numRows, numCols).getValues()` — read raw campus data for Total SE

**Data source for Total SE (column G):**  
At call time, the function reads each campus sheet's column B (rows 2 onward) using `getValues()` on the raw sheet — before any filtering — and counts non-empty cells. This count is written as a static number.

### `CAMPUS_CONFIG` (module-level constant)

A new constant array that maps each campus to its sheet name and the target row in the Target_Ratios_Sheet. This replaces ad-hoc index arithmetic and makes the campus list the single source of truth for this function.

### Integration Point in `generateCoTeachReport`

Inside `generateCoTeachReport`, a call to `generateUpdatedTargetRatiosSheet()` is inserted after the step 3 campus data processing loop (after all campus attachments have been processed and written to their respective sheets) and before step 4 (determining missing campuses). The call uses the same `spreadsheet` object created by `createReportFile`, ensuring the "Updated Target Ratios" sheet is added to the correct workbook.

```js
const CAMPUS_CONFIG = [
  { displayName: "Boone*",     sheetName: "Boone 125",     row: 5  },
  { displayName: "Cable",      sheetName: "Cable 101",     row: 6  },
  { displayName: "Forester*",  sheetName: "Forester 141",  row: 7  },
  { displayName: "Galm",       sheetName: "Galm 144",      row: 8  },
  { displayName: "Helotes",    sheetName: "Helotes 104",   row: 9  },
  { displayName: "Howsman",    sheetName: "Howsman 119",   row: 10 },
  { displayName: "Kuentz*",    sheetName: "Kuentz 191",    row: 11 },
  { displayName: "Los Reyes",  sheetName: "Los Reyes 236", row: 12 },
  { displayName: "McDermott*", sheetName: "McDermott 158", row: 13 },
];
```

---

## Data Models

### Sheet Layout

| Row | Col A | Col B | Col C | Col D | Col E | Col F | Col G |
|-----|-------|-------|-------|-------|-------|-------|-------|
| 1 | ← merged A1:G1 — "1:15 students for Elementary- 1 Co- Teacher" (font 18, bold) → | | | | | | |
| 2 | ← merged A2:G2 — "Elementary Only: Every 30 students- 1 IA" (font 18, bold) → | | | | | | |
| 3 | (empty) | | | | | | |
| 4 | Campus | Numbers | Teachers | "1/15" | IAs | "1/30" | Total SE |
| 5–13 | Campus display name | `=count('SheetName'!B2:B)` | (empty) | `=Bn/15` | (empty) | `=Bn/30` | static integer |

### Campus Config Entry

```
{
  displayName: string,   // label written to column A (e.g. "Boone*")
  sheetName:   string,   // GAS sheet tab name (e.g. "Boone 125")
  row:         number,   // 1-based row in Target_Ratios_Sheet (5–13)
}
```

### Total SE Derivation

For each campus entry, at generation time:
1. `spreadsheet.getSheetByName(entry.sheetName)` — if null, write `0` to G and continue
2. `sheet.getRange(2, 2, sheet.getLastRow() - 1, 1).getValues()` — raw column B from row 2
3. Count entries where the cell value is not `""` (empty string)
4. Write the integer count to `targetSheet.getRange(entry.row, 7)`

This reads the raw, unfiltered data — `filterAndCleanData` is never called here.

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Sheet creation and positioning

*For any* active spreadsheet, after `generateUpdatedTargetRatiosSheet` is called, a sheet named "Updated Target Ratios" must exist and must be the first sheet (index 0) in the spreadsheet.

**Validates: Requirements 1.1, 1.2**

---

### Property 2: Idempotency of sheet creation

*For any* active spreadsheet, calling `generateUpdatedTargetRatiosSheet` multiple times must result in exactly one sheet named "Updated Target Ratios" — no duplicates are created.

**Validates: Requirements 1.3**

---

### Property 3: Count formula correctness

*For any* campus entry in `CAMPUS_CONFIG`, the formula written to column B of the corresponding row must be `=count('<sheetName>'!B2:B)` where `<sheetName>` is that campus's `sheetName` value.

**Validates: Requirements 5.1**

---

### Property 4: Co-teacher ratio formula correctness

*For any* row `n` in the range 5–13, the formula written to column D of that row must be `=B{n}/15`.

**Validates: Requirements 6.1**

---

### Property 5: IA ratio formula correctness

*For any* row `n` in the range 5–13, the formula written to column F of that row must be `=B{n}/30`.

**Validates: Requirements 7.1**

---

### Property 6: Total SE is raw pre-filter count

*For any* campus sheet containing an arbitrary mix of rows (including rows that `filterAndCleanData` would exclude), the static value written to column G must equal the count of non-empty cells in that sheet's column B starting from row 2 — regardless of what filtering would produce.

**Validates: Requirements 9.2, 9.3, 9.5**

---

## Error Handling

| Scenario | Behavior |
|---|---|
| Campus sheet does not exist | `getSheetByName` returns `null`; function writes `0` to column G and writes the `=count()` formula to column B (GAS will show a native `#REF!` error in the cell, per requirement 5.2) |
| Campus sheet exists but column B is entirely empty | `getValues()` returns an array of empty strings; count is `0`; `0` is written to column G |
| Active spreadsheet has no sheets other than the one being created | `insertSheet` with `{before: firstSheet}` handles this; if `getSheets()[0]` is the sheet being replaced, the delete-then-insert sequence handles ordering correctly |

No exceptions are thrown by `generateUpdatedTargetRatiosSheet`; all error conditions produce defined fallback values.

---

## Testing Strategy

### Dual Testing Approach

Both unit tests and property-based tests are required. Unit tests cover specific examples, formatting side-effects, and edge cases. Property tests verify universal correctness across generated inputs.

### Unit Tests (Jest, `__tests__/updatedTargetRatiosSheet.test.js`)

Use the existing GAS mock pattern from `coTeachReport.test.js`. Mock `SpreadsheetApp` and its chain (`getActiveSpreadsheet`, `getSheets`, `getSheetByName`, `insertSheet`, `deleteSheet`, `getRange`, `merge`, `setValue`, `setFontSize`, `setFontWeight`, `setHorizontalAlignment`, `getValues`, `getLastRow`).

Specific examples to cover:
- Header row 1 value is exactly `"1:15 students for Elementary- 1 Co- Teacher"`
- Header row 2 value is exactly `"Elementary Only: Every 30 students- 1 IA"`
- Font size 18 and bold are applied to A1:G1 and A2:G2
- Column headers in A4:G4 match the required labels exactly
- Center alignment is applied to B4:G4
- Campus names in A5:A13 match the required display names in order
- Missing campus sheet → `0` written to column G (requirement 9.4)
- `generateUpdatedTargetRatiosSheet` is present in `module.exports` (requirement 8.2)

### Property-Based Tests (fast-check)

Use [fast-check](https://github.com/dubzzz/fast-check) (already available in the JS ecosystem). Configure each property test to run a minimum of 100 iterations.

Each property test must include a comment tag in the format:
`// Feature: updated-target-ratios-sheet, Property {N}: {property_text}`

**Property 1 — Sheet creation and positioning**
```
// Feature: updated-target-ratios-sheet, Property 1: sheet named "Updated Target Ratios" exists at index 0
```
Generate: random number of pre-existing sheets with random names (none named "Updated Target Ratios"). Assert sheet at index 0 is named "Updated Target Ratios" after the call.

**Property 2 — Idempotency**
```
// Feature: updated-target-ratios-sheet, Property 2: calling the function N times leaves exactly one "Updated Target Ratios" sheet
```
Generate: random call count (1–5). Assert exactly one sheet named "Updated Target Ratios" exists after all calls.

**Property 3 — Count formula correctness**
```
// Feature: updated-target-ratios-sheet, Property 3: B-column formula references correct campus sheet name
```
Generate: random index into `CAMPUS_CONFIG`. Assert the formula written to `B{row}` equals `=count('{sheetName}'!B2:B)`.

**Property 4 — Co-teacher ratio formula**
```
// Feature: updated-target-ratios-sheet, Property 4: D-column formula is =Bn/15 for all rows 5–13
```
Generate: random row `n` in [5, 13]. Assert formula at `D{n}` equals `=B{n}/15`.

**Property 5 — IA ratio formula**
```
// Feature: updated-target-ratios-sheet, Property 5: F-column formula is =Bn/30 for all rows 5–13
```
Generate: random row `n` in [5, 13]. Assert formula at `F{n}` equals `=B{n}/30`.

**Property 6 — Total SE raw pre-filter count**
```
// Feature: updated-target-ratios-sheet, Property 6: G-column value equals raw non-empty count of campus sheet col B
```
Generate: random campus sheet data including rows with values that `filterAndCleanData` would exclude (e.g., Inst Set not in `VALID_INST_SETS`). Assert the value written to column G equals the total non-empty count of column B in the raw data, not the filtered count.
