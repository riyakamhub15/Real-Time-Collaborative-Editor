function OperationLog({ operationLog }) {
  return (
    <div
      style={{
        backgroundColor: "#ecf0f1",
        borderTop: "1px solid #bdc3c7",
        maxHeight: "150px",
        overflowY: "auto",
        padding: "10px",
      }}
    >
      <div style={{ fontSize: "12px", fontWeight: "bold", marginBottom: "10px" }}>
        Operation Log ({operationLog.length})
      </div>

      <div
        style={{
          fontSize: "11px",
          fontFamily: "monospace",
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))",
          gap: "5px",
        }}
      >
        {operationLog.map((op, idx) => (
          <div
            key={idx}
            style={{
              padding: "5px",
              backgroundColor: op.status === "applied" ? "#d4edda" : "#fff3cd",
              borderRadius: "3px",
              border: "1px solid #ccc",
            }}
          >
            <strong>[{op.timestamp}]</strong> {op.type}
            <br />
            ID: {op.id.substring(0, 12)}...
            <br />
            Status: {op.status}
          </div>
        ))}
      </div>
    </div>
  );
}

export default OperationLog;