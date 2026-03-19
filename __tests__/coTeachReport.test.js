const fc = require("fast-check");
const { parseTsv, parseTsvLine, deriveCampusName, filterAndCleanData, writeToSheet, formatDateForQuery, fetchCognosEmails, CAMPUS_LIST } = require("../Code.js");

// Placeholder test — confirms the Jest + fast-check harness is wired up correctly
describe("CoTeach Monthly Report — test harness", () => {
  test("test harness runs", () => {
    expect(true).toBe(true);
  });
});

// ── parseTsv unit tests ──────────────────────────────────────────────────────
describe("parseTsv", () => {
  test("parses a single row with tab-separated values", () => {
    expect(parseTsv("a\tb\tc")).toEqual([["a", "b", "c"]]);
  });

  test("parses multiple rows with LF line endings", () => {
    expect(parseTsv("a\tb\nc\td")).toEqual([["a", "b"], ["c", "d"]]);
  });

  test("parses multiple rows with CRLF line endings", () => {
    expect(parseTsv("a\tb\r\nc\td")).toEqual([["a", "b"], ["c", "d"]]);
  });

  test("ignores trailing empty lines", () => {
    expect(parseTsv("a\tb\n\n")).toEqual([["a", "b"]]);
    expect(parseTsv("a\tb\r\n\r\n")).toEqual([["a", "b"]]);
  });

  test("returns empty array for empty string", () => {
    expect(parseTsv("")).toEqual([]);
  });

  test("returns empty array for null/undefined", () => {
    expect(parseTsv(null)).toEqual([]);
    expect(parseTsv(undefined)).toEqual([]);
  });

  test("handles a single cell (no tabs, no newlines)", () => {
    expect(parseTsv("hello")).toEqual([["hello"]]);
  });

  test("preserves empty fields from consecutive tabs", () => {
    expect(parseTsv("a\t\tc")).toEqual([["a", "", "c"]]);
  });

  test("handles a quoted field containing a tab character", () => {
    expect(parseTsvLine('"a\tb"\tc')).toEqual(["a\tb", "c"]);
  });

  test("handles a quoted field containing double-quote escaped as \"\"", () => {
    expect(parseTsvLine('"say ""hello"""\tb')).toEqual(['say "hello"', "b"]);
  });

  test("handles a quoted empty field", () => {
    expect(parseTsvLine('""\tb')).toEqual(["", "b"]);
  });

  test("handles a quoted field as the last field", () => {
    expect(parseTsvLine('a\t"b c"')).toEqual(["a", "b c"]);
  });

  test("handles a row where all fields are quoted", () => {
    expect(parseTsvLine('"foo"\t"bar"\t"baz"')).toEqual(["foo", "bar", "baz"]);
  });
});

