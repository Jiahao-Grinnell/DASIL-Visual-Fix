// CSV Parser Backend with Express and csv-parser
// Install dependencies: npm install express csv-parser multer

const express = require('express');
const fs = require('fs');
const csv = require('csv-parser');
const multer = require('multer');
const path = require('path');

const app = express();
const PORT = 3000;

// Configure multer for file uploads
const upload = multer({ dest: 'uploads/' });

// Middleware
app.use(express.json());

// Parse CSV file and filter by specified columns
function parseCSV(filePath, columns = []) {
    return new Promise((resolve, reject) => {
        const results = [];

        fs.createReadStream(filePath)
            .pipe(csv())
            .on('data', (row) => {
                // If columns specified, filter the data
                if (columns.length > 0) {
                    const filteredRow = {};
                    columns.forEach(col => {
                        if (row.hasOwnProperty(col)) {
                            filteredRow[col] = row[col];
                        }
                    });
                    results.push(filteredRow);
                } else {
                    // Return all columns
                    results.push(row);
                }
            })
            .on('end', () => {
                resolve(results);
            })
            .on('error', (error) => {
                reject(error);
            });
    });
}

// Route 1: Parse a CSV file from server directory
app.post('/parse-csv', async (req, res) => {
    try {
        const { filePath, columns } = req.body;

        if (!filePath) {
            return res.status(400).json({ error: 'File path is required' });
        }

        // Check if file exists
        if (!fs.existsSync(filePath)) {
            return res.status(404).json({ error: 'File not found' });
        }

        const data = await parseCSV(filePath, columns || []);

        res.json({
            success: true,
            rowCount: data.length,
            data: data
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Route 2: Upload and parse CSV file
app.post('/upload-csv', upload.single('file'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }

        // Get columns from query or body
        const columns = req.body.columns ? JSON.parse(req.body.columns) : [];

        const data = await parseCSV(req.file.path, columns);

        // Clean up uploaded file
        fs.unlinkSync(req.file.path);

        res.json({
            success: true,
            rowCount: data.length,
            data: data
        });
    } catch (error) {
        // Clean up file on error
        if (req.file) {
            fs.unlinkSync(req.file.path);
        }
        res.status(500).json({ error: error.message });
    }
});

// Route 3: Get available columns from a CSV file
app.post('/get-columns', async (req, res) => {
    try {
        const { filePath } = req.body;

        if (!filePath || !fs.existsSync(filePath)) {
            return res.status(400).json({ error: 'Invalid file path' });
        }

        const columns = await new Promise((resolve, reject) => {
            fs.createReadStream(filePath)
                .pipe(csv())
                .on('headers', (headers) => {
                    resolve(headers);
                })
                .on('error', reject);
        });

        res.json({ success: true, columns });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Route 4: Get dataset information (columns, row count, file size, etc.)
app.post('/dataset-info', async (req, res) => {
    try {
        const { filePath } = req.body;

        if (!filePath) {
            return res.status(400).json({ error: 'File path is required' });
        }

        if (!fs.existsSync(filePath)) {
            return res.status(404).json({ error: 'File not found' });
        }

        // Get file stats
        const stats = fs.statSync(filePath);
        const fileSizeInBytes = stats.size;
        const fileSizeInKB = (fileSizeInBytes / 1024).toFixed(2);
        const fileSizeInMB = (fileSizeInBytes / (1024 * 1024)).toFixed(2);

        // Parse CSV to get columns and row count
        const info = await new Promise((resolve, reject) => {
            let columns = [];
            let rowCount = 0;
            const columnTypes = {};
            const sampleData = [];

            fs.createReadStream(filePath)
                .pipe(csv())
                .on('headers', (headers) => {
                    columns = headers;
                    // Initialize type tracking
                    headers.forEach(col => {
                        columnTypes[col] = { hasNumbers: true, hasText: false, nullCount: 0 };
                    });
                })
                .on('data', (row) => {
                    rowCount++;

                    // Collect sample data (first 3 rows)
                    if (rowCount <= 3) {
                        sampleData.push(row);
                    }

                    // Analyze column types
                    columns.forEach(col => {
                        const value = row[col];
                        if (!value || value.trim() === '') {
                            columnTypes[col].nullCount++;
                        } else {
                            if (isNaN(value)) {
                                columnTypes[col].hasNumbers = false;
                                columnTypes[col].hasText = true;
                            }
                        }
                    });
                })
                .on('end', () => {
                    // Determine column types
                    const columnInfo = columns.map(col => {
                        const info = columnTypes[col];
                        let type = 'text';
                        if (info.hasNumbers && !info.hasText) {
                            type = 'numeric';
                        } else if (!info.hasNumbers && !info.hasText) {
                            type = 'empty';
                        }

                        return {
                            name: col,
                            type: type,
                            nullCount: info.nullCount,
                            nullPercentage: ((info.nullCount / rowCount) * 100).toFixed(2) + '%'
                        };
                    });

                    resolve({
                        columns: columnInfo,
                        rowCount,
                        sampleData
                    });
                })
                .on('error', reject);
        });

        res.json({
            success: true,
            fileName: path.basename(filePath),
            filePath: filePath,
            fileSize: {
                bytes: fileSizeInBytes,
                kb: fileSizeInKB + ' KB',
                mb: fileSizeInMB + ' MB'
            },
            totalRows: info.rowCount,
            totalColumns: info.columns.length,
            columns: info.columns,
            sampleData: info.sampleData,
            createdAt: stats.birthtime,
            modifiedAt: stats.mtime
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Health check
app.get('/', (req, res) => {
    res.json({ message: 'CSV Parser API is running' });
});

// Start server
app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});

// Create uploads directory if it doesn't exist
if (!fs.existsSync('uploads')) {
    fs.mkdirSync('uploads');
}