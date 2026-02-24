import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Container,
  Typography,
  Button,
  Paper,
  Box,
  Grid,
  Chip,
} from '@mui/material';

const config = require('../config.json');

console.log('Surprise component mounted');

export default function Surprise() {
  const [recipes, setRecipes] = useState([]);   // store list of recipes
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleSurprise = async () => {
    setLoading(true);

    try {
      const url = `http://${config.server_host}:${config.server_port}/recipe/random`;
      console.log('CALLING:', url);

      const res = await fetch(url);
      const text = await res.text();
      console.log('RAW RESPONSE:', text);

      const data = JSON.parse(text);

      // backend should return an array of 5 recipes
      // but be robust if it returns a single object
      const list = Array.isArray(data.rows ?? data) ? (data.rows ?? data) : [data];

      setRecipes(list);
    } catch (err) {
      console.error('Error fetching random recipes:', err);
      setRecipes([]);
    } finally {
      setLoading(false);
    }
  };

  const handleRecipeClick = (recipe_id) => {
    navigate(`/recipes/${recipe_id}`);
  };

  return (
    <Container sx={{ mt: 6 }}>
      <Typography variant="h3" textAlign="center" gutterBottom>
        Surprise Me
      </Typography>

      <Typography textAlign="center" variant="body1" sx={{ mb: 3 }}>
        Get 6 random recipes with valid price + nutrition data, then pick one!
      </Typography>

      <Box textAlign="center" sx={{ mb: 4 }}>
        <Button
          variant="contained"
          onClick={handleSurprise}
          disabled={loading}
          sx={{
            backgroundColor: '#ff6f61',
            fontWeight: 600,
            borderRadius: 2,
            px: 4,
            py: 1.5,
          }}
        >
          {loading ? 'Finding recipes...' : 'Surprise Me!'}
        </Button>
      </Box>

      {recipes.length > 0 && (
        <Box sx={{ mt: 2 }}>
          <Typography variant="h5" gutterBottom>
            Pick one of these:
          </Typography>

          <Grid container spacing={2}>
            {recipes.map((r) => (
              <Grid item xs={12} sm={6} md={4} key={r.recipe_id}>
                <Paper
                  elevation={3}
                  onClick={() => handleRecipeClick(r.original_recipe_id)}
                  sx={{
                    p: 2,
                    cursor: 'pointer',
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    transition: 'transform 0.15s ease, box-shadow 0.15s ease',
                    '&:hover': {
                      transform: 'translateY(-4px)',
                      boxShadow: 6,
                    },
                  }}
                >
                  <Typography variant="h6" gutterBottom noWrap>
                    {r.name}
                  </Typography>

                  {r.tags && r.tags.length > 0 && (
                    <Box
                      sx={{
                        mb: 1,
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: 0.5,
                      }}
                    >
                      {r.tags.slice(0, 3).map((tag) => (
                        <Chip key={tag} label={tag} size="small" />
                      ))}
                    </Box>
                  )}

                  {r.servings != null && (
                    <Typography variant="body2">
                      Servings: {r.servings}
                    </Typography>
                  )}

                  {r.total_cost != null && (
                    <Typography variant="body2">
                      Cost: $
                      {Number(r.total_cost).toFixed(2)}
                    </Typography>
                  )}

                  {r.calories_per_serving != null && (
                    <Typography variant="body2">
                      Calories / serving:{' '}
                      {Math.round(Number(r.calories_per_serving))} kcal
                    </Typography>
                  )}

                  {r.ingredient_count != null && (
                <Typography variant="body2">
                    Ingredients: {r.ingredient_count}
                </Typography>
                )}

                {r.total_weight_g != null && (
                <Typography variant="body2">
                    Total weight: {Math.round(Number(r.total_weight_g))} g
                </Typography>
                )}
                </Paper>
              </Grid>
            ))}
          </Grid>
        </Box>
      )}
    </Container>
  );
}
