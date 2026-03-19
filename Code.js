// Configuration constants
const DRIVE_FOLDER_ID = "17h5-BRQe36xdXF39Msg26iTjVfwt86B3";
const GMAIL_LABEL     = "my-se-student-cy-list---active-se-students ";
const RECIPIENT_EMAIL = "alvaro.gomez@nisd.net";
const INST_SET_COL    = 7;   // column H, 0-based
const VALID_INST_SETS = new Set(["40", "41", "42"]);
const COL_RPT_SORT    = 20;  // column U, 0-based
const COL_COUNT_STU   = 21;  // column V, 0-based

const CAMPUS_LIST = [
  "Boone 125",
  "Cable 101",
  "Forester 141",
  "Galm 144",
  "Helotes 104",
  "Howsman 119",
  "Kuentz 191",
  "Los_Reyes 236",
  "McDermott 158"
];

const CAMPUS_CONFIG = [
  { displayName: "Boone*",     sheetName: "Boone 125",     row: 5  },
  { displayName: "Cable",      sheetName: "Cable 101",     row: 6  },
  { displayName: "Forester*",  sheetName: "Forester 141",  row: 7  },
  { displayName: "Galm",       sheetName: "Galm 144",      row: 8  },
  { displayName: "Helotes",    sheetName: "Helotes 104",   row: 9  },
  { displayName: "Howsman",    sheetName: "Howsman 119",   row: 10 },
  { displayName: "Kuentz*",    sheetName: "Kuentz 191",    row: 11 },
  { displayName: "Los Reyes",  sheetName: "Los_Reyes 236", row: 12 },
  { displayName: "McDermott*", sheetName: "McDermott 158", row: 13 },
];

/**
 * Parses raw TSV (tab-separated values) text into a 2D array of strings.
 * Despite the .csv extension, Cognos exports are tab-delimited.
 * Handles both CRLF and LF line endings. Trailing empty lines are ignored.
 *
 * @param {string} tsvText - Raw TSV text
 * @returns {string[][]} rows × columns
 */
function parseTsv(tsvText) {
  if (!tsvText) return [];
  // Normalize CRLF to LF, then split on LF
  const lines = tsvText.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  // Drop trailing empty lines
  let end = lines.length;
  while (end > 0 && lines[end - 1] === "") end--;
  return lines.slice(0, end).map(line => parseTsvLine(line));
}

/**
 * Parses a single TSV line, handling RFC-4180-style quoted fields.
 * A quoted field starts and ends with a double-quote; internal double-quotes
 * are escaped as "". Tabs inside quoted fields are treated as literal content.
 *
 * @param {string} line - A single line of TSV text (no newline characters)
 * @returns {string[]} Array of field values
 */
function parseTsvLine(line) {
  const fields = [];
  let i = 0;
  while (i <= line.length) {
    if (i === line.length) {
      // Trailing tab produced an empty field
      fields.push("");
      break;
    }
    if (line[i] === '"') {
      // Quoted field: consume until closing unescaped quote
      let field = "";
      i++; // skip opening quote
      while (i < line.length) {
        if (line[i] === '"') {
          if (line[i + 1] === '"') {
            field += '"';
            i += 2; // escaped quote
          } else {
            i++; // skip closing quote
            break;
          }
        } else {
          field += line[i++];
        }
      }
      fields.push(field);
      i++; // skip tab separator (or move past end)
    } else {
      // Unquoted field: read until next tab
      const tabIdx = line.indexOf("\t", i);
      if (tabIdx === -1) {
        fields.push(line.slice(i));
        break;
      } else {
        fields.push(line.slice(i, tabIdx));
        i = tabIdx + 1;
      }
    }
  }
  return fields;
}

/**
 * Derives the canonical Campus_Name from a CSV attachment filename.
 * Extracts the Campus_Word (text before the first hyphen, trimmed) and
 * case-insensitively matches it against the leading word of each CAMPUS_LIST entry.
 *
 * @param {string} filename - CSV attachment filename
 * @returns {string|null} Canonical Campus_Name, or null if no match
 */
function deriveCampusName(filename) {
  if (!filename) return null;
  const hyphenIndex = filename.indexOf("-");
  const campusWord = (hyphenIndex === -1 ? filename : filename.slice(0, hyphenIndex)).trim().toLowerCase();
  if (!campusWord) return null;
  for (const entry of CAMPUS_LIST) {
    const leadingWord = entry.split(" ")[0].toLowerCase();
    if (campusWord === leadingWord) return entry;
  }
  return null;
}