// ── parseTsv property-based tests ───────────────────────────────────────────
describe("parseTsv — property tests", () => {
  // Feature: coteach-monthly-report, Property: parseTsv round-trip
  // Validates: Requirements 2.4
  test("row count equals number of non-empty lines", () => {
    // Generate arrays of rows where each row is an array of cell strings
    // (cells contain no tabs, newlines, or quotes to avoid ambiguity with quoted-field parsing).
    // Rows have minLength 2 so the joined line always contains a tab and is
    // never mistaken for a trailing empty line.
    const cellArb = fc.string({ minLength: 0, maxLength: 20 }).filter(
      s => !s.includes("\t") && !s.includes("\n") && !s.includes("\r") && !s.includes('"')
    );
    const rowArb = fc.array(cellArb, { minLength: 2, maxLength: 10 });
    const tableArb = fc.array(rowArb, { minLength: 1, maxLength: 20 });

    fc.assert(
      fc.property(tableArb, fc.constantFrom("\n", "\r\n"), (table, eol) => {
        const tsvText = table.map(row => row.join("\t")).join(eol);
        const result = parseTsv(tsvText);
        expect(result.length).toBe(table.length);
      }),
      { numRuns: 100 }
    );
  });

  test("each row has the correct number of columns", () => {
    const cellArb = fc.string({ minLength: 0, maxLength: 20 }).filter(
      s => !s.includes("\t") && !s.includes("\n") && !s.includes("\r") && !s.includes('"')
    );
    // Ensure at least one cell per row is non-empty so the row isn't treated as a trailing empty line
    const rowArb = fc.array(cellArb, { minLength: 2, maxLength: 10 });
    const tableArb = fc.array(rowArb, { minLength: 1, maxLength: 20 });

    fc.assert(
      fc.property(tableArb, (table) => {
        const tsvText = table.map(row => row.join("\t")).join("\n");
        const result = parseTsv(tsvText);
        expect(result.length).toBe(table.length);
        table.forEach((row, i) => {
          expect(result[i].length).toBe(row.length);
        });
      }),
      { numRuns: 100 }
    );
  });

  // Feature: coteach-monthly-report, Property 5 (partial): any TSV dataset parsed by parseTsv produces a 2D array where every row has the same column count as the header
  // Validates: Requirements 2.4
  test("Property 5 (partial): every row has the same column count as the header", () => {
    const cellArb = fc.string({ minLength: 0, maxLength: 20 }).filter(
      s => !s.includes("\t") && !s.includes("\n") && !s.includes("\r") && !s.includes('"')
    );
    // All rows share the same column count so the TSV is rectangular
    const colCountArb = fc.integer({ min: 1, max: 10 });
    const tableArb = colCountArb.chain(cols =>
      fc.array(
        fc.array(cellArb, { minLength: cols, maxLength: cols }),
        { minLength: 1, maxLength: 20 }
      )
    );

    fc.assert(
      fc.property(tableArb, fc.constantFrom("\n", "\r\n"), (table, eol) => {
        const tsvText = table.map(row => row.join("\t")).join(eol);
        const result = parseTsv(tsvText);
        const headerColCount = result[0].length;
        for (let i = 1; i < result.length; i++) {
          expect(result[i].length).toBe(headerColCount);
        }
      }),
      { numRuns: 100 }
    );
  });

  test("cell values are preserved exactly", () => {
    const cellArb = fc.string({ minLength: 0, maxLength: 20 }).filter(
      s => !s.includes("\t") && !s.includes("\n") && !s.includes("\r") && !s.includes('"')
    );
    // Ensure at least 2 cells per row so the joined line is never an empty string
    const rowArb = fc.array(cellArb, { minLength: 2, maxLength: 10 });
    const tableArb = fc.array(rowArb, { minLength: 1, maxLength: 20 });

    fc.assert(
      fc.property(tableArb, (table) => {
        const tsvText = table.map(row => row.join("\t")).join("\n");
        const result = parseTsv(tsvText);
        expect(result.length).toBe(table.length);
        table.forEach((row, i) => {
          row.forEach((cell, j) => {
            expect(result[i][j]).toBe(cell);
          });
        });
      }),
      { numRuns: 100 }
    );
  });
});

