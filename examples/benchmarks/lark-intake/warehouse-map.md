# Warehouse feature map

| ID | Actor and action | Observable result | Entry point | Evidence or check | Related IDs |
| --- | --- | --- | --- | --- | --- |
| stock.single-import | A warehouse clerk imports a CSV file. | The CSV header is sku,count. Each file is applied atomically and replaces the count for each listed SKU. A valid file reports the number of rows imported. | stock import FILE | Import a file with header sku,count and row A,5. Verify A has count 5. | stock.bulk-import |
| stock.bulk-import | A warehouse clerk imports a directory of CSV files. | The CLI processes files in filename order. At the first invalid file, it reports that filename and stops. The ledger retains earlier successes and leaves later files untouched. | stock import DIRECTORY | For valid a.csv, invalid b.csv and valid c.csv, verify a.csv applied, the error identifies b.csv, and c.csv did not apply. | stock.single-import |
