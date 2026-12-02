# Code Walkthrough - Key Sections Explained

## File Structure

```
fs/
├── src/
│   └── server.js          # Backend server (Express + Socket.IO)
├── public/
│   └── index.html         # Frontend (React + Canvas)
├── package.json           # Dependencies
├── .env                   # Configuration
└── logs/                  # Log files
```

---

## Server Code (`src/server.js`)

### **1. Initialization (Lines 1-20)**

```javascript
require('dotenv').config();  // Load environment variables
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' },  // Allow all origins (for development)
  pingTimeout: 60000,     // WebSocket timeout
  pingInterval: 25000     // Heartbeat interval
});
```

**Explanation:**
- Creates HTTP server
- Attaches Socket.IO to HTTP server
- Configures CORS for WebSocket connections

---

### **2. Storage Layer (Lines 48-122)**

```javascript
// In-memory storage (fallback)
const inMemoryStore = {
  documents: new Map(),    // documentId → {content, version, drawingPaths}
  operations: new Map()    // documentId → [operations]
};

// MongoDB connection (optional)
let mongoClient = null;
let db = null;

async function getDocument(documentId) {
  // Try MongoDB first
  if (db) {
    const doc = await db.collection('documents').findOne({ documentId });
    return doc || { content: '', version: 0, drawingPaths: [] };
  }
  // Fallback to in-memory
  const doc = inMemoryStore.documents.get(documentId);
  return doc || { content: '', version: 0, drawingPaths: [] };
}
```

**Explanation:**
- **Dual Storage:** MongoDB (persistent) + In-Memory (fallback)
- **Graceful Degradation:** Works even without database
- **Map Structure:** Fast lookups by documentId

---

### **3. Room Management (Lines 138-156)**

```javascript
const rooms = new Map();  // documentId → Set of socketIds
const users = new Map();  // socketId → {userId, userName, documentId, color}

function getRoomUsers(documentId) {
  const socketIds = rooms.get(documentId) || new Set();
  return Array.from(socketIds)
    .map(socketId => users.get(socketId))
    .filter(Boolean);
}
```

**Explanation:**
- **Rooms Map:** Tracks which users are in which document
- **Users Map:** Stores user information by socket ID
- **Isolation:** Users only see updates for their document

---

### **4. Socket Connection Handler (Lines 172-225)**

```javascript
io.on('connection', (socket) => {
  // Generate unique user ID
  const userId = `user-${uuidv4().substring(0, 8)}`;
  const userName = `Guest-${userId.substring(5)}`;
  
  // Store user info
  users.set(socket.id, { userId, userName, documentId: null, color });
  
  // Handle joining document
  socket.on('join-document', async ({ documentId }) => {
    // Leave previous document
    if (user.documentId) {
      socket.leave(`doc:${user.documentId}`);
    }
    
    // Join new document room
    user.documentId = documentId;
    rooms.get(documentId).add(socket.id);
    socket.join(`doc:${documentId}`);
    
    // Send current document state
    const doc = await getDocument(documentId);
    socket.emit('document-state', {
      documentId,
      content: doc.content,
      version: doc.version,
      drawingPaths: doc.drawingPaths || []
    });
    
    // Broadcast presence update
    io.to(`doc:${documentId}`).emit('presence-update', {
      users: getRoomUsers(documentId)
    });
  });
});
```

**Explanation:**
- **Connection:** New user connects → assign ID → store info
- **Join Document:** User joins room → get document state → notify others
- **Room System:** Socket.IO rooms isolate users by document

---

### **5. Text Operation Handler (Lines 228-293)**

