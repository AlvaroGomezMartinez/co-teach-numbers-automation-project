# Implementation Plan: Updated Target Ratios Sheet

## Overview

Add `CAMPUS_CONFIG` constant and `generateUpdatedTargetRatiosSheet()` function to `Code.js`, export it via the existing `module.exports` guard, and create property-based and unit tests in `__tests__/updatedTargetRatiosSheet.test.js`. Each task builds incrementally so the function is testable at every step.

## Tasks

- [x] 1. Add CAMPUS_CONFIG constant and scaffold the function
  - [x] 1.1 Add the `CAMPUS_CONFIG` array constant to `Code.js` (above the function)
    - Define the 9-entry array with `displayName`, `sheetName`, and `row` fields as specified in the design
    - _Requirements: 4.1, 5.1_

  - [x] 1.2 Scaffold `generateUpdatedTargetRatiosSheet()` in `Code.js`
    - Create the function with sheet creation logic: check for existing "Updated Target Ratios" sheet, delete if present, insert new sheet at position 0
    - _Requirements: 1.1, 1.2, 1.3_

  - [x] 1.3 Export the new function and constant via the existing `module.exports` block
    - Add `generateUpdatedTargetRatiosSheet` and `CAMPUS_CONFIG` to the `module.exports` object
    - _Requirements: 8.1, 8.2_

- [x] 2. Implement header rows and column headers
  - [x] 2.1 Write and format header rows 1 and 2
    - Merge A1:G1, set value to "1:15 students for Elementary- 1 Co- Teacher", apply font size 18 and bold
    - Merge A2:G2, set value to "Elementary Only: Every 30 students- 1 IA", apply font size 18 and bold
    - _Requirements: 2.1, 2.2, 2.3, 2.4_

  - [x] 2.2 Write column header row 4
    - Write "Campus", "Numbers", "Teachers", "1/15", "IAs", "1/30", "Total SE" into A4:G4
    - Apply horizontal center alignment to B4:G4
    - _Requirements: 3.1, 3.2_

- [x] 3. Implement campus data rows (columns A, B, D, F, G)
  - [x] 3.1 Write campus names to column A (rows 5–13)
    - Loop over `CAMPUS_CONFIG` and write each `displayName` to the corresponding row in column A
    - _Requirements: 4.1_

  - [x] 3.2 Write `=count()` formulas to column B (rows 5–13)
    - For each campus, write `=count('<sheetName>'!B2:B)` to the corresponding row in column B
    - _Requirements: 5.1, 5.2_

  - [x] 3.3 Write co-teacher ratio formulas to column D (rows 5–13)
    - For each row n in 5–13, write `=Bn/15` to column D
    - _Requirements: 6.1_

  - [x] 3.4 Write IA ratio formulas to column F (rows 5–13)
    - For each row n in 5–13, write `=Bn/30` to column F
    - _Requirements: 7.1_

  - [x] 3.5 Compute and write Total SE static values to column G (rows 5–13)
    - For each campus, read the campus sheet's column B from row 2 onward, count non-empty cells, write the integer to column G
    - If the campus sheet does not exist, write 0
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5_

  - [x] 3.6 Add `generateUpdatedTargetRatiosSheet()` call inside `generateCoTeachReport`
    - Insert the call after the campus data processing loop (after step 3) and before step 4 (missing campuses determination)
    - The call must operate on the same spreadsheet created by `createReportFile`
    - _Requirements: 10.1, 10.2_

- [x] 4. Checkpoint — Verify function completeness
  - Ensure all tests pass, ask the user if questions arise.

- [x] 5. Create test file with GAS mocks and unit tests
  - [x] 5.1 Set up `__tests__/updatedTargetRatiosSheet.test.js` with GAS service mocks
    - Follow the mock pattern from `coTeachReport.test.js`
    - Mock `SpreadsheetApp.getActiveSpreadsheet()` and its chain: `getSheets`, `getSheetByName`, `insertSheet`, `deleteSheet`, `getRange`, `merge`, `setValue`, `setFormula`, `setFontSize`, `setFontWeight`, `setHorizontalAlignment`, `getValues`, `getLastRow`
    - Import `generateUpdatedTargetRatiosSheet` and `CAMPUS_CONFIG` from `Code.js`
    - _Requirements: 8.2_

  - [x] 5.2 Write unit tests for sheet creation and positioning
    - Test that "Updated Target Ratios" sheet is created at index 0
    - Test that an existing sheet with the same name is deleted before creating a new one
    - _Requirements: 1.1, 1.2, 1.3_

  - [x] 5.3 Write unit tests for header rows and column headers
    - Test header row 1 value, merge, font size 18, bold
    - Test header row 2 value, merge, font size 18, bold
    - Test column header values in A4:G4 and center alignment on B4:G4
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 3.1, 3.2_

  - [x] 5.4 Write unit tests for campus data rows
    - Test campus names written to A5:A13 in correct order
    - Test `=count()` formulas in B5:B13 reference correct sheet names
    - Test `=Bn/15` formulas in D5:D13
    - Test `=Bn/30` formulas in F5:F13
    - Test Total SE values in G5:G13 (including missing campus sheet → 0)
    - _Requirements: 4.1, 5.1, 5.2, 6.1, 7.1, 9.1, 9.2, 9.3, 9.4, 9.5_

- [x] 6. Write property-based tests
  - [ ]* 6.1 Write property test for sheet creation and positioning
    - **Property 1: Sheet named "Updated Target Ratios" exists at index 0**
    - Generate random pre-existing sheets; assert sheet at index 0 is "Updated Target Ratios" after call
    - **Validates: Requirements 1.1, 1.2**

  - [ ]* 6.2 Write property test for idempotency
    - **Property 2: Calling the function N times leaves exactly one "Updated Target Ratios" sheet**
    - Generate random call count (1–5); assert exactly one sheet with that name exists
    - **Validates: Requirements 1.3**

  - [ ]* 6.3 Write property test for count formula correctness
    - **Property 3: B-column formula references correct campus sheet name**
    - Generate random index into CAMPUS_CONFIG; assert formula at B{row} equals `=count('{sheetName}'!B2:B)`
    - **Validates: Requirements 5.1**

  - [ ]* 6.4 Write property test for co-teacher ratio formula
    - **Property 4: D-column formula is =Bn/15 for all rows 5–13**
    - Generate random row n in [5, 13]; assert formula at D{n} equals `=B{n}/15`
    - **Validates: Requirements 6.1**

  - [ ]* 6.5 Write property test for IA ratio formula
    - **Property 5: F-column formula is =Bn/30 for all rows 5–13**
    - Generate random row n in [5, 13]; assert formula at F{n} equals `=B{n}/30`
    - **Validates: Requirements 7.1**

  - [ ]* 6.6 Write property test for Total SE raw pre-filter count
    - **Property 6: G-column value equals raw non-empty count of campus sheet col B**
    - Generate random campus sheet data with mixed empty/non-empty cells; assert G value matches raw non-empty count
    - **Validates: Requirements 9.2, 9.3, 9.5**

- [x] 7. Final checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Property tests validate the 6 correctness properties defined in the design document
- All tests use the GAS mock pattern established in `coTeachReport.test.js`
- The function uses only GAS built-in services with no external dependencies
