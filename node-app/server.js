const express = require('express');
const axios = require('axios');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 4000;
const NODE_NAME = process.env.NODE_NAME || `node-${PORT}`;
const CMS_URL = process.env.CMS_URL || 'http://localhost:3000';

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Ensure received directory exists
const receivedDir = path.join(__dirname, 'received');
if (!fs.existsSync(receivedDir)) {
    fs.mkdirSync(receivedDir, { recursive: true });
}

// Configure multer for file uploads
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, receivedDir);
    },
    filename: (req, file, cb) => {
        // Use original filename with timestamp prefix to avoid conflicts
        const timestamp = Date.now();
        const originalName = req.headers['x-original-filename'] || file.originalname || 'unknown-file';
        cb(null, `${timestamp}-${originalName}`);
    }
});

const upload = multer({ 
    storage: storage,
    limits: {
        fileSize: 50 * 1024 * 1024 // 50MB limit
    }
});

// Function to register with CMS
async function registerWithCMS() {
    const nodeUrl = `http://localhost:${PORT}`;
    
    try {
        console.log(`Attempting to register with CMS at ${CMS_URL}...`);
        
        const response = await axios.post(`${CMS_URL}/register`, {
            name: NODE_NAME,
            url: nodeUrl
        }, {
            timeout: 10000 // 10 second timeout
        });
        
        console.log('✅ Successfully registered with CMS:', response.data);
        return true;
        
    } catch (error) {
        if (error.response) {
            console.error('❌ CMS registration failed:', error.response.data);
        } else if (error.request) {
            console.error('❌ CMS registration failed: No response from CMS server');
        } else {
            console.error('❌ CMS registration failed:', error.message);
        }
        return false;
    }
}

// Function to retry registration with exponential backoff
async function registerWithRetry(maxRetries = 5) {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        console.log(`Registration attempt ${attempt}/${maxRetries}`);
        
        const success = await registerWithCMS();
        if (success) {
            return true;
        }
        
        if (attempt < maxRetries) {
            const delay = Math.pow(2, attempt) * 1000; // Exponential backoff
            console.log(`Retrying in ${delay/1000} seconds...`);
            await new Promise(resolve => setTimeout(resolve, delay));
        }
    }
    
    console.log('❌ Failed to register with CMS after all attempts');
    return false;
}

// Routes

// Health check endpoint
app.get('/', (req, res) => {
    res.json({
        message: 'Node App Server',
        name: NODE_NAME,
        port: PORT,
        status: 'running',
        receivedDir: receivedDir
    });
});

// Endpoint to receive files from CMS
app.post('/receive-file', (req, res) => {
    try {
        // Get original filename from headers
        const originalFilename = req.headers['x-original-filename'] || 'unknown-file';
        const timestamp = Date.now();
        const filename = `${timestamp}-${originalFilename}`;
        const filePath = path.join(receivedDir, filename);
        
        console.log(`📥 Receiving file: ${originalFilename}`);
        
        // Create write stream
        const writeStream = fs.createWriteStream(filePath);
        
        // Handle stream events
        writeStream.on('error', (error) => {
            console.error('Error writing file:', error);
            res.status(500).json({
                error: 'Failed to save file',
                details: error.message
            });
        });
        
        writeStream.on('finish', () => {
            const stats = fs.statSync(filePath);
            console.log(`✅ File saved successfully: ${filename} (${stats.size} bytes)`);
            
            res.json({
                message: 'File received and saved successfully',
                originalFilename: originalFilename,
                savedFilename: filename,
                size: stats.size,
                path: filePath,
                receivedAt: new Date().toISOString()
            });
        });
        
        // Pipe request body to file
        req.pipe(writeStream);
        
    } catch (error) {
        console.error('Error handling file upload:', error);
        res.status(500).json({
            error: 'Failed to process file upload',
            details: error.message
        });
    }
});

// Alternative endpoint using multer (for form-data uploads)
app.post('/upload', upload.single('file'), (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({
                error: 'No file uploaded'
            });
        }
        
        const uploadedFile = req.file;
        console.log(`📥 File uploaded via form-data: ${uploadedFile.originalname}`);
        
        res.json({
            message: 'File uploaded successfully',
            file: {
                originalName: uploadedFile.originalname,
                filename: uploadedFile.filename,
                size: uploadedFile.size,
                mimetype: uploadedFile.mimetype,
                path: uploadedFile.path
            },
            receivedAt: new Date().toISOString()
        });
        
    } catch (error) {
        console.error('Error handling file upload:', error);
        res.status(500).json({
            error: 'Failed to upload file',
            details: error.message
        });
    }
});

// List received files
app.get('/files', (req, res) => {
    try {
        const files = fs.readdirSync(receivedDir).map(filename => {
            const filePath = path.join(receivedDir, filename);
            const stats = fs.statSync(filePath);
            
            return {
                filename: filename,
                size: stats.size,
                created: stats.birthtime,
                modified: stats.mtime
            };
        });
        
        res.json({
            message: 'Files retrieved successfully',
            count: files.length,
            files: files
        });
        
    } catch (error) {
        console.error('Error listing files:', error);
        res.status(500).json({
            error: 'Failed to list files',
            details: error.message
        });
    }
});

// Error handling middleware
app.use((error, req, res, next) => {
    if (error instanceof multer.MulterError) {
        if (error.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({
                error: 'File too large. Maximum size is 50MB.'
            });
        }
    }
    
    console.error('Unhandled error:', error);
    res.status(500).json({
        error: 'Internal server error'
    });
});

// 404 handler
app.use((req, res) => {
    res.status(404).json({
        error: 'Endpoint not found'
    });
});

// Start server and register with CMS
async function startServer() {
    try {
        // Start the Express server
        app.listen(PORT, async () => {
            console.log(`🚀 Node App Server running on port ${PORT}`);
            console.log(`📁 Received files directory: ${receivedDir}`);
            console.log(`Available endpoints:`);
            console.log(`  GET  /           - Health check`);
            console.log(`  POST /receive-file - Receive files from CMS (binary)`);
            console.log(`  POST /upload     - Upload files (form-data)`);
            console.log(`  GET  /files      - List received files`);
            
            // Wait a moment for server to be fully ready
            await new Promise(resolve => setTimeout(resolve, 1000));
            
            // Register with CMS
            await registerWithRetry();
        });
        
    } catch (error) {
        console.error('Failed to start server:', error);
        process.exit(1);
    }
}

// Graceful shutdown
process.on('SIGINT', () => {
    console.log('\n🛑 Shutting down server...');
    process.exit(0);
});

process.on('SIGTERM', () => {
    console.log('\n🛑 Shutting down server...');
    process.exit(0);
});

// Start the server
startServer();
