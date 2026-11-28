import React from "react";

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("ErrorBoundary caught an uncaught error:", error, errorInfo);
    this.setState({ errorInfo });
  }

  handleReload = () => {
    window.location.reload();
  };

  handleReset = () => {
    try {
      localStorage.clear();
      sessionStorage.clear();
    } catch (e) {
      console.warn("Error clearing storage:", e);
    }
    window.location.href = "/";
  };

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          minHeight: "100vh",
          backgroundColor: "#f7f8fa",
          color: "#141923",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
          fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
          textAlign: "center"
        }}>
          <div style={{
            maxWidth: "480px",
            width: "100%",
            backgroundColor: "#ffffff",
            border: "1px solid #e6eaf0",
            borderRadius: "18px",
            padding: "28px 24px",
            boxShadow: "0 16px 40px rgba(15, 23, 42, 0.08)"
          }}>
            <div style={{
              width: "48px",
              height: "48px",
              borderRadius: "50%",
              backgroundColor: "#fee2e2",
              color: "#dc2626",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "24px",
              margin: "0 auto 16px"
            }}>
              ⚠️
            </div>
            <h2 style={{ fontSize: "20px", fontWeight: "700", marginBottom: "8px", color: "#141923" }}>
              Something went wrong
            </h2>
            <p style={{ fontSize: "14px", color: "#6b7280", marginBottom: "20px", lineHeight: "1.5" }}>
              An unexpected error occurred while rendering the application.
            </p>
            {this.state.error?.message && (
              <pre style={{
                backgroundColor: "#f8fafc",
                color: "#dc2626",
                border: "1px solid #e2e8f0",
                padding: "12px",
                borderRadius: "10px",
                fontSize: "12px",
                textAlign: "left",
                overflowX: "auto",
                marginBottom: "20px",
                maxHeight: "140px",
                whiteSpace: "pre-wrap"
              }}>
                {this.state.error?.stack || this.state.error.message}
              </pre>
            )}
            <div style={{ display: "flex", gap: "10px", justifyContent: "center" }}>
              <button
                onClick={this.handleReload}
                style={{
                  backgroundColor: "#e36f48",
                  color: "#ffffff",
                  border: "none",
                  borderRadius: "999px",
                  padding: "10px 20px",
                  fontSize: "14px",
                  fontWeight: "600",
                  cursor: "pointer"
                }}
              >
                Reload
              </button>
              <button
                onClick={this.handleReset}
                style={{
                  backgroundColor: "#ffffff",
                  color: "#374151",
                  border: "1px solid #d1d5db",
                  borderRadius: "999px",
                  padding: "10px 18px",
                  fontSize: "14px",
                  cursor: "pointer"
                }}
              >
                Clear Data & Reset
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
