
import { useCallback } from "react";

function useTextEditor({
  content,
  setContent,
  socket,
  documentId,
  setSyncStatus,
  pendingOperationsRef,
  setOperationLog,
}) {
  const handleContentChange = useCallback(
    (e) => {
      const newContent = e.target.value;
      const previousContent = content;

      setContent(newContent);
      setSyncStatus("syncing");

      let operation;

      if (newContent.length > previousContent.length) {
        operation = {
          type: "insert",
          content: newContent.substring(previousContent.length),
          position: previousContent.length,
        };
      } else if (newContent.length < previousContent.length) {
        operation = {
          type: "delete",
          position: newContent.length,
          length: previousContent.length - newContent.length,
        };
      } else {
        operation = {
          type: "replace",
          content: newContent,
        };
      }

      if (socket && operation) {
        const correlationId = `op-${Date.now()}-${Math.random()}`;

        pendingOperationsRef.current.add(correlationId);

        socket.emit("edit-operation", {
          documentId,
          operation,
          correlationId,
        });

        setOperationLog((prev) => [
          ...prev.slice(-99),
          {
            id: correlationId,
            type: operation.type,
            timestamp: new Date().toLocaleTimeString(),
            status: "pending",
            createdAt: Date.now(),
          },
        ]);
      }
    },
    [
      content,
      setContent,
      socket,
      documentId,
      setSyncStatus,
      pendingOperationsRef,
      setOperationLog,
    ]
  );

  return { handleContentChange };
}

export default useTextEditor;
