import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { auth } from '../services/auth';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => auth.getCurrentUser());
  const [likedSongs, setLikedSongs] = useState([]);
  const [playtime, setPlaytime] = useState(0);
  const [shazamHistory, setShazamHistory] = useState([]);
  const [playlists, setPlaylists] = useState([]);
  const [recentlyPlayed, setRecentlyPlayed] = useState([]);
  const [searchHistory, setSearchHistory] = useState([]);
  const [guestTimeLeft, setGuestTimeLeft] = useState(null); // seconds
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authModalMessage, setAuthModalMessage] = useState('');
  const guestTimerRef = useRef(null);

  // Load user-specific data when user changes
  useEffect(() => {
    if (user) {
      setLikedSongs(auth.getLikedSongs(user.id));
      setPlaytime(auth.getPlaytime(user.id));
      setShazamHistory(auth.getShazamHistory(user.id));
      setPlaylists(auth.getPlaylists(user.id));
      setRecentlyPlayed(auth.getRecentlyPlayed(user.id));
      setSearchHistory(auth.getSearchHistory(user.id));
    } else {
      setLikedSongs([]);
      setPlaytime(0);
      setShazamHistory([]);
      setPlaylists([]);
      setRecentlyPlayed([]);
      setSearchHistory([]);
    }
  }, [user?.id]);

  // Guest countdown timer
  useEffect(() => {
    if (guestTimerRef.current) clearInterval(guestTimerRef.current);

    if (user?.isGuest && user.guestExpiresAt) {
      const updateTimer = () => {
        const remaining = Math.max(0, Math.floor((user.guestExpiresAt - Date.now()) / 1000));
        setGuestTimeLeft(remaining);
        if (remaining <= 0) {
          clearInterval(guestTimerRef.current);
          setAuthModalMessage('⏰ Guest session expired! Sign up to keep your music & history.');
          setShowAuthModal(true);
          auth.logout();
          // Don't clear user yet — let them see the signup modal
        }
      };
      updateTimer();
      guestTimerRef.current = setInterval(updateTimer, 1000);
    } else {
      setGuestTimeLeft(null);
    }

    return () => { if (guestTimerRef.current) clearInterval(guestTimerRef.current); };
  }, [user?.isGuest, user?.guestExpiresAt]);

  // Show auth modal on first load if no user
  useEffect(() => {
    if (!user) {
      setShowAuthModal(true);
    }
  }, []);

  const login = useCallback(async (identifier, password) => {
    const session = await auth.loginWithCredential(identifier, password);
    setUser(session);
    setShowAuthModal(false);
    setAuthModalMessage('');
    return session;
  }, []);

  const signup = useCallback(async ({ email, username, password, displayName }) => {
    const session = await auth.createUser({ email, username, password, displayName });
    setUser(session);
    setShowAuthModal(false);
    setAuthModalMessage('');
    return session;
  }, []);

  const loginWithGoogle = useCallback(async () => {
    const session = await auth.loginWithGoogle();
    setUser(session);
    setShowAuthModal(false);
    setAuthModalMessage('');
    return session;
  }, []);

  const loginAsGuest = useCallback(() => {
    const session = auth.loginAsGuest();
    setUser(session);
    setShowAuthModal(false);
    setAuthModalMessage('');
    return session;
  }, []);

  const logout = useCallback(() => {
    auth.logout();
    setUser(null);
    setShowAuthModal(true);
    setAuthModalMessage('');
  }, []);

  const updateProfile = useCallback((updates) => {
    if (!user) return;
    const updated = auth.updateProfile(user.id, updates);
    if (updated) setUser({ ...user, ...updates });
  }, [user]);

  const toggleLike = useCallback((track) => {
    if (!user) return;
    const updated = auth.toggleLikeSong(user.id, track);
    setLikedSongs(updated);
  }, [user]);

  const isLiked = useCallback((trackId) => {
    if (!user) return false;
    return likedSongs.some(t => t.id === trackId);
  }, [user, likedSongs]);

  const addPlaytimeSeconds = useCallback((seconds) => {
    if (!user) return;
    const total = auth.addPlaytime(user.id, seconds);
    setPlaytime(total);
  }, [user]);

  const addShazamSearch = useCallback((result) => {
    if (!user) return;
    const updated = auth.addShazamSearch(user.id, result);
    setShazamHistory(updated);
  }, [user]);

  const createPlaylist = useCallback((name) => {
    if (!user) return null;
    const updated = auth.createPlaylist(user.id, name);
    setPlaylists(updated);
    return updated[0].id;
  }, [user]);

  const addTrackToPlaylist = useCallback((playlistId, track) => {
    if (!user) return;
    const updated = auth.addTrackToPlaylist(user.id, playlistId, track);
    setPlaylists(updated);
  }, [user]);

  const removeFromPlaylist = useCallback((playlistId, trackId) => {
    if (!user) return;
    const updated = auth.removeFromPlaylist(user.id, playlistId, trackId);
    setPlaylists(updated);
  }, [user]);

  const deletePlaylist = useCallback((playlistId) => {
    if (!user) return;
    const updated = auth.deletePlaylist(user.id, playlistId);
    setPlaylists(updated);
  }, [user]);

  const addRecentlyPlayed = useCallback((track) => {
    if (!user) return;
    const updated = auth.addRecentlyPlayed(user.id, track);
    setRecentlyPlayed(updated);
  }, [user]);

  const addSearchQuery = useCallback((query) => {
    if (!user) return;
    const updated = auth.addSearchQuery(user.id, query);
    setSearchHistory(updated);
  }, [user]);

  const upgradeGuest = useCallback(async ({ email, username, password, displayName }) => {
    if (!user?.isGuest) return;
    const guestId = user.id;
    const session = await auth.upgradeGuest(guestId, { email, username, password, displayName });
    setUser(session);
    setShowAuthModal(false);
    setAuthModalMessage('');
    return session;
  }, [user]);

  const generateOTP = useCallback((email) => auth.generateOTP(email), []);
  const verifyOTP = useCallback((email, code) => auth.verifyOTP(email, code), []);
  const canResendOTP = useCallback((email) => auth.canResendOTP(email), []);
  const emailExists = useCallback((email) => auth.emailExists(email), []);
  const userExists = useCallback((identifier) => auth.userExists(identifier), []);
  const isUsernameAvailable = useCallback((u) => auth.isUsernameAvailable(u), []);

  const value = {
    user,
    isGuest: !!user?.isGuest,
    isLoggedIn: !!user,
    guestTimeLeft,
    showAuthModal,
    setShowAuthModal,
    authModalMessage,
    setAuthModalMessage,
    login,
    signup,
    loginWithGoogle,
    loginAsGuest,
    logout,
    updateProfile,
    toggleLike,
    isLiked,
    likedSongs,
    playtime,
    addPlaytimeSeconds,
    shazamHistory,
    addShazamSearch,
    playlists,
    createPlaylist,
    addTrackToPlaylist,
    removeFromPlaylist,
    deletePlaylist,
    recentlyPlayed,
    addRecentlyPlayed,
    searchHistory,
    addSearchQuery,
    upgradeGuest,
    generateOTP,
    canResendOTP,
    verifyOTP,
    emailExists,
    userExists,
    isUsernameAvailable,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
