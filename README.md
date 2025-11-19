# CSV Parser Backend

A Node.js/Express backend for reading, parsing, and filtering CSV files.

## Setup

```bash
npm install express csv-parser multer
node server.js
```

Server runs on `http://localhost:3000`

## Design Decisions

### Stream-Based Parsing
Uses `csv-parser` with file streams instead of loading entire CSV into memory. This allows handling large files (100MB+) without performance issues.

### Three Endpoint Pattern
- **`/parse-csv`**: For files already on server (internal processing)
- **`/upload-csv`**: For user file uploads (frontend integration)
- **`/get-columns`**: Discovery endpoint to see available columns before filtering

### Optional Column Filtering
Pass array of column names to extract only needed data, or omit to get all columns. Reduces bandwidth and improves performance.

### Automatic Cleanup
Uploaded files are automatically deleted after processing to prevent disk space accumulation.

### Promise-Based API
Wraps callback-based `csv-parser` in Promises for cleaner async/await syntax and better error handling.

## API Endpoints

### 1. Parse Existing CSV
```bash
POST /parse-csv
Content-Type: application/json

{
  "filePath": "./data.csv",
  "columns": ["name", "age"]  // Optional
}
```

### 2. Upload & Parse CSV
```bash
POST /upload-csv
Content-Type: multipart/form-data

file: [CSV file]
columns: ["name", "age"]  // Optional, as JSON string
```

### 3. Get Available Columns
```bash
POST /get-columns
Content-Type: application/json

{
  "filePath": "./data.csv"
}
```

## Quick Tests

### Create Test Data
```bash
cat > test.csv << 'EOF'
name,age,email,city
Alice,30,alice@example.com,NYC
Bob,25,bob@example.com,LA
Charlie,35,charlie@example.com,Chicago
EOF
```

### Test 1: Parse with Column Filter
```bash
curl -X POST http://localhost:3000/parse-csv \
  -H "Content-Type: application/json" \
  -d '{"filePath": "./test.csv", "columns": ["name", "age"]}'
```

**Expected Output:**
```json
{
  "success": true,
  "rowCount": 3,
  "data": [
    {"name": "Alice", "age": "30"},
    {"name": "Bob", "age": "25"},
    {"name": "Charlie", "age": "35"}
  ]
}
```

### Test 2: Get All Columns
```bash
curl -X POST http://localhost:3000/get-columns \
  -H "Content-Type: application/json" \
  -d '{"filePath": "./test.csv"}'
```

**Expected Output:**
```json
{
  "success": true,
  "columns": ["name", "age", "email", "city"]
}
```

### Test 3: Upload File
```bash
curl -X POST http://localhost:3000/upload-csv \
  -F "file=@test.csv" \
  -F 'columns=["name","city"]'
```

**Expected Output:**
```json
{
  "success": true,
  "rowCount": 3,
  "data": [
    {"name": "Alice", "city": "NYC"},
    {"name": "Bob", "city": "LA"},
    {"name": "Charlie", "city": "Chicago"}
  ]
}
```

### Test 4: Parse All Columns (No Filter)
```bash
curl -X POST http://localhost:3000/parse-csv \
  -H "Content-Type: application/json" \
  -d '{"filePath": "./test.csv"}'
```

Returns all columns for each row.

## Error Responses

```json
// File not found
{"error": "File not found"}

// Missing file path
{"error": "File path is required"}

// No file uploaded
{"error": "No file uploaded"}

// Parse error
{"error": "Unexpected field..."}
```

## Production Considerations

- Add authentication middleware
- Implement rate limiting
- Add file size limits (currently unlimited)
- Validate file types more strictly
- Use environment variables for configuration
- Add logging (Winston, Morgan)
- Implement pagination for large result sets