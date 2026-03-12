import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { Mail, Lock, User, AtSign, ArrowRight, Eye, EyeOff, X, CheckCircle2, AlertCircle, RefreshCw, KeyRound, Clock, ShieldCheck } from 'lucide-react';

const AuthModal = () => {
  const {
    showAuthModal, setShowAuthModal, authModalMessage,
    login, signup, loginWithGoogle, loginAsGuest,
    generateOTP, verifyOTP, emailExists, isUsernameAvailable, userExists
  } = useAuth();

  const [activeTab, setActiveTab] = useState('login'); // login, signup, guest
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Form states
  const [loginId, setLoginId] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);

  // Signup states
  const [signupStep, setSignupStep] = useState(1); // 1: email, 2: otp, 3: password, 4: profile
  const [email, setEmail] = useState('');
  
  // 6-box OTP state
  const [otpValues, setOtpValues] = useState(['', '', '', '', '', '']);
  const otpRefs = [useRef(), useRef(), useRef(), useRef(), useRef(), useRef()];
  
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showSignupPass, setShowSignupPass] = useState(false);
  
  const [username, setUsername] = useState('');
  const [name, setName] = useState('');
  const [usernameStatus, setUsernameStatus] = useState(null); // 'checking', 'available', 'taken', null

  const [resendCooldown, setResendCooldown] = useState(0);

  // ── Handlers ──
  const handleClose = () => {
    setShowAuthModal(false);
    resetState();
  };

  const resetState = () => {
    setActiveTab('login');
    setSignupStep(1);
    setLoading(false);
    setError('');
    setSuccess('');
    setLoginId(''); setLoginPass('');
    setEmail(''); setOtpValues(['', '', '', '', '', '']);
    setPassword(''); setConfirmPassword('');
    setUsername(''); setName('');
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!loginId || !loginPass) return setError('Please enter your credentials');
    
    setLoading(true);
    setError('');
    try {
      if (!userExists(loginId)) {
        throw new Error('No account found. Please check your credentials or click Sign Up.');
      }
      await login(loginId, loginPass);
      handleClose();
    } catch (err) {
      setError(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleSendOTP = async (e) => {
    e?.preventDefault();
    if (!email || !email.includes('@')) return setError('Valid email is required');
    
    setLoading(true);
    setError('');
    try {
      if (emailExists(email)) {
        throw new Error('Email is already registered. Please login instead.');
      }
      
      const res = await generateOTP(email);
      setSuccess(res.method === 'display' 
        ? `Demo Mode: Use code ${res.code}` 
        : 'A 6-digit code has been sent to your email.');
      
      setSignupStep(2);
      setResendCooldown(60);
      
      // Auto-focus first OTP input after short delay
      setTimeout(() => otpRefs[0].current?.focus(), 100);
      
    } catch (err) {
      setError(err.message || 'Failed to send OTP');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let timer;
    if (resendCooldown > 0) {
      timer = setInterval(() => setResendCooldown(c => c - 1), 1000);
    }
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const handleResendOTP = async () => {
    if (resendCooldown > 0) return;
    setOtpValues(['', '', '', '', '', '']);
    await handleSendOTP();
  };

  // ── OTP Input Logic ──
  const handleOtpChange = (index, value) => {
    if (!/^\d*$/.test(value)) return; // Only numbers
    
    // Take just the last char if they typed extra
    const digit = value.slice(-1); 
    
    const newOtp = [...otpValues];
    newOtp[index] = digit;
    setOtpValues(newOtp);

    // Auto-advance
    if (digit !== '' && index < 5) {
      otpRefs[index + 1].current?.focus();
    }
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace') {
      if (otpValues[index] === '' && index > 0) {
        // Move back
        otpRefs[index - 1].current?.focus();
        const newOtp = [...otpValues];
        newOtp[index - 1] = '';
        setOtpValues(newOtp);
      } else {
        // Just clear current
        const newOtp = [...otpValues];
        newOtp[index] = '';
        setOtpValues(newOtp);
      }
    }
  };

  const handleOtpPaste = (e) => {
    e.preventDefault();
    const pastedData = e.clipboardData.getData('text/plain').trim().slice(0, 6);
    if (!/^\d+$/.test(pastedData)) return; // Only numbers
    
    const newOtp = [...otpValues];
    for (let i = 0; i < pastedData.length; i++) {
        if (i < 6) newOtp[i] = pastedData[i];
    }
    setOtpValues(newOtp);
    
    // Focus next empty or the last input
    const nextIndex = Math.min(pastedData.length, 5);
    otpRefs[nextIndex].current?.focus();
  };

  const getFullOTP = () => otpValues.join('');

  const handleVerifyOTP = async (e) => {
    e.preventDefault();
    const code = getFullOTP();
    if (code.length < 6) return setError('Please enter the full 6-digit code');
    
    setLoading(true);
    setError('');
    try {
      verifyOTP(email, code);
      setSuccess('Email verified successfully!');
      setSignupStep(3);
    } catch (err) {
      setError(err.message || 'Invalid code');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordSubmit = (e) => {
    e.preventDefault();
    if (password.length < 8) return setError('Password must be at least 8 characters');
    if (password !== confirmPassword) return setError('Passwords do not match');
    setError('');
    setSignupStep(4);
  };

  // Username checking debounce
  useEffect(() => {
    if (username.length >= 6) {
      setUsernameStatus('checking');
      const timer = setTimeout(() => {
        const available = isUsernameAvailable(username);
        setUsernameStatus(available ? 'available' : 'taken');
      }, 500);
      return () => clearTimeout(timer);
    } else {
      setUsernameStatus(null);
    }
  }, [username, isUsernameAvailable]);

  const handleFinalSignup = async (e) => {
    e.preventDefault();
    if (usernameStatus !== 'available') return setError('Please choose a valid & available username');
    
    setLoading(true);
    setError('');
    try {
      await signup({ email, username, password, displayName: name });
      handleClose();
    } catch (err) {
      setError(err.message || 'Signup failed');
    } finally {
      setLoading(false);
    }
  };

  const handleGuest = () => {
    setLoading(true);
    setTimeout(() => {
      loginAsGuest();
      handleClose();
    }, 800);
  };

  const handleGoogle = async () => {
    setLoading(true);
    setTimeout(async () => {
      await loginWithGoogle();
      handleClose();
    }, 1000);
  };

  if (!showAuthModal) return null;

  return (
    <div className="auth-overlay-premium" onClick={(e) => { if (e.target.className === 'auth-overlay-premium') handleClose(); }}>
      <div className="auth-modal-split">
        <button className="auth-close-floating" onClick={handleClose}><X size={20} /></button>
        
        {/* Left Branding Panel (Hidden on small screens) */}
        <div className="auth-brand-panel">
          <div className="auth-brand-content">
            <div className="auth-logo-large">
              <img src="https://i.ibb.co/3s6Q1P3/logo.png" alt="Imagine Music" />
              <h2>Imagine Music</h2>
            </div>
            
            <div className="auth-featuress">
              <div className="auth-feat">
                <div className="feat-icon"><ShieldCheck size={20} /></div>
                <div>
                  <h4>Secure Access</h4>
                  <p>Real email verification via EmailJS to keep your playlists safe.</p>
                </div>
              </div>
              <div className="auth-feat">
                <div className="feat-icon"><CheckCircle2 size={20} /></div>
                <div>
                  <h4>Sync Everything</h4>
                  <p>Your Liked Songs & Shazam History available everywhere.</p>
                </div>
              </div>
            </div>
          </div>
          <div className="auth-brand-bg-glow"></div>
        </div>

        {/* Right Form Panel */}
        <div className="auth-form-panel">
          
          <div className="auth-tabs-premium">
            <button className={`auth-tab-p ${activeTab === 'login' ? 'active' : ''}`} onClick={() => { setActiveTab('login'); setError(''); setSuccess(''); }}>Login</button>
            <button className={`auth-tab-p ${activeTab === 'signup' ? 'active' : ''}`} onClick={() => { setActiveTab('signup'); setError(''); setSuccess(''); }}>Sign Up</button>
            <button className={`auth-tab-p ${activeTab === 'guest' ? 'active' : ''}`} onClick={() => { setActiveTab('guest'); setError(''); setSuccess(''); }}>Guest</button>
          </div>

          {authModalMessage && (
            <div className="auth-alert-pulse">
              <AlertCircle size={18} />
              <span>{authModalMessage}</span>
            </div>
          )}

          {error && <div className="auth-error-bx"><AlertCircle size={16} /> {error}</div>}
          {success && <div className="auth-success-bx"><CheckCircle2 size={16} /> {success}</div>}

          <div className="auth-scroll-area">
            {activeTab === 'login' && (
              <div className="auth-anim-slide">
                <div className="auth-header-text">
                  <h3>Welcome back</h3>
                  <p>Log in to access your playlists and history.</p>
                </div>
                
                <form className="auth-premium-form" onSubmit={handleLogin}>
                  <div className="auth-input-wrap">
                    <User className="input-ico" size={18} />
                    <input type="text" placeholder="Email, username, or phone" value={loginId} onChange={e => { setLoginId(e.target.value); setError(''); }} required />
                  </div>
                  
                  <div className="auth-input-wrap">
                    <Lock className="input-ico" size={18} />
                    <input type={showLoginPass ? 'text' : 'password'} placeholder="Password" value={loginPass} onChange={e => { setLoginPass(e.target.value); setError(''); }} required />
                    <button type="button" className="pw-toggle" onClick={() => setShowLoginPass(!showLoginPass)}>
                      {showLoginPass ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>

                  <button type="submit" className="auth-btn-primary" disabled={loading}>
                    {loading ? <RefreshCw size={18} className="animate-spin" /> : 'Sign In'}
                    {!loading && <ArrowRight size={18} />}
                  </button>
                </form>

                <div className="auth-divider-p"><span>or continue with</span></div>
                
                <button onClick={handleGoogle} className="auth-btn-google" disabled={loading}>
                  <img src="https://upload.wikimedia.org/wikipedia/commons/5/53/Google_%22G%22_Logo.svg" alt="Google" width="18" />
                  Google
                </button>
              </div>
            )}

            {activeTab === 'signup' && (
              <div className="auth-anim-slide">
                <div className="signup-progress-bar">
                  {[1, 2, 3, 4].map(step => (
                    <div key={step} className={`sp-step ${signupStep >= step ? 'active' : ''} ${signupStep === step ? 'current' : ''}`}>
                      <div className="sp-dot">{signupStep > step ? <CheckCircle2 size={12} strokeWidth={3} /> : step}</div>
                      {step < 4 && <div className="sp-line"></div>}
                    </div>
                  ))}
                </div>

                {signupStep === 1 && (
                  <form className="auth-premium-form" onSubmit={handleSendOTP}>
                    <div className="auth-header-text">
                      <h3>Create Account</h3>
                      <p>Enter your email to receive a verification code.</p>
                    </div>
                    
                    <div className="auth-input-wrap">
                      <Mail className="input-ico" size={18} />
                      <input type="email" placeholder="Email address" value={email} onChange={e => { setEmail(e.target.value); setError(''); }} required />
                    </div>
                    
                    <button type="submit" className="auth-btn-primary" disabled={loading || !email}>
                      {loading ? <RefreshCw size={18} className="animate-spin" /> : 'Send Verification Code'}
                    </button>
                  </form>
                )}

                {signupStep === 2 && (
                  <form className="auth-premium-form otp-form" onSubmit={handleVerifyOTP}>
                    <div className="auth-header-text text-center">
                      <KeyRound size={32} className="otp-head-icon" />
                      <h3>Enter Code</h3>
                      <p>We've sent a 6-digit code to <strong>{email}</strong></p>
                    </div>

                    <div className="otp-boxes-container">
                      {otpValues.map((digit, index) => (
                        <input
                          key={index}
                          ref={otpRefs[index]}
                          type="text"
                          inputMode="numeric"
                          pattern="\d*"
                          maxLength={1}
                          value={digit}
                          onChange={(e) => handleOtpChange(index, e.target.value)}
                          onKeyDown={(e) => handleOtpKeyDown(index, e)}
                          onPaste={handleOtpPaste}
                          className="otp-box-input"
                          autoComplete="one-time-code"
                        />
                      ))}
                    </div>

                    <button type="submit" className="auth-btn-primary" disabled={loading || getFullOTP().length < 6}>
                      {loading ? <RefreshCw size={18} className="animate-spin" /> : 'Verify Code'}
                    </button>

                    <div className="resend-wrapper">
                      <button type="button" className={`resend-btn ${resendCooldown > 0 ? 'cooldown' : ''}`} onClick={handleResendOTP} disabled={resendCooldown > 0 || loading}>
                        {resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : 'Resend Code'}
                      </button>
                    </div>
                  </form>
                )}

                {signupStep === 3 && (
                  <form className="auth-premium-form" onSubmit={handlePasswordSubmit}>
                    <div className="auth-header-text">
                      <h3>Secure your account</h3>
                      <p>Create a strong password for your new account.</p>
                    </div>

                    <div className="auth-input-wrap">
                      <Lock className="input-ico" size={18} />
                      <input type={showSignupPass ? 'text' : 'password'} placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} required minLength={8} />
                      <button type="button" className="pw-toggle" onClick={() => setShowSignupPass(!showSignupPass)}>
                        {showSignupPass ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                    {password.length > 0 && password.length < 8 && <div className="pw-hint text-red">Too short! (Min 8 chars)</div>}

                    <div className="auth-input-wrap">
                      <Lock className="input-ico" size={18} />
                      <input type={showSignupPass ? 'text' : 'password'} placeholder="Confirm Password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required />
                    </div>

                    <button type="submit" className="auth-btn-primary" disabled={password.length < 8 || password !== confirmPassword}>
                      Continue <ArrowRight size={18} />
                    </button>
                  </form>
                )}

                {signupStep === 4 && (
                  <form className="auth-premium-form" onSubmit={handleFinalSignup}>
                    <div className="auth-header-text">
                      <h3>Almost done!</h3>
                      <p>Choose how you'll appear to others.</p>
                    </div>

                    <div className="auth-input-wrap">
                      <AtSign className="input-ico" size={18} />
                      <input type="text" placeholder="Unique username" value={username} onChange={e => setUsername(e.target.value.replace(/[^a-zA-Z0-9_]/g, ''))} required minLength={6} />
                      {usernameStatus && (
                        <div className={`usr-status ${usernameStatus}`}>
                          {usernameStatus === 'checking' && <RefreshCw size={14} className="animate-spin" />}
                          {usernameStatus === 'available' && <CheckCircle2 size={16} />}
                          {usernameStatus === 'taken' && <AlertCircle size={16} />}
                        </div>
                      )}
                    </div>
                    {usernameStatus === 'taken' && <div className="pw-hint text-red">Username is taken</div>}
                    {username.length > 0 && username.length < 6 && <div className="pw-hint text-red">Min 6 characters</div>}

                    <div className="auth-input-wrap">
                      <User className="input-ico" size={18} />
                      <input type="text" placeholder="Display name (optional)" value={name} onChange={e => setName(e.target.value)} />
                    </div>

                    <button type="submit" className="auth-btn-primary pulse-btn" disabled={loading || usernameStatus !== 'available'}>
                      {loading ? <RefreshCw size={18} className="animate-spin" /> : 'Create Account!'}
                    </button>
                  </form>
                )}
              </div>
            )}

            {activeTab === 'guest' && (
              <div className="auth-anim-slide guest-p-view">
                <div className="guest-hero-icon">
                  <Clock size={48} />
                  <div className="hero-icon-glow"></div>
                </div>
                <h3>Experience Imagine Music</h3>
                <p>Jump right in without an account. You get <strong>30 minutes</strong> of ad-free listening and basic features.</p>
                
                <div className="guest-limits">
                  <div><span>✓</span> 30 minutes playtime</div>
                  <div><span>✓</span> Temp history tracking</div>
                  <div className="limit-warn"><span>×</span> History disappears upon expiry</div>
                </div>

                <button onClick={handleGuest} className="auth-btn-guest" disabled={loading}>
                  {loading ? <RefreshCw size={18} className="animate-spin" /> : 'Start Guest Session'}
                  {!loading && <ArrowRight size={18} />}
                </button>
              </div>
            )}
          </div>
          
        </div>
      </div>
    </div>
  );
};

export default AuthModal;
