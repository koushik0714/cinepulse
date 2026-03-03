export interface Movie {
  id: number;
  title?: string;
  name?: string;
  poster_path: string | null;
  backdrop_path: string | null;
  profile_path?: string | null; // For people
  known_for_department?: string; // For people
  vote_average?: number;
  release_date?: string;
  first_air_date?: string;
  overview: string;
  media_type: "movie" | "tv" | "person";
  genre_ids?: number[];
}

export interface User {
  id: number;
  email: string;
  name: string;
}

export interface RatingData {
  distribution: number[];
  total: number;
  average: string | number;
  userRating?: number;
}

export interface Cast {
  id: number;
  name: string;
  character: string;
  profile_path: string | null;
}

export interface WatchlistItem {
  tmdbId: number;
  mediaType: "movie" | "tv";
}

export interface UserRating {
  tmdbId: number;
  rating: number;
  review?: string;
  mediaType: "movie" | "tv";
  seasonNumber?: number;
  createdAt: string;
}