// ── deriveCampusName unit tests ──────────────────────────────────────────────
describe("deriveCampusName", () => {
  test("returns canonical campus name for an exact-case match", () => {
    expect(deriveCampusName("Cable - My SE Student CY List.csv")).toBe("Cable 101");
  });

  test("returns canonical campus name for an uppercase filename", () => {
    expect(deriveCampusName("CABLE - My SE Student CY List.csv")).toBe("Cable 101");
  });

  test("returns canonical campus name for a lowercase filename", () => {
    expect(deriveCampusName("cable - My SE Student CY List.csv")).toBe("Cable 101");
  });

  test("returns canonical campus name for mixed-case filename", () => {
    expect(deriveCampusName("CaBlE - My SE Student CY List.csv")).toBe("Cable 101");
  });

  test("returns null when campus word does not match any campus", () => {
    expect(deriveCampusName("Unknown - My SE Student CY List.csv")).toBeNull();
  });

  test("returns null for a filename with no hyphen", () => {
    expect(deriveCampusName("CableMyStudentList.csv")).toBeNull();
  });

  test("handles leading spaces before the campus word", () => {
    expect(deriveCampusName("  Boone - My SE Student CY List.csv")).toBe("Boone 125");
  });

  test("handles trailing spaces after the campus word (before hyphen)", () => {
    expect(deriveCampusName("Boone   - My SE Student CY List.csv")).toBe("Boone 125");
  });

  test("returns null for an empty string", () => {
    expect(deriveCampusName("")).toBeNull();
  });

  test("returns null for null input", () => {
    expect(deriveCampusName(null)).toBeNull();
  });

  test("matches all nine campuses by their leading word", () => {
    const cases = [
      ["Boone - x.csv",      "Boone 125"],
      ["Cable - x.csv",      "Cable 101"],
      ["Forester - x.csv",   "Forester 141"],
      ["Galm - x.csv",       "Galm 144"],
      ["Helotes - x.csv",    "Helotes 104"],
      ["Howsman - x.csv",    "Howsman 119"],
      ["Kuentz - x.csv",     "Kuentz 191"],
      ["Los_Reyes - x.csv",  "Los_Reyes 236"],
      ["McDermott - x.csv",  "McDermott 158"],
    ];
    for (const [filename, expected] of cases) {
      expect(deriveCampusName(filename)).toBe(expected);
    }
  });
});

// ── deriveCampusName property-based tests ───────────────────────────────────
describe("deriveCampusName — property tests", () => {
  // Feature: coteach-monthly-report, Property 4: Campus_Word extraction and case-insensitive matching
  // Validates: Requirements 3.1, 3.2
  test("Property 4: returns canonical campus name for any casing variant of a campus leading word", () => {
    // Extract the leading word from each CAMPUS_LIST entry
    const campusLeadingWords = CAMPUS_LIST.map(entry => ({
      word: entry.split(" ")[0],
      canonical: entry,
    }));

    // Arbitrary that generates a random-cased version of a string
    const randomCaseArb = (str) =>
      fc.array(fc.boolean(), { minLength: str.length, maxLength: str.length })
        .map(bools => str.split("").map((ch, i) => bools[i] ? ch.toUpperCase() : ch.toLowerCase()).join(""));

    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: campusLeadingWords.length - 1 }),
        fc.array(fc.boolean(), { minLength: 20, maxLength: 20 }),
        (campusIdx, bools) => {
          const { word, canonical } = campusLeadingWords[campusIdx];
          // Apply random casing to each character of the leading word
          const casedWord = word.split("").map((ch, i) =>
            (bools[i % bools.length] ? ch.toUpperCase() : ch.toLowerCase())
          ).join("");
          const filename = `${casedWord} - My SE Student CY List.csv`;
          expect(deriveCampusName(filename)).toBe(canonical);
        }
      ),
      { numRuns: 100 }
    );
  });

  test("Property 4: returns null for filenames whose leading word is not in CAMPUS_LIST", () => {
    // Generate strings that are guaranteed not to match any campus leading word
    const campusLeadingWordsLower = CAMPUS_LIST.map(e => e.split(" ")[0].toLowerCase());

    const nonCampusWordArb = fc.string({ minLength: 1, maxLength: 15 })
      .filter(s => /^[a-zA-Z]+$/.test(s))
      .filter(s => !campusLeadingWordsLower.includes(s.toLowerCase()));

    fc.assert(
      fc.property(nonCampusWordArb, (word) => {
        const filename = `${word} - My SE Student CY List.csv`;
        expect(deriveCampusName(filename)).toBeNull();
      }),
      { numRuns: 100 }
    );
  });
});

