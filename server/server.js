const express = require('express');
const cors = require('cors');
const config = require('./config.json');
const db = require('./db');
const routes = require('./routes'); // import your route handlers

const session = require('express-session');
const jwt = require('jsonwebtoken');
const passport = require('./googleAuth');
const JWT_SECRET = config.jwt_secret || 'dev_secret_change_me';

function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization || '';
  let token = null;

  if (authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7);
  }

  if (!token) {
    return res.status(401).json({ error: 'no token provided' });
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload;
    next();
  } catch (err) {
    console.error('authMiddleware error:', err);
    return res.status(401).json({ error: 'invalid token' });
  }
}

const app = express();

app.use(cors({ origin: '*' }));
app.use(express.json());
app.use(
  session({
    secret: 'some_session_secret_for_oauth',
    resave: false,
    saveUninitialized: false,
  })
);
app.use(passport.initialize());
app.use(passport.session());
app.use(cors());
// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Test DB connection
app.get('/test-db', async (req, res) => {
  try {
    const result = await db.query('SELECT COUNT(*) FROM recipe');
    res.json({ ok: true, count: result.rows[0].count });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, error: err.message });
  }
});

/****************************
 * Recipe Project Endpoints *
 ****************************/


app.get('/recipes/search', routes.searchRecipes);
app.get('/recipes/one-day-meal-plan', routes.getOneDayMealPlan);
app.get('/recipes/quick-meal-ideas', routes.getQuickMealIdeas);
app.get('/recipes/good-for-gathering', routes.getGoodForGathering);
app.get('/walmart_price/search', routes.getWalmartPrice);
app.get('/recipes/search_by_params', routes.searchRecipesByParams);
app.get('/recipe/random', routes.getRandomRecipe);
app.get('/recipes/welcome', routes.welcomePage);
app.get('/recipes/:recipe_id', routes.getRecipeById);
app.get('/ingredient_nutrition/search', routes.getIngredientNutrition);
app.post('/auth/register', routes.registerUser);
app.post('/auth/login', routes.loginUser);
app.post('/user/recent-recipes', authMiddleware, routes.updateRecentRecipes);
app.get('/user/recent-recipes', authMiddleware, routes.getRecentRecipes);
app.get('/auth/google', passport.authenticate('google', { scope: ['profile', 'email'] }));
app.get('/auth/google/callback', passport.authenticate('google', { failureRedirect: 'http://localhost:3000/login?google=fail',
  session: false, }), async (req, res) => {
    try {

      const user = req.user; 

      const displayName =
        user.name || user.email || `google_user_${user.googleId}`;

      const result = await db.query(
        `INSERT INTO users (username, email, google_id)
         VALUES ($1, $2, $3)
         ON CONFLICT (google_id)
         DO UPDATE SET
           username = EXCLUDED.username,
           email = EXCLUDED.email
         RETURNING user_id, username`,
        [displayName, user.email, user.googleId]
      );

      const appUser = result.rows[0];

      const token = jwt.sign(
        {
          user_id: appUser.user_id,
          username: appUser.username,
          auth_provider: 'google',
        },
        JWT_SECRET,
        { expiresIn: '2h' }
      );

      const redirectUrl = `http://localhost:3000/login?googleToken=${encodeURIComponent(
        token
      )}&googleName=${encodeURIComponent(appUser.username || '')}`;

      return res.redirect(redirectUrl);
    } catch (err) {
      console.error('Google callback error:', err);
      return res.redirect(
        'http://localhost:3000/login?google=fail&reason=server'
      );
    }
  }
);

// Start server
app.listen(config.server_port, () => {
  console.log(
    `Server running at http://${config.server_host}:${config.server_port}/`
  );
});
