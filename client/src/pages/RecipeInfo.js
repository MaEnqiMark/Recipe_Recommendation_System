import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Container,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Link,
  Card,
  CardContent,
  Divider,
  Grid,
  Box,
} from '@mui/material';
import IngredientInfo from '../components/IngredientInfo';
const config = require('../config.json');

export default function RecipeInfo() {
  const { recipe_id } = useParams();
  const [recipeData, setRecipeData] = useState(null);
  const [loading, setLoading] = useState(true);

  // Ingredient modal state
  const [selectedIngredient, setSelectedIngredient] = useState(null);
  const [ingredientOpen, setIngredientOpen] = useState(false);

  const handleIngredientClick = (ingredient) => {
    setSelectedIngredient(ingredient);
    setIngredientOpen(true);
  };

  const handleIngredientClose = () => {
    setIngredientOpen(false);
    setSelectedIngredient(null);
  };

  useEffect(() => {
    const fetchRecipe = async () => {
      try {
        const res = await fetch(`http://${config.server_host}:${config.server_port}/recipes/${recipe_id}`);
        const data = await res.json();
        setRecipeData(data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchRecipe();
  }, [recipe_id]);
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return;

    const recordRecent = async () => {
      try {
        await fetch(
          `http://${config.server_host}:${config.server_port}/user/recent-recipes`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              recipe_id: Number(recipe_id),
            }),
          }
        );
      } catch (err) {
        console.error('record recent recipe error', err);
      }
    };

    recordRecent();
  }, [recipe_id]);
  if (loading) return <Container sx={{ mt: 6 }}><Typography>Loading...</Typography></Container>;
  if (!recipeData) return <Container sx={{ mt: 6 }}><Typography>Recipe not found</Typography></Container>;

  const ingredients = recipeData.ingredients || [];
  const steps = Array.isArray(recipeData.steps) ? recipeData.steps : recipeData.steps.split('\n');

  return (
    <Container sx={{ mt: 6, mb: 6 }}>
      {/* Recipe Header */}
      <Card sx={{ mb: 4, p: 3, boxShadow: 3 }}>
        <CardContent>
          <Typography variant="h3" gutterBottom>{recipeData.name}</Typography>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6}>
              <Typography variant="subtitle1"><strong>Servings:</strong> {recipeData.servings}</Typography>
              <Typography variant="subtitle1"><strong>Total Cost:</strong> ${Number(recipeData.total_cost).toFixed(2)} </Typography>
              <Typography variant="subtitle1"><strong>Tags:</strong> {recipeData.tags?.join(', ')}</Typography>
            </Grid>
            <Grid item xs={12} sm={6}>
              <Typography variant="subtitle1"><strong>Description:</strong> {recipeData.description}</Typography>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* nutrition information table */}
      <Card sx={{ mb: 4, p: 2, boxShadow: 3 }}>
        <Typography variant="h5" gutterBottom>Nutrition per Serving</Typography>
        <TableContainer component={Paper} sx={{ mt: 2 }}>
          <Table>
            <TableHead sx={{ backgroundColor: '#f5f5f5' }}>
              <TableRow>
                <TableCell>Calories</TableCell>
                <TableCell>Fat (g)</TableCell>
                <TableCell>Protein (g)</TableCell>
                <TableCell>Carbs (g)</TableCell>
                <TableCell>Saturated Fat (g)</TableCell>
                <TableCell>Sugars (g)</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              <TableRow>
                <TableCell>{recipeData.calories_per_serving}</TableCell>
                <TableCell>{recipeData.fat_per_serving}</TableCell>
                <TableCell>{recipeData.protein_per_serving}</TableCell>
                <TableCell>{recipeData.carbs_per_serving}</TableCell>
                <TableCell>{recipeData.saturated_fat_per_serving}</TableCell>
                <TableCell>{recipeData.sugars_per_serving}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      {/* ingredients needed for the recipe */}
      <Card sx={{ mb: 4, p: 2, boxShadow: 3 }}>
        <Typography variant="h5" gutterBottom>Ingredients</Typography>
        <Divider sx={{ mb: 2 }} />
        <Grid container spacing={1}>
          {ingredients.map((ing, idx) => (
            <Grid item xs={12} sm={6} md={4} key={idx}>
              <Link
                component="button"
                variant="body1"
                sx={{ textDecoration: 'none' }}
                onClick={() => handleIngredientClick(ing)}
              >
                • {ing.ingredient_name} ({ing.amount_g} g)
              </Link>
            </Grid>
          ))}
        </Grid>
      </Card>

      {/* steps in the recipe */}
      <Card sx={{ mb: 4, p: 2, boxShadow: 3 }}>
        <Typography variant="h5" gutterBottom>Steps</Typography>
        <Divider sx={{ mb: 2 }} />
        <Box component="ol" sx={{ pl: 3 }}>
          {steps.map((step, idx) => (
            <li key={idx} style={{ marginBottom: '8px' }}>{step}</li>
          ))}
        </Box>
      </Card>

      {/* ingredient information, displayed as modal */}
      <IngredientInfo
        ingredient={selectedIngredient}
        open={ingredientOpen}
        handleClose={handleIngredientClose}
      />
    </Container>
  );
}