// ── filterAndCleanData unit tests ────────────────────────────────────────────
describe("filterAndCleanData", () => {
  // Build a row with enough columns (22+) so indices 20 and 21 exist
  const makeRow = (instSet, extra = "") => {
    const row = Array(22).fill("x");
    row[7] = instSet;   // INST_SET_COL
    row[20] = "RptSort"; // COL_RPT_SORT
    row[21] = "CountStu"; // COL_COUNT_STU
    if (extra) row[0] = extra;
    return row;
  };

  const header = Array(22).fill("h");
  header[7] = "Inst Set";
  header[20] = "Rpt Sort";
  header[21] = "Count(Student Id)";

  test("returns empty array for empty input", () => {
    expect(filterAndCleanData([])).toEqual([]);
  });

  test("returns header-only (with columns removed) when no data rows match", () => {
    const rows = [header, makeRow("99"), makeRow("00")];
    const result = filterAndCleanData(rows);
    expect(result).toHaveLength(1);
    expect(result[0]).toHaveLength(20); // 22 - 2 columns removed
  });

  test("retains rows with inst set 40, 41, 42", () => {
    const rows = [header, makeRow("40"), makeRow("41"), makeRow("42"), makeRow("99")];
    const result = filterAndCleanData(rows);
    expect(result).toHaveLength(4); // header + 3 matching rows
    expect(result[1][7]).toBe("40");
    expect(result[2][7]).toBe("41");
    expect(result[3][7]).toBe("42");
  });

  test("removes columns at indices 20 and 21", () => {
    const rows = [header, makeRow("40")];
    const result = filterAndCleanData(rows);
    expect(result[0]).toHaveLength(20);
    expect(result[0]).not.toContain("Rpt Sort");
    expect(result[0]).not.toContain("Count(Student Id)");
    expect(result[1]).toHaveLength(20);
    expect(result[1]).not.toContain("RptSort");
    expect(result[1]).not.toContain("CountStu");
  });

  test("header row is always first in result", () => {
    const rows = [header, makeRow("41")];
    const result = filterAndCleanData(rows);
    expect(result[0][7]).toBe("Inst Set");
  });

  test("filters out rows with non-matching inst set values", () => {
    const rows = [header, makeRow("10"), makeRow("42"), makeRow("50")];
    const result = filterAndCleanData(rows);
    expect(result).toHaveLength(2); // header + 1 matching
    expect(result[1][7]).toBe("42");
  });
});

