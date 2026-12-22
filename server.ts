import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";
import {
  getCricketMatchDetails,
  getCricketMatches,
  getCricketMatchScorecard,
  getCricketMatchSummary,
  getCricketNews,
  getCricketSystemStatus,
} from "./server/services/cricketHubService";
import { requireAuth, type AuthRequest } from "./src/middleware/auth.ts";
import {
  getOrCreateUser,
  getSavedArticlesForFirebaseUid,
  removeSavedArticleForFirebaseUid,
  saveArticleForFirebaseUid,
} from "./src/db/users.ts";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Health check
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// ==========================================
// SPORTMONKS & EXTERNAL CRICKET DATA ROUTES
// ==========================================

// Endpoint: Check cricket match & news provider status
app.get("/api/cricket/status", async (req, res) => {
  try {
    const forceVerify = req.query.verify === "true";
    const status = await getCricketSystemStatus(forceVerify);
    return res.json(status);
  } catch (err: any) {
    return res.status(500).json({
      status: "error",
      timestamp: new Date().toISOString(),
      error: err?.message || "Failed to inspect provider status.",
    });
  }
});

// Endpoint: Fetch all matches (Live, Upcoming, Recent) across International, Domestic, Franchise
app.get("/api/cricket/matches", async (req, res) => {
  try {
    const forceRefresh = req.query.refresh === "true" || req.query.force === "true";
    const result = await getCricketMatches(forceRefresh);

    if (result.statusCode >= 400 && (!result.matches || result.matches.length === 0)) {
      if (result.statusCode === 429 && result.retryAfterSeconds) {
        res.setHeader("Retry-After", String(result.retryAfterSeconds));
      }
      res.setHeader("X-Cache-Status", "MISS");
      return res.status(result.statusCode).json(result);
    }

    res.setHeader("X-Cache-Status", result.cached ? "HIT" : "MISS");
    res.setHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=120");
    return res.json(result);
  } catch (err: any) {
    console.error("[CricketAPI] Error in /api/cricket/matches:", err?.message || err);
    return res.status(500).json({
      source: "server_error",
      providers: [],
      cached: false,
      count: 0,
      matches: [],
      statusCode: 500,
      code: "UPSTREAM_ERROR",
      error: "Failed to retrieve cricket matches.",
    });
  }
});

// Endpoint: Fetch single match details (overview + scorecard if available)
app.get("/api/cricket/matches/:id", async (req, res) => {
  try {
    const matchId = req.params.id;
    const forceRefresh = req.query.refresh === "true" || req.query.force === "true";
    const result = await getCricketMatchDetails(matchId, forceRefresh);

    if (result.statusCode >= 400 && !result.match) {
      if (result.statusCode === 429 && result.retryAfterSeconds) {
        res.setHeader("Retry-After", String(result.retryAfterSeconds));
      }
      return res.status(result.statusCode).json(result);
    }

    res.setHeader("X-Cache-Status", result.cached ? "HIT" : "MISS");
    return res.json(result.match || result);
  } catch (err: any) {
    console.error("[CricketAPI] Error in /api/cricket/matches/:id:", err?.message || err);
    return res.status(500).json({
      source: "server_error",
      match: null,
      cached: false,
      statusCode: 500,
      code: "UPSTREAM_ERROR",
      error: "Failed to retrieve match details.",
    });
  }
});

// Endpoint: Dedicated match scorecard endpoint
// Never returns HTTP 200 with an empty skeleton as though it were a complete scorecard.
app.get("/api/cricket/matches/:id/scorecard", async (req, res) => {
  try {
    const matchId = req.params.id;
    const forceRefresh = req.query.refresh === "true" || req.query.force === "true";
    const result = await getCricketMatchScorecard(matchId, forceRefresh);

    if (result.statusCode === 429 && result.retryAfterSeconds) {
      res.setHeader("Retry-After", String(result.retryAfterSeconds));
    }
    res.setHeader("X-Cache-Status", result.cached ? "HIT" : "MISS");

    return res.status(result.statusCode).json(result);
  } catch (err: any) {
    console.error("[CricketAPI] Error in /api/cricket/matches/:id/scorecard:", err?.message || err);
    return res.status(500).json({
      source: "server_error",
      matchId: req.params.id,
      scorecardAvailable: false,
      partial: false,
      ballByBallAvailable: false,
      status: "UNKNOWN",
      cached: false,
      statusCode: 500,
      code: "UPSTREAM_ERROR",
      error: "Failed to retrieve match scorecard.",
      innings: [],
      currentInnings: null,
      commentary: [],
      recentBalls: [],
    });
  }
});

