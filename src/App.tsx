import React, { useState, useEffect, createContext, useContext, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Search, Home, Bookmark, User, Play, Star, TrendingUp, Calendar, Info, Mic, ChevronRight, ChevronLeft, LogOut } from 'lucide-react';
import { Routes, Route, Link, useNavigate, useLocation, useParams } from 'react-router-dom';
import { tmdb, aiService } from './services/api';
import { Movie, User as UserType, RatingData } from './types';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Cell, Tooltip } from 'recharts';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// --- Global State ---

interface GlobalState {
  watchlist: Movie[];
  history: any[];
  isLoading: boolean;
  actions: {
    toggleWatchlist: (movie: Movie) => Promise<void>;
    updateRating: (movie: Movie, rating: number, seasonNumber?: number) => Promise<void>;
    refreshData: () => Promise<void>;
  };
}

const GlobalStateContext = createContext<GlobalState | null>(null);

export const useGlobalState = () => {
  const context = useContext(GlobalStateContext);
  if (!context) throw new Error('useGlobalState must be used within GlobalStateProvider');
  return context;
};

// --- Components ---

const AnimatedCounter = ({ value }: { value: number }) => {
  const [displayValue, setDisplayValue] = useState(0);

  useEffect(() => {
    let startVal = displayValue;
    const endVal = value;
    if (startVal === endVal) return;

    const duration = 500;
    const startTime = performance.now();

    const animate = (currentTime: number) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const easeOutQuad = (t: number) => t * (2 - t);
      const current = Math.floor(startVal + (endVal - startVal) * easeOutQuad(progress));

      setDisplayValue(current);

      if (progress < 1) {
        requestAnimationFrame(animate);
      }
    };

    requestAnimationFrame(animate);
  }, [value]);

  return <span>{displayValue}</span>;
};

const Navbar = ({ user }: { user: UserType | null }) => {
  const location = useLocation();

  const navItems = [
    { icon: Home, label: 'Home', path: '/' },
    { icon: Search, label: 'Search', path: '/search' },
    { icon: Bookmark, label: 'Watchlist', path: '/watchlist' },
    { icon: User, label: user ? 'Profile' : 'Login', path: '/profile' },
  ];

  return (
    <>
      <nav className="fixed bottom-8 left-1/2 -translate-x-1/2 z-50 px-3 py-3 glass-premium rounded-[2rem] flex items-center gap-4">
        {navItems.map((item) => {
          const isActive = location.pathname === item.path;
          return (
            <Link
              key={item.path}
              to={item.path}
              className={cn(
                "relative h-14 px-5 rounded-2xl transition-all duration-500 flex items-center gap-3 overflow-hidden group",
                isActive ? "text-primary" : "text-white/30 hover:text-white"
              )}
            >
              <item.icon size={22} strokeWidth={isActive ? 2.5 : 2} className="relative z-10" />

              <AnimatePresence>
                {isActive && (
                  <motion.span
                    initial={{ width: 0, opacity: 0 }}
                    animate={{ width: 'auto', opacity: 1 }}
                    exit={{ width: 0, opacity: 0 }}
                    className="relative z-10 text-[10px] font-black uppercase tracking-[0.2em] whitespace-nowrap overflow-hidden"
                  >
                    {item.label}
                  </motion.span>
                )}
              </AnimatePresence>

              {isActive && (
                <motion.div
                  layoutId="nav-active"
                  className="absolute inset-0 bg-primary/10 -z-10"
                  style={{ boxShadow: 'inset 0 0 20px rgba(0,243,255,0.1)' }}
                  transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                />
              )}

              {/* Active Indicator bar */}
              {isActive && (
                <motion.div
                  layoutId="nav-pill"
                  className="absolute bottom-0 left-0 w-full h-[2px] bg-primary"
                  transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                />
              )}
            </Link>
          );
        })}
      </nav>
    </>
  );
};