/**
 * Filters rows by Inst Set column (H, index 7) and removes columns U and V
 * (indices 20 and 21). Always keeps the header row.
 *
 * @param {string[][]} rows - Parsed TSV rows (header + data)
 * @returns {string[][]} Header row + matching data rows, with columns 20 and 21 removed
 */
function filterAndCleanData(rows) {
  if (!rows || rows.length === 0) return [];

  const header = rows[0];
  const dataRows = rows.slice(1);

  // Filter data rows: keep only rows where column H is in VALID_INST_SETS
  // Trim whitespace before comparing to handle any padding in the exported data
  const filteredRows = dataRows.filter(row => VALID_INST_SETS.has((row[INST_SET_COL] || "").trim()));

  // Remove columns at COL_RPT_SORT (20) and COL_COUNT_STU (21) from every row
  const colsToRemove = new Set([COL_RPT_SORT, COL_COUNT_STU]);
  const removeColumns = row => row.filter((_, i) => !colsToRemove.has(i));

  const cleaned = [header, ...filteredRows].map(removeColumns);

  // Normalize all rows to the same column count (header determines width)
  // setValues requires a perfectly rectangular array
  const width = cleaned[0].length;
  return cleaned.map(row => {
    if (row.length === width) return row;
    if (row.length > width) return row.slice(0, width);
    return [...row, ...Array(width - row.length).fill("")];
  });
}

/**
 * Creates a new Google Sheets file in the Drive folder, pre-creates all 9 campus
 * sheets from CAMPUS_LIST, and removes the default blank sheet.
 *
 * @param {string} monthName - Full English month name (e.g. "November")
 * @returns {GoogleAppsScript.Spreadsheet.Spreadsheet} The created Spreadsheet object
 */
function createReportFile(monthName) {
  const fileName = monthName + " CoTeach Numbers";
  const spreadsheet = SpreadsheetApp.create(fileName);

  // Move the file to the designated Drive folder
  const file = DriveApp.getFileById(spreadsheet.getId());
  DriveApp.getFolderById(DRIVE_FOLDER_ID).addFile(file);
  DriveApp.getRootFolder().removeFile(file);

  // Pre-create all campus sheets
  for (const campusName of CAMPUS_LIST) {
    spreadsheet.insertSheet(campusName);
  }

  // Delete any sheets not in CAMPUS_LIST (i.e. the default blank sheet)
  const campusSet = new Set(CAMPUS_LIST);
  const sheetsToDelete = spreadsheet.getSheets().filter(s => !campusSet.has(s.getName()));
  for (const sheet of sheetsToDelete) {
    spreadsheet.deleteSheet(sheet);
  }

  return spreadsheet;
}

/**
 * Writes a 2D array to a sheet starting at cell A1.
 *
 * @param {GoogleAppsScript.Spreadsheet.Sheet} sheet - The target GAS Sheet object
 * @param {string[][]} data - 2D array of strings (header row + data rows)
 */
function writeToSheet(sheet, data) {
  if (!data || data.length === 0) return;
  sheet.getRange(1, 1, data.length, data[0].length).setValues(data);
}

/**
 * Formats a Date as "YYYY/MM/DD" for use in Gmail search query tokens.
 *
 * @param {Date} date
 * @returns {string}
 */
