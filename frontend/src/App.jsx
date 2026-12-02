import { useState, useEffect, useRef, useCallback } from "react";
import useSocket from "./hooks/useSocket";
import ActiveUsers from "./components/ActiveUsers";
import EditorHeader from "./components/EditorHeader";
import TextEditor from "./components/TextEditor";
import DrawingToolbar from "./components/DrawingToolbar";
import DrawingCanvas from "./components/DrawingCanvas";
import OperationLog from "./components/OperationLog";
import useCanvas from "./hooks/useCanvas";
import useTextEditor from "./hooks/useTextEditor";
import useDrawing from "./hooks/useDrawing";

const CollaborativeEditor = () => {
  const [documentId, setDocumentId] = useState("doc-default");
  const [content, setContent] = useState("");
  const [users, setUsers] = useState([]);
  const [operationLog, setOperationLog] = useState([]);
  const [mode, setMode] = useState("text");
  const [drawingColor, setDrawingColor] = useState("#000000");
  const [drawingSize, setDrawingSize] = useState(5);
  const [drawingTool, setDrawingTool] = useState("pen");
  const [isDrawing, setIsDrawing] = useState(false);
const {socket, syncStatus, setSyncStatus} = useSocket();
  const lastVersionRef = useRef(0);
  const pendingOperationsRef = useRef(new Set());

const { canvasRef, ctxRef, drawingPathsRef, currentPathRef, lastPointRef,
 initCanvas, redrawCanvas, drawPoint, drawLine, getCanvasPoint} = useCanvas(mode);

  useEffect(() => {
    initCanvas();

    const handleResize = () => {
      if (mode === "drawing") initCanvas();
    };

    window.addEventListener("resize", handleResize);

    return () => window.removeEventListener("resize", handleResize);
  }, [mode, initCanvas]);

  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();

      setOperationLog((prev) => {
        let updated = false;

        const newLog = prev.map((op) => {
          if (
            op.status === "pending" &&
            op.createdAt &&
            now - op.createdAt > 5000
          ) {
            updated = true;
            pendingOperationsRef.current.delete(op.id);

            return { ...op, status: "applied" };
          }

          return op;
        });

        return updated ? newLog : prev;
      });
    }, 2000);

    return () => clearInterval(interval);
  }, []);

 // SOCKET CONNECTION