const MovieCard = ({ movie }: { movie: Movie }) => {
  const isPerson = movie.media_type === 'person';
  const imgPath = isPerson ? movie.profile_path : movie.poster_path;
  const title = movie.title || movie.name;
  const year = (movie.release_date || movie.first_air_date || '').split('-')[0];

  return (
    <motion.div
      whileHover={{
        scale: 1.05,
        y: -10,
        rotateY: 5,
        rotateX: -5,
      }}
      whileTap={{ scale: 0.98 }}
      transition={{ type: "spring", stiffness: 300, damping: 20 }}
      className="relative aspect-[2/3] rounded-2xl overflow-hidden group cursor-pointer perspective-1000 preserve-3d glass-premium"
    >
      <Link to={`/detail/${movie.media_type}/${movie.id}`}>
        <img
          src={tmdb.getImageUrl(imgPath || '')}
          alt={title}
          className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
          referrerPolicy="no-referrer"
        />

        {/* Shimmer Overlay */}
        <div className="absolute inset-0 opacity-0 group-hover:opacity-20 transition-opacity duration-500 shimmer pointer-events-none" />

        {/* Content Overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent opacity-0 group-hover:opacity-100 transition-all duration-500 flex flex-col justify-end p-5 translate-y-4 group-hover:translate-y-0">
          <div className="flex flex-wrap gap-1.5 mb-2">
            <span className="px-2 py-0.5 bg-primary/20 text-primary text-[10px] rounded flex items-center gap-1 font-bold">
              <Calendar size={10} /> {year}
            </span>
          </div>
          <h3 className="text-sm font-bold leading-tight group-hover:text-primary transition-colors line-clamp-2">{title}</h3>

          {!isPerson && (
            <div className="flex items-center gap-3 mt-2">
              <div className="flex items-center gap-1">
                <Star size={12} className="text-yellow-400 fill-yellow-400" />
                <span className="text-xs font-mono font-bold">{movie.vote_average?.toFixed(1) || '0.0'}</span>
              </div>
              <div className="flex-1 h-1 bg-white/10 rounded-full overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  whileInView={{ width: `${(movie.vote_average || 0) * 10}%` }}
                  className="h-full bg-primary shadow-[0_0_8px_var(--color-primary)]"
                />
              </div>
            </div>
          )}
        </div>

        <div className="absolute top-3 right-3 glass px-2 py-1 rounded text-[9px] font-mono uppercase tracking-widest border-white/20">
          {movie.media_type}
        </div>
      </Link>
    </motion.div>
  );
};

const RatingAnalytics = ({ tmdbId, userId, userRating, seasonNumber, onRate }: { tmdbId: number, userId?: number, userRating?: number, seasonNumber?: number, onRate: (val: number) => void }) => {
  const [data, setData] = useState<RatingData | null>(null);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [shockwave, setShockwave] = useState<{ x: number, y: number, color: string } | null>(null);

  useEffect(() => {
    let url = userId ? `/api/ratings/${tmdbId}?userId=${userId}` : `/api/ratings/${tmdbId}`;
    if (seasonNumber !== undefined) {
      url += `&seasonNumber=${seasonNumber}`;
    }
    fetch(url)
      .then(res => res.json())
      .then(setData)
      .catch(err => {
        console.error("Failed to fetch ratings:", err);
        setData({ distribution: [0, 0, 0, 0, 0], total: 0, average: 0 });
      });
  }, [tmdbId, userId, userRating, seasonNumber]);

  if (!data) return null;

  const currentRating = userRating || data.userRating;

  const SENTIMENTS = [
    { label: 'Trash', color: 'var(--color-neon-red)', icon: '🗑️', value: 1, glow: 'rgba(255, 49, 49, 0.4)' },
    { label: 'Not Trash', color: 'var(--color-neon-orange)', icon: '🤔', value: 2, glow: 'rgba(255, 140, 0, 0.4)' },
    { label: 'OK', color: 'var(--color-neon-yellow)', icon: '🙂', value: 3, glow: 'rgba(243, 255, 0, 0.4)' },
    { label: 'Good', color: 'var(--color-neon-cyan)', icon: '✨', value: 4, glow: 'rgba(0, 243, 255, 0.4)' },
    { label: 'Peak', color: 'var(--color-neon-purple)', icon: '🔥', value: 5, glow: 'rgba(188, 19, 254, 0.4)' },
  ];

  const distribution = data.distribution || [0, 0, 0, 0, 0];
  const total = Number(data.total) || 0;

  const chartData = SENTIMENTS.map((s, i) => {
    const count = Number(distribution[i]) || 0;
    const percentage = total > 0 ? Math.round((count / total) * 100) : 0;
    return {
      ...s,
      count,
      percentage
    };
  });

  const maxCount = Math.max(...chartData.map(d => d.count), 1);

  const handleRateInternal = (e: React.MouseEvent, val: number, color: string) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    setShockwave({ x, y, color });
    setTimeout(() => setShockwave(null), 1000);
    onRate(val);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass-premium p-8 rounded-[2.5rem] border border-white/5 relative overflow-hidden zero-gravity group/card"
    >
      {/* Background Decor & Particles */}
      <div className="absolute top-0 right-0 w-32 h-32 bg-neon-cyan/5 blur-[60px] rounded-full -mr-16 -mt-16" />
      <div className="absolute bottom-0 left-0 w-24 h-24 bg-neon-purple/5 blur-[50px] rounded-full -ml-12 -mb-12" />

      {[...Array(6)].map((_, i) => (
        <motion.div
          key={i}
          className="absolute w-1 h-1 bg-white/10 rounded-full"
          animate={{
            y: [0, -40, 0],
            x: [0, (i % 2 === 0 ? 20 : -20), 0],
            opacity: [0, 0.3, 0],
          }}
          transition={{
            duration: 4 + i,
            repeat: Infinity,
            delay: i * 0.5,
          }}
          style={{
            left: `${20 + i * 15}%`,
            top: `${30 + (i % 3) * 20}%`,
          }}
        />
      ))}

      <div className="mb-8 flex items-start justify-between relative z-10">
        <div>
          <h3 className="text-2xl font-bold tracking-tight text-white/90">Community Pulse</h3>
          <div className="flex items-center gap-4 mt-2">
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-primary/10 rounded-xl border border-primary/20 shadow-[0_0_15px_rgba(0,243,255,0.1)]">
              <Star size={14} className="text-primary fill-primary" />
              <span className="text-lg font-mono font-black text-primary">
                {data.average ? Math.round((Number(data.average) / 5) * 100) : 0}%
              </span>
              <span className="text-[9px] uppercase font-black text-primary/50 tracking-tighter ml-1">MATCH</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] uppercase font-black text-white/20 tracking-[0.3em]">Live Feed Active</span>
              <div className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse shadow-[0_0_10px_var(--color-primary)]" />
            </div>
          </div>
        </div>
        <div className="text-right">
          <motion.div
            key={total}
            initial={{ scale: 1.5, color: 'var(--color-primary)' }}
            animate={{ scale: 1, color: '#ffffff' }}
            className="text-3xl font-mono font-black italic"
          >
            <AnimatedCounter value={total} />
          </motion.div>
          <div className="text-[9px] uppercase font-black text-white/20 tracking-[0.2em] mt-1">Total Ratings</div>
        </div>
      </div>

      {/* Futuristic Bar Graph */}
      <div className="flex items-end justify-between h-48 gap-3 mb-10 px-2 relative z-10">
        {chartData.map((item, i) => (
          <div
            key={item.label}
            className="flex-1 flex flex-col items-center group relative h-full"
            onMouseEnter={() => setHoveredIndex(i)}
            onMouseLeave={() => setHoveredIndex(null)}
          >
            {/* Percentage Indicator */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="mb-3 text-[10px] font-mono font-bold text-white/90 drop-shadow-[0_0_8px_rgba(255,255,255,0.3)]"
            >
              {item.percentage}%
            </motion.div>

            {/* The Bar */}
            <div className="relative flex-1 w-full flex flex-col justify-end perspective-1000">
              <motion.div
                className="w-full rounded-t-xl relative preserve-3d"
                initial={{ height: 0 }}
                animate={{
                  height: `${(item.count / maxCount) * 100}%`,
                  rotateX: hoveredIndex === i ? 20 : 0,
                  rotateY: hoveredIndex === i ? 10 : 0,
                  z: hoveredIndex === i ? 40 : 0
                }}
                transition={{ type: "spring", stiffness: 260, damping: 20 }}
                style={{
                  background: `linear-gradient(to top, ${item.color}22, ${item.color})`,
                  boxShadow: hoveredIndex === i ? `0 0 35px ${item.glow}` : `0 0 10px ${item.color}33`,
                }}
              >
                {/* Shimmer Effect */}
                <div className="absolute inset-0 shimmer rounded-t-xl opacity-30" />

                {/* Top Cap */}
                <div
                  className="absolute top-0 left-0 w-full h-[2px] bg-white/40 blur-[1px]"
                  style={{ boxShadow: `0 0 10px ${item.color}` }}
                />

                {/* Vertical Pulse Line */}
                {hoveredIndex === i && (
                  <motion.div
                    initial={{ scaleY: 0 }}
                    animate={{ scaleY: 1 }}
                    className="absolute inset-x-0 -bottom-full h-full bg-gradient-to-t from-transparent via-white/10 to-transparent origin-bottom"
                  />
                )}
              </motion.div>
            </div>

            {/* Label */}
            <span className={cn(
              "mt-4 text-[9px] uppercase font-bold tracking-widest transition-all duration-300",
              hoveredIndex === i ? "text-white scale-110" : "text-white/20"
            )}>
              {item.label}
            </span>
          </div>
        ))}
      </div>

      {/* Interactive Rating Pulse */}
      <div className="space-y-4 relative z-10">
        <div className="flex items-center justify-between">
          <span className="text-[10px] uppercase tracking-[0.3em] font-black text-white/25">Transmit Rating</span>
          <div className="h-[1px] flex-1 mx-4 bg-gradient-to-r from-white/10 to-transparent" />
        </div>

        <div className="grid grid-cols-5 gap-2 relative">
          {SENTIMENTS.map((s) => (
            <motion.button
              key={s.label}
              whileHover={{ scale: 1.05, y: -4 }}
              whileTap={{ scale: 0.95 }}
              onClick={(e) => handleRateInternal(e, s.value, s.color)}
              className={cn(
                "group relative h-20 rounded-2xl flex flex-col items-center justify-center transition-all duration-500 overflow-hidden",
                currentRating === s.value
                  ? "bg-white/10 border border-white/20 shadow-2xl"
                  : "bg-white/[0.02] border border-white/5 hover:bg-white/[0.05]"
              )}
            >
              {/* Ripple/Shockwave */}
              {shockwave && currentRating === s.value && (
                <motion.div
                  className="absolute rounded-full pointer-events-none"
                  initial={{ width: 0, height: 0, opacity: 0.5 }}
                  animate={{ width: 300, height: 300, opacity: 0 }}
                  transition={{ duration: 0.4, ease: "easeOut" }}
                  style={{
                    left: shockwave.x,
                    top: shockwave.y,
                    transform: 'translate(-50%, -50%)',
                    background: `radial-gradient(circle, ${shockwave.color}88 0%, transparent 70%)`,
                  }}
                />
              )}

              <div className="relative z-10 flex flex-col items-center gap-1.5">
                <span className={cn(
                  "text-2xl transition-all duration-500",
                  currentRating === s.value ? "scale-110 drop-shadow-[0_0_12px_white]" : "opacity-40 grayscale group-hover:grayscale-0 group-hover:opacity-100"
                )}>
                  {s.icon}
                </span>
                <span className={cn(
                  "text-[8px] font-black uppercase tracking-tighter transition-colors duration-500",
                  currentRating === s.value ? "text-white" : "text-white/20"
                )}>
                  {s.label}
                </span>
              </div>

              {/* Active Indicator */}
              {currentRating === s.value && (
                <motion.div
                  layoutId="pulse-bg"
                  className="absolute inset-0 bg-gradient-to-t from-white/[0.05] to-transparent"
                  style={{ boxShadow: `inset 0 0 20px ${s.glow}` }}
                />
              )}

              {/* Edge Glow */}
              <div
                className="absolute inset-x-0 bottom-0 h-[2px] opacity-0 group-hover:opacity-100 transition-opacity duration-500"
                style={{ backgroundColor: s.color, boxShadow: `0 0 10px ${s.color}` }}
              />
            </motion.button>
          ))}
        </div>
      </div>
    </motion.div>
  );
};

