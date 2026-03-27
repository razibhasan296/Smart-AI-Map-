import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // --- Smart AI Map API Routes ---

  // AI Policy Guard Middleware
  const aiPolicyGuard = (req: any, res: any, next: any) => {
    const { prompt } = req.body;
    if (!prompt) return next();
    
    const riskKeywords = ["hack", "bypass", "exploit", "jailbreak", "root"];
    const riskScore = riskKeywords.reduce((score, word) => 
      prompt.toLowerCase().includes(word) ? score + 1 : score, 0);

    if (riskScore >= 2) {
      return res.status(403).json({ 
        status: "blocked", 
        reason: "High risk prompt detected by Smart AI Security Guard." 
      });
    }
    next();
  };

  // Meta AI Vibes Enhancement Engine
  app.post("/api/smart-map/enhance", aiPolicyGuard, (req, res) => {
    const { prompt, type } = req.body;
    
    let enhancedPrompt = prompt;
    if (type === "vibes") {
      enhancedPrompt = `${prompt}, cinematic, ultra HD, 8k, trending on Meta AI, dramatic lighting, smooth camera motion`;
    } else {
      enhancedPrompt = `${prompt}, highly detailed, professional quality, clear composition`;
    }

    res.json({ 
      status: "ok", 
      enhancedPrompt,
      type,
      timestamp: new Date().toISOString()
    });
  });

  // Mock Payment Session (Stripe Placeholder)
  app.post("/api/payments/create-session", (req, res) => {
    const { plan } = req.body;
    // In a real app, you'd use the stripe SDK here
    res.json({ 
      url: "https://checkout.stripe.com/pay/demo_session",
      status: "success" 
    });
  });

  // Admin: Get User Stats (Mock)
  app.get("/api/admin/stats", (req, res) => {
    res.json({
      totalUsers: 1250,
      activeVibes: 450,
      securityBlocks: 12,
      revenue: "$4,200"
    });
  });

  // --- Vite Integration ---
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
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
    console.log(`🚀 Smart AI Map Server running on http://localhost:${PORT}`);
  });
}

startServer();
