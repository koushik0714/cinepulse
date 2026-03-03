import { GoogleGenAI } from "@google/genai";


const TMDB_BASE_URL = "https://api.themoviedb.org/3";
const TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p";

export const tmdb = {
  async fetch(endpoint: string, params: Record<string, string> = {}) {
    const query = new URLSearchParams(params).toString();
    const response = await fetch(`/api/tmdb${endpoint}?${query}`);
    return response.json();
  },

  getImageUrl(path: string, size: "w500" | "original" = "w500") {
    if (!path) return "https://picsum.photos/seed/movie/500/750";
    return `${TMDB_IMAGE_BASE}/${size}${path}`;
  },

  getMockData(endpoint: string) {
    // Basic mock data for when API key is missing
    if (endpoint.includes("/trending")) {
      return {
        results: Array.from({ length: 10 }).map((_, i) => ({
          id: i,
          title: `Futuristic Movie ${i + 1}`,
          name: `Futuristic Show ${i + 1}`,
          poster_path: null,
          backdrop_path: null,
          vote_average: 8.5,
          release_date: "2026-05-20",
          overview: "In a world where AI rules, one human dares to dream.",
          media_type: i % 2 === 0 ? "movie" : "tv"
        }))
      };
    }
    return { results: [] };
  }
};

export const aiService = {
  async getRecommendations(preferences: string) {
    // @ts-ignore
    const ai = new GoogleGenAI({ apiKey: (import.meta as any).env.GEMINI_API_KEY || "" });
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `Based on these movie preferences: "${preferences}", suggest 5 movies or TV shows. Return as a JSON array of objects with 'title' and 'reason'.`,
      config: { responseMimeType: "application/json" }
    });
    try {
      return JSON.parse(response.text || "[]");
    } catch (e) {
      return [];
    }
  }
};
