//const db = require('./db');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { Pool, types } = require('pg');
const config = require('./config.json');
const JWT_SECRET = config.jwt_secret || 'dev_secret_change_me';

// override default parsing for BIGINT (PostgreSQL type ID 20)
types.setTypeParser(20, val => parseInt(val, 10));

// create PostgreSQL connection
// check config.json if the connection fails
const connection = new Pool({
  host: config.rds_host,
  user: config.rds_user,
  password: config.rds_password,
  port: config.rds_port,
  database: config.rds_db,
  ssl: {
    rejectUnauthorized: false,
  },
});
connection.connect((err) => err && console.log(err));

// register user
const registerUser = async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: 'username and password required' });
  }

  try {
    // 1. hash password
    const passwordHash = await bcrypt.hash(password, 10);

    // 2. insert into DB
    const result = await connection.query(
      `INSERT INTO users (username, password_hash)
       VALUES ($1, $2)
       RETURNING user_id, username, created_at`,
      [username, passwordHash]
    );

    const user = result.rows[0];

    res.status(201).json({
      user_id: user.user_id,
      username: user.username,
      created_at: user.created_at
    });
  } catch (err) {
    console.error('registerUser error:', err);

    if (err.code === '23505') {
      return res.status(409).json({ error: 'username already exists' });
    }

    res.status(500).json({ error: 'internal server error' });
  }
};
// user login
const loginUser = async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: 'username and password required' });
  }

  try {
    // 1. find user
    const result = await connection.query(
      `SELECT user_id, username, password_hash
       FROM users
       WHERE username = $1`,
      [username]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'invalid credentials' });
    }

    const user = result.rows[0];

    // 2. check password
    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) {
      return res.status(401).json({ error: 'invalid credentials' });
    }

    // 3. create token
    const token = jwt.sign(
      {
        user_id: user.user_id,
        username: user.username
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    res.json({
      token,
      user: {
        user_id: user.user_id,
        username: user.username
      }
    });
  } catch (err) {
    console.error('loginUser error:', err);
    res.status(500).json({ error: 'internal server error' });
  }
};
// LRU idea
const updateRecentRecipes = async (req, res) => {
  const user = req.user;
  const { recipe_id } = req.body;

  if (!user || !user.user_id) {
    return res.status(401).json({ error: 'unauthorized' });
  }
  if (!recipe_id) {
    return res.status(400).json({ error: 'recipe_id is required' });
  }

  const userId = user.user_id;
  const recipeId = Number(recipe_id);

  try {
    // 1. user id recipe_id and create_at
    await connection.query(
      `INSERT INTO user_recent_recipes (user_id, recipe_id, created_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (user_id, recipe_id)
       DO UPDATE SET created_at = EXCLUDED.created_at`,
      [userId, recipeId]
    );

    // 2. only 5 distinct recipes 
    await connection.query(
      `
      DELETE FROM user_recent_recipes
      WHERE user_id = $1
        AND recipe_id NOT IN (
          SELECT recipe_id
          FROM user_recent_recipes
          WHERE user_id = $1
          ORDER BY created_at DESC
          LIMIT 5
        );
      `,
      [userId]
    );

    return res.json({ ok: true });
  } catch (err) {
    console.error('updateRecentRecipes error:', err);
    return res.status(500).json({ error: 'internal server error' });
  }
};

//  recently visited 5 recipe
const getRecentRecipes = async (req, res) => {
  const user = req.user;

  if (!user || !user.user_id) {
    return res.status(401).json({ error: 'unauthorized' });
  }

  const userId = user.user_id;

  try {
    const result = await connection.query(
      `
      SELECT urr.recipe_id,
             r.name
      FROM user_recent_recipes urr
      JOIN recipe r
        ON r.original_recipe_id = urr.recipe_id
      WHERE urr.user_id = $1
      ORDER BY urr.created_at DESC
      LIMIT 5;
      `,
      [userId]
    );

    return res.json(result.rows);
  } catch (err) {
    console.error('getRecentRecipes error:', err);
    return res.status(500).json({ error: 'internal server error' });
  }
};


