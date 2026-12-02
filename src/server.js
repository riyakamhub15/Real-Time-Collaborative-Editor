require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const winston = require('winston');
const { v4: uuidv4 } = require('uuid');
const { MongoClient } = require('mongodb');

// Initialize Express app
const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  },
  pingTimeout: parseInt(process.env.WS_PING_TIMEOUT) || 60000,
  pingInterval: parseInt(process.env.WS_PING_INTERVAL) || 25000
});

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Logger setup
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.printf(({ timestamp, level, message }) => {
      return `${timestamp} [${level.toUpperCase()}]: ${message}`;
    })
  ),
  transports: [
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.simple()
      )
    }),
    new winston.transports.File({ filename: 'logs/error.log', level: 'error' }),
    new winston.transports.File({ filename: 'logs/combined.log' })
  ]
});

// In-memory storage (fallback when DB unavailable)
const inMemoryStore = {
  documents: new Map(),
  operations: new Map()
};

// MongoDB connection (optional)
let mongoClient = null;
let db = null;

async function connectMongoDB() {
  try {
    if (process.env.MONGODB_URI) {
      mongoClient = new MongoClient(process.env.MONGODB_URI);
      await mongoClient.connect();
      db = mongoClient.db();
      logger.info(' Connected to MongoDB');
      return true;
    }
  } catch (error) {
    logger.warn(' MongoDB not available, using in-memory storage: ' + error.message);
    return false;
  }
  return false;
}

// Document storage functions
async function getDocument(documentId) {
  if (db) {
    try {
      const doc = await db.collection('documents').findOne({ documentId });
      if (doc) {
        return { 
          content: doc.content || '', 
          version: doc.version || 0,
          drawingPaths: doc.drawingPaths || []
        };
      }
    } catch (error) {
      logger.error('Error reading from MongoDB: ' + error.message);
    }
  }
  
  // Fallback to in-memory
  const doc = inMemoryStore.documents.get(documentId);
  return doc || { content: '', version: 0, drawingPaths: [] };
}

async function saveDocument(documentId, content, version, drawingPaths = null) {
  if (db) {
    try {
      const updateDoc = { documentId, content, version, updatedAt: new Date() };
      if (drawingPaths !== null) {
        updateDoc.drawingPaths = drawingPaths;
      }
      await db.collection('documents').updateOne(
        { documentId },
        { $set: updateDoc },
        { upsert: true }
      );
      return;
    } catch (error) {
      logger.error('Error saving to MongoDB: ' + error.message);
    }
  }
  
  // Fallback to in-memory
  const doc = inMemoryStore.documents.get(documentId) || { content: '', version: 0, drawingPaths: [] };
  doc.content = content;
  doc.version = version;
  if (drawingPaths !== null) {
    doc.drawingPaths = drawingPaths;
  }
  inMemoryStore.documents.set(documentId, doc);
}

async function saveOperation(documentId, operation, version, correlationId) {
  if (db) {
    try {
      await db.collection('operations').insertOne({
        documentId,
        operation,
        version,
        correlationId,
        timestamp: new Date()
      });
      return;
    } catch (error) {
      logger.error('Error saving operation to MongoDB: ' + error.message);
    }
  }
  
  // Fallback to in-memory
  if (!inMemoryStore.operations.has(documentId)) {
    inMemoryStore.operations.set(documentId, []);
  }
  inMemoryStore.operations.get(documentId).push({
    operation,
    version,
    correlationId,
    timestamp: new Date()
  });
}

// Room management
const rooms = new Map(); // documentId -> Set of socketIds
const users = new Map(); // socketId -> { userId, userName, documentId, color }

function getUserColor(userId) {
  const colors = ['#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E2'];
  const hash = userId.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
  return colors[hash % colors.length];
}

function getRoomUsers(documentId) {
  const socketIds = rooms.get(documentId) || new Set();
  return Array.from(socketIds)
    .map(socketId => {
      const user = users.get(socketId);
      return user ? { ...user, socketId } : null;
    })
    .filter(Boolean);
}

