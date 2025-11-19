const express = require('express');
const fs = require('fs');
const csv = require('csv-parser');
const multer = require('multer');
const path = require('path');

const app = express();
const PORT = 3000;

// config multer for file uploads
const upload = multer({ dest: 'uploads/' });
app.use(express.json());

// parse CSV file and filter by specified columns
function parseCSV(filePath, columns = []) {
    return new Promise((resolve, reject) => {
        const results = [];

        fs.createReadStream(filePath)
            .pipe(csv())
            .on('data', (row) => {
                if (columns.length > 0) {
                    const filteredRow = {};
                    columns.forEach(col => {
                        if (row.hasOwnProperty(col)) {
                            filteredRow[col] = row[col];
                        }
                    });
                    results.push(filteredRow);
                } else {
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

        const columns = req.body.columns ? JSON.parse(req.body.columns) : [];
        const data = await parseCSV(req.file.path, columns);
        fs.unlinkSync(req.file.path);

        res.json({
            success: true,
            rowCount: data.length,
            data: data
        });
    } catch (error) {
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