/* Route 1: Get recipes by name - returns list of recipes
  GET recipes/search?q=apple pie
  This route is used when a user searches for recipes using the search bar. 
  The API returns a list of up to 10 recipes whose names contain all words in the user
  search phrase (e.g., searching "apple pie" returns recipes whose names include both “apple” and “pie”). 
  Each result links to the detailed recipe information page (via API Query 2)
*/
const searchRecipes = async (req, res) => {
  const q = req.query.q ?? '';
  const completeOnly = req.query.complete_only === 'true';
  const limit = req.query.limit && parseInt(req.query.limit) > 0 ? parseInt(req.query.limit) : 10;
  const words = q.toLowerCase().split(' ').filter(Boolean);

  if (!words.length) return res.json({ recipes: [] });

  const whereClauses = words.map(
    (w, i) => `LOWER(r.name) LIKE $${i + 1}`
  ).join(' AND ');

  const values = words.map(w => `%${w}%`);

  const havingClause = completeOnly
    ? `HAVING
          SUM(ri.amount_g * COALESCE(wip.price_per_gram, 0)) > 0
          AND SUM((ri.amount_g/100.0) * COALESCE(n.calories,0)) / NULLIF(r.servings, 0) > 0`
    : '';

  const distinctClause = completeOnly ? 'DISTINCT ON (name)' : '';

  try {
    const result = await connection.query(
      `SELECT ${distinctClause}
          r.original_recipe_id,
          r.name,
          ROUND(
            SUM(ri.amount_g * COALESCE(wip.price_per_gram, 0))
          ) AS total_cost,
          ROUND(
            SUM((ri.amount_g/100.0) * COALESCE(n.calories,0)) / NULLIF(r.servings, 0),
            2
          ) AS calories_per_serving
         FROM recipe r
         LEFT JOIN recipe_ingredient ri ON ri.recipe_id = r.original_recipe_id
         LEFT JOIN walmart_item_price wip ON LOWER(ri.ingredient_name) = LOWER(wip.ingredient_name)
         LEFT JOIN ingredient_nutrition n ON LOWER(ri.ingredient_name) = LOWER(n.ingredient_name)
         WHERE ${whereClauses}
         GROUP BY r.original_recipe_id, r.name, r.servings
         ${havingClause}
         ORDER BY r.name ASC, r.original_recipe_id ASC
         LIMIT $${values.length + 1}`,
      [...values, limit]
    );
    res.json({ recipes: result.rows });
  } catch (err) {
    console.log(err);
    res.status(500).json({ recipes: [] });
  }
};


/* Route 2: Search for Recipe information by specific Recipe ID 
  GET /recipes/:recipe_id
  Description: This route is triggered when a user clicks on a specific recipe from the search results.
  It returns the complete information for a single recipe, including cost, nutrition, ingredients, and servings.

  What's happening with unit conversions:
  - Division by 100: Nutrition data is stored per 100g
    - If ingredient is 200g and nutrition shows 50 calories per 100g → (200 * 50)/100 = 100 calories
  - Division by 100000: Macronutrients are stored in milligrams per 100g, converting to grams
    - If ingredient is 200g and protein shows 5000mg per 100g → (200 * 5000)/100000 = 10g protein
*/

