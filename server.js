const path = require("path");
const express = require("express");
const cors = require("cors");
const musicRouter = require("./routes/music");

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, "public");

app.use(cors());
app.use(express.json());

// API routes
app.use("/api", musicRouter);

// Serve static frontend files (HTML, CSS, JS, icons, manifest)
app.use(express.static(PUBLIC_DIR));

// SPA fallback for client-side routes (/album/:id, /playlist/:id, /artist/:id, /search/:query, /song/:id, /library)
app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api/")) {
    return res.status(404).json({ success: false, message: "API endpoint not found" });
  }
  res.sendFile(path.join(PUBLIC_DIR, "index.html"), (err) => {
    if (err) next(err);
  });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`MoveOn Music server running at http://localhost:${PORT}`);
  });
}

module.exports = app;