// Sync tracking
const syncTracking = new Map(); // documentId -> { operationCount, syncEvents, lastSync }

function updateSyncTracking(documentId) {
  if (!syncTracking.has(documentId)) {
    syncTracking.set(documentId, { operationCount: 0, syncEvents: 0, lastSync: null });
  }
  const tracking = syncTracking.get(documentId);
  tracking.operationCount++;
  tracking.syncEvents++;
  tracking.lastSync = new Date().toISOString();
}

// Socket.IO connection handling
io.on('connection', (socket) => {
  const userId = `user-${uuidv4().substring(0, 8)}`;
  const userName = `Guest-${userId.substring(5)}`;
  const userColor = getUserColor(userId);
  
  users.set(socket.id, { userId, userName, documentId: null, color: userColor });
  logger.info(` User connected: ${userId} (${userName})`);

  // Join document
  socket.on('join-document', async ({ documentId }) => {
    try {
      const user = users.get(socket.id);
      if (!user) return;

      // Leave previous document if any
      if (user.documentId) {
        const prevRoom = rooms.get(user.documentId);
        if (prevRoom) {
          prevRoom.delete(socket.id);
          socket.leave(`doc:${user.documentId}`);
        }
      }

      // Join new document
      user.documentId = documentId;
      if (!rooms.has(documentId)) {
        rooms.set(documentId, new Set());
      }
      rooms.get(documentId).add(socket.id);
      socket.join(`doc:${documentId}`);

      logger.info(` User ${userName} joining document: ${documentId}`);

      // Get current document state
      const doc = await getDocument(documentId);
      
      // Send document state to user
      socket.emit('document-state', {
        documentId,
        content: doc.content,
        version: doc.version,
        drawingPaths: doc.drawingPaths || []
      });

      // Broadcast presence update
      const roomUsers = getRoomUsers(documentId);
      io.to(`doc:${documentId}`).emit('presence-update', {
        documentId,
        users: roomUsers
      });
    } catch (error) {
      logger.error('Error joining document: ' + error.message);
      socket.emit('error', { message: 'Failed to join document' });
    }
  });

  // Handle edit operations
  socket.on('edit-operation', async ({ documentId, operation, correlationId }) => {
    try {
      const user = users.get(socket.id);
      if (!user || user.documentId !== documentId) {
        logger.warn(` Operation from user not in document: ${documentId}`);
        return;
      }

      logger.info(` Operation received [${correlationId}] in room ${documentId} from ${user.userName}`);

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
      } else if (operation.type === 'replace') {
        newContent = operation.content;
      }

      // Save document and operation
      await saveDocument(documentId, newContent, newVersion);
      await saveOperation(documentId, operation, newVersion, correlationId);
      
      logger.info(` Operation persisted [${correlationId}] - Doc version now: ${newVersion}`);

      // Update sync tracking
      updateSyncTracking(documentId);

      // Broadcast to ALL users in the room (including sender) - THIS IS THE KEY FIX
      const broadcastData = {
        documentId,
        operation,
        version: newVersion,
        correlationId,
        userId: user.userId,
        userName: user.userName
      };

      logger.info(` Broadcasting operation [${correlationId}] to room doc:${documentId}`);
      io.to(`doc:${documentId}`).emit('operation-broadcast', broadcastData);
      
      // Send acknowledgment
      socket.emit('operation-ack', {
        correlationId,
        success: true,
        version: newVersion
      });

      logger.info(` Operation [${correlationId}] completed - Broadcast to room`);
    } catch (error) {
      logger.error('Error processing operation: ' + error.message);
      socket.emit('operation-ack', {
        correlationId,
        success: false,
        error: error.message
      });
    }
  });

  // Handle drawing operations
  socket.on('draw-operation', async ({ documentId, operation, correlationId }) => {
    try {
      const user = users.get(socket.id);
      if (!user || user.documentId !== documentId) {
        logger.warn(` Drawing operation from user not in document: ${documentId}`);
        return;
      }

      logger.info(` Drawing operation received [${correlationId}] in room ${documentId} from ${user.userName}`);

      // Get current document
      const doc = await getDocument(documentId);
      let drawingPaths = doc.drawingPaths || [];
      let newVersion = doc.version + 1;

      // Handle different drawing operation types
      if (operation.type === 'draw-start') {
        // Start a new path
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
      } else if (operation.type === 'draw-end') {
        // Path is complete, no action needed
      } else if (operation.type === 'clear-canvas') {
        // Clear all drawings
        drawingPaths = [];
      }

      // Save document with updated drawing paths
      await saveDocument(documentId, doc.content, newVersion, drawingPaths);
      await saveOperation(documentId, operation, newVersion, correlationId);
      
      logger.info(` Drawing operation persisted [${correlationId}] - Doc version now: ${newVersion}`);

      // Update sync tracking
      updateSyncTracking(documentId);

      // Broadcast to ALL users in the room (including sender)
      const broadcastData = {
        documentId,
        operation,
        version: newVersion,
        correlationId,
        userId: user.userId,
        userName: user.userName
      };

      logger.info(` Broadcasting drawing operation [${correlationId}] to room doc:${documentId}`);
      io.to(`doc:${documentId}`).emit('operation-broadcast', broadcastData);
      
      // Send acknowledgment
      socket.emit('operation-ack', {
        correlationId,
        success: true,
        version: newVersion
      });

      logger.info(` Drawing operation [${correlationId}] completed - Broadcast to room`);
    } catch (error) {
      logger.error('Error processing drawing operation: ' + error.message);
      socket.emit('operation-ack', {
        correlationId,
        success: false,
        error: error.message
      });
    }
  });

  // Handle disconnection
  socket.on('disconnect', () => {
    const user = users.get(socket.id);
    if (user && user.documentId) {
      const room = rooms.get(user.documentId);
      if (room) {
        room.delete(socket.id);
        if (room.size === 0) {
          rooms.delete(user.documentId);
        } else {
          // Broadcast presence update
          const roomUsers = getRoomUsers(user.documentId);
          io.to(`doc:${user.documentId}`).emit('presence-update', {
            documentId: user.documentId,
            users: roomUsers
          });
        }
      }
    }
    users.delete(socket.id);
    logger.info(` User disconnected: ${socket.id}`);
  });
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    activeConnections: io.engine.clientsCount
  });
});