useEffect(() => {
  if (!socket) return;

  console.log("Initializing socket connection...");

  const newSocket = socket;
  

    newSocket.on("connect", () => {
      console.log("Connected to Collaborative Editor server");
      setSyncStatus("connected");
      newSocket.emit("join-document", { documentId });
    });

    newSocket.on("connect_error", (error) => {
      console.error("Connection error:", error);
      setSyncStatus("error");
    });

    newSocket.on("document-state", (data) => {
      setContent(data.content || "");

      if (Array.isArray(data.drawingPaths)) {
        drawingPathsRef.current = data.drawingPaths;

        if (mode === "drawing") {
          setTimeout(() => {
            if (ctxRef.current && canvasRef.current) {
              redrawCanvas();
            }
          }, 200);
        }
      } else {
        drawingPathsRef.current = [];
      }

      lastVersionRef.current = data.version || 0;
      setSyncStatus("synced");
    });

    newSocket.on("operation-broadcast", (data) => {
      const { operation, version, correlationId, userId } = data;

      const isOwnOperation =
        pendingOperationsRef.current.has(correlationId);

      if (isOwnOperation) {
        pendingOperationsRef.current.delete(correlationId);
        lastVersionRef.current = version;
        setSyncStatus("synced");

        setOperationLog((prev) => {
          const updated = prev.map((op) =>
            op.id === correlationId
              ? { ...op, status: "applied" }
              : op
          );

          if (!updated.some((op) => op.id === correlationId)) {
            return [
              ...updated.slice(-99),
              {
                id: correlationId,
                type: operation.type,
                timestamp: new Date().toLocaleTimeString(),
                status: "applied",
                createdAt: Date.now(),
              },
            ];
          }

          return updated;
        });

        return;
      }

      if (operation.type === "insert") {
        setContent((prev) => {
          const pos =
            operation.position !== undefined
              ? operation.position
              : prev.length;

          return (
            prev.substring(0, pos) +
            operation.content +
            prev.substring(pos)
          );
        });
      } else if (operation.type === "delete") {
        setContent((prev) => {
          const pos =
            operation.position !== undefined
              ? operation.position
              : 0;

          const len = operation.length || 1;

          return (
            prev.substring(0, pos) +
            prev.substring(pos + len)
          );
        });
      } else if (operation.type === "replace") {
        setContent(operation.content);
      } else if (operation.type === "draw-start") {
        const newPath = {
          id: operation.pathId,
          userId,
          color: operation.color,
          size: operation.size,
          tool: operation.tool,
          points: [operation.point],
        };

        if (
          !drawingPathsRef.current.find(
            (p) => p.id === operation.pathId
          )
        ) {
          drawingPathsRef.current.push(newPath);
        }

        if (mode === "drawing" && ctxRef.current) {
          setTimeout(() => {
            if (ctxRef.current) {
              drawPoint(
                operation.point,
                operation.color,
                operation.size,
                operation.tool
              );
            }
          }, 10);
        }
      } else if (operation.type === "draw-move") {
        const path = drawingPathsRef.current.find(
          (p) => p.id === operation.pathId
        );

        if (path) {
          const lastPoint = path.points[path.points.length - 1];

          if (
            !lastPoint ||
            lastPoint.x !== operation.point.x ||
            lastPoint.y !== operation.point.y
          ) {
            path.points.push(operation.point);
          }

          if (
            mode === "drawing" &&
            ctxRef.current &&
            path.points.length >= 2
          ) {
            setTimeout(() => {
              if (
                ctxRef.current &&
                path.points.length >= 2
              ) {
                const prevPoint =
                  path.points[path.points.length - 2];

                const currentPoint =
                  path.points[path.points.length - 1];

                drawLine(
                  prevPoint,
                  currentPoint,
                  operation.color,
                  operation.size,
                  operation.tool
                );
              }
            }, 10);
          }
        } else {
          drawingPathsRef.current.push({
            id: operation.pathId,
            userId,
            color: operation.color,
            size: operation.size,
            tool: operation.tool,
            points: [operation.point],
          });
        }
      } else if (operation.type === "draw-end") {
        if (mode === "drawing") {
          setTimeout(() => redrawCanvas(), 50);
        }
      } else if (operation.type === "clear-canvas") {
        drawingPathsRef.current = [];

        if (
          mode === "drawing" &&
          ctxRef.current &&
          canvasRef.current
        ) {
          const dpr = window.devicePixelRatio || 1;

          ctxRef.current.clearRect(
            0,
            0,
            canvasRef.current.width / dpr,
            canvasRef.current.height / dpr
          );
        }
      }

      lastVersionRef.current = version;
      setSyncStatus("synced");

      setOperationLog((prev) => {
        const exists = prev.some(
          (op) => op.id === correlationId
        );

        if (!exists) {
          return [
            ...prev.slice(-99),
            {
              id: correlationId,
              type: operation.type,
              timestamp: new Date().toLocaleTimeString(),
              status: "applied",
              userId,
              createdAt: Date.now(),
            },
          ];
        }

        return prev;
      });
    });

    newSocket.on("operation-ack", (data) => {
      const { correlationId, success, version } = data;

      if (success) {
        setSyncStatus("synced");

        if (version) {
          lastVersionRef.current = version;
        }

        if (correlationId) {
          setOperationLog((prev) => {
            const exists = prev.some(
              (op) => op.id === correlationId
            );

            if (exists) {
              return prev.map((op) =>
                op.id === correlationId
                  ? { ...op, status: "applied" }
                  : op
              );
            }

            return [
              ...prev.slice(-99),
              {
                id: correlationId,
                type: "unknown",
                timestamp: new Date().toLocaleTimeString(),
                status: "applied",
              },
            ];
          });

          pendingOperationsRef.current.delete(correlationId);
        }
      } else {
        setSyncStatus("error");

        if (correlationId) {
          setOperationLog((prev) =>
            prev.map((op) =>
              op.id === correlationId
                ? { ...op, status: "error" }
                : op
            )
          );

          pendingOperationsRef.current.delete(correlationId);
        }
      }
    });

    newSocket.on("presence-update", (data) => {
      setUsers(data.users || []);
    });

    newSocket.on("error", (error) => {
      console.error("Socket error:", error);
      setSyncStatus("error");
    });

    newSocket.on("disconnect", () => {
      setSyncStatus("disconnected");
    });

    newSocket.on("reconnect", () => {
      setSyncStatus("connected");
      newSocket.emit("join-document", { documentId });
    });

    newSocket.on("reconnect_attempt", () => {
      setSyncStatus("syncing");
    });

    newSocket.on("reconnect_error", () => {
      setSyncStatus("error");
    });

    newSocket.on("reconnect_failed", () => {
      setSyncStatus("error");
    });

    if (newSocket.connected) {
  newSocket.emit("join-document", { documentId });
}

newSocket.connect();

return () => {
  newSocket.removeAllListeners();
};
}, [socket, documentId]);

  // TEXT EDITING
 const { handleContentChange } = useTextEditor({content, setContent, socket, documentId,
  setSyncStatus, pendingOperationsRef, setOperationLog});

  