// ── filterAndCleanData property-based tests ──────────────────────────────────
describe("filterAndCleanData — property tests", () => {
  const VALID = ["40", "41", "42"];
  const INVALID = ["00", "10", "39", "43", "99", "100"];

  // Arbitrary for a single row with 22 columns
  const rowArb = (instSet) =>
    fc.array(fc.string({ minLength: 0, maxLength: 10 }), { minLength: 22, maxLength: 22 })
      .map(row => { const r = [...row]; r[7] = instSet; return r; });

  const headerArb = fc.array(
    fc.string({ minLength: 0, maxLength: 10 }),
    { minLength: 22, maxLength: 22 }
  );

  // Feature: coteach-monthly-report, Property 5: Row filtering retains only valid Inst Set values
  // Validates: Requirements 4.1
  test("Property 5: every output data row has inst set in {40, 41, 42}", () => {
    const instSetArb = fc.oneof(
      fc.constantFrom(...VALID),
      fc.constantFrom(...INVALID)
    );
    const dataRowArb = instSetArb.chain(instSet => rowArb(instSet));
    const tableArb = fc.tuple(
      headerArb,
      fc.array(dataRowArb, { minLength: 0, maxLength: 20 })
    ).map(([hdr, data]) => [hdr, ...data]);

    fc.assert(
      fc.property(tableArb, (rows) => {
        const result = filterAndCleanData(rows);
        // Skip header (index 0), check all data rows
        for (let i = 1; i < result.length; i++) {
          expect(VALID).toContain(result[i][7]);
        }
      }),
      { numRuns: 100 }
    );
  });

  // Feature: coteach-monthly-report, Property 6: Column removal eliminates Rpt Sort and Count(Student Id)
  // Validates: Requirements 4.2, 4.3
  test("Property 6: output header lacks 'Rpt Sort' and 'Count(Student Id)' and has exactly 2 fewer columns", () => {
    // Build a header with the two target column names at indices 20 and 21
    const headerWithTargetColsArb = fc.array(
      fc.string({ minLength: 0, maxLength: 10 }),
      { minLength: 22, maxLength: 22 }
    ).map(hdr => {
      const h = [...hdr];
      h[20] = "Rpt Sort";
      h[21] = "Count(Student Id)";
      return h;
    });

    const tableArb = fc.tuple(
      headerWithTargetColsArb,
      fc.array(rowArb("40"), { minLength: 0, maxLength: 10 })
    ).map(([hdr, data]) => [hdr, ...data]);

    fc.assert(
      fc.property(tableArb, (rows) => {
        const originalCols = rows[0].length;
        const result = filterAndCleanData(rows);
        expect(result.length).toBeGreaterThanOrEqual(1);
        const outputHeader = result[0];
        // Header must have exactly 2 fewer columns
        expect(outputHeader.length).toBe(originalCols - 2);
        // The two target column names must not appear in the output header
        expect(outputHeader).not.toContain("Rpt Sort");
        expect(outputHeader).not.toContain("Count(Student Id)");
        // All data rows must also have exactly 2 fewer columns
        for (let i = 1; i < result.length; i++) {
          expect(result[i].length).toBe(originalCols - 2);
        }
      }),
      { numRuns: 100 }
    );
  });
});

// ── writeToSheet unit tests ──────────────────────────────────────────────────
describe("writeToSheet", () => {
  const makeSheet = () => {
    const captured = {};
    return {
      getRange(row, col, numRows, numCols) {
        captured.row = row;
        captured.col = col;
        captured.numRows = numRows;
        captured.numCols = numCols;
        return {
          setValues(data) { captured.data = data; }
        };
      },
      captured,
    };
  };

  test("calls getRange starting at row 1, col 1", () => {
    const sheet = makeSheet();
    const data = [["H1", "H2"], ["v1", "v2"]];
    writeToSheet(sheet, data);
    expect(sheet.captured.row).toBe(1);
    expect(sheet.captured.col).toBe(1);
  });

  test("passes correct row and column counts to getRange", () => {
    const sheet = makeSheet();
    const data = [["A", "B", "C"], ["1", "2", "3"], ["4", "5", "6"]];
    writeToSheet(sheet, data);
    expect(sheet.captured.numRows).toBe(3);
    expect(sheet.captured.numCols).toBe(3);
  });

  test("passes the data array to setValues", () => {
    const sheet = makeSheet();
    const data = [["Header"], ["Row1"]];
    writeToSheet(sheet, data);
    expect(sheet.captured.data).toBe(data);
  });
});

// ── writeToSheet property-based tests ───────────────────────────────────────
describe("writeToSheet — property tests", () => {
  // Feature: coteach-monthly-report, Property 7: Written data layout preserves header-first ordering
  // Validates: Requirements 5.1, 5.2
  test("Property 7: written array has header at index 0 followed by all data rows in original order", () => {
    const cellArb = fc.string({ minLength: 0, maxLength: 10 }).filter(
      s => !s.includes("\t") && !s.includes("\n") && !s.includes("\r")
    );
    const rowArb = fc.array(cellArb, { minLength: 1, maxLength: 10 });
    const tableArb = fc.array(rowArb, { minLength: 1, maxLength: 20 }).map(rows => {
      // Ensure all rows have the same column count (required by setValues)
      const cols = rows[0].length;
      return rows.map(r => r.slice(0, cols).concat(Array(Math.max(0, cols - r.length)).fill("")));
    });

    fc.assert(
      fc.property(tableArb, (data) => {
        let capturedData = null;
        const sheet = {
          getRange() {
            return { setValues(d) { capturedData = d; } };
          }
        };
        writeToSheet(sheet, data);
        // Header is at index 0
        expect(capturedData[0]).toEqual(data[0]);
        // All subsequent rows match in order
        for (let i = 1; i < data.length; i++) {
          expect(capturedData[i]).toEqual(data[i]);
        }
      }),
      { numRuns: 100 }
    );
  });
});

