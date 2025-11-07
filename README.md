# Node Management System - CMS Server

A Node.js Express server that manages nodes and distributes files to registered nodes.

## Features

- **Node Registration**: Register nodes with name and URL
- **Node Listing**: View all registered nodes
- **File Upload & Distribution**: Upload files and automatically distribute them to all active nodes
- **SQLite Database**: Persistent storage for node information
- **File Upload Support**: Uses Multer for handling file uploads (up to 10MB)

## Installation

1. Navigate to the cms directory:
```bash
cd cms
```

2. Install dependencies:
```bash
npm install
```

3. Start the server:
```bash
npm start
```

The server will start on port 3000 by default.

## API Endpoints

### 1. Health Check
- **GET** `/`
- Returns server status and information

### 2. Register Node
- **POST** `/register`
- Register a new node in the system

**Request Body:**
```json
{
  "name": "node-1",
  "url": "http://localhost:4000"
}
```

**Response:**
```json
{
  "message": "Node registered successfully",
  "node": {
    "id": 1,
    "name": "node-1",
    "url": "http://localhost:4000",
    "status": "active",
    "created_at": "2025-11-07T..."
  }
}
```

### 3. List Nodes
- **GET** `/nodes`
- Retrieve all registered nodes

**Response:**
```json
{
  "message": "Nodes retrieved successfully",
  "count": 2,
  "nodes": [
    {
      "id": 1,
      "name": "node-1",
      "url": "http://localhost:4000",
      "status": "active",
      "created_at": "2025-11-07T...",
      "updated_at": "2025-11-07T..."
    }
  ]
}
```

### 4. Upload File
- **POST** `/upload`
- Upload a file and distribute it to all active nodes

**Request:**
- Content-Type: `multipart/form-data`
- Field name: `file`
- Maximum file size: 10MB

**Response:**
```json
{
  "message": "File uploaded and distribution attempted",
  "file": {
    "originalName": "document.pdf",
    "filename": "file-1699123456789-123456789.pdf",
    "size": 1024,
    "mimetype": "application/pdf",
    "path": "/path/to/uploads/file-1699123456789-123456789.pdf"
  },
  "distribution": {
    "total_nodes": 2,
    "successful": 1,
    "failed": 1,
    "results": [
      {
        "node_id": 1,
        "node_name": "node-1",
        "node_url": "http://localhost:4000",
        "success": true,
        "error": null
      }
    ]
  }
}
```

## Database Schema

The system uses SQLite with the following table:

### nodes
- `id` (INTEGER PRIMARY KEY AUTOINCREMENT)
- `name` (TEXT NOT NULL UNIQUE) - Node identifier
- `url` (TEXT NOT NULL) - Node endpoint URL
- `status` (TEXT DEFAULT 'active') - Node status (active/inactive)
- `created_at` (DATETIME DEFAULT CURRENT_TIMESTAMP)
- `updated_at` (DATETIME DEFAULT CURRENT_TIMESTAMP)

## File Distribution

When a file is uploaded:
1. The file is saved to the `uploads/` directory
2. The system retrieves all active nodes from the database
3. The file is sent to each active node via HTTP POST to `/receive-file` endpoint
4. If a node fails to receive the file, its status is updated to 'inactive'
5. The response includes detailed information about the distribution results

## Error Handling

- Input validation for all endpoints
- Proper HTTP status codes
- Detailed error messages
- Graceful handling of node communication failures
- File size limits and type validation

## Environment Variables

- `PORT` - Server port (default: 3000)

## Testing

You can test the endpoints using curl or any HTTP client:

```bash
# Register a node
curl -X POST http://localhost:3000/register \
  -H "Content-Type: application/json" \
  -d '{"name": "test-node", "url": "http://localhost:4000"}'

# List nodes
curl http://localhost:3000/nodes

# Upload a file
curl -X POST http://localhost:3000/upload \
  -F "file=@/path/to/your/file.txt"
```