const {handleDrawStart, handleDrawMove, handleDrawEnd, handleClearCanvas} = useDrawing({
  mode, isDrawing, setIsDrawing, socket, documentId, drawingTool, drawingColor,
  drawingSize, getCanvasPoint, drawPoint, drawLine, canvasRef, ctxRef,
  drawingPathsRef, currentPathRef, lastPointRef, pendingOperationsRef, setOperationLog,
});


  const statusColor =
    syncStatus === "connected"
      ? "#90EE90"
      : syncStatus === "synced"
      ? "#87CEEB"
      : syncStatus === "syncing"
      ? "#FFD700"
      : syncStatus === "error"
      ? "#FF6B6B"
      : "#CCCCCC";

  return (
    <div
      style={{
        display: "flex",
        height: "100vh",
        fontFamily: "Arial, sans-serif",
        backgroundColor: "#f5f5f5",
      }}
    >
      {/* LEFT SIDEBAR */}
      <div
        style={{
          width: "250px",
          backgroundColor: "#fff",
          borderRight: "1px solid #e0e0e0",
          padding: "15px",
          overflowY: "auto",
          boxShadow: "0 2px 4px rgba(0,0,0,0.1)",
        }}
      >
        <h2
          style={{
            marginTop: 0,
            color: "#333",
            fontSize: "18px",
          }}
        >
          Collaborative Editor
        </h2>

        {/* CONNECTION STATUS */}
        <div
          style={{
            padding: "10px",
            borderRadius: "5px",
            marginBottom: "15px",
            backgroundColor: statusColor,
            color: "#000",
            fontSize: "12px",
            fontWeight: "bold",
          }}
        >
          Status: {syncStatus.toUpperCase()}

          {(syncStatus === "disconnected" || syncStatus === "error") && (
            <button
              onClick={() => {
                if (socket) {
                  socket.disconnect();
                  socket.connect();
                }

                window.location.reload();
              }}
              style={{
                marginTop: "8px",
                padding: "6px 12px",
                backgroundColor: "#3498db",
                color: "white",
                border: "none",
                borderRadius: "4px",
                cursor: "pointer",
                fontSize: "11px",
                fontWeight: "bold",
                width: "100%",
              }}
            >
              Reconnect
            </button>
          )}
        </div>

        {/* DOCUMENT INFORMATION */}
        <div
          style={{
            padding: "10px",
            backgroundColor: "#f9f9f9",
            borderRadius: "5px",
            marginBottom: "15px",
            fontSize: "12px",
          }}
        >
          <strong>Document:</strong> {documentId}
          <br />

          <strong>Version:</strong> {lastVersionRef.current}
          <br />

          <strong>Mode:</strong> {mode === "text" ? "Text" : "Drawing"}
          <br />

          {mode === "drawing" && (
            <>
              <strong>Paths:</strong> {drawingPathsRef.current.length}
            </>
          )}
        </div>

        {/* ACTIVE USERS */}
        <ActiveUsers users={users} />
      </div>

      {/* MAIN CONTENT */}
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          minWidth: 0,
        }}
      >
        {/* HEADER */}
        <EditorHeader mode={mode} setMode={setMode} />

        {/* DRAWING TOOLBAR */}
        {mode === "drawing" && (
          <DrawingToolbar
            drawingTool={drawingTool}
            setDrawingTool={setDrawingTool}
            drawingColor={drawingColor}
            setDrawingColor={setDrawingColor}
            drawingSize={drawingSize}
            setDrawingSize={setDrawingSize}
            clearCanvas={handleClearCanvas}
          />
        )}

        {/* TEXT EDITOR */}
        {mode === "text" && (
          <TextEditor
            content={content}
            handleContentChange={handleContentChange}
          />
        )}

        {/* DRAWING CANVAS */}
        {mode === "drawing" && (
          <div
            style={{
              flex: 1,
              position: "relative",
              backgroundColor: "#fff",
              overflow: "hidden",
            }}
          >
            <DrawingCanvas
              canvasRef={canvasRef}
              handleDrawStart={handleDrawStart}
              handleDrawMove={handleDrawMove}
              handleDrawEnd={handleDrawEnd}
              drawingTool={drawingTool}
            />
          </div>
        )}

        {/* OPERATION LOG */}
        <OperationLog operationLog={operationLog} />
      </div>
    </div>
  );
};

export default CollaborativeEditor;
