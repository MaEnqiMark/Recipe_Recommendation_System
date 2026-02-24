-- get random recipe from recipe_stats
SELECT
  recipe_id,
  name,
  servings,
  cost_per_serving,
  calories_per_serving,
  protein_per_serving,
  fat_per_serving,
  carbs_per_serving
FROM recipe_stats
ORDER BY random()
LIMIT 1;

-- get one-dish meal plan
WITH one_dish AS (
  SELECT
    recipe_id,
    name,
    calories_per_serving,
    cost_per_serving
  FROM recipe_stats
  WHERE tags @> ARRAY['one-dish-meal']
    AND cost_per_serving BETWEEN 1 AND 12
),

sampled AS (
  SELECT *
  FROM one_dish
  ORDER BY RANDOM()
  LIMIT 40
),

valid_combo AS (
  SELECT
    ARRAY[ r1.name, r2.name, r3.name ] AS meals,
    (r1.calories_per_serving + r2.calories_per_serving + r3.calories_per_serving)
      AS total_daily_calories,
    (r1.cost_per_serving + r2.cost_per_serving + r3.cost_per_serving)
      AS total_daily_cost
  FROM sampled r1
  JOIN sampled r2 ON r2.recipe_id > r1.recipe_id
  JOIN sampled r3 ON r3.recipe_id > r2.recipe_id
  WHERE (r1.calories_per_serving + r2.calories_per_serving + r3.calories_per_serving) > 2000
    AND (r1.cost_per_serving + r2.cost_per_serving + r3.cost_per_serving) < 50
)

SELECT
  meals[1] AS meal1,
  meals[2] AS meal2,
  meals[3] AS meal3,
  total_daily_calories,
  total_daily_cost
FROM valid_combo
ORDER BY RANDOM()
LIMIT 1;