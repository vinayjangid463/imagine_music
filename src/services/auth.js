/**
 * Auth Service — localStorage-based user database + real EmailJS OTP.
 * Handles registration, login, guest sessions, profile, likes, playtime, shazam history.
 * Passwords hashed with Web Crypto API (SHA-256 + salt).
 */
import emailjs from '@emailjs/browser';

const USERS_KEY = 'im_users';
const SESSION_KEY = 'im_session';

// EmailJS config from .env
const EMAILJS_SERVICE = import.meta.env.VITE_EMAILJS_SERVICE_ID;
const EMAILJS_TEMPLATE = import.meta.env.VITE_EMAILJS_TEMPLATE_ID;
const EMAILJS_PUBLIC = import.meta.env.VITE_EMAILJS_PUBLIC_KEY;

// ── Helpers ──
const getUsers = () => {
  try { return JSON.parse(localStorage.getItem(USERS_KEY) || '[]'); }
  catch { return []; }
};
const saveUsers = (users) => localStorage.setItem(USERS_KEY, JSON.stringify(users));

const getSession = () => {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY)); }
  catch { return null; }
};
const saveSession = (session) => localStorage.setItem(SESSION_KEY, JSON.stringify(session));
const clearSession = () => localStorage.removeItem(SESSION_KEY);

const generateId = () => crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

// ── Password Hashing (Web Crypto SHA-256 + salt) ──
const generateSalt = () => crypto.getRandomValues(new Uint8Array(16))
  .reduce((s, b) => s + b.toString(16).padStart(2, '0'), '');

const hashPassword = async (password, salt) => {
  const encoder = new TextEncoder();
  const data = encoder.encode(salt + password);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map(b => b.toString(16).padStart(2, '0')).join('');
};

// ── OTP Storage ──
let otpStore = {}; // { email: { code, expiresAt, sentAt } }

const isEmailJSConfigured = () =>
  EMAILJS_SERVICE && EMAILJS_TEMPLATE && EMAILJS_PUBLIC &&
  !EMAILJS_SERVICE.includes('your_') && !EMAILJS_TEMPLATE.includes('your_') && !EMAILJS_PUBLIC.includes('your_');