// Debug endpoint
app.get('/debug/rooms', (req, res) => {
  const roomData = {};
  rooms.forEach((socketIds, documentId) => {
    const roomUsers = getRoomUsers(documentId);
    const tracking = syncTracking.get(documentId) || { operationCount: 0, syncEvents: 0, lastSync: null };
    roomData[documentId] = {
      userCount: socketIds.size,
      users: roomUsers.map(u => u.userName),
      syncTracking: tracking
    };
  });
  res.json(roomData);
});

// Metrics endpoint
app.get('/metrics', (req, res) => {
  res.json({
    activeConnections: io.engine.clientsCount,
    activeRooms: rooms.size,
    totalDocuments: inMemoryStore.documents.size,
    syncTracking: Object.fromEntries(syncTracking)
  });
});

// Start server
const PORT = process.env.PORT || 3001;

async function startServer() {
  await connectMongoDB();
  
  server.listen(PORT, () => {
    logger.info(` Collaborative Editor server running on http://localhost:${PORT}`);
    logger.info(` Debug endpoint: http://localhost:${PORT}/debug/rooms`);
    logger.info(` Health check: http://localhost:${PORT}/health`);
  });
}

startServer().catch(error => {
  logger.error('Failed to start server: ' + error.message);
  process.exit(1);
});

// Graceful shutdown
process.on('SIGTERM', async () => {
  logger.info('SIGTERM received, shutting down gracefully...');
  if (mongoClient) {
    await mongoClient.close();
  }
  server.close(() => {
    logger.info('Server closed');
    process.exit(0);
  });
});