```javascript
socket.on('edit-operation', async ({ documentId, operation, correlationId }) => {
  // Get current document
  const doc = await getDocument(documentId);
  let newContent = doc.content;
  let newVersion = doc.version + 1;
  
  // Apply operation
  if (operation.type === 'insert') {
    newContent = newContent.substring(0, operation.position) + 
                 operation.content + 
                 newContent.substring(operation.position);
  } else if (operation.type === 'delete') {
    newContent = newContent.substring(0, operation.position) + 
                 newContent.substring(operation.position + operation.length);
  }
  
  // Save document
  await saveDocument(documentId, newContent, newVersion);
  await saveOperation(documentId, operation, newVersion, correlationId);
  
  // Broadcast to ALL users in room (including sender)
  io.to(`doc:${documentId}`).emit('operation-broadcast', {
    documentId,
    operation,
    version: newVersion,
    correlationId,
    userId: user.userId
  });
  
  // Send acknowledgment
  socket.emit('operation-ack', { correlationId, success: true, version: newVersion });
});
```

**Explanation:**
- **Receive Operation:** Client sends edit operation
- **Apply Operation:** Server modifies document content
- **Save:** Store updated document and operation
- **Broadcast:** Send to ALL users (key for synchronization)
- **Acknowledge:** Confirm to sender

---

### **6. Drawing Operation Handler (Lines 311-389)**

```javascript
socket.on('draw-operation', async ({ documentId, operation, correlationId }) => {
  const doc = await getDocument(documentId);
  let drawingPaths = doc.drawingPaths || [];
  let newVersion = doc.version + 1;
  
  // Handle different drawing operation types
  if (operation.type === 'draw-start') {
    // Create new path
    const newPath = {
      id: operation.pathId,
      userId: user.userId,
      color: operation.color,
      size: operation.size,
      tool: operation.tool,
      points: [operation.point]
    };
    drawingPaths.push(newPath);
  } else if (operation.type === 'draw-move') {
    // Add point to existing path
    const path = drawingPaths.find(p => p.id === operation.pathId);
    if (path) {
      path.points.push(operation.point);
    }
  } else if (operation.type === 'clear-canvas') {
    drawingPaths = [];
  }
  
  // Save and broadcast
  await saveDocument(documentId, doc.content, newVersion, drawingPaths);
  io.to(`doc:${documentId}`).emit('operation-broadcast', {
    documentId, operation, version: newVersion, correlationId
  });
});
```

**Explanation:**
- **Path-Based:** Each drawing stroke is a path with points
- **Operations:** Start (new path), Move (add points), End (complete), Clear
- **Storage:** Paths stored as array in document
- **Broadcast:** All users receive drawing updates

---

##  Client Code (`public/index.html`)

### **1. React Component Setup (Lines 21-39)**

```javascript
const UDITsEditor = () => {
  // State management
  const [socket, setSocket] = useState(null);
  const [content, setContent] = useState('');
  const [syncStatus, setSyncStatus] = useState('disconnected');
  const [mode, setMode] = useState('text'); // 'text' or 'drawing'
  
  // Refs for mutable values
  const canvasRef = useRef(null);
  const ctxRef = useRef(null);
  const drawingPathsRef = useRef([]);
  const pendingOperationsRef = useRef(new Set());
};
```

