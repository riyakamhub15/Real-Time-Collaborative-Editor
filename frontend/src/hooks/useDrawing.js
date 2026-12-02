
import { useCallback } from "react";

function useDrawing({
  mode,
  isDrawing,
  setIsDrawing,
  socket,
  documentId,
  drawingTool,
  drawingColor,
  drawingSize,
  getCanvasPoint,
  drawPoint,
  drawLine,
  canvasRef,
  ctxRef,
  drawingPathsRef,
  currentPathRef,
  lastPointRef,
  pendingOperationsRef,
  setOperationLog,
}) {
  // DRAWING START
  const handleDrawStart = useCallback(
    (e) => {
      if (mode !== "drawing" || !socket) return;

      e.preventDefault();

      const point = getCanvasPoint(e);
      if (!point) return;

      setIsDrawing(true);

      const pathId = `path-${Date.now()}-${Math.random()}`;

      currentPathRef.current = {
        id: pathId,
        userId: null,
        color: drawingTool === "eraser" ? "#FFFFFF" : drawingColor,
        size: drawingSize,
        tool: drawingTool,
        points: [point],
      };

      lastPointRef.current = point;

      drawPoint(
        point,
        currentPathRef.current.color,
        currentPathRef.current.size,
        drawingTool
      );

      const correlationId = `draw-start-${Date.now()}-${Math.random()
        .toString(36)
        .substr(2, 9)}`;

      pendingOperationsRef.current.add(correlationId);

      socket.emit("draw-operation", {
        documentId,
        operation: {
          type: "draw-start",
          pathId,
          point,
          color: currentPathRef.current.color,
          size: currentPathRef.current.size,
          tool: drawingTool,
        },
        correlationId,
      });

      drawingPathsRef.current.push(currentPathRef.current);

      setOperationLog((prev) => [
        ...prev.slice(-99),
        {
          id: correlationId,
          type: "draw-start",
          timestamp: new Date().toLocaleTimeString(),
          status: "pending",
          createdAt: Date.now(),
        },
      ]);
    },
    [
      mode,
      socket,
      documentId,
      drawingColor,
      drawingSize,
      drawingTool,
      getCanvasPoint,
      drawPoint,
      setIsDrawing,
      pendingOperationsRef,
      drawingPathsRef,
      currentPathRef,
      lastPointRef,
      setOperationLog,
    ]
  );

  // DRAWING MOVE
  const handleDrawMove = useCallback(
    (e) => {
      if (
        mode !== "drawing" ||
        !isDrawing ||
        !socket ||
        !currentPathRef.current
      ) {
        return;
      }

      e.preventDefault();

      const point = getCanvasPoint(e);

      if (!point || !lastPointRef.current) return;

      drawLine(
        lastPointRef.current,
        point,
        currentPathRef.current.color,
        currentPathRef.current.size,
        drawingTool
      );

      currentPathRef.current.points.push(point);
      lastPointRef.current = point;

      if (currentPathRef.current.points.length % 3 === 0) {
        const correlationId = `draw-move-${Date.now()}-${Math.random()}`;

        pendingOperationsRef.current.add(correlationId);

        socket.emit("draw-operation", {
          documentId,
          operation: {
            type: "draw-move",
            pathId: currentPathRef.current.id,
            point,
            color: currentPathRef.current.color,
            size: currentPathRef.current.size,
            tool: drawingTool,
          },
          correlationId,
        });

        if (currentPathRef.current.points.length % 30 === 0) {
          setOperationLog((prev) => [
            ...prev.slice(-99),
            {
              id: correlationId,
              type: "draw-move",
              timestamp: new Date().toLocaleTimeString(),
              status: "pending",
            },
          ]);
        }
      }
    },
    [
      mode,
      isDrawing,
      socket,
      documentId,
      drawingTool,
      getCanvasPoint,
      drawLine,
      currentPathRef,
      lastPointRef,
      pendingOperationsRef,
      setOperationLog,
    ]
  );

  // DRAWING END
  const handleDrawEnd = useCallback(
    (e) => {
      if (
        mode !== "drawing" ||
        !isDrawing ||
        !socket ||
        !currentPathRef.current
      ) {
        return;
      }

      e.preventDefault();
      setIsDrawing(false);

      const correlationId = `draw-end-${Date.now()}-${Math.random()
        .toString(36)
        .substr(2, 9)}`;

      pendingOperationsRef.current.add(correlationId);

      socket.emit("draw-operation", {
        documentId,
        operation: {
          type: "draw-end",
          pathId: currentPathRef.current.id,
        },
        correlationId,
      });

      setOperationLog((prev) => [
        ...prev.slice(-99),
        {
          id: correlationId,
          type: "draw-end",
          timestamp: new Date().toLocaleTimeString(),
          status: "pending",
          createdAt: Date.now(),
        },
      ]);

      currentPathRef.current = null;
      lastPointRef.current = null;
    },
    [
      mode,
      isDrawing,
      socket,
      documentId,
      setIsDrawing,
      currentPathRef,
      lastPointRef,
      pendingOperationsRef,
      setOperationLog,
    ]
  );

  // CLEAR CANVAS
  const handleClearCanvas = useCallback(() => {
    if (!socket) return;

    if (
      !window.confirm(
        "Are you sure you want to clear the entire canvas? This will clear for all users."
      )
    ) {
      return;
    }

    drawingPathsRef.current = [];

    if (ctxRef.current && canvasRef.current) {
      const dpr = window.devicePixelRatio || 1;

      ctxRef.current.clearRect(
        0,
        0,
        canvasRef.current.width / dpr,
        canvasRef.current.height / dpr
      );
    }

    const correlationId = `draw-${Date.now()}-${Math.random()}`;

    pendingOperationsRef.current.add(correlationId);

    socket.emit("draw-operation", {
      documentId,
      operation: { type: "clear-canvas" },
      correlationId,
    });

    setOperationLog((prev) => [
      ...prev.slice(-99),
      {
        id: correlationId,
        type: "clear-canvas",
        timestamp: new Date().toLocaleTimeString(),
        status: "pending",
        createdAt: Date.now(),
      },
    ]);
  }, [
    socket,
    documentId,
    canvasRef,
    ctxRef,
    drawingPathsRef,
    pendingOperationsRef,
    setOperationLog,
  ]);

  return {
    handleDrawStart,
    handleDrawMove,
    handleDrawEnd,
    handleClearCanvas,
  };
}

export default useDrawing;