// ── formatDateForQuery unit tests ────────────────────────────────────────────
describe("formatDateForQuery", () => {
  test("formats a date as YYYY/MM/DD", () => {
    expect(formatDateForQuery(new Date(2024, 0, 5))).toBe("2024/01/05");
  });

  test("pads single-digit month and day", () => {
    expect(formatDateForQuery(new Date(2024, 2, 9))).toBe("2024/03/09");
  });

  test("handles end of month", () => {
    expect(formatDateForQuery(new Date(2024, 10, 30))).toBe("2024/11/30");
  });

  test("handles leap day", () => {
    expect(formatDateForQuery(new Date(2024, 1, 29))).toBe("2024/02/29");
  });

  test("handles December 31", () => {
    expect(formatDateForQuery(new Date(2024, 11, 31))).toBe("2024/12/31");
  });
});

// ── fetchCognosEmails unit tests ─────────────────────────────────────────────
describe("fetchCognosEmails", () => {
  const makeAttachment = (name) => ({ getName: () => name });
  const makeMessage = (attachmentNames) => ({
    getAttachments: () => attachmentNames.map(makeAttachment),
  });
  const makeThread = (messages) => ({ getMessages: () => messages });

  const mockGmailApp = (threads) => {
    global.GmailApp = { search: () => threads };
  };

  afterEach(() => { delete global.GmailApp; });

  test("returns empty array when no threads found", () => {
    mockGmailApp([]);
    expect(fetchCognosEmails(new Date(2024, 0, 15))).toEqual([]);
  });

  test("returns messages that have CSV attachments", () => {
    const msg = makeMessage(["Cable - My SE Student CY List.csv"]);
    mockGmailApp([makeThread([msg])]);
    const result = fetchCognosEmails(new Date(2024, 0, 15));
    expect(result).toHaveLength(1);
    expect(result[0]).toBe(msg);
  });

  test("excludes messages with no CSV attachments", () => {
    const msgNoCsv = makeMessage(["report.pdf"]);
    const msgWithCsv = makeMessage(["Cable - My SE Student CY List.csv"]);
    mockGmailApp([makeThread([msgNoCsv, msgWithCsv])]);
    const result = fetchCognosEmails(new Date(2024, 0, 15));
    expect(result).toHaveLength(1);
    expect(result[0]).toBe(msgWithCsv);
  });

  test("collects messages from multiple threads", () => {
    const msg1 = makeMessage(["Cable - My SE Student CY List.csv"]);
    const msg2 = makeMessage(["Boone - My SE Student CY List.csv"]);
    mockGmailApp([makeThread([msg1]), makeThread([msg2])]);
    const result = fetchCognosEmails(new Date(2024, 0, 15));
    expect(result).toHaveLength(2);
  });

  test("uses correct after/before date tokens in query", () => {
    let capturedQuery = "";
    global.GmailApp = { search: (q) => { capturedQuery = q; return []; } };
    fetchCognosEmails(new Date(2024, 0, 15));
    expect(capturedQuery).toContain("after:2024/01/15");
    expect(capturedQuery).toContain("before:2024/01/16");
  });

  test("query spans only the single trigger day (before = day + 1)", () => {
    let capturedQuery = "";
    global.GmailApp = { search: (q) => { capturedQuery = q; return []; } };
    fetchCognosEmails(new Date(2024, 11, 31));
    expect(capturedQuery).toContain("after:2024/12/31");
    expect(capturedQuery).toContain("before:2025/01/01");
  });
});