**Explanation:**
- **useState:** Manages component state (re-renders on change)
- **useRef:** Stores mutable values (doesn't trigger re-render)
- **State:** Content, users, sync status
- **Refs:** Canvas context, drawing paths, pending operations

---

### **2. Socket Connection (Lines 183-209)**

```javascript
useEffect(() => {
  const serverUrl = window.location.origin;  // Same port as page
  const newSocket = io(serverUrl, {
    reconnection: true,
    reconnectionAttempts: Infinity,
    transports: ['websocket', 'polling']
  });
  
  newSocket.on('connect', () => {
    setSyncStatus('connected');
    newSocket.emit('join-document', { documentId });
  });
  
  newSocket.on('connect_error', (error) => {
    setSyncStatus('error');
  });
  
  setSocket(newSocket);
  
  return () => {
    newSocket.disconnect();  // Cleanup on unmount
  };
}, [documentId]);
```

**Explanation:**
- **useEffect:** Runs on component mount
- **Connection:** Connects to server using same origin
- **Event Handlers:** Handle connect, error, disconnect
- **Cleanup:** Disconnects when component unmounts

---

### **3. Document State Handler (Lines 222-230)**

```javascript
newSocket.on('document-state', (data) => {
  setContent(data.content || '');
  if (data.drawingPaths) {
    drawingPathsRef.current = data.drawingPaths;
    if (mode === 'drawing') {
      setTimeout(() => redrawCanvas(), 200);
    }
  }
  lastVersionRef.current = data.version;
  setSyncStatus('synced');
});
```

**Explanation:**
- **Initial Load:** Receives document state when joining
- **Text Content:** Sets text editor content
- **Drawing Paths:** Loads existing drawings
- **Redraw:** Renders drawings on canvas
- **Version:** Tracks document version

---

### **4. Operation Broadcast Handler (Lines 232-293)**

```javascript
newSocket.on('operation-broadcast', (data) => {
  const { operation, correlationId, userId } = data;
  
  // Check if this is our own operation
  if (pendingOperationsRef.current.has(correlationId)) {
    // Our operation - just mark as applied
    pendingOperationsRef.current.delete(correlationId);
    setOperationLog(prev => prev.map(op => 
      op.id === correlationId ? { ...op, status: 'applied' } : op
    ));
    return;
  }
  
  // Other user's operation - apply it
  if (operation.type === 'insert') {
    setContent(prev => {
      const pos = operation.position;
      return prev.substring(0, pos) + operation.content + prev.substring(pos);
    });
  } else if (operation.type === 'draw-start') {
    const newPath = {
      id: operation.pathId,
      color: operation.color,
      size: operation.size,
      tool: operation.tool,
      points: [operation.point]
    };
    drawingPathsRef.current.push(newPath);
    if (mode === 'drawing') {
      drawPoint(operation.point, operation.color, operation.size, operation.tool);
    }
  }
  // ... handle other operation types
});
```

**Explanation:**
- **Own Operations:** Already applied optimistically, just mark as confirmed
- **Other Users:** Apply operation to local state
- **Text Operations:** Modify content string
- **Drawing Operations:** Add paths and render on canvas

---

### **5. Text Editing Handler (Lines 395-408)**

```javascript
const handleContentChange = useCallback((e) => {
  const newContent = e.target.value;
  const previousContent = content;
  
  setContent(newContent);  // Optimistic update
  setSyncStatus('syncing');
  
  // Determine operation type
  let operation;
  if (newContent.length > previousContent.length) {
    // Insert
    const insertedText = newContent.substring(previousContent.length);
    operation = {
      type: 'insert',
      content: insertedText,
      position: previousContent.length
    };
  } else if (newContent.length < previousContent.length) {
    // Delete
    operation = {
      type: 'delete',
      position: newContent.length,
      length: previousContent.length - newContent.length
    };
  }
  
  // Send to server
  const correlationId = `op-${Date.now()}-${Math.random()}`;
  pendingOperationsRef.current.add(correlationId);
  socket.emit('edit-operation', { documentId, operation, correlationId });
}, [content, socket, documentId]);
```

**Explanation:**
- **Optimistic Update:** Show change immediately
- **Operation Detection:** Compare old vs new content
- **Operation Creation:** Create insert/delete operation
- **Send to Server:** Emit via Socket.IO
- **Track Pending:** Add to pending operations set

---

### **6. Drawing Handlers (Lines 440-579)**

```javascript
const handleDrawStart = useCallback((e) => {
  const point = getCanvasPoint(e);  // Get mouse position
  const pathId = `path-${Date.now()}-${Math.random()}`;
  
  // Create new path
  currentPathRef.current = {
    id: pathId,
    color: drawingColor,
    size: drawingSize,
    tool: drawingTool,
    points: [point]
  };
  
  // Draw locally
  drawPoint(point, drawingColor, drawingSize, drawingTool);
  
  // Send to server
  const correlationId = `draw-start-${Date.now()}-${Math.random()}`;
  socket.emit('draw-operation', {
    documentId,
    operation: {
      type: 'draw-start',
      pathId,
      point,
      color: drawingColor,
      size: drawingSize,
      tool: drawingTool
    },
    correlationId
  });
  
  drawingPathsRef.current.push(currentPathRef.current);
}, [mode, socket, documentId, drawingColor, drawingSize, drawingTool]);
```

**Explanation:**
- **Mouse Events:** Capture mousedown, mousemove, mouseup
- **Point Calculation:** Convert screen coordinates to canvas coordinates
- **Path Creation:** Create path object with points
- **Local Rendering:** Draw immediately for instant feedback
- **Server Sync:** Send operation to server for broadcasting

---

### **7. Canvas Rendering (Lines 143-181)**

```javascript
const redrawCanvas = useCallback(() => {
  if (!ctxRef.current || !canvasRef.current) return;
  
  const ctx = ctxRef.current;
  const dpr = window.devicePixelRatio || 1;
  const width = canvasRef.current.width / dpr;
  const height = canvasRef.current.height / dpr;
  
  // Clear canvas
  ctx.clearRect(0, 0, width, height);
  
  // Redraw all paths
  drawingPathsRef.current.forEach((path) => {
    if (!path.points || path.points.length === 0) return;
    
    ctx.strokeStyle = path.color;
    ctx.lineWidth = path.size;
    ctx.globalCompositeOperation = path.tool === 'eraser' ? 'destination-out' : 'source-over';
    
    ctx.beginPath();
    ctx.moveTo(path.points[0].x, path.points[0].y);
    
    for (let i = 1; i < path.points.length; i++) {
      ctx.lineTo(path.points[i].x, path.points[i].y);
    }
    
    ctx.stroke();
  });
}, []);
```

**Explanation:**
- **Clear:** Remove all existing drawings
- **Iterate Paths:** Loop through all stored paths
- **Render:** Draw each path using Canvas API
- **Styling:** Apply color, size, tool (eraser uses different composite operation)
- **Device Pixel Ratio:** Handle high-DPI displays

---

##  Key Concepts Explained

### **1. Optimistic Updates**
```javascript
// Client applies change immediately
setContent(newContent);

// Then sends to server
socket.emit('edit-operation', { operation });

// Server confirms later
// If confirmation fails, can rollback
```

**Why:** Instant user feedback, better UX

---

### **2. Correlation IDs**
```javascript
const correlationId = `op-${Date.now()}-${Math.random()}`;
pendingOperationsRef.current.add(correlationId);

// Later, when broadcast received:
if (pendingOperationsRef.current.has(correlationId)) {
  // This is our own operation
}
```

**Why:** Track operations, avoid duplicates, link logs

---

### **3. Room System**
```javascript
// Server side:
socket.join(`doc:${documentId}`);  // Join room
io.to(`doc:${documentId}`).emit('operation-broadcast', data);  // Broadcast to room
```

**Why:** Isolate users by document, efficient broadcasting

---

### **4. Version Control**
```javascript
// Each operation increments version
let newVersion = doc.version + 1;
await saveDocument(documentId, newContent, newVersion);
```

**Why:** Track document state, enable future features (undo, history)

---

## Important Code Patterns

1. **useCallback:** Memoize functions to prevent unnecessary re-renders
2. **useRef:** Store mutable values that don't trigger re-renders
3. **useEffect:** Handle side effects (connections, subscriptions)
4. **Map/Set:** Fast lookups for rooms and users
5. **Async/Await:** Handle database operations
6. **Error Handling:** Try-catch blocks for graceful failures

---

**Study this along with VIVA_PREPARATION.md for complete understanding!**