const getRecipeById = async (req, res) => {
  const recipe_id = req.params.recipe_id;

  try {
    const result = await connection.query(
      `WITH ing AS (
        SELECT
            ri.ingredient_name,
            ri.amount_g,
            (ri.amount_g * COALESCE(wip.price_per_gram, 0)) AS ingredient_cost,
            (ri.amount_g * COALESCE(n.calories, 0))/100 AS calories,
            (ri.amount_g * COALESCE(n.fat, 0))/100000 AS fat,
            (ri.amount_g * COALESCE(n.protein, 0))/100000 AS protein,
            (ri.amount_g * COALESCE(n.carbs, 0))/100000 AS carbs,
            (ri.amount_g * COALESCE(n.saturated_fat, 0))/100000 AS saturated_fat,
            (ri.amount_g * COALESCE(n.sugars, 0))/100000 AS sugars
        FROM recipe_ingredient ri
        LEFT JOIN ingredient_nutrition n ON LOWER(ri.ingredient_name) = LOWER(n.ingredient_name)
        LEFT JOIN walmart_item_price wip ON LOWER(ri.ingredient_name) = LOWER(wip.ingredient_name)
        WHERE ri.recipe_id = $1
      ),
      agg AS (
        SELECT
            SUM(ingredient_cost) AS total_cost,
            SUM(calories) AS total_calories,
            SUM(fat) AS total_fat,
            SUM(protein) AS total_protein,
            SUM(carbs) AS total_carbs,
            SUM(saturated_fat) AS total_saturated_fat,
            SUM(sugars) AS total_sugars
        FROM ing
      )
      SELECT
          r.name,
          r.ingredients_raw_str,
          r.description,
          r.servings,
          r.tags,
          r.steps,
          a.total_cost,
          ROUND(a.total_cost / NULLIF(r.servings, 0), 2) AS cost_per_serving,
          ROUND(a.total_calories / NULLIF(r.servings, 0), 2) AS calories_per_serving,
          ROUND(a.total_fat / NULLIF(r.servings, 0), 2) AS fat_per_serving,
          ROUND(a.total_protein / NULLIF(r.servings, 0), 2) AS protein_per_serving,
          ROUND(a.total_carbs / NULLIF(r.servings, 0), 2) AS carbs_per_serving,
          ROUND(a.total_saturated_fat / NULLIF(r.servings, 0), 2) AS saturated_fat_per_serving,
          ROUND(a.total_sugars / NULLIF(r.servings, 0), 2) AS sugars_per_serving,
          JSON_AGG(
            JSON_BUILD_OBJECT(
              'ingredient_name', ing.ingredient_name,
              'amount_g', ing.amount_g,
              'ingredient_cost', ing.ingredient_cost,
              'calories', ing.calories,
              'fat', ing.fat,
              'protein', ing.protein,
              'carbs', ing.carbs,
              'saturated_fat', ing.saturated_fat,
              'sugars', ing.sugars
            )
          ) AS ingredients
      FROM recipe r
      JOIN agg a ON TRUE
      LEFT JOIN ing ON TRUE
      WHERE r.original_recipe_id = $1
      GROUP BY r.recipe_id, r.name, r.ingredients_raw_str, r.description, r.servings,
               r.tags, r.steps, a.total_cost, a.total_calories, a.total_fat, 
               a.total_protein, a.total_carbs, a.total_saturated_fat, a.total_sugars
      `,
      [recipe_id]
    );

    res.json(result.rows[0] || {});
  } catch (err) {
    console.error(err);
    res.status(500).json({});
  }
};


/* Route 3: Get nutrition info by name
  GET/ingredient_nutrition/search?q=<input_name>
  Description: When a user clicks on a specific ingredient from a recipe information page, this route is triggered (along with Route 4). 
  It returns nutrition information for this ingredient, including calories, carbs, protein, fat, saturated fat, and sugars.

  What's happening with unit conversions:
    What's stored in DB: Macronutrients in milligrams per 100g
    What's returned: Converted to grams per 100g
*/

const getIngredientNutrition = async (req, res) => {
  const name = req.query.q?.trim();
  if (!name || name.length > 100) return res.json([]);

  try {
    const result = await connection.query(
      `SELECT ingredient_name, calories,
       (carbs / 1000) AS carbs_g_per_100g,
       (protein / 1000) AS protein_g_per_100g,
       (fat / 1000) AS fat_g_per_100g,
       (saturated_fat / 1000) AS saturated_fat_g_per_100g,
       (sugars / 1000) AS sugars_g_per_100g
       FROM ingredient_nutrition
       WHERE LOWER(ingredient_name) = LOWER($1)`,
      [name]
    );
    if (result.rows.length === 0) {
      console.log(`[Route 3] Ingredient not found: "${name}"`);
    }
    res.json(result.rows);
  } catch (err) {
    console.error(`[Route 3] Database error for ingredient "${name}":`, err);
    res.status(500).json([]);
  }
};

