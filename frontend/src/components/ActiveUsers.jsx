
function ActiveUsers({ users }) {
  return (
    <div>
      <h3
        style={{
          fontSize: "14px",
          marginTop: "20px",
          marginBottom: "10px",
        }}
      >
        Active Users
      </h3>

      {users.length === 0 ? (
        <p style={{ color: "#999", fontSize: "12px" }}>
          No users connected
        </p>
      ) : (
        users.map((user) => (
          <div
            key={user.socketId}
            style={{
              padding: "8px",
              marginBottom: "5px",
              backgroundColor: user.color + "30",
              borderLeft: `3px solid ${user.color}`,
              borderRadius: "3px",
              fontSize: "12px",
            }}
          >
            <strong style={{ color: user.color }}>
              {user.userName}
            </strong>

            <div style={{ fontSize: "10px", color: "#666" }}>
              ID: {user.userId.substring(0, 8)}
            </div>
          </div>
        ))
      )}
    </div>
  );
}

export default ActiveUsers;
