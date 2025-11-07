# Node App - File Receiver Node

A Node.js Express server that automatically registers with the CMS and receives files for storage.

## Features

- **Auto-Registration**: Automatically registers with the CMS server at startup
- **File Reception**: Receives files from CMS via `/receive-file` endpoint
- **Direct Upload**: Supports direct file uploads via `/upload` endpoint
- **File Management**: Lists and manages received files
- **Retry Logic**: Implements exponential backoff for CMS registration
- **Error Handling**: Comprehensive error handling and logging

## Installation

1. Navigate to the node-app directory:
```bash
cd node-app
```

2. Install dependencies:
```bash
npm install
```

3. Start the server:
```bash
npm start
```

The server will start on port 4000 by default and automatically register with the CMS.

## Environment Variables

- `PORT` - Server port (default: 4000)
- `NODE_NAME` - Node identifier (default: `node-{PORT}`)
- `CMS_URL` - CMS server URL (default: `http://localhost:3000`)

## API Endpoints

### 1. Health Check
- **GET** `/`
- Returns node status and information

**Response:**
```json
{
  "message": "Node App Server",
  "name": "node-4000",
  "port": 4000,
  "status": "running",
  "receivedDir": "/path/to/received"
}
```

### 2. Receive File (from CMS)
- **POST** `/receive-file`
- Receives files from the CMS server (binary data)
- Uses `X-Original-Filename` header for filename

**Response:**
```json
{
  "message": "File received and saved successfully",
  "originalFilename": "document.pdf",
  "savedFilename": "1699123456789-document.pdf",
  "size": 1024,
  "path": "/path/to/received/1699123456789-document.pdf",
  "receivedAt": "2025-11-07T..."
}
```

### 3. Direct Upload
- **POST** `/upload`
- Direct file upload using form-data
- Field name: `file`

**Response:**
```json
{
  "message": "File uploaded successfully",
  "file": {
    "originalName": "document.pdf",
    "filename": "1699123456789-document.pdf",
    "size": 1024,
    "mimetype": "application/pdf",
    "path": "/path/to/received/1699123456789-document.pdf"
  },
  "receivedAt": "2025-11-07T..."
}
```

### 4. List Files
- **GET** `/files`
- Lists all received files

**Response:**
```json
{
  "message": "Files retrieved successfully",
  "count": 2,
  "files": [
    {
      "filename": "1699123456789-document.pdf",
      "size": 1024,
      "created": "2025-11-07T...",
      "modified": "2025-11-07T..."
    }
  ]
}
```

## File Storage

- Files are stored in the `received/` directory
- Filenames are prefixed with timestamp to avoid conflicts
- Original filenames are preserved in the format: `{timestamp}-{originalname}`
- Maximum file size: 50MB

## CMS Registration

The node automatically registers with the CMS server at startup:

1. **Registration Process:**
   - Sends POST request to `{CMS_URL}/register`
   - Includes node name and URL
   - Implements retry logic with exponential backoff

2. **Registration Data:**
   ```json
   {
     "name": "node-4000",
     "url": "http://localhost:4000"
   }
   ```

3. **Retry Logic:**
   - Maximum 5 attempts
   - Exponential backoff (2^attempt seconds)
   - Continues even if registration fails

## Integration with CMS

Once registered, the node can receive files from the CMS:

1. **File Distribution Flow:**
   - User uploads file to CMS (`POST /upload`)
   - CMS distributes file to all active nodes
   - Node receives file via `/receive-file` endpoint
   - File is saved to `received/` directory

2. **Communication:**
   - CMS sends binary data with `X-Original-Filename` header
   - Node responds with success/failure status
   - Failed nodes are marked as inactive in CMS

## Testing

You can test the endpoints using curl:

```bash
# Check node status
curl http://localhost:4000/

# Upload a file directly
curl -X POST http://localhost:4000/upload \
  -F "file=@/path/to/your/file.txt"

# List received files
curl http://localhost:4000/files

# Test file reception (simulating CMS)
curl -X POST http://localhost:4000/receive-file \
  -H "X-Original-Filename: test.txt" \
  -H "Content-Type: application/octet-stream" \
  --data-binary @/path/to/your/file.txt
```

## Directory Structure

```
node-app/
├── package.json          # Project configuration
├── server.js            # Main Express server
├── README.md           # This documentation
├── received/           # Directory for received files
└── node_modules/       # Dependencies
```

## Logging

The server provides detailed console logging:
- 🚀 Server startup information
- 📥 File reception notifications
- ✅ Successful operations
- ❌ Error conditions
- 📁 File system operations

## Error Handling

- Network errors during CMS registration
- File system errors during file operations
- Invalid file uploads
- Missing or corrupted data
- Server communication failures
