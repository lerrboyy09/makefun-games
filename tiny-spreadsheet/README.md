# Tiny Spreadsheet — formula engine

A tiny spreadsheet formula engine (TypeScript, one file) for make.fun's
"Tiny Spreadsheet" bounty ($150). Parses and evaluates formulas —
`SUM`, `AVERAGE`, `MIN`, `MAX`, `COUNT`, `IF`, `VLOOKUP`, `INDEX`,
`MATCH`, `CONCAT`, `LEFT`, `RIGHT`, `LEN`, `DATE`, `YEAR`, `MONTH`,
`DAY` — with Excel-style errors (`#VALUE!`, `#DIV/0!`, `#N/A`,
`#REF!`, `#NAME?`, `#NUM!`, `#CIRC!`) and IEEE-754 doubles.

No UI: it is a batch evaluator. It reads `workbook.txt` (one
`CELL<TAB>value-or-formula` per line) from `$MAKEFUN_INPUT_DIR`
(or `/input`) and writes `values.txt` with the computed values to
`$MAKEFUN_OUTPUT_DIR` (or `/output`).

Run: `node main.ts`