function formatDateForQuery(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}/${m}/${d}`;
}

/**
 * Searches Gmail for Cognos notification emails received on the trigger date
 * that carry at least one CSV attachment.
 *
 * @param {Date} triggerDate - The calendar date to search within
 * @returns {GoogleAppsScript.Gmail.GmailMessage[]} Messages with CSV attachments (empty if none)
 */
function fetchCognosEmails(triggerDate) {
  // Build after/before tokens bounding the single calendar day
  const afterDate = new Date(triggerDate);
  const beforeDate = new Date(triggerDate);
  beforeDate.setDate(beforeDate.getDate() + 1);

  const query = `label:"${GMAIL_LABEL}" after:${formatDateForQuery(afterDate)} before:${formatDateForQuery(beforeDate)}`;

  const threads = GmailApp.search(query);
  const messagesWithCsv = [];

  for (const thread of threads) {
    for (const message of thread.getMessages()) {
      const attachments = message.getAttachments();
      const hasCsv = attachments.some(a => a.getName().toLowerCase().endsWith(".csv"));
      if (hasCsv) {
        messagesWithCsv.push(message);
      }
    }
  }

  return messagesWithCsv;
}

/**
 * Composes the completion email body.
 * Extracted as a pure helper so it can be unit/property tested independently.
 *
 * @param {string} monthName - Full English month name (e.g. "November")
 * @param {string} fileUrl - URL of the created Report_File
 * @param {string[]} missingCampuses - Campus names with no data on the trigger date
 * @returns {string} HTML email body
 */
function buildEmailBody(monthName, fileUrl, missingCampuses) {
  const campusSection = missingCampuses.length === 0
    ? "<p>Overall status of the report: All available campus email data was processed successfully.</p>"
    : "<p>NOTE: The following campuses were missing emails so their data sheets are blank:</p><ul>"
      + missingCampuses.map(c => `<li>${c}</li>`).join("")
      + "</ul>";

  return `<p>The CoTeach Numbers report for ${monthName} is available now.</p>`
    + `<p>View the report at the following link: <a href="${fileUrl}">${fileUrl}</a></p>`
    + campusSection;
}

/**
 * Composes and sends the completion email to RECIPIENT_EMAIL.
 *
 * @param {string} monthName - Full English month name (e.g. "November")
 * @param {string} fileUrl - URL of the created Report_File
 * @param {string[]} missingCampuses - Campus names with no data on the trigger date
 */
function sendCompletionEmail(monthName, fileUrl, missingCampuses) {
  const subject = `CoTeach Numbers Report — ${monthName}`;
  const body = buildEmailBody(monthName, fileUrl, missingCampuses);
  try {
    MailApp.sendEmail({
      to: RECIPIENT_EMAIL,
      subject: subject,
      htmlBody: body
    });
  } catch (e) {
    console.error("Failed to send completion email:", e);
  }
}

/**
 * Main entry point invoked by the monthly time-based trigger.
 * Orchestrates the full pipeline: fetch emails → create report file →
 * process attachments → send completion email.
 */
function generateCoTeachReport() {
  const triggerDate = new Date();
  const monthName = triggerDate.toLocaleString("en-US", { month: "long" });

  // 1. Fetch emails — terminate early if none found
  const messages = fetchCognosEmails(triggerDate);
  if (messages.length === 0) {
    console.log(`No Cognos emails found for ${monthName} (${triggerDate.toDateString()}). Terminated creating this month's report.`);
    return;
  }

  // 2. Create the report file — terminate on failure
  let spreadsheet;
  try {
    spreadsheet = createReportFile(monthName);
    console.log(`✅ Google Sheet file created: ${spreadsheet.getName()}`);
  } catch (e) {
    console.error("❌ Failed to create the Google Sheet file:", e);
    return;
  }

  // 3. Process each message and its attachments
  const processedCampuses = [];
  const skippedFiles = [];
  const unfilteredCounts = {};  // campusName → total row count before filtering

  for (const message of messages) {
    const attachments = message.getAttachments();
    for (const attachment of attachments) {
      const filename = attachment.getName();
      if (!filename.toLowerCase().endsWith(".csv")) continue;

      try {
        // Parse TSV content
        const tsvText = attachment.getDataAsString("UTF-16");
        const rows = parseTsv(tsvText);

        // Diagnostic: log first data row's Inst Set value to verify column alignment
        if (rows.length > 1) {
          console.log(`Information from the attached Cognos report in Gmail for ${filename} — row count: ${rows.length - 1}, sample Inst Set value: "${rows[1][INST_SET_COL]}" (col ${INST_SET_COL})`);
        }

        // Derive campus name from filename
        const campusName = deriveCampusName(filename);
        if (!campusName) {
          console.warn(`No campus match for filename: "${filename}". Skipping.`);
          skippedFiles.push(filename);
          continue;
        }

        // Track unfiltered row count (all data rows before filtering)
        unfilteredCounts[campusName] = rows.length - 1;  // exclude header

        // Filter and clean data
        const cleanedData = filterAndCleanData(rows);

        // Write to the campus sheet (skip if no data rows after filtering)
        const dataRowCount = cleanedData.length - 1; // exclude header
        if (cleanedData.length > 1) {
          const sheet = spreadsheet.getSheetByName(campusName);
          writeToSheet(sheet, cleanedData);
        }
        console.log(`This month's Google Sheet's ${campusName} tab status: wrote ${dataRowCount} student row(s).`);

        if (!processedCampuses.includes(campusName)) {
          processedCampuses.push(campusName);
        }
      } catch (e) {
        console.error(`Error processing attachment "${filename}":`, e);
        skippedFiles.push(filename);
      }
    }
  }

  // 3.5. Generate the "Updated Target Ratios" sheet (operates on the same spreadsheet)
  generateUpdatedTargetRatiosSheet(spreadsheet, unfilteredCounts);

  // 4. Determine missing campuses
  const missingCampuses = CAMPUS_LIST.filter(c => !processedCampuses.includes(c));

  // Log missing campuses
  for (const campus of missingCampuses) {
    console.log(`Missing campus (no attachment received): ${campus}`);
  }

  // 5. Log completion summary
  console.log(
    `Completion summary — processed: ${processedCampuses.length} campus(es), ` +
    `missing: ${missingCampuses.length}, skipped files: ${skippedFiles.length}.`
  );
  if (skippedFiles.length > 0) {
    console.log(`Skipped files: ${skippedFiles.join(", ")}`);
  }

  // 6. Send completion email
  sendCompletionEmail(monthName, spreadsheet.getUrl(), missingCampuses);
}

