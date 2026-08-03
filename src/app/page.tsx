import Image from "next/image";
import Link from "next/link";

export default function Home() {
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      {/* Navbar */}
      <nav className="glass-panel" style={{
        position: "fixed",
        top: "1rem",
        left: "50%",
        transform: "translateX(-50%)",
        width: "calc(100% - 2rem)",
        maxWidth: "1200px",
        padding: "1rem 2rem",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        zIndex: 50,
      }}>
        <div style={{ fontWeight: 700, fontSize: "1.25rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <div style={{
            width: "32px",
            height: "32px",
            borderRadius: "8px",
            background: "var(--accent-gradient)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "white",
            fontWeight: 900
          }}>V</div>
          <span>Vector Admin</span>
        </div>
        <div style={{ display: "flex", gap: "1.5rem", alignItems: "center" }}>
          <a href="#" style={{ fontSize: "0.95rem", fontWeight: 500 }}>Features</a>
          <a href="#" style={{ fontSize: "0.95rem", fontWeight: 500 }}>Pricing</a>
          <Link href="/admin" className="btn btn-primary" style={{ padding: "0.5rem 1.25rem" }}>Get Started</Link>
        </div>
      </nav>

      {/* Hero Section */}
      <main style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "8rem 2rem 4rem",
        textAlign: "center",
        position: "relative",
        overflow: "hidden"
      }}>
        {/* Background Decorative Blobs */}
        <div style={{
          position: "absolute",
          top: "20%",
          left: "20%",
          width: "400px",
          height: "400px",
          background: "var(--accent-primary)",
          filter: "blur(120px)",
          opacity: 0.15,
          borderRadius: "50%",
          zIndex: -1,
          animation: "fadeIn 2s ease-in-out"
        }} />
        <div style={{
          position: "absolute",
          bottom: "10%",
          right: "15%",
          width: "500px",
          height: "500px",
          background: "var(--accent-secondary)",
          filter: "blur(150px)",
          opacity: 0.15,
          borderRadius: "50%",
          zIndex: -1,
          animation: "fadeIn 2s ease-in-out 0.5s"
        }} />

        <div className="container" style={{ maxWidth: "800px" }}>
          <div className="animate-fade-in" style={{
            display: "inline-block",
            padding: "0.25rem 1rem",
            background: "var(--glass-bg)",
            border: "1px solid var(--border-strong)",
            borderRadius: "99px",
            marginBottom: "1.5rem",
            fontSize: "0.875rem",
            fontWeight: 500,
            color: "var(--text-secondary)"
          }}>
            🚀 Vector Admin Web v2.0 is live
          </div>
          
          <h1 className="animate-fade-in delay-100" style={{
            fontSize: "clamp(2.5rem, 5vw, 4.5rem)",
            marginBottom: "1.5rem",
          }}>
            Next-Generation <br />
            <span className="text-gradient">Admin Dashboard</span>
          </h1>
          
          <p className="animate-fade-in delay-200" style={{
            fontSize: "1.125rem",
            color: "var(--text-secondary)",
            marginBottom: "2.5rem",
            maxWidth: "600px",
            margin: "0 auto 2.5rem"
          }}>
            Build beautiful, high-performance administrative interfaces with our modern React-based platform. Powered by Next.js and premium UI components.
          </p>
          
          <div className="animate-fade-in delay-300" style={{
            display: "flex",
            gap: "1rem",
            justifyContent: "center",
            flexWrap: "wrap"
          }}>
            <Link href="/admin" className="btn btn-primary" style={{ padding: "0.875rem 2rem", fontSize: "1.05rem" }}>
              Start Building Free
            </Link>
            <button className="btn btn-secondary" style={{ padding: "0.875rem 2rem", fontSize: "1.05rem" }}>
              View Documentation
            </button>
          </div>
        </div>

        {/* Dashboard Preview Mockup */}
        <div className="animate-fade-in delay-300 container" style={{ marginTop: "5rem" }}>
          <div className="glass-panel" style={{
            padding: "1rem",
            borderRadius: "24px",
            background: "var(--glass-bg)",
            border: "1px solid var(--border-strong)",
            boxShadow: "var(--shadow-glow)"
          }}>
            <div style={{
              width: "100%",
              aspectRatio: "16/9",
              background: "var(--bg-secondary)",
              borderRadius: "16px",
              border: "1px solid var(--border-light)",
              display: "flex",
              flexDirection: "column",
              overflow: "hidden"
            }}>
              {/* Fake Dashboard Header */}
              <div style={{
                height: "60px",
                borderBottom: "1px solid var(--border-light)",
                display: "flex",
                alignItems: "center",
                padding: "0 1.5rem",
                gap: "1rem"
              }}>
                <div style={{ width: "200px", height: "24px", background: "var(--bg-tertiary)", borderRadius: "4px" }}></div>
                <div style={{ flex: 1 }}></div>
                <div style={{ width: "32px", height: "32px", background: "var(--bg-tertiary)", borderRadius: "50%" }}></div>
              </div>
              {/* Fake Dashboard Body */}
              <div style={{ flex: 1, display: "flex", padding: "1.5rem", gap: "1.5rem" }}>
                <div style={{ width: "240px", display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                  {[1, 2, 3, 4, 5].map((i) => (
                    <div key={i} style={{ height: "36px", background: "var(--bg-tertiary)", borderRadius: "8px", opacity: i === 1 ? 1 : 0.5 }}></div>
                  ))}
                </div>
                <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "1.5rem" }}>
                  <div style={{ display: "flex", gap: "1.5rem" }}>
                    {[1, 2, 3].map((i) => (
                      <div key={i} style={{ flex: 1, height: "120px", background: "var(--bg-tertiary)", borderRadius: "12px" }}></div>
                    ))}
                  </div>
                  <div style={{ flex: 1, background: "var(--bg-tertiary)", borderRadius: "12px" }}></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer style={{
        padding: "3rem 2rem",
        borderTop: "1px solid var(--border-light)",
        textAlign: "center",
        color: "var(--text-tertiary)",
        fontSize: "0.875rem"
      }}>
        <p>© 2026 Vector Admin Web. All rights reserved.</p>
      </footer>
    </div>
  );
}
