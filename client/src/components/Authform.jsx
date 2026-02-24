// src/components/AuthForm.jsx
import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';

const API_BASE = 'http://localhost:8080';

function AuthForm() {
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [token, setToken] = useState(localStorage.getItem('token') || '');
  const [loading, setLoading] = useState(false);

  const navigate = useNavigate();
  const location = useLocation();

  // google Oauth callback
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const googleToken = params.get('googleToken');
    const googleName = params.get('googleName');

    if (googleToken) {
      // store token and username
      localStorage.setItem('token', googleToken);
      if (googleName) {
        localStorage.setItem('username', googleName);
      }

      setToken(googleToken);
      setMessage(`Welcome (Google), ${googleName || 'user'}!`);

      // clear URL query
      navigate('/', { replace: true });
    }
  }, [location, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage('');

    if (!username || !password) {
      setMessage('Please enter username and password');
      return;
    }

    const path = mode === 'login' ? '/auth/login' : '/auth/register';

    try {
      setLoading(true);
      const res = await fetch(`${API_BASE}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        setMessage(data.error || 'Request failed');
        return;
      }

      if (mode === 'register') {
        // register successfully
        setMessage(`Registered as ${data.username || username}. You can now log in.`);
        setMode('login');
      } else {
        // login successfully
        if (data.token) {
          localStorage.setItem('token', data.token);
          setToken(data.token);
        }

        const nameToStore = data.user?.username || username;
        localStorage.setItem('username', nameToStore);

        setMessage(`Welcome, ${nameToStore}!`);
        navigate('/');
      }
    } catch (err) {
      console.error(err);
      setMessage('Network error');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('username');
    setToken('');
    setMessage('Logged out');
  };

  // google sign in
  const handleGoogleSignIn = () => {
    window.location.href = `${API_BASE}/auth/google`;
  };

  return (
    <div
      style={{
        minHeight: 'calc(100vh - 64px)',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'flex-start',
        paddingTop: 60,
        backgroundColor: '#fafafa',
      }}
    >
      <div
        style={{
          width: 460,
          maxWidth: '90%',
          background: '#ffffff',
          borderRadius: 16,
          boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
          padding: 28,
        }}
      >
        <h2 style={{ marginTop: 0, marginBottom: 8 }}>
          {mode === 'login' ? 'Login' : 'Register'}
        </h2>
        <p style={{ marginTop: 0, marginBottom: 20, color: '#666' }}>
          Login or create an account to personalize your recipe experience.
        </p>

        {/* Login / Register  */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
          <button
            type="button"
            onClick={() => setMode('login')}
            disabled={mode === 'login'}
            style={{
              flex: 1,
              padding: 10,
              borderRadius: 8,
              border: '1px solid #ff7043',
              backgroundColor: mode === 'login' ? '#ff7043' : '#ffffff',
              color: mode === 'login' ? '#ffffff' : '#ff7043',
              fontWeight: 600,
              cursor: mode === 'login' ? 'default' : 'pointer',
            }}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => setMode('register')}
            disabled={mode === 'register'}
            style={{
              flex: 1,
              padding: 10,
              borderRadius: 8,
              border: '1px solid #ff7043',
              backgroundColor: mode === 'register' ? '#ff7043' : '#ffffff',
              color: mode === 'register' ? '#ffffff' : '#ff7043',
              fontWeight: 600,
              cursor: mode === 'register' ? 'default' : 'pointer',
            }}
          >
            Register
          </button>
        </div>

        {/* standard sign in  */}
        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: 12 }}>
            <input
              placeholder="Username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              style={{
                width: '100%',
                padding: 12,
                borderRadius: 8,
                border: '1px solid #ccc',
                fontSize: 15,
              }}
            />
          </div>

          <div style={{ marginBottom: 16 }}>
            <input
              placeholder="Password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={{
                width: '100%',
                padding: 12,
                borderRadius: 8,
                border: '1px solid #ccc',
                fontSize: 15,
              }}
            />
          </div>

          <div style={{ display: 'flex', gap: 12, marginBottom: 8 }}>
            <button
              type="submit"
              disabled={loading}
              style={{
                flex: 1,
                padding: 12,
                borderRadius: 8,
                border: 'none',
                backgroundColor: '#ff7043',
                color: '#fff',
                fontWeight: 600,
                cursor: loading ? 'default' : 'pointer',
              }}
            >
              {mode === 'login' ? 'Login' : 'Register'}
            </button>

            <button
              type="button"
              onClick={handleLogout}
              disabled={!token}
              style={{
                flex: 1,
                padding: 12,
                borderRadius: 8,
                border: '1px solid #999',
                backgroundColor: '#f5f5f5',
                color: '#555',
                fontWeight: 500,
                cursor: token ? 'pointer' : 'default',
              }}
            >
              Logout
            </button>
          </div>
        </form>

        {/* Google Sign-in */}
        <div style={{ marginTop: 10, marginBottom: 4 }}>
          <button
            type="button"
            onClick={handleGoogleSignIn}
            style={{
              width: '100%',
              padding: 12,
              borderRadius: 8,
              border: 'none',
              backgroundColor: '#4285F4',
              color: '#ffffff',
              fontWeight: 600,
              cursor: 'pointer',
              fontSize: 15,
            }}
          >
            Sign in with Google
          </button>
        </div>

        {/* info */}
        {message && (
          <p style={{ marginTop: 12, color: '#444' }}>{message}</p>
        )}
      </div>
    </div>
  );
}

export default AuthForm;
