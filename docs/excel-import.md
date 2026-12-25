# BOOKVERSE Excel Import

The publisher book importer reads workbook rows directly with `read-excel-file` (`.xlsx` only). It does not call an external AI service and does not generate book records from model output.

## Required columns

The first six rows are checked for one unambiguous header row. Required fields and recognized examples:

| Field | Recognized headers |
|---|---|
| Book title | `title`, `book title`, `book name`, `عنوان الكتاب`, `اسم الكتاب` |
| Author | `author`, `author name`, `writer`, `المؤلف`, `الكاتب`, `اسم الكاتب` |
| Language | `language`, `book language`, `اللغة`, `لغة الكتاب` |
| Page count | `pages`, `page count`, `number of pages`, `عدد الصفحات` |
| Category | `category`, `genre`, `classification`, `التصنيف`, `القسم`, `الفئة` |
| Price | `price`, `book price`, `السعر`, `الثمن` |
| Stock | `stock`, `quantity`, `inventory`, `المخزون`, `الكمية` |

Optional fields include translator name, translated yes/no, and description. Header matching normalizes Arabic letter variants, diacritics, spaces, and punctuation.

## Safety rules

- The importer only reads cell values from the uploaded workbook.
- It rejects missing required columns, duplicate/ambiguous mappings, and ambiguous header rows.
- Every row is validated server-side before insertion.
- Invalid rows are skipped and reported; no values are invented or filled by AI.
- Files are limited to 8 MB and 1,000 book rows.
