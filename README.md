# Al Malik Auction League (Static HTML/CSS/JS)

Ready to upload directly to **GitHub** and host on **GitHub Pages** with zero build steps.

## Files
- `index.html` — Main app structure
- `styles.css` — Responsive styling matching the Al Malik theme
- `app.js` — Interactive logic (Login, Developer mode, Auction bidding, Player CRUD, Match Schedule, Team Dashboard)
- `assets/images/` — Crest, hero broadcast, podium, and sport images

## How to Host on GitHub Pages
1. Upload all files in this folder to your GitHub repository root.
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch** → `main` / `/ (root)`.
4. Save and open your live GitHub Pages URL.

> **Note:** Because GitHub Pages is static-only, login, players, bids, and schedules are saved in each visitor's browser via `localStorage`. To sync bids across multiple phones in real time, connect `app.js` to Firebase or Supabase.
