const express = require('express');
const multer = require('multer');
const axios = require('axios');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const Database = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;

// Initialize database
const db = new Database();

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Create uploads directory if it doesn't exist
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
}

// Configure multer for file uploads
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadsDir);
    },
    filename: (req, file, cb) => {
        // Generate unique filename with timestamp
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({ 
    storage: storage,
    limits: {
        fileSize: 10 * 1024 * 1024 // 10MB limit
    },
    fileFilter: (req, file, cb) => {
        // Accept all file types for now
        cb(null, true);
    }
});

// Helper function to send file to a node
async function sendFileToNode(nodeUrl, filePath, originalName) {
    try {
        const formData = new FormData();
        const fileStream = fs.createReadStream(filePath);
        
        // For axios, we need to use a different approach
        const fileBuffer = fs.readFileSync(filePath);
        
        const response = await axios.post(`${nodeUrl}/receive-file`, fileBuffer, {
            headers: {
                'Content-Type': 'application/octet-stream',
                'X-Original-Filename': originalName,
                'Content-Length': fileBuffer.length
            },
            timeout: 30000 // 30 second timeout
        });
        
        return { success: true, response: response.data };
    } catch (error) {
        console.error(`Failed to send file to ${nodeUrl}:`, error.message);
        return { 
            success: false, 
            error: error.response ? error.response.data : error.message 
        };
    }
}

// Routes

// Health check endpoint
app.get('/', (req, res) => {
    res.json({
        message: 'Node Management System CMS Server',
        version: '1.0.0',
        status: 'running'
    });
});

// Register a new node
app.post('/register', async (req, res) => {
    try {
        const { name, url } = req.body;
        
        // Validate input
        if (!name || !url) {
            return res.status(400).json({
                error: 'Both name and url are required'
            });
        }
        
        // Validate URL format
        try {
            new URL(url);
        } catch (urlError) {
            return res.status(400).json({
                error: 'Invalid URL format'
            });
        }
        
        // Register the node in database
        const node = await db.registerNode(name, url);
        
        res.status(201).json({
            message: 'Node registered successfully',
            node: node
        });
        
    } catch (error) {
        console.error('Error registering node:', error);
        res.status(400).json({
            error: error.message
        });
    }
});

// Get all registered nodes
app.get('/nodes', async (req, res) => {
    try {
        const nodes = await db.getAllNodes();
        
        res.json({
            message: 'Nodes retrieved successfully',
            count: nodes.length,
            nodes: nodes
        });
        
    } catch (error) {
        console.error('Error retrieving nodes:', error);
        res.status(500).json({
            error: 'Failed to retrieve nodes'
        });
    }
});

// Upload file and distribute to all active nodes
app.post('/upload', upload.single('file'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({
                error: 'No file uploaded'
            });
        }
        
        const uploadedFile = req.file;
        console.log('File uploaded:', uploadedFile.filename);
        
        // Get all active nodes
        const activeNodes = await db.getActiveNodes();
        
        if (activeNodes.length === 0) {
            return res.json({
                message: 'File uploaded successfully but no active nodes to distribute to',
                file: {
                    originalName: uploadedFile.originalname,
                    filename: uploadedFile.filename,
                    size: uploadedFile.size,
                    mimetype: uploadedFile.mimetype
                },
                distribution: {
                    total_nodes: 0,
                    successful: 0,
                    failed: 0,
                    results: []
                }
            });
        }
        
        // Send file to all active nodes
        const distributionResults = [];
        let successCount = 0;
        let failCount = 0;
        
        for (const node of activeNodes) {
            console.log(`Sending file to node: ${node.name} (${node.url})`);
            
            const result = await sendFileToNode(
                node.url, 
                uploadedFile.path, 
                uploadedFile.originalname
            );
            
            if (result.success) {
                successCount++;
            } else {
                failCount++;
                // Update node status to inactive if it fails
                await db.updateNodeStatus(node.id, 'inactive');
            }
            
            distributionResults.push({
                node_id: node.id,
                node_name: node.name,
                node_url: node.url,
                success: result.success,
                error: result.error || null
            });
        }
        
        res.json({
            message: 'File uploaded and distribution attempted',
            file: {
                originalName: uploadedFile.originalname,
                filename: uploadedFile.filename,
                size: uploadedFile.size,
                mimetype: uploadedFile.mimetype,
                path: uploadedFile.path
            },
            distribution: {
                total_nodes: activeNodes.length,
                successful: successCount,
                failed: failCount,
                results: distributionResults
            }
        });
        
    } catch (error) {
        console.error('Error uploading file:', error);
        res.status(500).json({
            error: 'Failed to upload and distribute file'
        });
    }
});

// Error handling middleware
app.use((error, req, res, next) => {
    if (error instanceof multer.MulterError) {
        if (error.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({
                error: 'File too large. Maximum size is 10MB.'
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

// Initialize database and start server
async function startServer() {
    try {
        await db.init();
        
        app.listen(PORT, () => {
            console.log(`CMS Server running on port ${PORT}`);
            console.log(`Available endpoints:`);
            console.log(`  GET  /           - Health check`);
            console.log(`  POST /register   - Register a new node`);
            console.log(`  GET  /nodes      - List all registered nodes`);
            console.log(`  POST /upload     - Upload file and distribute to nodes`);
        });
        
    } catch (error) {
        console.error('Failed to start server:', error);
        process.exit(1);
    }
}

// Graceful shutdown
process.on('SIGINT', () => {
    console.log('\nShutting down server...');
    db.close();
    process.exit(0);
});

process.on('SIGTERM', () => {
    console.log('\nShutting down server...');
    db.close();
    process.exit(0);
});

// Start the server
startServer();
