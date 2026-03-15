import React from 'react';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('[ErrorBoundary] Caught error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          height: '100vh', background: '#050505', color: '#fff', fontFamily: 'Outfit, sans-serif',
          textAlign: 'center', padding: '2rem',
        }}>
          <div style={{
            width: '80px', height: '80px', borderRadius: '50%',
            background: 'linear-gradient(135deg, #6a00ff, #ff007f)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '2rem', marginBottom: '1.5rem',
          }}>
            ⚡
          </div>
          <h1 style={{ fontSize: '1.8rem', fontWeight: '600', marginBottom: '0.5rem' }}>
            Something went wrong
          </h1>
          <p style={{ color: 'rgba(255,255,255,0.5)', maxWidth: '400px', marginBottom: '1.5rem', lineHeight: '1.6' }}>
            Imagine Music hit an unexpected issue. Try refreshing the page.
          </p>
          <button
            onClick={() => window.location.reload()}
            style={{
              padding: '0.8rem 2rem', borderRadius: '999px', border: 'none',
              background: 'linear-gradient(135deg, #6a00ff, #b08dff)',
              color: '#fff', fontSize: '1rem', fontWeight: '600', cursor: 'pointer',
              transition: 'transform 0.2s ease',
            }}
            onMouseOver={(e) => e.target.style.transform = 'scale(1.05)'}
            onMouseOut={(e) => e.target.style.transform = 'scale(1)'}
          >
            Refresh Page
          </button>
          {process.env.NODE_ENV === 'development' && this.state.error && (
            <pre style={{
              marginTop: '2rem', padding: '1rem', background: 'rgba(255,255,255,0.05)',
              borderRadius: '12px', maxWidth: '600px', overflow: 'auto',
              fontSize: '0.75rem', textAlign: 'left', color: '#ff6b6b',
            }}>
              {this.state.error.toString()}
            </pre>
          )}
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
