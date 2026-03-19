const { generateUpdatedTargetRatiosSheet, CAMPUS_CONFIG } = require("../Code.js");
const fc = require("fast-check");

// ── GAS Mock Infrastructure ─────────────────────────────────────────────────
// Tracks all calls made to the GAS API so tests can assert on them.

function createMockSpreadsheet(options = {}) {
  const {
    existingSheetNames = [],   // sheets that already exist (by name)
    campusSheetData = {},      // { sheetName: [[val], [val], ...] } for getValues
    campusSheetLastRows = {},  // { sheetName: number } for getLastRow
  } = options;

  // Track all calls for assertions
  const calls = {
    insertSheet: [],
    deleteSheet: [],
    getSheetByName: [],
    getRange: [],       // { target, notation, row, col }
    merge: [],
    setValue: [],
    setFormula: [],
    setFontSize: [],
    setFontWeight: [],
    setHorizontalAlignment: [],
    getValues: [],
    getLastRow: [],
  };

  // Store values/formulas written to cells for easy lookup
  // key: "row,col" or A1 notation
  const cellValues = {};
  const cellFormulas = {};
  const cellFontSizes = {};
  const cellFontWeights = {};
  const cellAlignments = {};
  const mergedRanges = [];

  function createRangeProxy(notation) {
    const range = {
      merge() {
        calls.merge.push(notation);
        mergedRanges.push(notation);
        return range;
      },
      setValue(val) {
        calls.setValue.push({ notation, value: val });
        cellValues[notation] = val;
        return range;
      },
      setFormula(formula) {
        calls.setFormula.push({ notation, formula });
        cellFormulas[notation] = formula;
        return range;
      },
      setFontSize(size) {
        calls.setFontSize.push({ notation, size });
        cellFontSizes[notation] = size;
        return range;
      },
      setFontWeight(weight) {
        calls.setFontWeight.push({ notation, weight });
        cellFontWeights[notation] = weight;
        return range;
      },
      setHorizontalAlignment(align) {
        calls.setHorizontalAlignment.push({ notation, alignment: align });
        cellAlignments[notation] = align;
        return range;
      },
      getValues() {
        calls.getValues.push(notation);
        // Return campus sheet data if available
        if (typeof notation === "string" && campusSheetData[notation]) {
          return campusSheetData[notation];
        }
        return [];
      },
    };
    return range;
  }

  // Campus sheet mocks
  function createCampusSheetMock(sheetName) {
    return {
      getName: () => sheetName,
      getLastRow() {
        calls.getLastRow.push(sheetName);
        return campusSheetLastRows[sheetName] || 1;
      },
      getRange(row, col, numRows, numCols) {
        const key = `${sheetName}:${row},${col},${numRows},${numCols}`;
        calls.getRange.push({ target: sheetName, row, col, numRows, numCols });
        const data = campusSheetData[sheetName] || [];
        return {
          getValues() {
            calls.getValues.push(key);
            return data;
          },
        };
      },
    };
  }

  // The target sheet mock (the "Updated Target Ratios" sheet being created)
  const targetSheet = {
    getName: () => "Updated Target Ratios",
    getRange(a, b) {
      // getRange(row, col) or getRange("A1:G1")
      let notation;
      if (typeof a === "string") {
        notation = a;
      } else {
        notation = `${a},${b}`;
      }
      calls.getRange.push({ target: "Updated Target Ratios", notation });
      return createRangeProxy(notation);
    },
  };

  // Existing sheet objects for deletion
  const existingSheetObjects = {};
  for (const name of existingSheetNames) {
    existingSheetObjects[name] = { getName: () => name };
  }

  const campusSheetObjects = {};
  for (const name of Object.keys(campusSheetData)) {
    campusSheetObjects[name] = createCampusSheetMock(name);
  }
  // Also create campus sheets that have lastRow but no data specified
  for (const name of Object.keys(campusSheetLastRows)) {
    if (!campusSheetObjects[name]) {
      campusSheetObjects[name] = createCampusSheetMock(name);
    }
  }

  const spreadsheet = {
    getSheetByName(name) {
      calls.getSheetByName.push(name);
      if (name === "Updated Target Ratios" && existingSheetObjects[name]) {
        return existingSheetObjects[name];
      }
      if (campusSheetObjects[name]) {
        return campusSheetObjects[name];
      }
      return null;
    },
    insertSheet(name, index) {
      calls.insertSheet.push({ name, index });
      // After insertion, remove from existing so subsequent getSheetByName
      // for "Updated Target Ratios" returns null (it was deleted and recreated)
      delete existingSheetObjects[name];
      return targetSheet;
    },
    deleteSheet(sheetObj) {
      calls.deleteSheet.push(sheetObj.getName());
      delete existingSheetObjects[sheetObj.getName()];
    },
    getSheets() {
      return Object.values(existingSheetObjects);
    },
  };

  return {
    spreadsheet,
    calls,
    cellValues,
    cellFormulas,
    cellFontSizes,
    cellFontWeights,
    cellAlignments,
    mergedRanges,
    targetSheet,
  };
}

