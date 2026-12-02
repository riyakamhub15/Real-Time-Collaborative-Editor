function DrawingToolbar({
  drawingTool,
  setDrawingTool,
  drawingColor,
  setDrawingColor,
  drawingSize,
  setDrawingSize,
  clearCanvas,
}) {
  return (
    <div style={{ display: "flex", gap: "15px", alignItems: "center", padding: "10px" }}>
      <button onClick={() => setDrawingTool("pen")}>Pen</button>
      <button onClick={() => setDrawingTool("brush")}>Brush</button>
      <button onClick={() => setDrawingTool("eraser")}>Eraser</button>

      <label>
        Color:
        <input
          type="color"
          value={drawingColor}
          onChange={(e) => setDrawingColor(e.target.value)}
        />
      </label>

      <label>
        Size:
        <input
          type="range"
          min="1"
          max="30"
          value={drawingSize}
          onChange={(e) => setDrawingSize(Number(e.target.value))}
        />
        {drawingSize}
      </label>

      <button onClick={clearCanvas}>Clear Canvas</button>
    </div>
  );
}

export default DrawingToolbar;