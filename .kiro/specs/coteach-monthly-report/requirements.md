# Requirements Document

## Introduction

An unbound Google Apps Script that automates monthly report generation for a Special Education Area Coordinator's assigned campus's CoTeach program. When triggered (monthly), the script retrieves CSV attachments from labeled Gmail messages, filters and processes student data per campus, and writes the results into a newly created Google Sheets file organized by campus tabs. After processing, the script sends a completion email with a link to the created file.

## Glossary

- **Script**: The Google Apps Script that orchestrates the monthly report generation.
- **Report_File**: The Google Sheets spreadsheet created each month to hold campus data.
- **Campus_Sheet**: An individual sheet (tab) inside the Report_File, named after a campus.
- **Gmail_Label**: The Gmail label applied to Cognos notification emails: "A new version of My SE Student CY List - Active SE Students is available".
- **Cognos_Email**: An email received on the trigger date that carries the Gmail_Label and contains a CSV attachment. A total of nine emails will be sent, one for each campus.
- **CSV_Attachment**: A CSV file attached to a Cognos_Email whose filename starts with a campus word followed by a hyphen (e.g., "Cable - My SE Student CY List - Active SE Students.csv").
- **Campus_Word**: The portion of a CSV_Attachment filename before the first hyphen, trimmed of whitespace (e.g., "Cable" from "Cable - My SE Student CY List - Active SE Students.csv").
- **Campus_Name**: The full campus identifier from the Campus_List that corresponds to a Campus_Word (e.g., "Cable 101").
- **Inst Set**: Column H in the CSV data (header: "Inst Set"); used to filter eligible student rows.
- **Campus_List**: The fixed list of nine campuses the Script supports.
- **Drive_Folder**: The Google Drive folder named "CoTeach Numbers" with folder ID "17h5-BRQe36xdXF39Msg26iTjVfwt86B3" where Report_Files are saved.
- **Completion_Email**: The summary email sent to alvaro.gomez@nisd.net after all processing is complete.
- **Missing_Campus**: A campus in the Campus_List for which no CSV_Attachment was received on the trigger date.

## Requirements

### Requirement 1: Monthly Report File Creation

**User Story:** As a Special Education coordinator, I want a new Google Sheets file created each month in the designated Drive folder, so that each month's CoTeach data is stored in its own file in a known location.

#### Acceptance Criteria

1. WHEN the Script is triggered, THE Script SHALL create a new Google Sheets file inside the Drive_Folder.
2. WHEN the Script creates the Report_File, THE Script SHALL name it using the pattern "[Month Name] CoTeach Numbers" where [Month Name] is the full English name of the month in which the Script is triggered (e.g., "November CoTeach Numbers").
3. THE Script SHALL create exactly 9 Campus_Sheets inside the Report_File, one for each campus in the Campus_List.
4. THE Script SHALL name each Campus_Sheet with its corresponding campus name from the Campus_List:
   - Boone 125
   - Cable 101
   - Forester 141
   - Galm 144
   - Helotes 104
   - Howsman 119
   - Kuentz 191
   - Los Reyes 236
   - McDermott 158
5. WHEN the Report_File is created, THE Script SHALL remove any default blank sheets that are not part of the Campus_List.

### Requirement 2: Gmail Label-Based Email Retrieval

**User Story:** As a Special Education coordinator, I want the script to automatically find the correct Cognos emails, so that I don't have to manually locate or forward attachments.

#### Acceptance Criteria

1. WHEN the Script is triggered, THE Script SHALL search Gmail for threads carrying the Gmail_Label that contain messages received on the same calendar date as the trigger date.
2. WHEN searching Gmail, THE Script SHALL use the label name "A new version of My SE Student CY List - Active SE Students is available" to identify Cognos_Emails.
3. IF no Cognos_Emails are found for the trigger date, THEN THE Script SHALL log a descriptive message and terminate without creating a Report_File.
4. THE Script SHALL retrieve all CSV_Attachments from all matching Cognos_Emails found for the trigger date.

### Requirement 3: Campus Name Derivation from CSV Filename

**User Story:** As a Special Education coordinator, I want each CSV file to be automatically associated with the correct campus, so that data lands on the right sheet without manual mapping.

#### Acceptance Criteria

