function TextEditor({ content, handleContentChange }) {
  return (
    <textarea
      value={content}
      onChange={handleContentChange}
      placeholder="Start typing your document..."
      style={{
        width: "100%",
        height: "100%",
        minHeight: "400px",
        padding: "20px",
        fontSize: "16px",
        lineHeight: "1.6",
        border: "none",
        outline: "none",
        resize: "none",
        fontFamily: "Arial, sans-serif",
      }}
    />
  );
}

export default TextEditor;