// Handler for external RSS cricket news
const handleNewsRequest = async (req: express.Request, res: express.Response) => {
  try {
    const forceRefresh = req.query.refresh === "true" || req.query.force === "true";
    const result = await getCricketNews(forceRefresh);

    if (result.statusCode >= 400 && (!result.articles || result.articles.length === 0)) {
      res.setHeader("X-Cache-Status", "MISS");
      return res.status(result.statusCode).json(result);
    }

    res.setHeader("X-Cache-Status", result.cached ? "HIT" : "MISS");
    res.setHeader("Cache-Control", "public, max-age=120, stale-while-revalidate=600");
    return res.json(result);
  } catch (err: any) {
    console.error("[NewsAPI] Error in news endpoint:", err?.message || err);
    return res.status(500).json({
      source: "server_error",
      providers: [],
      cached: false,
      count: 0,
      articles: [],
      statusCode: 500,
      error: "Failed to retrieve cricket news.",
    });
  }
};

app.get("/api/news", handleNewsRequest);
app.get("/api/cricket/news", handleNewsRequest);

// Endpoint: Factual match summary derived strictly from verified provider data
app.get("/api/cricket/summary/:id", async (req, res) => {
  try {
    const summary = await getCricketMatchSummary(req.params.id);
    return res.status(summary.statusCode || 200).json(summary);
  } catch (err: any) {
    return res.status(500).json({ error: "Could not retrieve match summary." });
  }
});

// ==========================================
// CLOUD SQL AUTHENTICATED USER & BOOKMARK ROUTES
// ==========================================

app.post("/api/user/sync", requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? "";
    const displayName =
      typeof req.user!.name === "string"
        ? req.user!.name
        : typeof req.body?.displayName === "string"
        ? req.body.displayName
        : null;

    const user = await getOrCreateUser(uid, email, displayName);
    return res.json({ user });
  } catch (error: unknown) {
    console.error("Failed to sync user to Cloud SQL:", error);
    const message =
      error instanceof Error ? error.message : "Failed to sync user account.";
    return res.status(500).json({ error: message });
  }
});

app.get("/api/bookmarks", requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? "";
    const displayName =
      typeof req.user!.name === "string" ? req.user!.name : null;

    await getOrCreateUser(uid, email, displayName);
    const articles = await getSavedArticlesForFirebaseUid(uid);
    return res.json({ articles });
  } catch (error: unknown) {
    console.error("Failed to fetch saved articles:", error);
    const message =
      error instanceof Error ? error.message : "Failed to fetch saved articles.";
    return res.status(500).json({ error: message });
  }
});

app.post("/api/bookmarks", requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? "";
    const displayName =
      typeof req.user!.name === "string" ? req.user!.name : null;

    const articleId =
      typeof req.body?.articleId === "string" ? req.body.articleId.trim() : "";
    const title =
      typeof req.body?.title === "string" ? req.body.title.trim() : "";

    if (!articleId || !title) {
      return res.status(400).json({ error: "articleId and title are required." });
    }

    const saved = await saveArticleForFirebaseUid(uid, email, displayName, {
      articleId,
      title,
      source: typeof req.body?.source === "string" ? req.body.source : null,
      category: typeof req.body?.category === "string" ? req.body.category : null,
      url: typeof req.body?.url === "string" ? req.body.url : null,
      imageUrl: typeof req.body?.imageUrl === "string" ? req.body.imageUrl : null,
      summary: typeof req.body?.summary === "string" ? req.body.summary : null,
    });

    return res.status(201).json({ article: saved });
  } catch (error: unknown) {
    console.error("Failed to save article:", error);
    const message =
      error instanceof Error ? error.message : "Failed to save article.";
    return res.status(500).json({ error: message });
  }
});

app.delete("/api/bookmarks/:articleId", requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const articleId = req.params.articleId?.trim();
    if (!articleId) {
      return res.status(400).json({ error: "articleId is required." });
    }

    const result = await removeSavedArticleForFirebaseUid(uid, articleId);
    return res.json(result);
  } catch (error: unknown) {
    console.error("Failed to remove saved article:", error);
    const message =
      error instanceof Error ? error.message : "Failed to remove saved article.";
    return res.status(500).json({ error: message });
  }
});

// Start Express server with Vite middleware in dev mode
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== "true",
        watch: process.env.DISABLE_HMR === "true" ? null : {},
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Cucuber Apex Cricket Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