/* Route 4: Get Walmart price info by name
   GET /walmart_price/search?q=<input_name>
   
   Description: Returns Walmart pricing for an ingredient using three-tier matching:
     1) Exact match on ingredient_name, 2) Fuzzy match on both fields, 3) Fuzzy match on either field.
     Returns cheapest product within the highest priority tier matched.
*/
const getWalmartPrice = async (req, res) => {
  const name = req.query.q?.trim();
  if (!name || name.length > 100) return res.json([]);

  try {
    const result = await connection.query(
      `SELECT
           walmart_item_id,
           ROUND(price_per_gram, 4) AS price_per_gram,
           product_name,
           ingredient_name
         FROM walmart_item_price
         WHERE (
             LOWER(ingredient_name) = LOWER($1)
             OR (
               LOWER(ingredient_name) LIKE '%' || LOWER($1) || '%'
               AND LOWER(product_name) LIKE '%' || LOWER($1) || '%'
             )
             OR LOWER(ingredient_name) LIKE '%' || LOWER($1) || '%'
             OR LOWER(product_name) LIKE '%' || LOWER($1) || '%'
           )
           AND price_per_gram IS NOT NULL
           AND price_per_gram > 0
         ORDER BY
           CASE
             WHEN LOWER(ingredient_name) = LOWER($1) THEN 1
             WHEN LOWER(ingredient_name) LIKE '%' || LOWER($1) || '%'
              AND LOWER(product_name) LIKE '%' || LOWER($1) || '%' THEN 2
             ELSE 3
           END,
           price_per_gram ASC
         LIMIT 1`,
      [name]
    );

    if (result.rows.length === 0) {
      console.log(`[Route 4] Walmart price not found for: "${name}"`);
    }

    res.json(result.rows);
  } catch (err) {
    console.error(`[Route 4] Database error for Walmart price "${name}":`, err);
    res.status(500).json([]);
  }
};

/* Route 5: Get recipes by a set of parameters
   GET /recipes/search_by_params?ingredients=chicken,tomato&min_price=1&max_price=10...
*/
const searchRecipesByParams = async (req, res) => {
  const {
    ingredients,
    tags,
    min_price,
    max_price,
    min_calories,
    max_calories,
    complete_only,
    limit
  } = req.query;

  const completeOnly = complete_only === 'true';
  const resultLimit = limit && parseInt(limit) > 0 ? parseInt(limit) : 10;

  // Convert comma-separated -> Postgres arrays
  const ingredientArray =
    ingredients && ingredients.trim()
      ? ingredients.split(",").map(s => s.trim().toLowerCase())
      : [];

  const tagArray =
    tags && tags.trim()
      ? tags.split(",").map(s => s.trim().toLowerCase())
      : [];

  const completeDataFilter = completeOnly
    ? `AND total_cost > 0 AND calories_per_serving > 0`
    : '';

  const distinctClause = completeOnly ? 'DISTINCT ON (recipe_name)' : '';
  const orderByClause = completeOnly
    ? 'ORDER BY recipe_name ASC, original_recipe_id ASC'
    : 'ORDER BY total_cost ASC';

  const sql = `
    WITH target_ingredients AS (
    SELECT UNNEST($1::text[]) AS ing
  ),

  ingredient_match AS (
    SELECT
      ri.recipe_id AS original_recipe_id,
      COUNT(DISTINCT LOWER(ri.ingredient_name)) FILTER (
        WHERE LOWER(ri.ingredient_name) IN (SELECT ing FROM target_ingredients)
      ) AS match_count
    FROM recipe_ingredient ri
    GROUP BY ri.recipe_id
  ),

  valid_recipes AS (
    SELECT r.recipe_id, r.original_recipe_id, r.name, r.servings, r.tags
    FROM recipe r
    LEFT JOIN ingredient_match im
      ON r.original_recipe_id = im.original_recipe_id
    WHERE
      $1::text[] IS NULL
      OR $1 = '{}'::text[]
      OR (
        im.match_count = (SELECT COUNT(*) FROM target_ingredients)
      )
    AND (
        $2::text[] IS NULL
        OR $2 = '{}'::text[]
        OR (SELECT ARRAY(SELECT LOWER(t) FROM UNNEST(r.tags) t)) @> $2::text[]
    )
  ),

  recipe_stats_5 AS (
    SELECT
      vr.original_recipe_id,
      vr.name AS recipe_name,
      SUM(ri.amount_g * COALESCE(wip.price_per_gram,0)) AS total_cost,
      ROUND(
        SUM((ri.amount_g/100.0) * COALESCE(n.calories,0)) / NULLIF(vr.servings, 0),
        2
      ) AS calories_per_serving
    FROM valid_recipes vr
    JOIN recipe_ingredient ri
      ON ri.recipe_id = vr.original_recipe_id
    LEFT JOIN walmart_item_price wip
      ON LOWER(ri.ingredient_name) = LOWER(wip.ingredient_name)
    LEFT JOIN ingredient_nutrition n
      ON LOWER(ri.ingredient_name) = LOWER(n.ingredient_name)
    GROUP BY vr.original_recipe_id, vr.name, vr.servings
  )

  SELECT ${distinctClause} *
  FROM recipe_stats_5
  WHERE ($3::float IS NULL OR total_cost >= $3)
    AND ($4::float IS NULL OR total_cost <= $4)
    AND ($5::float IS NULL OR calories_per_serving >= $5)
    AND ($6::float IS NULL OR calories_per_serving <= $6)
    ${completeDataFilter}
  ${orderByClause}
  LIMIT $7;`;

  const values = [
    ingredientArray,   // $1
    tagArray,          // $2
    min_price || null, // $3
    max_price || null, // $4
    min_calories || null, // $5
    max_calories || null, // $6
    resultLimit        // $7
  ];

  try {
    const result = await connection.query(sql, values);
    res.json(result.rows);
  } catch (err) {
    console.error("search_by_params error:", err);
    res.status(500).json([]);
  }
};


