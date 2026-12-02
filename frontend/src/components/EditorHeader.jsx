function EditorHeader({ mode, setMode }) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        marginBottom: "20px",
      }}
    >
      <div>
        <h2 style={{ margin: 0 }}>Collaborative Workspace</h2>
        <p style={{ color: "#666", fontSize: "13px" }}>
          Collaborate in real-time with others
        </p>
      </div>

      <div style={{ display: "flex", gap: "10px" }}>
        <button
          onClick={() => setMode("text")}
          style={{
            padding: "10px 16px",
            background: mode === "text" ? "#2563eb" : "#e5e7eb",
            color: mode === "text" ? "#fff" : "#333",
            border: "none",
            borderRadius: "6px",
            cursor: "pointer",
          }}
        >
          Text Editor
        </button>

        <button
          onClick={() => setMode("drawing")}
          style={{
            padding: "10px 16px",
            background: mode === "drawing" ? "#2563eb" : "#e5e7eb",
            color: mode === "drawing" ? "#fff" : "#333",
            border: "none",
            borderRadius: "6px",
            cursor: "pointer",
          }}
        >
          Drawing Mode
        </button>
      </div>
    </div>
  );
}

export default EditorHeader;