// Helper component for counting numbers
const CountUp = ({ value }: { value: number }) => {
  const [displayValue, setDisplayValue] = useState(0);

  useEffect(() => {
    let start = 0;
    const end = value;
    const duration = 1000;
    const stepTime = Math.abs(Math.floor(duration / end));

    if (end === 0) {
      setDisplayValue(0);
      return;
    }

    const timer = setInterval(() => {
      start += 1;
      setDisplayValue(start);
      if (start === end) clearInterval(timer);
    }, stepTime);

    return () => clearInterval(timer);
  }, [value]);

  return <>{displayValue}</>;
};

const TopTenSection = ({ items, title, type }: { items: Movie[], title: string, type: 'movie' | 'tv' }) => (
  <section className="mb-20">
    <div className="flex items-center justify-between mb-8">
      <h2 className="text-3xl font-black flex items-center gap-3">
        <TrendingUp className="text-primary" /> {title} <span className="text-white/20 text-sm font-mono tracking-[0.3em] ml-4">DAILY SELECTIONS</span>
      </h2>
    </div>
    <div className="flex gap-12 overflow-x-auto pb-12 scrollbar-hide px-4 -mx-4">
      {items.map((item, index) => (
        <motion.div
          key={item.id}
          initial={{ opacity: 0, x: 50 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true }}
          transition={{ delay: index * 0.1 }}
          className="flex-none flex items-end group"
        >
          <div className="relative mb-4 -mr-8 z-10">
            <span
              className="text-[180px] font-black leading-none italic text-transparent transition-all duration-500"
              style={{ WebkitTextStroke: '2px rgba(255,255,255,0.1)' }}
            >
              {index + 1}
            </span>
          </div>
          <div className="w-[200px]">
            <MovieCard movie={{ ...item, media_type: type }} />
          </div>
        </motion.div>
      ))}
    </div>
  </section>
);

const GenreGrid = ({ movies, title }: { movies: Movie[], title: string }) => (
  <section className="mb-20">
    <div className="flex items-center justify-between mb-8">
      <h2 className="text-2xl font-black flex items-center gap-3">
        <div className="w-2 h-8 bg-primary/30 rounded-full" /> {title}
      </h2>
    </div>
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6 gap-8">
      {movies.slice(0, 6).map((movie) => (
        <MovieCard key={movie.id} movie={{ ...movie, media_type: 'movie' }} />
      ))}
    </div>
  </section>
);

// --- Pages ---