/* Route 6: Get a random recipe
   GET /recipe/random

   This query first selects a random recipe from the Recipe table,
   then calculates its cost per serving and full nutritional breakdown.
   It powers the app’s “Surprise Me” feature.
*/
const getRandomRecipe = async (req, res) => {
  const sql = `
WITH random_recipes AS (
    SELECT *
    FROM recipe_stats
    ORDER BY RANDOM()
    LIMIT 6
),
joined AS (
    SELECT
        rr.original_recipe_id,
        rr.name,
        r.description,
        rr.tags,
        r.servings,
        ROUND(rr.cost_per_serving * r.servings, 2) AS total_cost,
        rr.calories_per_serving,
        COUNT(ri.ingredient_name) AS ingredient_count,
        SUM(ri.amount_g) AS total_weight_g

    FROM random_recipes rr
    JOIN recipe r ON r.original_recipe_id = rr.original_recipe_id
    JOIN recipe_ingredient ri ON ri.recipe_id = rr.original_recipe_id
    GROUP BY
        rr.original_recipe_id,
        rr.name,
        r.description,
        rr.tags,
        r.servings,
        rr.cost_per_serving,
        rr.calories_per_serving
)
SELECT *
FROM joined;

  `;

  try {
    const result = await connection.query(sql);
    res.json(result.rows || null);
  } catch (err) {
    console.error(err);
    res.status(500).json(null);
  }
};

/**
 * Route 7: Get a One Day Meal Plan
 * GET recipe/one-day-meal-plan
 * 
 * This API endpoint returns a one-day meal plan for users,
 * including three recipes randomly selected from the recipe table
 * (~$30 total budget and at least 2000 kcal).
 * */