1. WHEN processing a CSV_Attachment, THE Script SHALL derive the Campus_Word by extracting the portion of the filename before the first hyphen character and trimming surrounding whitespace.
2. THE Script SHALL match the Campus_Word against the Campus_List in a case-insensitive manner, comparing the Campus_Word to the leading word of each campus entry (e.g., "cable" matches "Cable 101").
3. IF a CSV_Attachment filename does not match any campus in the Campus_List, THEN THE Script SHALL log a warning identifying the unmatched filename and skip that attachment.

### Requirement 4: CSV Data Filtering

**User Story:** As a Special Education coordinator, I want only CoTeach-eligible students included in the report, so that the sheets reflect accurate program enrollment.

#### Acceptance Criteria

1. WHEN processing CSV data for a campus, THE Script SHALL retain only rows where the value in column H ("Inst Set") is 40, 41, or 42.
2. WHEN processing CSV data for a campus, THE Script SHALL remove column U (labeled "Rpt Sort") from the data.
3. WHEN processing CSV data for a campus, THE Script SHALL remove column V (labeled "Count(Student Id)") from the data.
4. THE Script SHALL apply column filtering after row filtering so that column indices are resolved against the original CSV column layout.
5. IF a CSV_Attachment contains no rows matching the "Inst Set" filter, THEN THE Script SHALL write only the header row to the corresponding Campus_Sheet and log a message indicating zero eligible students were found for that campus.

### Requirement 5: Data Writing to Campus Sheets

**User Story:** As a Special Education coordinator, I want each campus's filtered data written to its dedicated sheet, so that I can review per-campus enrollment at a glance.

#### Acceptance Criteria

1. WHEN writing data to a Campus_Sheet, THE Script SHALL write the header row as the first row of the sheet.
2. WHEN writing data to a Campus_Sheet, THE Script SHALL write all filtered student rows below the header row, starting at row 2.
3. THE Script SHALL write data for all campuses for which a CSV_Attachment was received to their respective Campus_Sheets within the same Report_File.
4. WHEN all data has been written, THE Script SHALL log the name of the created Report_File and the row counts written per campus.

### Requirement 6: Partial Email Delivery Handling

**User Story:** As a Special Education coordinator, I want the report to be created even when only some campus emails arrive on the trigger date, so that available data is not lost while missing campuses are clearly identified.

#### Acceptance Criteria

1. WHEN the Script is triggered and at least one Cognos_Email is found, THE Script SHALL create the Report_File and write data for all campuses for which CSV_Attachments were received.
2. WHEN a campus in the Campus_List has no corresponding CSV_Attachment on the trigger date, THE Script SHALL treat that campus as a Missing_Campus.
3. WHEN a Missing_Campus is identified, THE Script SHALL leave that campus's Campus_Sheet empty (header row only) and log the campus name as missing.
4. THE Script SHALL compile a list of all Missing_Campuses after processing all received CSV_Attachments.

### Requirement 7: Completion Email

**User Story:** As a Special Education coordinator, I want to receive an email after the script runs, so that I know the report is ready and can immediately access it.

#### Acceptance Criteria

1. WHEN all processing is complete and a Report_File has been created, THE Script SHALL send a Completion_Email to alvaro.gomez@nisd.net.
2. THE Completion_Email SHALL include a message stating that the CoTeach Numbers report was run for the current month.
3. THE Completion_Email SHALL include the URL of the created Report_File as a clickable link.
4. IF there are no Missing_Campuses, THEN THE Completion_Email SHALL indicate that all campuses were processed successfully.
5. IF there are one or more Missing_Campuses, THEN THE Completion_Email SHALL list each Missing_Campus by name and indicate that those campuses had no data on the trigger date.

### Requirement 8: Error Handling and Logging

**User Story:** As a Special Education coordinator, I want the script to log meaningful messages when something goes wrong, so that I can diagnose issues without reading raw code.

#### Acceptance Criteria

1. IF the Script encounters an error while creating the Report_File, THEN THE Script SHALL log the error message and terminate.
2. IF the Script encounters an error while parsing a CSV_Attachment, THEN THE Script SHALL log the filename and error message, skip that attachment, and continue processing remaining attachments.
3. IF the Script encounters an error while writing data to a Campus_Sheet, THEN THE Script SHALL log the campus name and error message and continue processing remaining campuses.
4. THE Script SHALL log a completion summary after all campuses have been processed, including the total number of campuses written and any campuses that were skipped or missing.
