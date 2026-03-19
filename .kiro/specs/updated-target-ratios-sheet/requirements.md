# Requirements Document

## Introduction

This feature adds a `generateUpdatedTargetRatiosSheet` function to the existing Google Apps Script project. The function creates a new sheet named "Updated Target Ratios" in the active spreadsheet, positions it as the first sheet, and populates it with campus student counts pulled from individual campus sheets along with calculated staffing ratios (1:15 for co-teachers, 1:30 for IAs). The function is called automatically from `generateCoTeachReport` as part of the monthly automated workflow, after campus data has been written to the campus sheets.

## Glossary

- **Sheet_Generator**: The `generateUpdatedTargetRatiosSheet` GAS function being implemented.
- **Target_Ratios_Sheet**: The Google Sheets worksheet named "Updated Target Ratios" created by the Sheet_Generator.
- **Spreadsheet**: The active Google Sheets workbook containing all campus sheets.
- **Campus_Sheet**: An existing worksheet tab named after a campus (e.g., "Boone 125") whose column B contains student records.
- **Student_Count**: The numeric count of student rows in a Campus_Sheet's column B, derived via a `=count()` formula.
- **Co_Teacher_Ratio**: The 1:15 staffing ratio; one co-teacher per 15 students.
- **IA_Ratio**: The 1:30 staffing ratio; one instructional aide per 30 students.
- **Header_Row**: A merged, styled row at the top of the Target_Ratios_Sheet conveying ratio policy text.
- **Column_Header_Row**: Row 4 of the Target_Ratios_Sheet containing column labels for the data table.
- **Total_SE_Count**: The raw count of non-empty values in a Campus_Sheet's column B (rows 2 onward), written as a static number into column G of the Target_Ratios_Sheet at generation time, before any data filtering is applied.

---

## Requirements

### Requirement 1: Create and Position the Sheet

**User Story:** As a report administrator, I want the "Updated Target Ratios" sheet created and placed first in the spreadsheet, so that it is immediately visible when the file is opened.

#### Acceptance Criteria

1. WHEN `generateUpdatedTargetRatiosSheet` is called, THE Sheet_Generator SHALL create a new sheet named "Updated Target Ratios" in the active Spreadsheet.
2. WHEN the Target_Ratios_Sheet is created, THE Sheet_Generator SHALL move the Target_Ratios_Sheet to position 1 (the first tab) in the Spreadsheet.
3. IF a sheet named "Updated Target Ratios" already exists in the Spreadsheet, THEN THE Sheet_Generator SHALL delete the existing sheet before creating a new one.

---

### Requirement 2: Header Rows (Rows 1 and 2)

**User Story:** As a report reader, I want the ratio policy statements displayed prominently at the top of the sheet, so that staffing rules are immediately clear.

#### Acceptance Criteria

1. WHEN the Target_Ratios_Sheet is created, THE Sheet_Generator SHALL merge cells A1:G1 and set the cell value to "1:15 students for Elementary- 1 Co- Teacher".
2. WHEN the Target_Ratios_Sheet is created, THE Sheet_Generator SHALL apply font size 18 and bold formatting to the merged A1:G1 cell.
3. WHEN the Target_Ratios_Sheet is created, THE Sheet_Generator SHALL merge cells A2:G2 and set the cell value to "Elementary Only: Every 30 students- 1 IA".
4. WHEN the Target_Ratios_Sheet is created, THE Sheet_Generator SHALL apply font size 18 and bold formatting to the merged A2:G2 cell.

---

### Requirement 3: Column Header Row (Row 4)

**User Story:** As a report reader, I want labeled column headers in row 4, so that I can identify what each data column represents.

#### Acceptance Criteria

1. WHEN the Target_Ratios_Sheet is created, THE Sheet_Generator SHALL write the values "Campus", "Numbers", "Teachers", "1/15", "IAs", "1/30", "Total SE" into cells A4:G4 respectively.
2. WHEN the Target_Ratios_Sheet is created, THE Sheet_Generator SHALL apply horizontal center alignment to all cells in B4:G4.

---

### Requirement 4: Campus Name Column (Column A, Rows 5–13)

**User Story:** As a report reader, I want campus names listed in column A, so that each data row is clearly identified.

#### Acceptance Criteria

1. WHEN the Target_Ratios_Sheet is created, THE Sheet_Generator SHALL write the following campus names into cells A5 through A13 in order: "Boone*", "Cable", "Forester*", "Galm", "Helotes", "Howsman", "Kuentz*", "Los Reyes", "McDermott*".

