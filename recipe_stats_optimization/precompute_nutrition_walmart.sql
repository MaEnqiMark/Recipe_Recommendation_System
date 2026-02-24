DROP TABLE IF EXISTS recipe_stats;

CREATE TABLE recipe_stats AS
WITH recipe_with_flags AS (
    SELECT
        r.recipe_id,
        r.name,
        r.tags,
        r.servings,
        ri.ingredient_name,
        ri.amount_g,

        CASE
            WHEN wip.price_per_gram IS NOT NULL
             AND wip.price_per_gram > 0
             AND wip.product_name IS NOT NULL
            THEN wip.price_per_gram
            ELSE NULL
        END AS price_per_gram,

        (
            NOT (
                COALESCE(n.calories,       0) = 0 AND
                COALESCE(n.fat,            0) = 0 AND
                COALESCE(n.protein,        0) = 0 AND
                COALESCE(n.carbs,          0) = 0 AND
                COALESCE(n.saturated_fat,  0) = 0 AND
                COALESCE(n.sugars,         0) = 0 AND
                n.nutrition_name IS NULL
            )
        ) AS has_real_nutrition,

        n.calories,
        n.protein,
        n.fat,
        n.carbs
    FROM recipe r
    JOIN recipe_ingredient ri
      ON r.original_recipe_id = ri.recipe_id
    LEFT JOIN walmart_item_price wip
      ON LOWER(ri.ingredient_name) = LOWER(wip.ingredient_name)
    LEFT JOIN ingredient_nutrition n
      ON LOWER(ri.ingredient_name) = LOWER(n.ingredient_name)
),

valid_recipes AS (
    SELECT
        recipe_id
    FROM recipe_with_flags
    GROUP BY recipe_id
    HAVING
        -- 每个食材都有价格
        COUNT(*) = COUNT(price_per_gram)
        -- 每个食材都有真实营养（has_real_nutrition = TRUE）
        AND COUNT(*) = COUNT(NULLIF(has_real_nutrition, FALSE))
)

SELECT
    rf.recipe_id,
    MIN(rf.name)      AS name,
    MIN(rf.tags)      AS tags,
    MIN(rf.servings)  AS servings,
    SUM(rf.amount_g * rf.price_per_gram) / NULLIF(MIN(rf.servings), 0)
        AS cost_per_serving,
    SUM((rf.amount_g / 100.0) * rf.calories) / NULLIF(MIN(rf.servings), 0)
        AS calories_per_serving,
    SUM((rf.amount_g / 100.0) * rf.protein)  / NULLIF(MIN(rf.servings), 0)
        AS protein_per_serving,
    SUM((rf.amount_g / 100.0) * rf.fat)      / NULLIF(MIN(rf.servings), 0)
        AS fat_per_serving,
    SUM((rf.amount_g / 100.0) * rf.carbs)    / NULLIF(MIN(rf.servings), 0)
        AS carbs_per_serving
FROM recipe_with_flags rf
JOIN valid_recipes v
  ON rf.recipe_id = v.recipe_id
GROUP BY rf.recipe_id;

ALTER TABLE recipe_stats
  ADD CONSTRAINT pk_recipe_stats PRIMARY KEY (recipe_id);