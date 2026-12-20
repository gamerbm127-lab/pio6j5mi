# Chessly server

Accounts, live online games and Swiss tournaments. Needs Node 18+. No `npm install`, no packages.

## Run it on your computer
    node server.js
Open http://localhost:3000. Sign up. **The first account becomes the admin.**
(Or set `ADMIN_USER=yourname` to choose the admin by username.)

## Put it online (so other people can play)
1. Put this folder on GitHub.
2. Create a Web Service on Render, Railway or Fly.io from that repo. Start command: `node server.js`.
3. Add a persistent disk and set the env var `DATA_DIR` to its path (otherwise accounts vanish on every deploy).
4. Set `ADMIN_USER` to your username. Use the HTTPS link the host gives you. Logins need HTTPS.
5. Optional: point your own domain at it from the host's settings.

## Run a tournament
1. The admin logs in, opens **Play** and uses the Tournaments card: name, minutes per player, rounds, **Create**.
2. Players log in and press **Join**.
3. Admin presses **Start**. Round 1 starts at once, every player gets a game, and the next round starts 8 seconds after the last game ends.
4. Standings show in the card (win 1, draw 0.5, bye 1).

## Known limits (be honest with your players)
- One server only. Games live in memory: a restart or redeploy ends running games and can stall a running tournament.
- Data is a JSON file. Fine for hundreds of players, not for thousands (move to Postgres then).
- Missing: email, password reset, draw offers, threefold repetition, rating for online games, anti-cheat, and a ban/admin screen.
- Passwords are hashed (scrypt). Sessions are HttpOnly cookies. Login is rate-limited per IP.