// ── Core Auth Functions ──
export const auth = {
  // Get current session
  getCurrentUser() {
    const session = getSession();
    if (!session) return null;
    if (session.isGuest && session.guestExpiresAt) {
      if (Date.now() > session.guestExpiresAt) {
        clearSession();
        return null;
      }
    }
    return session;
  },

  // Check if email exists in DB
  emailExists(email) {
    const users = getUsers();
    return !!users.find(u => u.email?.toLowerCase() === email.toLowerCase().trim());
  },

  // Check if identifier exists (for login validation)
  userExists(identifier) {
    const users = getUsers();
    const id = identifier.toLowerCase().trim();
    return !!users.find(u =>
      u.email?.toLowerCase() === id ||
      u.username?.toLowerCase() === id ||
      u.phone === id
    );
  },

  // Create new user (signup)
  async createUser({ email, username, password, displayName }) {
    const users = getUsers();

    if (!username || username.length < 6)
      throw new Error('Username must be at least 6 characters');
    if (!/^[a-zA-Z0-9_]+$/.test(username))
      throw new Error('Username can only contain letters, numbers, and underscores');
    if (users.find(u => u.username.toLowerCase() === username.toLowerCase()))
      throw new Error('Username is already taken');
    if (!email || !email.includes('@'))
      throw new Error('Valid email is required');
    if (users.find(u => u.email?.toLowerCase() === email.toLowerCase()))
      throw new Error('Email is already registered');
    if (!password || password.length < 8)
      throw new Error('Password must be at least 8 characters');

    const salt = generateSalt();
    const passwordHash = await hashPassword(password, salt);

    const user = {
      id: generateId(),
      email: email.toLowerCase().trim(),
      username: username.trim(),
      displayName: displayName?.trim() || username,
      passwordHash,
      salt,
      profilePhoto: null,
      phone: null,
      createdAt: new Date().toISOString(),
      isGuest: false,
    };

    users.push(user);
    saveUsers(users);

    const session = { ...user };
    delete session.passwordHash;
    delete session.salt;
    saveSession(session);
    return session;
  },

  // Login with email/phone/username + password
  async loginWithCredential(identifier, password) {
    if (!identifier || !password) throw new Error('Email/username and password are required');

    const users = getUsers();
    const idLower = identifier.toLowerCase().trim();

    const user = users.find(u =>
      u.email?.toLowerCase() === idLower ||
      u.username?.toLowerCase() === idLower ||
      u.phone === idLower
    );

    if (!user) throw new Error('No account found with that email or username. Please sign up first.');

    const hash = await hashPassword(password, user.salt);
    if (hash !== user.passwordHash) throw new Error('Incorrect password. Please try again.');

    const session = { ...user };
    delete session.passwordHash;
    delete session.salt;
    saveSession(session);
    return session;
  },

  // Login with Google (simulated — shows message)
  async loginWithGoogle() {
    const id = generateId();
    const gName = `User${Math.floor(Math.random() * 9000 + 1000)}`;
    const email = `${gName.toLowerCase()}@gmail.com`;
    const users = getUsers();
    let existing = users.find(u => u.email === email);

    if (!existing) {
      existing = {
        id, email,
        username: `google_${gName.toLowerCase()}`,
        displayName: `Google ${gName}`,
        passwordHash: '', salt: '',
        profilePhoto: null, phone: null,
        createdAt: new Date().toISOString(),
        isGuest: false,
      };
      users.push(existing);
      saveUsers(users);
    }

    const session = { ...existing };
    delete session.passwordHash;
    delete session.salt;
    saveSession(session);
    return session;
  },

  // Guest login
  loginAsGuest() {
    const adjectives = ['Swift', 'Neon', 'Cosmic', 'Astral', 'Mystic', 'Sonic', 'Lunar', 'Epic', 'Zen', 'Blaze'];
    const nouns = ['Listener', 'Nomad', 'Rider', 'Wave', 'Echo', 'Vibe', 'Beat', 'Pulse', 'Flow', 'Dream'];
    const adj = adjectives[Math.floor(Math.random() * adjectives.length)];
    const noun = nouns[Math.floor(Math.random() * nouns.length)];
    const num = Math.floor(Math.random() * 9000 + 1000);

    const session = {
      id: `guest_${generateId()}`,
      username: `Guest_${adj}${noun}${num}`,
      displayName: `${adj} ${noun}`,
      email: null,
      profilePhoto: null,
      isGuest: true,
      createdAt: new Date().toISOString(),
      guestExpiresAt: Date.now() + 30 * 60 * 1000,
    };

    saveSession(session);
    return session;
  },

  logout() { clearSession(); },

  updateProfile(userId, updates) {
    const users = getUsers();
    const idx = users.findIndex(u => u.id === userId);
    if (idx !== -1) {
      if (updates.displayName) users[idx].displayName = updates.displayName.trim();
      if (updates.profilePhoto !== undefined) users[idx].profilePhoto = updates.profilePhoto;
      if (updates.phone) users[idx].phone = updates.phone;
      saveUsers(users);
    }
    const session = getSession();
    if (session && session.id === userId) {
      if (updates.displayName) session.displayName = updates.displayName.trim();
      if (updates.profilePhoto !== undefined) session.profilePhoto = updates.profilePhoto;
      saveSession(session);
    }
    return session;
  },

  isUsernameAvailable(username) {
    if (!username || username.length < 6) return false;
    const users = getUsers();
    return !users.find(u => u.username.toLowerCase() === username.toLowerCase());
  },

  // ── OTP — Real EmailJS sending ──
  async generateOTP(email) {
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    otpStore[email.toLowerCase()] = {
      code,
      expiresAt: Date.now() + 5 * 60 * 1000,
      sentAt: Date.now(),
    };

    // Try to send real email via EmailJS
    if (isEmailJSConfigured()) {
      try {
        await emailjs.send(EMAILJS_SERVICE, EMAILJS_TEMPLATE, {
          to_email: email,
          otp_code: code,
          app_name: 'Imagine Music',
        }, EMAILJS_PUBLIC);
        console.log(`[Auth] Real OTP email sent to ${email}`);
        return { code: null, sent: true, method: 'email' }; // Don't expose code when sent via email
      } catch (err) {
        console.warn('[Auth] EmailJS send failed, falling back to display:', err.text || err);
        return { code, sent: false, method: 'display', error: 'Email delivery failed. Use the code shown.' };
      }
    } else {
      console.log(`[Auth] EmailJS not configured. Demo OTP for ${email}: ${code}`);
      return { code, sent: false, method: 'display' };
    }
  },

  // Check if we can resend (60s cooldown)
  canResendOTP(email) {
    const entry = otpStore[email.toLowerCase()];
    if (!entry) return { canResend: true, waitSeconds: 0 };
    const elapsed = (Date.now() - entry.sentAt) / 1000;
    if (elapsed >= 60) return { canResend: true, waitSeconds: 0 };
    return { canResend: false, waitSeconds: Math.ceil(60 - elapsed) };
  },

  verifyOTP(email, code) {
    const entry = otpStore[email.toLowerCase()];
    if (!entry) throw new Error('No OTP sent to this email. Please request a new one.');
    if (Date.now() > entry.expiresAt) {
      delete otpStore[email.toLowerCase()];
      throw new Error('OTP has expired. Please request a new one.');
    }
    if (entry.code !== code) throw new Error('Invalid OTP code. Please check and try again.');
    delete otpStore[email.toLowerCase()];
    return true;
  },

  // ── Liked Songs ──
  getLikedSongs(userId) {
    try { return JSON.parse(localStorage.getItem(`im_likes_${userId}`) || '[]'); }
    catch { return []; }
  },

  toggleLikeSong(userId, track) {
    const likes = this.getLikedSongs(userId);
    const idx = likes.findIndex(t => t.id === track.id);
    if (idx >= 0) {
      likes.splice(idx, 1);
    } else {
      likes.unshift({ id: track.id, name: track.name, artist: track.artist, albumArt: track.albumArt, albumArtSmall: track.albumArtSmall, likedAt: new Date().toISOString() });
    }
    localStorage.setItem(`im_likes_${userId}`, JSON.stringify(likes));
    return likes;
  },

  isLiked(userId, trackId) {
    return this.getLikedSongs(userId).some(t => t.id === trackId);
  },

  // ── Playtime ──
  getPlaytime(userId) {
    try { return parseInt(localStorage.getItem(`im_playtime_${userId}`) || '0', 10); }
    catch { return 0; }
  },

  addPlaytime(userId, seconds) {
    const total = this.getPlaytime(userId) + Math.round(seconds);
    localStorage.setItem(`im_playtime_${userId}`, total.toString());
    return total;
  },

  // ── Shazam History ──
  getShazamHistory(userId) {
    try { return JSON.parse(localStorage.getItem(`im_shazam_${userId}`) || '[]'); }
    catch { return []; }
  },

  addShazamSearch(userId, result) {
    const history = this.getShazamHistory(userId);
    history.unshift({ ...result, timestamp: new Date().toISOString() });
    const trimmed = history.slice(0, 20);
    localStorage.setItem(`im_shazam_${userId}`, JSON.stringify(trimmed));
    return trimmed;
  },

  // Convert guest to full user
  async upgradeGuest(guestId, { email, username, password, displayName }) {
    const session = await this.createUser({ email, username, password, displayName });
    const guestLikes = this.getLikedSongs(guestId);
    const guestPlaytime = this.getPlaytime(guestId);
    const guestShazam = this.getShazamHistory(guestId);
    if (guestLikes.length) localStorage.setItem(`im_likes_${session.id}`, JSON.stringify(guestLikes));
    if (guestPlaytime) localStorage.setItem(`im_playtime_${session.id}`, guestPlaytime.toString());
    if (guestShazam.length) localStorage.setItem(`im_shazam_${session.id}`, JSON.stringify(guestShazam));
    localStorage.removeItem(`im_likes_${guestId}`);
    localStorage.removeItem(`im_playtime_${guestId}`);
    localStorage.removeItem(`im_shazam_${guestId}`);
    return session;
  },

  // ── Playlists ──
  getPlaylists(userId) {
    try { return JSON.parse(localStorage.getItem(`im_playlists_${userId}`) || '[]'); }
    catch { return []; }
  },

  createPlaylist(userId, name) {
    const playlists = this.getPlaylists(userId);
    const newPlaylist = {
      id: generateId(),
      name: name.trim() || 'New Playlist',
      createdAt: new Date().toISOString(),
      tracks: [] // array of track objects
    };
    playlists.unshift(newPlaylist);
    localStorage.setItem(`im_playlists_${userId}`, JSON.stringify(playlists));
    return playlists;
  },

  addTrackToPlaylist(userId, playlistId, track) {
    const playlists = this.getPlaylists(userId);
    const playlist = playlists.find(p => p.id === playlistId);
    if (playlist) {
      // Avoid exact duplicates
      if (!playlist.tracks.find(t => t.id === track.id)) {
        playlist.tracks.push({ ...track, addedAt: new Date().toISOString() });
        localStorage.setItem(`im_playlists_${userId}`, JSON.stringify(playlists));
      }
    }
    return playlists;
  },

  removeFromPlaylist(userId, playlistId, trackId) {
    const playlists = this.getPlaylists(userId);
    const playlist = playlists.find(p => p.id === playlistId);
    if (playlist) {
      playlist.tracks = playlist.tracks.filter(t => t.id !== trackId);
      localStorage.setItem(`im_playlists_${userId}`, JSON.stringify(playlists));
    }
    return playlists;
  },

  deletePlaylist(userId, playlistId) {
    const playlists = this.getPlaylists(userId).filter(p => p.id !== playlistId);
    localStorage.setItem(`im_playlists_${userId}`, JSON.stringify(playlists));
    return playlists;
  },

  // ── Recently Played ──
  getRecentlyPlayed(userId) {
    try { return JSON.parse(localStorage.getItem(`im_recent_${userId}`) || '[]'); }
    catch { return []; }
  },

  addRecentlyPlayed(userId, track) {
    if (!track || !track.id) return this.getRecentlyPlayed(userId);
    const recent = this.getRecentlyPlayed(userId);
    const filtered = recent.filter(t => t.id !== track.id);
    filtered.unshift({ ...track, playedAt: new Date().toISOString() });
    const trimmed = filtered.slice(0, 50); // Keep last 50
    localStorage.setItem(`im_recent_${userId}`, JSON.stringify(trimmed));
    return trimmed;
  },

  // ── Search History ──
  getSearchHistory(userId) {
    try { return JSON.parse(localStorage.getItem(`im_search_${userId}`) || '[]'); }
    catch { return []; }
  },

  addSearchQuery(userId, query) {
    if (!query || query.trim().length < 2) return this.getSearchHistory(userId);
    const history = this.getSearchHistory(userId);
    const q = query.trim();
    const filtered = history.filter(item => item.toLowerCase() !== q.toLowerCase());
    filtered.unshift(q);
    const trimmed = filtered.slice(0, 50);
    localStorage.setItem(`im_search_${userId}`, JSON.stringify(trimmed));
    return trimmed;
  },
};