const HomePage = () => {
  const [trending, setTrending] = useState<Movie[]>([]);
  const [trendingTV, setTrendingTV] = useState<Movie[]>([]);
  const [topTenMovies, setTopTenMovies] = useState<Movie[]>([]);
  const [topTenTV, setTopTenTV] = useState<Movie[]>([]);
  const [moviesByGenre, setMoviesByGenre] = useState<{ [key: number]: Movie[] }>({});
  const [genres, setGenres] = useState<{ id: number, name: string }[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const [
          trendingMovies,
          trendingTVData,
          dailyTopMovies,
          dailyTopTV,
          movieGenres
        ] = await Promise.all([
          tmdb.fetch('/trending/movie/week'),
          tmdb.fetch('/trending/tv/week'),
          tmdb.fetch('/trending/movie/day'),
          tmdb.fetch('/trending/tv/day'),
          tmdb.fetch('/genre/movie/list')
        ]);

        setTrending(trendingMovies.results || []);
        setTrendingTV(trendingTVData.results || []);
        setTopTenMovies((dailyTopMovies.results || []).slice(0, 10));
        setTopTenTV((dailyTopTV.results || []).slice(0, 10));
        setGenres(movieGenres.genres || []);

        // Fetch movies for a few popular genres
        const popularGenreIds = [28, 12, 878, 27]; // Action, Adventure, Sci-Fi, Horror
        const genrePromises = popularGenreIds.map(id =>
          tmdb.fetch(`/discover/movie?with_genres=${id}`).then(res => ({ id, results: res.results }))
        );
        const genreResults = await Promise.all(genrePromises);
        const genreMap = genreResults.reduce((acc, curr) => ({ ...acc, [curr.id]: curr.results }), {});
        setMoviesByGenre(genreMap);

      } catch (error) {
        console.error('Failed to load homepage data:', error);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center">
      <motion.div
        animate={{ rotate: 360 }}
        transition={{ repeat: Infinity, duration: 2, ease: "linear" }}
        className="w-12 h-12 border-2 border-neon-cyan border-t-transparent rounded-full"
      />
    </div>
  );

  return (
    <div className="pb-32">
      {/* Hero Carousel */}
      <section className="relative h-[90vh] overflow-hidden flex items-center">
        <AnimatePresence mode="wait">
          <motion.div
            key={trending[0]?.id}
            initial={{ opacity: 0, scale: 1.1 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-0"
          >
            <img
              src={tmdb.getImageUrl(trending[0]?.backdrop_path || '', 'original')}
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
            {/* Darker, more cinematic overlays */}
            <div className="absolute inset-0 bg-gradient-to-r from-bg-deep via-bg-deep/70 to-transparent" />
            <div className="absolute inset-0 bg-gradient-to-t from-bg-deep via-bg-deep/20 to-transparent" />
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_50%,rgba(0,243,255,0.15)_0%,transparent_50%)]" />

            <div className="absolute bottom-[20%] left-12 max-w-3xl z-10">
              <motion.div
                initial={{ x: -100, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ delay: 0.4, type: "spring", damping: 20 }}
              >
                <div className="flex items-center gap-4 mb-8">
                  <span className="glass px-4 py-1.5 rounded-full text-[11px] uppercase tracking-[0.4em] text-primary border-primary/30 font-black shimmer">Trending Now</span>
                  <div className="flex items-center gap-2 px-3 py-1 bg-white/5 border border-white/10 rounded-lg">
                    <Star size={16} className="text-yellow-400 fill-yellow-400" />
                    <span className="text-lg font-mono font-black">{trending[0]?.vote_average?.toFixed(1) || '0.0'}</span>
                  </div>
                </div>

                <motion.h1
                  layoutId="hero-title"
                  className="text-8xl font-black mb-8 leading-[0.9] tracking-tighter"
                  style={{ textShadow: '0 0 30px rgba(0,243,255,0.2)' }}
                >
                  {(trending[0]?.title || trending[0]?.name)?.split(' ').map((word, i) => (
                    <motion.span
                      key={i}
                      className="inline-block mr-4"
                      initial={{ y: 20, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      transition={{ delay: 0.6 + i * 0.1 }}
                    >
                      {word}
                    </motion.span>
                  ))}
                </motion.h1>

                <p className="text-white/50 text-xl mb-12 line-clamp-3 leading-relaxed font-medium max-w-xl">
                  {trending[0]?.overview}
                </p>

                <div className="flex items-center gap-6">
                  <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
                    <Link to={`/detail/${trending[0]?.media_type}/${trending[0]?.id}`} className="px-10 py-5 bg-primary text-black rounded-2xl font-black flex items-center gap-3 hover:shadow-[0_0_40px_rgba(0,243,255,0.5)] transition-all group overflow-hidden relative">
                      <div className="absolute inset-0 bg-white/20 translate-y-full group-hover:translate-y-0 transition-transform duration-300" />
                      <Play size={24} fill="currentColor" className="relative z-10" />
                      <span className="relative z-10 uppercase tracking-widest">Watch Now</span>
                    </Link>
                  </motion.div>

                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    className="px-10 py-5 glass rounded-2xl font-bold flex items-center gap-3 hover:bg-white/10 transition-all border border-white/10"
                  >
                    <Info size={24} />
                    <span className="uppercase tracking-widest text-sm">More Info</span>
                  </motion.button>
                </div>
              </motion.div>
            </div>
          </motion.div>
        </AnimatePresence>

        {/* Animated Background Depth Effect */}
        <div className="absolute bottom-0 left-0 w-full h-[30vh] bg-gradient-to-t from-bg-deep to-transparent pointer-none" />
      </section>

      <div className="px-12 space-y-16 -mt-10 relative z-10 pb-20">
        {/* Top 10 Movies */}
        <TopTenSection items={topTenMovies} title="Top 10 Movies Today" type="movie" />

        {/* Categories Sections */}
        <section>
          <div className="flex items-center justify-between mb-8">
            <h2 className="text-2xl font-black italic flex items-center gap-3">
              <TrendingUp className="text-accent" /> Trending TV Series
            </h2>
            <Link to="/search" className="text-white/40 hover:text-accent transition-colors text-sm uppercase tracking-widest">Global Feed</Link>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6 gap-8">
            {trendingTV.slice(0, 6).map((item) => (
              <MovieCard key={item.id} movie={{ ...item, media_type: 'tv' }} />
            ))}
          </div>
        </section>

        {/* Top 10 TV Shows */}
        <TopTenSection items={topTenTV} title="Top 10 TV Shows Today" type="tv" />

        {/* Popular Genres */}
        {genres.filter(g => moviesByGenre[g.id]).slice(0, 3).map(genre => (
          <GenreGrid
            key={genre.id}
            title={`${genre.name} Collections`}
            movies={moviesByGenre[genre.id]}
          />
        ))}

        {/* Weekly Trending Movies */}
        <section>
          <div className="flex items-center justify-between mb-8">
            <h2 className="text-2xl font-black flex items-center gap-3">
              <TrendingUp className="text-primary" /> Trending Weekly
            </h2>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6 gap-8">
            {trending.slice(1, 13).map((item) => (
              <MovieCard key={item.id} movie={{ ...item, media_type: 'movie' }} />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};

const DetailPage = ({ user }: { user: UserType | null }) => {
  const { type, id } = useParams() as { type: string, id: string };
  const navigate = useNavigate();
  const location = useLocation();
  const { watchlist, history, actions } = useGlobalState();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const inWatchlist = watchlist.some(m => m.id === Number(id));
  const userRating = history.find((h: any) => h.id === Number(id))?.rating;

  useEffect(() => {
    const load = async () => {
      let endpoint = `/${type}/${id}`;
      let append = 'credits,videos,recommendations';
      if (type === 'person') {
        append = 'combined_credits,images';
      }

      const res = await tmdb.fetch(endpoint, { append_to_response: append });
      setData(res);
      setLoading(false);
    };
    load();
  }, [type, id, user]);

  const handleRate = async (val: number, seasonNumber?: number) => {
    if (!user) {
      navigate('/profile', { state: { returnTo: location.pathname } });
      return;
    }

    actions.updateRating(data, val, seasonNumber);
  };

  const toggleWatchlist = async () => {
    if (!user) {
      navigate('/profile', { state: { returnTo: location.pathname } });
      return;
    }
    actions.toggleWatchlist({ ...data, media_type: type });
  };

  if (loading) return <div className="min-h-screen" />;

  const isPerson = type === 'person';
  const displayTitle = data.title || data.name;
  const displayImage = isPerson ? data.profile_path : data.poster_path;
  const displayBackdrop = isPerson ? data.profile_path : data.backdrop_path;

  return (
    <div className="min-h-screen pb-32">
      <div className="fixed inset-0 -z-10">
        <img
          src={tmdb.getImageUrl(displayBackdrop, 'original')}
          className="w-full h-full object-cover opacity-30 blur-2xl scale-110"
          referrerPolicy="no-referrer"
        />
        <div className="absolute inset-0 bg-black/60" />
      </div>

      <div className="max-w-7xl mx-auto px-12 pt-32">
        <button
          onClick={() => navigate(-1)}
          className="mb-8 flex items-center gap-2 text-white/60 hover:text-neon-cyan transition-colors group"
        >
          <ChevronLeft size={20} className="group-hover:-translate-x-1 transition-transform" />
          <span className="uppercase tracking-[0.2em] text-xs font-bold">Previous</span>
        </button>

        <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-12">
          {/* Left Column: Poster & Rating */}
          <div className="space-y-8">
            <motion.div
              initial={{ x: -50, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              className="aspect-[2/3] rounded-3xl overflow-hidden shadow-2xl neon-border"
            >
              <img
                src={tmdb.getImageUrl(displayImage, 'original')}
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            </motion.div>

            {!isPerson && (
              <RatingAnalytics
                tmdbId={parseInt(id)}
                userId={user?.id}
                userRating={userRating}
                onRate={handleRate}
              />
            )}
          </div>

          {/* Right Column: Info */}
          <div className="space-y-12">
            <motion.div
              initial={{ y: 30, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
            >
              <div className="flex flex-wrap items-center gap-4 mb-6">
                {isPerson ? (
                  <span className="glass px-4 py-1.5 rounded-full text-xs font-medium text-neon-cyan border-neon-cyan/20">
                    {data.known_for_department}
                  </span>
                ) : (
                  <>
                    {data.genres?.map((g: any) => (
                      <span key={g.id} className="glass px-4 py-1.5 rounded-full text-xs font-medium text-neon-cyan border-neon-cyan/20">
                        {g.name}
                      </span>
                    ))}
                    <span className="text-white/40 font-mono text-sm">
                      {data.release_date || data.first_air_date} • {data.runtime || data.episode_run_time?.[0]} min
                    </span>
                  </>
                )}
              </div>
              <div className="flex items-center gap-4 mb-4">
                <h1 className="text-7xl font-bold">{displayTitle}</h1>
              </div>

              {!isPerson && (
                <div className="flex gap-4 mb-8">
                  <button
                    onClick={toggleWatchlist}
                    className={cn(
                      "flex-1 py-4 px-8 rounded-2xl font-bold flex items-center justify-center gap-3 transition-all duration-200 border",
                      inWatchlist
                        ? "bg-neon-cyan/20 border-neon-cyan/50 text-neon-cyan shadow-[0_0_20px_rgba(0,243,255,0.2)]"
                        : "bg-white/5 border-white/10 text-white/60 hover:bg-white/10 hover:border-white/20 hover:text-white"
                    )}
                  >
                    <Bookmark size={24} fill={inWatchlist ? "currentColor" : "none"} />
                    {inWatchlist ? "In Watchlist" : "Add to Watchlist"}
                  </button>
                  <button className="px-8 py-4 glass rounded-2xl font-bold flex items-center gap-3 hover:bg-white/10 transition-colors border border-white/10">
                    <Play size={24} fill="currentColor" /> Watch Now
                  </button>
                </div>
              )}

              <p className="text-xl text-white/70 leading-relaxed max-w-3xl whitespace-pre-line">
                {isPerson ? data.biography : data.overview}
              </p>
            </motion.div>

            {/* Cast or Known For */}
            {!isPerson && data.credits?.cast?.length > 0 && (
              <section>
                <h3 className="text-xl font-bold mb-6 flex items-center gap-2">
                  <User size={20} className="text-neon-cyan" /> Top Cast
                </h3>
                <div className="flex gap-6 overflow-x-auto pb-4 -mx-2 px-2 thin-scrollbar">
                  {data.credits.cast.slice(0, 10).map((person: any) => (
                    <div key={person.id} className="flex-shrink-0 w-32 group cursor-pointer" onClick={() => navigate(`/detail/person/${person.id}`)}>
                      <div className="aspect-square rounded-full overflow-hidden mb-3 border-2 border-transparent group-hover:border-neon-cyan transition-colors">
                        <img
                          src={tmdb.getImageUrl(person.profile_path)}
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      </div>
                      <div className="text-center">
                        <div className="text-sm font-bold truncate">{person.name}</div>
                        <div className="text-[10px] text-white/40 truncate">{person.character}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Seasons Section for TV Shows */}
            {type === 'tv' && data.seasons && (
              <section className="mt-20">
                <h3 className="text-3xl font-black mb-10 flex items-center gap-3 italic">
                  <Calendar className="text-primary" /> Transmissions by Season
                </h3>
                <div className="space-y-12">
                  {data.seasons.filter((s: any) => s.season_number > 0).map((season: any) => {
                    const seasonUserRating = history.find((h: any) =>
                      h.id === Number(id) && h.seasonNumber === season.season_number
                    )?.rating;

                    return (
                      <motion.div
                        key={season.id}
                        initial={{ opacity: 0, x: -20 }}
                        whileInView={{ opacity: 1, x: 0 }}
                        viewport={{ once: true }}
                        className="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-8 glass-premium p-8 rounded-[2.5rem] border border-white/5 relative group overflow-hidden"
                      >
                        <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />

                        <div className="relative aspect-[2/3] rounded-2xl overflow-hidden shadow-xl border border-white/10">
                          <img
                            src={tmdb.getImageUrl(season.poster_path || data.poster_path)}
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        </div>

                        <div className="flex flex-col lg:flex-row gap-12 relative z-10">
                          <div className="flex-1">
                            <h4 className="text-3xl font-black mb-2">{season.name}</h4>
                            <div className="flex items-center gap-4 mb-6">
                              <span className="text-[10px] uppercase font-black tracking-widest text-primary px-3 py-1 bg-primary/10 rounded-full border border-primary/20">
                                {season.episode_count} Episodes
                              </span>
                              <span className="text-[10px] uppercase font-bold text-white/40 tracking-widest">
                                {season.air_date?.split('-')[0] || 'TBA'}
                              </span>
                            </div>
                            <p className="text-white/60 text-sm leading-relaxed mb-6 line-clamp-4">
                              {season.overview || `Access intelligence report for ${season.name}.`}
                            </p>
                          </div>

                          <div className="lg:w-[350px]">
                            <RatingAnalytics
                              tmdbId={parseInt(id)}
                              userId={user?.id}
                              userRating={seasonUserRating}
                              seasonNumber={season.season_number}
                              onRate={(val) => handleRate(val, season.season_number)}
                            />
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              </section>
            )}

            {isPerson && data.combined_credits?.cast?.length > 0 && (
              <section>
                <h3 className="text-xl font-bold mb-6">Known For (Sorted by Rating Ascending)</h3>
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-4">
                  {[...data.combined_credits.cast]
                    .sort((a: any, b: any) => (a.vote_average || 0) - (b.vote_average || 0))
                    .slice(0, 12)
                    .map((movie: any) => (
                      <MovieCard key={movie.credit_id || movie.id} movie={{ ...movie, media_type: movie.media_type || 'movie' }} />
                    ))}
                </div>
              </section>
            )}

            {/* Recommendations */}
            {!isPerson && data.recommendations?.results?.length > 0 && (
              <section>
                <h3 className="text-xl font-bold mb-6">You Might Also Like</h3>
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-4">
                  {data.recommendations.results.slice(0, 6).map((movie: any) => (
                    <MovieCard key={movie.id} movie={{ ...movie, media_type: type as any }} />
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

const SearchPage = () => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Movie[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!query) {
      setResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      const res = await tmdb.fetch('/search/multi', { query });
      setResults(res.results || []);
      setLoading(false);
    }, 500);
    return () => clearTimeout(timer);
  }, [query]);

  return (
    <div className="pt-32 px-12 pb-32">
      <div className="max-w-4xl mx-auto mb-16">
        <div className="relative">
          <Search className="absolute left-6 top-1/2 -translate-y-1/2 text-white/40" size={24} />
          <input
            autoFocus
            type="text"
            placeholder="Search movies, shows, actors..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full bg-white/5 border border-white/10 rounded-full py-5 pl-16 pr-24 text-xl focus:outline-none focus:border-neon-cyan/50 focus:ring-4 focus:ring-neon-cyan/5 transition-all"
          />
          <button className="absolute right-4 top-1/2 -translate-y-1/2 p-3 glass rounded-full hover:text-neon-cyan transition-colors">
            <Mic size={20} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8 gap-4">
        {results.map(movie => (
          <MovieCard key={movie.id} movie={movie} />
        ))}
      </div>

      {query && results.length === 0 && !loading && (
        <div className="text-center py-20 text-white/40">
          No results found for "{query}"
        </div>
      )}
    </div>
  );
};

const ProfilePage = ({ user, onLogin, onSignup }: { user: UserType | null, onLogin: (email: string, password: string, remember?: boolean) => Promise<void>, onSignup: (email: string, password: string, username: string, remember?: boolean) => Promise<void> }) => {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [error, setError] = useState('');
  const [remember, setRemember] = useState(false);
  const { history, watchlist, isLoading } = useGlobalState();

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center px-6">
        <div className="glass p-12 rounded-3xl max-w-md w-full text-center border border-white/10 shadow-2xl">
          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="w-20 h-20 bg-neon-cyan/10 rounded-full flex items-center justify-center mx-auto mb-8 neon-border"
          >
            <User size={40} className="text-neon-cyan" />
          </motion.div>

          <h1 className="text-3xl font-bold mb-2">{isLogin ? 'Login to CinePulse' : 'Join CinePulse'}</h1>
          <p className="text-white/40 text-sm mb-8">
            {isLogin
              ? 'Enter your credentials to continue your journey.'
              : 'Sign up to start tracking your cinematic pulse.'}
          </p>

          <div className="space-y-4 mb-6">
            {!isLogin && (
              <input
                type="text"
                placeholder="Username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-xl py-4 px-6 focus:outline-none focus:border-neon-cyan/50 focus:ring-2 focus:ring-neon-cyan/10 transition-all"
              />
            )}
            <input
              type="email"
              placeholder="Email Address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-white/5 border border-white/10 rounded-xl py-4 px-6 focus:outline-none focus:border-neon-cyan/50 focus:ring-2 focus:ring-neon-cyan/10 transition-all"
            />
            <input
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const promise = isLogin ? onLogin(email, password, remember) : onSignup(email, password, username, remember);
                  promise.catch(err => setError(err.message));
                }
              }}
              className="w-full bg-white/5 border border-white/10 rounded-xl py-4 px-6 focus:outline-none focus:border-neon-cyan/50 focus:ring-2 focus:ring-neon-cyan/10 transition-all"
            />
          </div>

          <div className="flex items-center gap-2 mb-8 px-2 justify-center">
            <input
              type="checkbox"
              id="remember"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="accent-neon-cyan w-4 h-4"
            />
            <label htmlFor="remember" className="text-sm text-white/50 cursor-pointer hover:text-white transition-colors">Remember Me</label>
          </div>

          {error && <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="text-red-500 text-sm mb-6 font-medium">{error}</motion.div>}

          <button
            onClick={() => {
              const promise = isLogin ? onLogin(email, password, remember) : onSignup(email, password, username, remember);
              promise.catch(err => setError(err.message));
            }}
            className="w-full py-4 bg-neon-cyan text-black font-extrabold rounded-xl hover:shadow-[0_0_30px_rgba(0,243,255,0.4)] transition-all active:scale-[0.98] mb-6"
          >
            {isLogin ? 'Login' : 'Sign Up'}
          </button>

          <div className="text-sm text-white/40">
            {isLogin ? "Don't have an account?" : "Already have an account?"}{' '}
            <button
              onClick={() => {
                setIsLogin(!isLogin);
                setError('');
              }}
              className="text-neon-cyan font-bold hover:underline"
            >
              {isLogin ? 'Sign Up Instead' : 'Login Instead'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="pt-32 px-12 pb-32 max-w-7xl mx-auto">
      <div className="flex items-end gap-8 mb-16">
        <div className="w-32 h-32 rounded-3xl bg-gradient-to-br from-neon-cyan to-neon-purple p-1 shadow-[0_0_50px_rgba(0,243,255,0.2)]">
          <div className="w-full h-full bg-black rounded-[22px] flex items-center justify-center relative overflow-hidden group">
            <User size={60} className="text-white group-hover:scale-110 transition-transform" />
            <div className="absolute inset-0 bg-neon-cyan/5 group-hover:bg-neon-cyan/10" />
          </div>
        </div>
        <div>
          <h1 className="text-5xl font-bold mb-2 tracking-tight">{user.name}</h1>
          <p className="text-neon-cyan/60 font-mono text-sm uppercase tracking-[0.2em]">{user.email}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-20">
        <div className="glass-premium p-10 rounded-[2.5rem] border border-white/5 relative overflow-hidden group">
          <div className="absolute top-0 right-0 p-8 opacity-[0.03] group-hover:opacity-10 transition-opacity text-primary">
            <Star size={96} fill="currentColor" />
          </div>
          <div className="text-6xl font-black italic text-primary mb-4 drop-shadow-[0_0_20px_rgba(0,243,255,0.3)]">
            <AnimatedCounter value={history.length} />
          </div>
          <div className="text-[10px] uppercase tracking-[0.4em] font-black text-white/30 mb-8">Movies Rated</div>

          <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: '65%' }}
              className="h-full bg-primary shadow-[0_0_15px_var(--color-primary)]"
            />
          </div>
        </div>

        <div className="glass-premium p-10 rounded-[2.5rem] border border-white/5 relative overflow-hidden group">
          <div className="absolute top-0 right-0 p-8 opacity-[0.03] group-hover:opacity-10 transition-opacity text-accent">
            <Bookmark size={96} fill="currentColor" />
          </div>
          <div className="text-6xl font-black italic text-accent mb-4 drop-shadow-[0_0_20px_rgba(188,19,254,0.3)]">
            <AnimatedCounter value={watchlist.length} />
          </div>
          <div className="text-[10px] uppercase tracking-[0.4em] font-black text-white/30 mb-8">In Watchlist</div>

          <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: '40%' }}
              className="h-full bg-accent shadow-[0_0_15px_var(--color-accent)]"
            />
          </div>
        </div>
      </div>

      <div className="space-y-20">
        <section>
          <div className="flex items-center justify-between mb-8">
            <h2 className="text-2xl font-bold flex items-center gap-3">
              <Bookmark className="text-neon-purple" /> My Watchlist
            </h2>
            <Link to="/watchlist" className="text-xs uppercase tracking-widest text-white/40 hover:text-neon-cyan transition-colors">See All</Link>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-4">
            <AnimatePresence mode="popLayout">
              {watchlist.slice(0, 6).map(movie => (
                <motion.div
                  key={movie.id}
                  layout
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ duration: 0.2 }}
                >
                  <MovieCard movie={movie} />
                </motion.div>
              ))}
            </AnimatePresence>
            {watchlist.length === 0 && (
              <div className="col-span-full py-12 glass rounded-3xl text-center text-white/40">
                Your watchlist is empty. Start adding movies you want to see!
              </div>
            )}
          </div>
        </section>

        <section>
          <div className="flex items-center justify-between mb-8">
            <h2 className="text-2xl font-bold flex items-center gap-3">
              <Star className="text-yellow-400" /> My Rating History
            </h2>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
            <AnimatePresence mode="popLayout">
              {history.slice(0, 4).map(item => (
                <motion.div
                  key={item.id}
                  layout
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ duration: 0.3 }}
                  className="glass p-4 rounded-2xl flex gap-4 hover:scale-[1.02] transition-all group"
                >
                  <div className="w-16 h-24 rounded-lg overflow-hidden flex-shrink-0">
                    <img src={tmdb.getImageUrl(item.poster_path)} className="w-full h-full object-cover" />
                  </div>
                  <div className="flex-1 py-1 flex flex-col justify-between">
                    <div>
                      <h4 className="font-bold text-sm line-clamp-1">{item.title}</h4>
                      <p className="text-[10px] text-white/40 font-mono mt-1 uppercase">
                        {item.rating === 1 ? '🗑️ Trash' :
                          item.rating === 2 ? '🤔 Not Trash' :
                            item.rating === 3 ? '🙂 OK' :
                              item.rating === 4 ? '✨ Good' : '🔥 Peak'}
                      </p>
                    </div>
                    <Link to={`/detail/${item.media_type}/${item.id}`} className="text-xs text-neon-cyan opacity-0 group-hover:opacity-100 transition-opacity">Details</Link>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
            {history.length === 0 && (
              <div className="col-span-full py-12 glass rounded-3xl text-center text-white/40">
                You haven't rated any movies yet.
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};

const WatchlistPage = ({ user }: { user: UserType | null }) => {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user) {
      const load = async () => {
        const res = await fetch(`/api/watchlist?userId=${user.id}`, { credentials: 'include' });
        const data = await res.json();
        const fullItems = await Promise.all(data.map(async (i: any) => {
          const detail = await tmdb.fetch(`/${i.mediaType}/${i.tmdbId}`);
          return { ...detail, media_type: i.mediaType };
        }));
        setItems(fullItems);
        setLoading(false);
      };
      load();
    }
  }, [user]);

  if (!user) return <ProfilePage user={null} onLogin={async () => { }} onSignup={async () => { }} />;

  return (
    <div className="pt-32 px-12 pb-32 max-w-7xl mx-auto">
      <div className="mb-12">
        <h1 className="text-5xl font-bold mb-4 flex items-center gap-4">
          <Bookmark size={48} className="text-neon-cyan" /> My Watchlist
        </h1>
        <p className="text-white/40 uppercase tracking-widest text-sm font-mono">
          {items.length} items to watch
        </p>
      </div>

      {loading ? (
        <div className="py-20 flex justify-center">
          <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 2, ease: "linear" }} className="w-12 h-12 border-2 border-neon-cyan border-t-transparent rounded-full" />
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-6">
          {items.map(movie => (
            <MovieCard key={movie.id} movie={movie} />
          ))}
          {items.length === 0 && (
            <div className="col-span-full py-32 text-center glass rounded-[40px] border border-white/5">
              <div className="text-white/20 mb-4 flex justify-center"><Bookmark size={80} /></div>
              <p className="text-xl text-white/40">Nothing here yet.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// --- Main App ---


const GlobalStateProvider = ({ children, user }: { children: React.ReactNode, user: UserType | null }) => {
  const [watchlist, setWatchlist] = useState<Movie[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const refreshData = useCallback(async () => {
    if (!user) {
      setWatchlist([]);
      setHistory([]);
      return;
    }

    setIsLoading(true);
    try {
      const [histRes, wlRes] = await Promise.all([
        fetch(`/api/users/${user.id}/ratings`, { credentials: 'include' }),
        fetch(`/api/watchlist?userId=${user.id}`, { credentials: 'include' })
      ]);
      const [hist, wl] = await Promise.all([histRes.json(), wlRes.json()]);

      const histFull = await Promise.all(hist.map(async (h: any) => {
        const detail = await tmdb.fetch(`/${h.mediaType}/${h.tmdbId}`);
        return { ...detail, ...h, media_type: h.mediaType };
      }));
      const wlFull = await Promise.all(wl.map(async (w: any) => {
        const detail = await tmdb.fetch(`/${w.mediaType}/${w.tmdbId}`);
        return { ...detail, ...w, media_type: w.mediaType };
      }));

      setHistory(histFull);
      setWatchlist(wlFull);
    } catch (e) {
      console.error("Failed to fetch global state", e);
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  const toggleWatchlist = async (movie: Movie) => {
    if (!user) return;

    const isCurrentlyIn = watchlist.some(m => m.id === movie.id);
    const prevWatchlist = [...watchlist];

    // Optimistic Update
    if (isCurrentlyIn) {
      setWatchlist(prevWatchlist.filter(m => m.id !== movie.id));
    } else {
      setWatchlist([movie, ...prevWatchlist]);
    }

    try {
      const res = await fetch('/api/watchlist', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id, tmdbId: movie.id, mediaType: movie.media_type })
      });
      if (!res.ok) throw new Error('Failed to update watchlist');
    } catch (e) {
      console.error(e);
      setWatchlist(prevWatchlist); // Rollback
    }
  };

  const updateRating = async (movie: Movie, rating: number, seasonNumber?: number) => {
    if (!user) return;

    const prevHistory = [...history];
    const exists = prevHistory.find(h => h.id === movie.id && h.seasonNumber === seasonNumber);

    // Optimistic Update
    if (exists) {
      setHistory(prevHistory.map(h => (h.id === movie.id && h.seasonNumber === seasonNumber) ? { ...h, rating } : h));
    } else {
      setHistory([{ ...movie, rating, seasonNumber, created_at: new Date().toISOString() }, ...prevHistory]);
    }

    // Auto-remove from watchlist if rating (only for whole show/movie rating, or maybe any?)
    if (seasonNumber === undefined) {
      const inWatchlist = watchlist.some(m => m.id === movie.id);
      if (inWatchlist) {
        setWatchlist(watchlist.filter(m => m.id !== movie.id));
      }
    }

    try {
      const res = await fetch('/api/ratings', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          tmdbId: movie.id,
          rating,
          mediaType: movie.media_type,
          seasonNumber
        })
      });
      if (!res.ok) throw new Error('Failed to submit rating');
    } catch (e) {
      console.error(e);
      setHistory(prevHistory); // Rollback
    }
  };

  const value = {
    watchlist,
    history,
    isLoading,
    actions: { toggleWatchlist, updateRating, refreshData }
  };

  return <GlobalStateContext.Provider value={value}>{children}</GlobalStateContext.Provider>;
};

export default function App() {
  const navigate = useNavigate();
  const [user, setUser] = useState<UserType | null>(null);
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      setMousePos({ x: e.clientX, y: e.clientY });
    };
    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  useEffect(() => {
    const checkAuth = async () => {
      try {
        const res = await fetch('/api/auth/me', {
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' }
        });
        if (res.ok) {
          const data = await res.json();
          setUser(data);
        }
      } catch (e) {
        console.error("Auth check failed", e);
      }
    };
    checkAuth();
  }, []);

  const handleLogin = async (email: string, password: string, remember: boolean = false) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, remember })
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Login failed');
    }
    setUser(data);
  };

  const handleSignup = async (email: string, password: string, username: string, remember: boolean = false) => {
    const res = await fetch('/api/auth/signup', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, username, remember })
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Signup failed');
    }
    setUser(data);
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include'
      });
      setUser(null);
      navigate('/');
    } catch (e) {
      console.error("Logout failed", e);
    }
  };

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-bg-deep">
      {/* Immersive Neural Mesh Background */}
      <div className="fixed inset-0 pointer-events-none -z-40 overflow-hidden">
        <motion.div
          animate={{
            scale: [1, 1.2, 1],
            rotate: [0, 45, 0],
            opacity: [0.1, 0.2, 0.1],
          }}
          transition={{ duration: 20, repeat: Infinity, ease: "linear" }}
          className="absolute -top-[20%] -left-[20%] w-[140%] h-[140%] bg-[radial-gradient(circle_at_50%_50%,var(--color-primary)_0%,transparent_50%),radial-gradient(circle_at_80%_20%,var(--color-accent)_0%,transparent_40%)] blur-[100px]"
        />

        {/* Dynamic Follower Glow */}
        <motion.div
          className="absolute w-[600px] h-[600px] rounded-full opacity-30 blur-[120px] bg-primary transition-transform duration-700 ease-out"
          style={{
            left: mousePos.x - 300,
            top: mousePos.y - 300,
            background: `radial-gradient(circle, var(--color-primary) 0%, transparent 70%)`
          }}
        />
      </div>

      {/* Grid Pattern Overlay */}
      <div className="fixed inset-0 -z-30 opacity-[0.03] pointer-events-none"
        style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, white 1px, transparent 0)', backgroundSize: '40px 40px' }}
      />

      <Navbar user={user} />

      <GlobalStateProvider user={user}>
        {user && (
          <button
            onClick={handleLogout}
            className="fixed top-6 right-12 z-50 glass-premium px-8 py-3.5 rounded-2xl flex items-center gap-3 text-white/50 hover:text-primary transition-all group border border-white/5 hover:border-primary/50 hover:shadow-[0_0_30px_rgba(0,243,255,0.2)]"
          >
            <LogOut size={20} className="group-hover:translate-x-1 transition-transform" />
            <span className="text-xs font-black uppercase tracking-[0.2em] italic">Logout</span>
          </button>
        )}

        <AnimatePresence mode="wait">
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/search" element={<SearchPage />} />
            <Route path="/detail/:type/:id" element={<DetailPage user={user} />} />
            <Route path="/profile" element={<ProfilePage user={user} onLogin={handleLogin} onSignup={handleSignup} />} />
            <Route path="/watchlist" element={<WatchlistPage user={user} />} />
          </Routes>
        </AnimatePresence>
      </GlobalStateProvider>
    </div>
  );
}