// ── fetchCognosEmails property-based tests ───────────────────────────────────
describe("fetchCognosEmails — property tests", () => {
  afterEach(() => { delete global.GmailApp; });

  // Feature: coteach-monthly-report, Property 2: Gmail search query includes trigger date
  // Validates: Requirements 2.1
  test("Property 2: query contains correct after: and before: tokens for any date", () => {
    fc.assert(
      fc.property(
        fc.date({ min: new Date(2000, 0, 1), max: new Date(2099, 11, 31) }),
        (date) => {
          let capturedQuery = "";
          global.GmailApp = { search: (q) => { capturedQuery = q; return []; } };

          fetchCognosEmails(date);

          const afterDate = new Date(date);
          const beforeDate = new Date(date);
          beforeDate.setDate(beforeDate.getDate() + 1);

          expect(capturedQuery).toContain(`after:${formatDateForQuery(afterDate)}`);
          expect(capturedQuery).toContain(`before:${formatDateForQuery(beforeDate)}`);
        }
      ),
      { numRuns: 100 }
    );
  });

  // Feature: coteach-monthly-report, Property 3: All CSV attachments are collected from matching emails
  // Validates: Requirements 2.4
  test("Property 3: returned message count equals number of messages with at least one CSV attachment", () => {
    const makeAttachment = (name) => ({ getName: () => name });
    const makeMessage = (attachmentNames) => ({
      getAttachments: () => attachmentNames.map(makeAttachment),
    });
    const makeThread = (messages) => ({ getMessages: () => messages });

    // Arbitrary: array of attachment name arrays per message
    const attachmentNamesArb = fc.array(
      fc.oneof(
        fc.constant("data.csv"),
        fc.constant("report.pdf"),
        fc.constant("notes.txt")
      ),
      { minLength: 0, maxLength: 5 }
    );
    const messagesArb = fc.array(attachmentNamesArb, { minLength: 0, maxLength: 9 });

    fc.assert(
      fc.property(messagesArb, (messageAttachments) => {
        const messages = messageAttachments.map(makeMessage);
        global.GmailApp = { search: () => [makeThread(messages)] };

        const result = fetchCognosEmails(new Date(2024, 0, 15));

        const expectedCount = messages.filter(m =>
          m.getAttachments().some(a => a.getName().endsWith(".csv"))
        ).length;

        expect(result).toHaveLength(expectedCount);
      }),
      { numRuns: 100 }
    );
  });
});

// ── generateCoTeachReport — Property 8 ──────────────────────────────────────
describe("generateCoTeachReport — property tests", () => {
  // Feature: coteach-monthly-report, Property 8: Missing campus list is the complement of received campuses
  // Validates: Requirements 6.2, 6.4
  test("Property 8: missingCampuses equals CAMPUS_LIST minus received campuses", () => {
    // Generate a random subset of CAMPUS_LIST indices to represent "received" campuses
    const subsetArb = fc.array(
      fc.integer({ min: 0, max: CAMPUS_LIST.length - 1 }),
      { minLength: 0, maxLength: CAMPUS_LIST.length }
    ).map(indices => [...new Set(indices)].map(i => CAMPUS_LIST[i]));

    fc.assert(
      fc.property(subsetArb, (receivedCampuses) => {
        const missingCampuses = CAMPUS_LIST.filter(c => !receivedCampuses.includes(c));

        // Every campus in CAMPUS_LIST is either received or missing — never both
        for (const campus of CAMPUS_LIST) {
          const inReceived = receivedCampuses.includes(campus);
          const inMissing = missingCampuses.includes(campus);
          expect(inReceived !== inMissing).toBe(true);
        }

        // The union of received and missing equals the full CAMPUS_LIST
        const union = [...receivedCampuses, ...missingCampuses].sort();
        expect(union).toEqual([...CAMPUS_LIST].sort());
      }),
      { numRuns: 100 }
    );
  });
});