const getOneDayMealPlan = async (req, res) => {
  try {
    const result = await connection.query(
          `WITH candidates AS (
      SELECT recipe_id, name, calories_per_serving, cost_per_serving
      FROM recipe_stats
      WHERE tags @> ARRAY['one-dish-meal']
        AND calories_per_serving BETWEEN 500 AND 2000
        AND cost_per_serving BETWEEN 3 AND 40
    ),
    sample AS (
      SELECT *
      FROM candidates
      ORDER BY random()
      LIMIT 200
    ),
    combos AS (
      SELECT
        a.name AS meal1,
        b.name AS meal2,
        c.name AS meal3,
        (a.calories_per_serving + b.calories_per_serving + c.calories_per_serving) AS total_daily_calories,
        (a.cost_per_serving + b.cost_per_serving + c.cost_per_serving) AS total_daily_cost
      FROM sample a
      JOIN sample b ON b.recipe_id > a.recipe_id
      JOIN sample c ON c.recipe_id > b.recipe_id
      WHERE (a.calories_per_serving + b.calories_per_serving + c.calories_per_serving) BETWEEN 2000 AND 3000
        AND (a.cost_per_serving + b.cost_per_serving + c.cost_per_serving) BETWEEN 5 AND 50
      LIMIT 1
    ),
    fallback AS (
      SELECT
        a.name AS meal1,
        b.name AS meal2,
        c.name AS meal3,
        (a.calories_per_serving + b.calories_per_serving + c.calories_per_serving) AS total_daily_calories,
        (a.cost_per_serving + b.cost_per_serving + c.cost_per_serving) AS total_daily_cost
      FROM sample a
      JOIN sample b ON b.recipe_id > a.recipe_id
      JOIN sample c ON c.recipe_id > b.recipe_id
      LIMIT 1
    )
    SELECT * FROM combos
    UNION ALL
    SELECT * FROM fallback
    WHERE NOT EXISTS (SELECT 1 FROM combos);
    `,
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json([]);
  }
};

/**
 * Route 8: Recipe Collections by Tags
 * GET /recipes/quick-meal-ideas?tags=30-minutes-or-less,course
 *
 * This route returns recipes that match all provided tags (comma-separated).
 * Supports flexible tag-based filtering for different recipe collections.
 * */

const getQuickMealIdeas = async (req, res) => {
  const { tags, limit } = req.query;

  // Parse tags from comma-separated string
  const tagArray = tags && tags.trim()
    ? tags.split(",").map(s => s.trim().toLowerCase())
    : [];

  if (tagArray.length === 0) {
    return res.json([]);
  }

  const resultLimit = limit && parseInt(limit) > 0 ? parseInt(limit) : 10;

  try {
    const result = await connection.query(
      `SELECT r.original_recipe_id,
       r.name,
       r.description,
       r.servings,
       r.tags
       FROM recipe r
       WHERE (SELECT ARRAY(SELECT LOWER(t) FROM UNNEST(r.tags) t)) @> $1::text[]
       LIMIT $2`,
      [tagArray, resultLimit]
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json([]);
  }
};

/**
 * Route 9: Good for Gathering
 * GET /recipes/search?min_servings=<min_servings>
 * 
 * This route returns the recipe with a serving size greater than or equal to min_serving size.
 * */

const getGoodForGathering = async (req, res) => {
  try {
    const result = await connection.query(
      `SELECT
      original_recipe_id,
      name,
      servings,
      serving_size_grams,
      tags
      FROM recipe
      WHERE servings IS NOT NULL
      AND servings >= 6
      LIMIT 10;`,
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json([]);
  }
};


/* Route 10: Welcome page
  GET recipe/welcome
  Description: This route returns the user landing page, displaying options to search for a specific recipe, get a random recipe (“Surprise Me”), 
  find quick meal ideas, and find meals suitable for large gatherings.
*/

const welcomePage = async (req, res) => {
  res.json({
    message: "Welcome! Use the endpoints to search recipes, get random recipes, find quick meals, or explore recipes for large gatherings."
  });
};


module.exports = {
  searchRecipes,
  getRecipeById,
  getIngredientNutrition,
  searchRecipesByParams,
  getWalmartPrice,
  getRandomRecipe,
  getOneDayMealPlan,
  getQuickMealIdeas,
  getGoodForGathering,
  welcomePage,
  registerUser,
  loginUser,
  updateRecentRecipes,
  getRecentRecipes,
};
