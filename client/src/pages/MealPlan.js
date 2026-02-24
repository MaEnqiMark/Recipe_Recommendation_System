import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Container,
  Typography,
  Button,
  Paper,
  Box,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Link,
  Divider,
} from '@mui/material';

const config = require('../config.json');

export default function MealPlan() {
  const [mealPlan, setMealPlan] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const navigate = useNavigate();

  const handleGenerateMealPlan = async () => {
    setLoading(true);
    setMealPlan(null);
    setError(null);

    try {
      const url = `http://${config.server_host}:${config.server_port}/recipes/one-day-meal-plan`;
      console.log('Fetching meal plan from:', url);

      const res = await fetch(url);
      const data = await res.json();

      console.log('Meal plan response:', data);

      if (Array.isArray(data) && data.length > 0 && data[0]) {
        setMealPlan(data[0]);
      } else {
        setError('No meal plan found. Please try again - the query searches for valid combinations and may need another attempt.');
      }
    } catch (err) {
      console.error('Error fetching meal plan:', err);
      setError('Failed to generate meal plan. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSearchRecipe = async (recipeName) => {
    try {
      const res = await fetch(
        `http://${config.server_host}:${config.server_port}/recipes/search?q=${encodeURIComponent(recipeName)}`
      );
      const data = await res.json();

      if (data.recipes && data.recipes.length > 0) {
        const recipeId = data.recipes[0].original_recipe_id;
        navigate(`/recipes/${recipeId}`);
      }
    } catch (err) {
      console.error('Error finding recipe:', err);
    }
  };

  return (
    <Container sx={{ mt: 6, mb: 6 }}>
      <Typography variant="h3" gutterBottom textAlign="center">
        One Day Meal Plan
      </Typography>
      <Typography variant="body1" gutterBottom textAlign="center" sx={{ mb: 3 }}>
        Generate a balanced meal plan for the day with three meals that meet your nutritional and budget goals.
      </Typography>

      <Box textAlign="center" sx={{ mb: 4 }}>
        <Button
          variant="contained"
          onClick={handleGenerateMealPlan}
          disabled={loading}
          sx={{
            backgroundColor: '#ff6f61',
            color: '#fff',
            fontWeight: 600,
            borderRadius: 2,
            px: 4,
            py: 1.5,
            textTransform: 'none',
            boxShadow: '0 4px 15px rgba(0,0,0,0.2)',
            '&:hover': {
              backgroundColor: '#ff856f',
              boxShadow: '0 6px 20px rgba(0,0,0,0.25)',
            },
            transition: 'all 0.3s ease',
            '&:disabled': {
              backgroundColor: '#ccc',
            },
          }}
        >
          {loading ? 'Generating Meal Plan...' : 'Generate Meal Plan'}
        </Button>
      </Box>

      {loading && (
        <Typography textAlign="center" sx={{ mt: 2, fontWeight: 500, color: '#242424ff' }}>
          Loading your meal plan... This may take 10-15 seconds.
        </Typography>
      )}

      {error && (
        <Paper elevation={2} sx={{ p: 3, mt: 3, backgroundColor: '#fff3e0', borderLeft: '4px solid #ff6f61' }}>
          <Typography variant="body1" color="error" textAlign="center">
            {error}
          </Typography>
        </Paper>
      )}

      {!loading && mealPlan && (
        <Box sx={{ mt: 4 }}>
          <Paper elevation={3} sx={{ p: 3, mb: 3, backgroundColor: '#f9f9f9' }}>
            <Typography variant="h5" gutterBottom sx={{ color: '#ff6f61', fontWeight: 600 }}>
              Daily Summary
            </Typography>
            <Divider sx={{ mb: 2 }} />
            <Box sx={{ display: 'flex', justifyContent: 'space-around', flexWrap: 'wrap', gap: 2 }}>
              <Box textAlign="center">
                <Typography variant="h6" sx={{ fontWeight: 600 }}>
                  Total Calories
                </Typography>
                <Typography variant="h4" sx={{ color: '#ff6f61' }}>
                  {mealPlan.total_daily_calories
                    ? Math.round(parseFloat(mealPlan.total_daily_calories))
                    : '-'}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  kcal
                </Typography>
              </Box>
              <Box textAlign="center">
                <Typography variant="h6" sx={{ fontWeight: 600 }}>
                  Total Cost
                </Typography>
                <Typography variant="h4" sx={{ color: '#ff6f61' }}>
                  ${mealPlan.total_daily_cost
                    ? parseFloat(mealPlan.total_daily_cost).toFixed(2)
                    : '-'}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  per day
                </Typography>
              </Box>
            </Box>
          </Paper>

          <TableContainer component={Paper}>
            <Table>
              <TableHead sx={{ backgroundColor: '#ff6f61' }}>
                <TableRow>
                  <TableCell sx={{ color: '#fff', fontWeight: 600 }}>Meal</TableCell>
                  <TableCell sx={{ color: '#fff', fontWeight: 600 }}>Recipe</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {mealPlan.meal1 && (
                  <TableRow>
                    <TableCell sx={{ fontWeight: 600 }}>Meal 1</TableCell>
                    <TableCell>
                      <Link
                        onClick={() => handleSearchRecipe(mealPlan.meal1)}
                        sx={{ cursor: 'pointer' }}
                      >
                        {mealPlan.meal1}
                      </Link>
                    </TableCell>
                  </TableRow>
                )}
                {mealPlan.meal2 && (
                  <TableRow>
                    <TableCell sx={{ fontWeight: 600 }}>Meal 2</TableCell>
                    <TableCell>
                      <Link
                        onClick={() => handleSearchRecipe(mealPlan.meal2)}
                        sx={{ cursor: 'pointer' }}
                      >
                        {mealPlan.meal2}
                      </Link>
                    </TableCell>
                  </TableRow>
                )}
                {mealPlan.meal3 && (
                  <TableRow>
                    <TableCell sx={{ fontWeight: 600 }}>Meal 3</TableCell>
                    <TableCell>
                      <Link
                        onClick={() => handleSearchRecipe(mealPlan.meal3)}
                        sx={{ cursor: 'pointer' }}
                      >
                        {mealPlan.meal3}
                      </Link>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>

          <Box sx={{ mt: 3, p: 2, backgroundColor: '#f0f0f0', borderRadius: 2 }}>
            <Typography variant="body2" color="text.secondary" textAlign="center">
              This meal plan is automatically generated with recipes that provide at least 2000 calories
              and cost less than $50 per day. Click on any recipe name to view details.
            </Typography>
          </Box>
        </Box>
      )}

      {!loading && !mealPlan && (
        <Box sx={{ mt: 4, textAlign: 'center' }}>
          <Typography variant="body1" color="text.secondary">
            Click the button above to generate your personalized one day meal plan.
          </Typography>
        </Box>
      )}
    </Container>
  );
}
