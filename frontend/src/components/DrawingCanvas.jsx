function DrawingCanvas({
  canvasRef,
  handleDrawStart,
  handleDrawMove,
  handleDrawEnd,
  drawingTool,
}) {
  return (
    <canvas
      ref={canvasRef}
      onMouseDown={handleDrawStart}
      onMouseMove={handleDrawMove}
      onMouseUp={handleDrawEnd}
      onMouseLeave={handleDrawEnd}
      onTouchStart={handleDrawStart}
      onTouchMove={handleDrawMove}
      onTouchEnd={handleDrawEnd}
      style={{
        width: "100%",
        height: "100%",
        cursor: drawingTool === "eraser" ? "grab" : "crosshair",
        touchAction: "none",
      }}
    />
  );
}

export default DrawingCanvas;