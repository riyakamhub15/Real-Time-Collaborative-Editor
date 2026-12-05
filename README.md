# Real-Time Collaborative Editor

A full-stack real-time collaborative editor that allows multiple users to work together on a shared document, edit text simultaneously, and collaborate through a shared drawing canvas.

 **Live Demo:** [Try the Application](https://real-time-collaborative-editor-three.vercel.app/)

 **GitHub Repository:** [Real-Time-Collaborative-Editor](https://github.com/riyakamhub15/Real-Time-Collaborative-Editor)

---

##  Features

- **Real-Time Collaboration:** Multiple users can edit the same document simultaneously.
- **Live Text Editing:** Changes are synchronized between connected users using Socket.IO.
- **Collaborative Drawing:** Draw on a shared canvas with real-time synchronization.
- **Drawing Tools:** Supports drawing, color selection, brush size and eraser functionality.
- **Active Users:** View users currently connected to the document.
- **Operation Tracking:** Monitor editing and drawing operations through an operation log.
- **Document Rooms:** Users can join shared document rooms.
- **Connection Status:** Monitor the real-time connection and synchronization status.
- **Modular Architecture:** Reusable React components and custom hooks for maintainable code.

##  Tech Stack

| Category | Technologies |
|---|---|
| Frontend | React.js, Vite, CSS |
| Backend | Node.js, Express.js |
| Real-Time Communication | Socket.IO |
| Database | MongoDB (optional, with in-memory fallback) |
| Version Control | Git, GitHub |
| Frontend Deployment | Vercel |
| Backend Deployment | Render |

##  Project Architecture

```text
Real-Time-Collaborative-Editor/
│
├── frontend/
│   ├── index.html
│   └── src/
│       ├── components/
│       │   ├── ActiveUsers.jsx
│       │   ├── DrawingCanvas.jsx
│       │   ├── DrawingToolbar.jsx
│       │   ├── EditorHeader.jsx
│       │   ├── OperationLog.jsx
│       │   └── TextEditor.jsx
│       │
│       ├── hooks/
│       │   ├── useCanvas.js
│       │   ├── useDrawing.js
│       │   ├── useSocket.js
│       │   └── useTextEditor.js
│       │
│       ├── styles/
│       │   └── global.css
│       │
│       ├── App.jsx
│       └── main.jsx
│
├── public/
│   └── index.html
│
├── src/
│   └── server.js
│
├── .env
├── .gitignore
├── package.json
├── vite.config.js
└── README.md
```

##  Installation and Setup

### 1. Clone the Repository

```bash
git clone https://github.com/riyakamhub15/Real-Time-Collaborative-Editor.git
```

```bash
cd Real-Time-Collaborative-Editor
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Create a `.env` file in the project root:

```env
NODE_ENV=development
PORT=3005

MONGODB_URI=

JWT_SECRET=your_secret_key

WS_PING_TIMEOUT=60000
WS_PING_INTERVAL=25000

LOG_LEVEL=debug
```

MongoDB is optional in the current implementation. The application supports in-memory storage when a database connection is unavailable.

### 4. Start the Backend

```bash
npm run dev
```

Backend runs at:

```text
http://localhost:3005
```

### 5. Start the Frontend

Open another terminal in the project root:

```bash
npm run client
```

Frontend runs at:

```text
http://localhost:5173
```

##  Deployment

The application is deployed using:

- **Frontend:** Vercel
- **Backend:** Render

| Service | Deployment URL |
|---|---|
| Frontend | https://real-time-collaborative-editor-three.vercel.app/ |
| Backend | https://real-time-collaborative-editor-bkdn.onrender.com |
| Backend Health Check | https://real-time-collaborative-editor-bkdn.onrender.com/health |

The frontend connects to the backend through the `VITE_SERVER_URL` environment variable.

##  Key Learning Outcomes

Building this project provided hands-on experience with:

- **Full-Stack Development:** Building and integrating a React frontend with a Node.js and Express backend.
- **Real-Time Communication:** Implementing bidirectional communication using Socket.IO for instant updates between connected users.
- **Collaborative Editing:** Managing text-editing operations and synchronizing document changes across multiple clients.
- **Canvas Development:** Working with the HTML5 Canvas API to implement drawing tools, mouse interactions, and shared drawing functionality.
- **React Architecture:** Creating reusable components and custom hooks to separate UI, socket communication, text editing, and drawing logic.
- **State Management:** Managing application state, user presence, connection status, and pending operations using React hooks.
- **Backend Development:** Creating server-side event handlers and REST API endpoints using Express.js.
- **Database Integration:** Exploring MongoDB connectivity and implementing an in-memory fallback mechanism.
- **Deployment:** Deploying the frontend on Vercel and the backend on Render.
- **Version Control:** Managing project development, commits, and remote repository updates using Git and GitHub.

##  Future Enhancements

- User authentication and authorization.
- Persistent document storage using MongoDB.
- Document creation, sharing, and management.
- Unique document access links.
- Improved mobile responsiveness.
- Enhanced conflict resolution for simultaneous edits.

##  Author

**Riya Kamboj**

- GitHub: [@riyakamhub15](https://github.com/riyakamhub15)

---

If you find this project interesting, consider giving the repository a star!