// ── Helper: install SpreadsheetApp global ────────────────────────────────────
function installMock(mock) {
  global.SpreadsheetApp = {
    getActiveSpreadsheet: () => mock.spreadsheet,
  };
}

afterEach(() => {
  delete global.SpreadsheetApp;
});


// ══════════════════════════════════════════════════════════════════════════════
// 5.2 — Sheet creation and positioning
// ══════════════════════════════════════════════════════════════════════════════
describe("generateUpdatedTargetRatiosSheet — sheet creation", () => {
  test("creates 'Updated Target Ratios' sheet at index 0", () => {
    const mock = createMockSpreadsheet();
    installMock(mock);

    generateUpdatedTargetRatiosSheet();

    expect(mock.calls.insertSheet).toHaveLength(1);
    expect(mock.calls.insertSheet[0]).toEqual({
      name: "Updated Target Ratios",
      index: 0,
    });
  });

  test("deletes existing 'Updated Target Ratios' sheet before creating a new one", () => {
    const mock = createMockSpreadsheet({
      existingSheetNames: ["Updated Target Ratios"],
    });
    installMock(mock);

    generateUpdatedTargetRatiosSheet();

    // Should have deleted the old sheet
    expect(mock.calls.deleteSheet).toEqual(["Updated Target Ratios"]);
    // Then created a new one
    expect(mock.calls.insertSheet).toHaveLength(1);
    expect(mock.calls.insertSheet[0]).toEqual({
      name: "Updated Target Ratios",
      index: 0,
    });
  });

  test("does not call deleteSheet when no existing sheet is present", () => {
    const mock = createMockSpreadsheet();
    installMock(mock);

    generateUpdatedTargetRatiosSheet();

    expect(mock.calls.deleteSheet).toHaveLength(0);
  });
});

// ══════════════════════════════════════════════════════════════════════════════
// 5.3 — Header rows and column headers
// ══════════════════════════════════════════════════════════════════════════════
describe("generateUpdatedTargetRatiosSheet — header rows", () => {
  let mock;

  beforeEach(() => {
    mock = createMockSpreadsheet();
    installMock(mock);
    generateUpdatedTargetRatiosSheet();
  });

  test("header row 1 is merged, has correct value, font size 18, and bold", () => {
    expect(mock.mergedRanges).toContain("A1:G1");
    expect(mock.cellValues["A1:G1"]).toBe(
      "1:15 students for Elementary- 1 Co- Teacher"
    );
    expect(mock.cellFontSizes["A1:G1"]).toBe(18);
    expect(mock.cellFontWeights["A1:G1"]).toBe("bold");
  });

  test("header row 2 is merged, has correct value, font size 18, and bold", () => {
    expect(mock.mergedRanges).toContain("A2:G2");
    expect(mock.cellValues["A2:G2"]).toBe(
      "Elementary Only: Every 30 students- 1 IA"
    );
    expect(mock.cellFontSizes["A2:G2"]).toBe(18);
    expect(mock.cellFontWeights["A2:G2"]).toBe("bold");
  });

  test("column headers in row 4 have correct values", () => {
    const expectedHeaders = [
      "Campus",
      "Numbers",
      "Teachers",
      "1/15",
      "IAs",
      "1/30",
      "Total SE",
    ];
    for (let i = 0; i < expectedHeaders.length; i++) {
      const key = `4,${i + 1}`;
      expect(mock.cellValues[key]).toBe(expectedHeaders[i]);
    }
  });

  test("B4:G4 has center alignment", () => {
    expect(mock.cellAlignments["B4:G4"]).toBe("center");
  });
});