---

### Requirement 5: Student Count Formulas (Column B, Rows 5–13)

**User Story:** As a report administrator, I want column B to pull live student counts from each campus sheet, so that the ratios always reflect current data.

#### Acceptance Criteria

1. WHEN the Target_Ratios_Sheet is created, THE Sheet_Generator SHALL write the following `=count()` formulas into column B:
   - B5: `=count('Boone 125'!B2:B)`
   - B6: `=count('Cable 101'!B2:B)`
   - B7: `=count('Forester 141'!B2:B)`
   - B8: `=count('Galm 144'!B2:B)`
   - B9: `=count('Helotes 104'!B2:B)`
   - B10: `=count('Howsman 119'!B2:B)`
   - B11: `=count('Kuentz 191'!B2:B)`
   - B12: `=count('Los Reyes 236'!B2:B)`
   - B13: `=count('McDermott 158'!B2:B)`
2. IF a referenced Campus_Sheet does not exist in the Spreadsheet, THEN THE Sheet_Generator SHALL still write the formula and allow Google Sheets to display its native error indicator.

---

### Requirement 6: Co-Teacher Ratio Formulas (Column D, Rows 5–13)

**User Story:** As a report administrator, I want column D to calculate the number of co-teachers needed at the 1:15 ratio, so that staffing needs are computed automatically.

#### Acceptance Criteria

1. WHEN the Target_Ratios_Sheet is created, THE Sheet_Generator SHALL write a formula `=B{n}/15` into each cell D5 through D13, where `{n}` is the corresponding row number.

---

### Requirement 7: IA Ratio Formulas (Column F, Rows 5–13)

**User Story:** As a report administrator, I want column F to calculate the number of IAs needed at the 1:30 ratio, so that IA staffing needs are computed automatically.

#### Acceptance Criteria

1. WHEN the Target_Ratios_Sheet is created, THE Sheet_Generator SHALL write a formula `=B{n}/30` into each cell F5 through F13, where `{n}` is the corresponding row number.

---

### Requirement 8: GAS Compatibility

**User Story:** As a developer, I want the new function to follow the same Google Apps Script patterns as the existing codebase, so that it integrates cleanly and can be maintained consistently.

#### Acceptance Criteria

1. THE Sheet_Generator SHALL use only Google Apps Script built-in services (`SpreadsheetApp`, `Sheet`, `Range`) with no external dependencies.
2. THE Sheet_Generator SHALL be exported via the existing `module.exports` block (guarded by `typeof module !== "undefined"`) so that it is available for Jest unit tests.

---

### Requirement 9: Total SE Column (Column G, Rows 5–13)

**User Story:** As a report administrator, I want column G to show the total number of students per campus before any filtering is applied, so that I can compare raw enrollment against the filtered counts used for ratio calculations.

#### Acceptance Criteria

1. WHEN `generateUpdatedTargetRatiosSheet` is called, THE Sheet_Generator SHALL read each campus sheet's column B starting from row 2 (skipping the header row).
2. THE Sheet_Generator SHALL count the non-empty values in that column range for each campus.
3. THE Sheet_Generator SHALL write the resulting Total_SE_Count as a static numeric value into the corresponding G cell (G5 for Boone 125, G6 for Cable 101, G7 for Forester 141, G8 for Galm 144, G9 for Helotes 104, G10 for Howsman 119, G11 for Kuentz 191, G12 for Los Reyes 236, G13 for McDermott 158).
4. IF a referenced Campus_Sheet does not exist, THEN THE Sheet_Generator SHALL write 0 into the corresponding G cell.
5. THE Sheet_Generator SHALL derive the Total_SE_Count BEFORE any filtering (such as that performed by `filterAndCleanData`) is applied.

---

### Requirement 10: Integration with generateCoTeachReport

**User Story:** As a report administrator, I want the "Updated Target Ratios" sheet to be generated automatically as part of the monthly co-teach report workflow, so that I don't have to run it manually.

#### Acceptance Criteria

1. WHEN `generateCoTeachReport` executes successfully past the campus data processing step (step 3), THE function SHALL call `generateUpdatedTargetRatiosSheet()` before determining missing campuses (step 4).
2. THE call to `generateUpdatedTargetRatiosSheet()` SHALL operate on the same spreadsheet that `generateCoTeachReport` created via `createReportFile`.
