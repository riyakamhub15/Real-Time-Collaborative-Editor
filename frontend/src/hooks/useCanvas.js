
import { useCallback, useRef } from "react";

function useCanvas(mode) {
  const canvasRef = useRef(null);
  const ctxRef = useRef(null);
  const drawingPathsRef = useRef([]);
  const currentPathRef = useRef(null);
  const lastPointRef = useRef(null);

  const redrawCanvas = useCallback(() => {
    if (!ctxRef.current || !canvasRef.current) return;

    const ctx = ctxRef.current;
    const dpr = window.devicePixelRatio || 1;
    const width = canvasRef.current.width / dpr;
    const height = canvasRef.current.height / dpr;

    ctx.clearRect(0, 0, width, height);

    drawingPathsRef.current.forEach((path) => {
      if (!path?.points?.length) return;

      ctx.strokeStyle = path.color || "#000000";
      ctx.lineWidth = path.size || 5;
      ctx.globalCompositeOperation =
        path.tool === "eraser" ? "destination-out" : "source-over";

      ctx.beginPath();
      ctx.moveTo(path.points[0].x, path.points[0].y);

      for (let i = 1; i < path.points.length; i++) {
        ctx.lineTo(path.points[i].x, path.points[i].y);
      }

      ctx.stroke();
    });

    ctx.globalCompositeOperation = "source-over";
  }, []);

  const initCanvas = useCallback(() => {
    if (mode !== "drawing" || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    ctxRef.current = ctx;

    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;

    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;

    ctx.scale(dpr, dpr);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    setTimeout(() => {
      redrawCanvas();
    }, 150);
  }, [mode, redrawCanvas]);

  const drawPoint = useCallback((point, color, size, tool) => {
    if (!ctxRef.current) return;

    const ctx = ctxRef.current;

    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.globalCompositeOperation =
      tool === "eraser" ? "destination-out" : "source-over";

    ctx.beginPath();
    ctx.arc(point.x, point.y, size / 2, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }, []);

  const drawLine = useCallback((from, to, color, size, tool) => {
    if (!ctxRef.current) return;

    const ctx = ctxRef.current;

    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.globalCompositeOperation =
      tool === "eraser" ? "destination-out" : "source-over";

    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
  }, []);

  const getCanvasPoint = useCallback((e) => {
    if (!canvasRef.current) return null;

    const rect = canvasRef.current.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;

    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  }, []);

  return {
    canvasRef,
    ctxRef,
    drawingPathsRef,
    currentPathRef,
    lastPointRef,
    initCanvas,
    redrawCanvas,
    drawPoint,
    drawLine,
    getCanvasPoint,
  };
}

export default useCanvas;