// ══════════════════════════════════════════════════════════════════════════════
// 5.4 — Campus data rows
// ══════════════════════════════════════════════════════════════════════════════
describe("generateUpdatedTargetRatiosSheet — campus data rows", () => {
  test("campus names are written to A5:A13 in correct order", () => {
    const mock = createMockSpreadsheet();
    installMock(mock);
    generateUpdatedTargetRatiosSheet();

    const expectedNames = [
      "Boone*",
      "Cable",
      "Forester*",
      "Galm",
      "Helotes",
      "Howsman",
      "Kuentz*",
      "Los Reyes",
      "McDermott*",
    ];
    for (let i = 0; i < expectedNames.length; i++) {
      const row = i + 5;
      expect(mock.cellValues[`${row},1`]).toBe(expectedNames[i]);
    }
  });

  test("=count() formulas in B5:B13 reference correct sheet names", () => {
    const mock = createMockSpreadsheet();
    installMock(mock);
    generateUpdatedTargetRatiosSheet();

    for (const entry of CAMPUS_CONFIG) {
      const key = `${entry.row},2`;
      expect(mock.cellFormulas[key]).toBe(
        `=count('${entry.sheetName}'!B2:B)`
      );
    }
  });

  test("=Bn/15 formulas are written to D5:D13", () => {
    const mock = createMockSpreadsheet();
    installMock(mock);
    generateUpdatedTargetRatiosSheet();

    for (const entry of CAMPUS_CONFIG) {
      const key = `${entry.row},4`;
      expect(mock.cellFormulas[key]).toBe(`=B${entry.row}/15`);
    }
  });

  test("=Bn/30 formulas are written to F5:F13", () => {
    const mock = createMockSpreadsheet();
    installMock(mock);
    generateUpdatedTargetRatiosSheet();

    for (const entry of CAMPUS_CONFIG) {
      const key = `${entry.row},6`;
      expect(mock.cellFormulas[key]).toBe(`=B${entry.row}/30`);
    }
  });

  test("Total SE values in G5:G13 reflect non-empty cell counts from campus sheets", () => {
    // Set up campus sheet data: some sheets have data, some have empty cells
    const campusSheetData = {
      "Boone 125": [["Alice"], ["Bob"], [""], ["Charlie"]],
      "Cable 101": [["X"], ["Y"]],
      "Forester 141": [[""], [""], [""]],
      "Galm 144": [["A"], ["B"], ["C"], ["D"], ["E"]],
      "Helotes 104": [[""]],
      "Howsman 119": [["Val1"]],
      "Kuentz 191": [["K1"], ["K2"], ["K3"]],
      "Los Reyes 236": [["L1"], [""], ["L3"], ["L4"]],
      "McDermott 158": [["M1"], ["M2"]],
    };
    const campusSheetLastRows = {};
    for (const [name, data] of Object.entries(campusSheetData)) {
      campusSheetLastRows[name] = data.length + 1; // +1 because row 1 is header
    }

    const mock = createMockSpreadsheet({
      campusSheetData,
      campusSheetLastRows,
    });
    installMock(mock);
    generateUpdatedTargetRatiosSheet();

    // Expected counts: non-empty cells in each campus sheet's data
    const expectedCounts = {
      5: 3,  // Boone: Alice, Bob, Charlie (skip empty)
      6: 2,  // Cable: X, Y
      7: 0,  // Forester: all empty
      8: 5,  // Galm: A, B, C, D, E
      9: 0,  // Helotes: one empty cell
      10: 1, // Howsman: Val1
      11: 3, // Kuentz: K1, K2, K3
      12: 3, // Los Reyes: L1, L3, L4 (skip empty)
      13: 2, // McDermott: M1, M2
    };

    for (const [row, expected] of Object.entries(expectedCounts)) {
      expect(mock.cellValues[`${row},7`]).toBe(expected);
    }
  });

  test("missing campus sheet results in 0 written to column G", () => {
    // No campus sheets exist at all
    const mock = createMockSpreadsheet();
    installMock(mock);
    generateUpdatedTargetRatiosSheet();

    for (const entry of CAMPUS_CONFIG) {
      expect(mock.cellValues[`${entry.row},7`]).toBe(0);
    }
  });
});