/**
 * Creates (or recreates) the "Updated Target Ratios" sheet as the first tab
 * in the active spreadsheet, populated with campus counts and staffing ratios.
 */
function generateUpdatedTargetRatiosSheet(ss, unfilteredCounts) {
  if (!ss) {
    ss = SpreadsheetApp.getActiveSpreadsheet();
  }
  unfilteredCounts = unfilteredCounts || {};

  // Delete existing sheet if present
  var existing = ss.getSheetByName("Updated Target Ratios");
  if (existing) {
    ss.deleteSheet(existing);
  }

  // Insert new sheet at position 0 (first tab)
  var sheet = ss.insertSheet("Updated Target Ratios", 0);

  // Header row 1: merge A1:G1, set value, font size 18, bold
  var header1 = sheet.getRange("A1:G1");
  header1.merge();
  header1.setValue("1:15 students for Elementary- 1 Co- Teacher");
  header1.setFontSize(18);
  header1.setFontWeight("bold");
  header1.setHorizontalAlignment("center");

  // Header row 2: merge A2:G2, set value, font size 18, bold
  var header2 = sheet.getRange("A2:G2");
  header2.merge();
  header2.setValue("Elementary Only: Every 30 students- 1 IA");
  header2.setFontSize(18);
  header2.setFontWeight("bold");
  header2.setHorizontalAlignment("center");

  // Column headers in row 4
  var headers = ["Campus", "Numbers", "Teachers", "1/15", "IAs", "1/30", "Total SE"];
  for (var i = 0; i < headers.length; i++) {
    sheet.getRange(4, i + 1).setValue(headers[i]);
  }
  // Center-align B4:G4
  sheet.getRange("B4:G4").setHorizontalAlignment("center");

  // Campus data rows (rows 5–13)
  for (var c = 0; c < CAMPUS_CONFIG.length; c++) {
    var entry = CAMPUS_CONFIG[c];

    // Column A: campus display name
    sheet.getRange(entry.row, 1).setValue(entry.displayName);

    // Column B: =count('<sheetName>'!B2:B) formula
    sheet.getRange(entry.row, 2).setFormula("=count('" + entry.sheetName + "'!B2:B)");

    // Column D: =Bn/15 co-teacher ratio formula
    sheet.getRange(entry.row, 4).setFormula("=B" + entry.row + "/15");

    // Column F: =Bn/30 IA ratio formula
    sheet.getRange(entry.row, 6).setFormula("=B" + entry.row + "/30");

    // Column G: Total SE — unfiltered student count (before Inst Set filtering)
    var totalSE = unfilteredCounts[entry.sheetName] || 0;
    sheet.getRange(entry.row, 7).setValue(totalSE);
  }
}

// Export for Jest (no-op in GAS environment)
if (typeof module !== "undefined") {
  module.exports = {
    parseTsv,
    parseTsvLine,
    deriveCampusName,
    filterAndCleanData,
    writeToSheet,
    formatDateForQuery,
    fetchCognosEmails,
    buildEmailBody,
    sendCompletionEmail,
    generateCoTeachReport,
    generateUpdatedTargetRatiosSheet,
    CAMPUS_LIST,
    CAMPUS_CONFIG,
  };
}