// ══════════════════════════════════════════════════════════════════════════════
// 6 — Property-based tests (fast-check)
// ══════════════════════════════════════════════════════════════════════════════
describe("generateUpdatedTargetRatiosSheet — property-based tests", () => {

  // ── 6.1 ─────────────────────────────────────────────────────────────────────
  // Feature: updated-target-ratios-sheet, Property 1: sheet named "Updated Target Ratios" exists at index 0
  // **Validates: Requirements 1.1, 1.2**
  test("Property 1: sheet named 'Updated Target Ratios' is inserted at index 0 regardless of pre-existing sheets", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.string({ minLength: 1, maxLength: 30 }).filter(
            (s) => s !== "Updated Target Ratios"
          ),
          { minLength: 0, maxLength: 10 }
        ),
        (existingNames) => {
          const mock = createMockSpreadsheet({
            existingSheetNames: existingNames,
          });
          installMock(mock);

          generateUpdatedTargetRatiosSheet();

          // Sheet was inserted exactly once at index 0 with the correct name
          expect(mock.calls.insertSheet).toHaveLength(1);
          expect(mock.calls.insertSheet[0]).toEqual({
            name: "Updated Target Ratios",
            index: 0,
          });
        }
      ),
      { numRuns: 100 }
    );
  });

  // ── 6.2 ─────────────────────────────────────────────────────────────────────
  // Feature: updated-target-ratios-sheet, Property 2: calling the function N times leaves exactly one "Updated Target Ratios" sheet
  // **Validates: Requirements 1.3**
  test("Property 2: calling the function N times results in exactly one sheet (delete + insert on each call)", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 5 }),
        (callCount) => {
          // Build a mock that tracks whether the sheet currently exists.
          // After the first call creates it, subsequent calls should find and delete it.
          let sheetExists = false;
          const insertCalls = [];
          const deleteCalls = [];

          const targetSheet = {
            getName: () => "Updated Target Ratios",
            getRange(a, b) {
              const notation = typeof a === "string" ? a : `${a},${b}`;
              return {
                merge() { return this; },
                setValue() { return this; },
                setFormula() { return this; },
                setFontSize() { return this; },
                setFontWeight() { return this; },
                setHorizontalAlignment() { return this; },
                getValues() { return []; },
              };
            },
          };

          const spreadsheet = {
            getSheetByName(name) {
              if (name === "Updated Target Ratios" && sheetExists) {
                return targetSheet;
              }
              // Return null for campus sheets (Total SE will be 0)
              return null;
            },
            insertSheet(name, index) {
              insertCalls.push({ name, index });
              sheetExists = true;
              return targetSheet;
            },
            deleteSheet(sheetObj) {
              deleteCalls.push(sheetObj.getName());
              sheetExists = false;
            },
          };

          global.SpreadsheetApp = {
            getActiveSpreadsheet: () => spreadsheet,
          };

          for (let i = 0; i < callCount; i++) {
            generateUpdatedTargetRatiosSheet();
          }

          // After N calls, exactly N insertSheet calls occurred
          expect(insertCalls).toHaveLength(callCount);
          // All inserts used the correct name
          for (const call of insertCalls) {
            expect(call.name).toBe("Updated Target Ratios");
          }
          // For calls 2..N, the previous sheet was deleted first
          expect(deleteCalls).toHaveLength(callCount - 1);
          for (const name of deleteCalls) {
            expect(name).toBe("Updated Target Ratios");
          }
          // The sheet exists exactly once at the end
          expect(sheetExists).toBe(true);
        }
      ),
      { numRuns: 100 }
    );
  });

  // ── 6.3 ─────────────────────────────────────────────────────────────────────
  // Feature: updated-target-ratios-sheet, Property 3: B-column formula references correct campus sheet name
  // **Validates: Requirements 5.1**
  test("Property 3: B-column formula references the correct campus sheet name for any campus", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: CAMPUS_CONFIG.length - 1 }),
        (campusIndex) => {
          const mock = createMockSpreadsheet();
          installMock(mock);

          generateUpdatedTargetRatiosSheet();

          const entry = CAMPUS_CONFIG[campusIndex];
          const key = `${entry.row},2`;
          expect(mock.cellFormulas[key]).toBe(
            `=count('${entry.sheetName}'!B2:B)`
          );
        }
      ),
      { numRuns: 100 }
    );
  });

  // ── 6.4 ─────────────────────────────────────────────────────────────────────
  // Feature: updated-target-ratios-sheet, Property 4: D-column formula is =Bn/15 for all rows 5–13
  // **Validates: Requirements 6.1**
  test("Property 4: D-column formula is =Bn/15 for any row in [5, 13]", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 5, max: 13 }),
        (row) => {
          const mock = createMockSpreadsheet();
          installMock(mock);

          generateUpdatedTargetRatiosSheet();

          const key = `${row},4`;
          expect(mock.cellFormulas[key]).toBe(`=B${row}/15`);
        }
      ),
      { numRuns: 100 }
    );
  });

  // ── 6.5 ─────────────────────────────────────────────────────────────────────
  // Feature: updated-target-ratios-sheet, Property 5: F-column formula is =Bn/30 for all rows 5–13
  // **Validates: Requirements 7.1**
  test("Property 5: F-column formula is =Bn/30 for any row in [5, 13]", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 5, max: 13 }),
        (row) => {
          const mock = createMockSpreadsheet();
          installMock(mock);

          generateUpdatedTargetRatiosSheet();

          const key = `${row},6`;
          expect(mock.cellFormulas[key]).toBe(`=B${row}/30`);
        }
      ),
      { numRuns: 100 }
    );
  });

  // ── 6.6 ─────────────────────────────────────────────────────────────────────
  // Feature: updated-target-ratios-sheet, Property 6: G-column value equals raw non-empty count of campus sheet col B
  // **Validates: Requirements 9.2, 9.3, 9.5**
  test("Property 6: G-column value equals the raw non-empty count of campus sheet column B", () => {
    // Arbitrary for generating cell values: mix of non-empty strings, numbers, and empty strings
    const cellValueArb = fc.oneof(
      fc.constant(""),
      fc.string({ minLength: 1, maxLength: 20 }),
      fc.integer({ min: 1, max: 9999 })
    );

    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: CAMPUS_CONFIG.length - 1 }),
        fc.array(cellValueArb, { minLength: 0, maxLength: 50 }),
        (campusIndex, rawColumnB) => {
          const entry = CAMPUS_CONFIG[campusIndex];

          // Build campus sheet data as [[val], [val], ...] for getValues mock
          const sheetData = rawColumnB.map((v) => [v]);

          const campusSheetData = { [entry.sheetName]: sheetData };
          const campusSheetLastRows = {
            [entry.sheetName]: sheetData.length + 1, // +1 for header row
          };

          const mock = createMockSpreadsheet({
            campusSheetData,
            campusSheetLastRows,
          });
          installMock(mock);

          generateUpdatedTargetRatiosSheet();

          // Expected: count of non-empty values in rawColumnB
          const expectedCount = rawColumnB.filter((v) => v !== "").length;
          expect(mock.cellValues[`${entry.row},7`]).toBe(expectedCount);
        }
      ),
      { numRuns: 100 }
    );
  });
});
