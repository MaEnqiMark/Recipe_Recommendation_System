import { useState, useEffect } from 'react';
import {
  Container,
  Link,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Button,
  Typography,
  Paper,
  Box,
  Divider,
  FormControlLabel,
  Checkbox,
  Slider,
} from '@mui/material';
import { useNavigate } from 'react-router-dom';
const config = require('../config.json');

export default function SearchRecipe() {
  const [query, setQuery] = useState('');
  const [nameResults, setNameResults] = useState([]);
  const [paramResults, setParamResults] = useState([]);
  const [loadingName, setLoadingName] = useState(false);
  const [loadingParams, setLoadingParams] = useState(false);
  const [hasSearchedName, setHasSearchedName] = useState(false);
  const [hasSearchedParams, setHasSearchedParams] = useState(false);
  const [completeOnly, setCompleteOnly] = useState(false);
  const [nameLimit, setNameLimit] = useState(10);
  const [paramsLimit, setParamsLimit] = useState(10);
  //recently visited
  const [recentRecipes, setRecentRecipes] = useState([]);

  // filters for search_by_params
  const [ingredients, setIngredients] = useState('');
  const [tags, setTags] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [minCalories, setMinCalories] = useState('');
  const [maxCalories, setMaxCalories] = useState('');

  const navigate = useNavigate();
  // fetch recently visited
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return;

    const fetchRecent = async () => {
      try {
        const res = await fetch(
          `http://${config.server_host}:${config.server_port}/user/recent-recipes`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );
        if (!res.ok) return;
        const data = await res.json();
        setRecentRecipes(data || []);
      } catch (err) {
        console.error('fetch recent error', err);
      }
    };

    fetchRecent();
  }, []);
  // search by recipe name
  const handleSearchByName = async (overrideCompleteOnly = null) => {
    if (!query) return;
    setLoadingName(true);
    setNameResults([]);
    setHasSearchedName(true);

    const limit = nameLimit || 10;
    const useCompleteOnly = overrideCompleteOnly !== null ? overrideCompleteOnly : completeOnly;

    try {
      const res = await fetch(
        `http://${config.server_host}:${config.server_port}/recipes/search?q=${encodeURIComponent(
          query
        )}&complete_only=${useCompleteOnly}&limit=${limit}`
      );
      const data = await res.json();
      setNameResults(data.recipes || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingName(false);
    }
  };

  // search by params
  const handleSearchByParams = async () => {
    // at least one constraint must be provided
    if (
      !ingredients.trim() &&
      !tags.trim() &&
      !minPrice &&
      !maxPrice &&
      !minCalories &&
      !maxCalories
    ) {
      return;
    }

    setLoadingParams(true);
    setParamResults([]);
    setHasSearchedParams(true);

    const limit = paramsLimit || 10;
    const useCompleteOnly = true; // we always filter for complete recipes in search by params

    try {
      const params = new URLSearchParams();

      if (ingredients.trim()) params.append('ingredients', ingredients.trim());
      if (tags.trim()) params.append('tags', tags.trim());
      if (minPrice) params.append('min_price', minPrice);
      if (maxPrice) params.append('max_price', maxPrice);
      if (minCalories) params.append('min_calories', minCalories);
      if (maxCalories) params.append('max_calories', maxCalories);
      params.append('complete_only', useCompleteOnly);
      params.append('limit', limit);

      const url = `http://${config.server_host}:${config.server_port}/recipes/search_by_params?${params.toString()}`;
      console.log('SEARCH BY PARAMS URL:', url);

      const res = await fetch(url);
      const data = await res.json();
      setParamResults(data || []);
    } catch (err) {
      console.error('Error searching by params:', err);
    } finally {
      setLoadingParams(false);
    }
  };

  const handleSelectRecipe = (recipe) => {
    const id = recipe.original_recipe_id;

    if (!id) {
      console.error("No recipe ID on recipe object:", recipe);
      return;
    }

    navigate(`/recipes/${id}`);
  };

  return (
    <Container sx={{ mt: 6, mb: 6 }}>
      <Typography variant="h3" gutterBottom textAlign="center">
        Search Recipes
      </Typography>
      <Typography variant="body1" gutterBottom textAlign="center">
        Find your favorite recipes by name or filter by ingredients, price, and nutrition.
      </Typography>

      {/* search by name*/}
      <Box sx={{ mt: 4, mb: 4 }}>
        <Typography variant="h6" gutterBottom>
          Search by Recipe Name
        </Typography>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={2}
        >
          <TextField
            label="Search Recipes"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setHasSearchedName(false);
            }}
            onKeyDown={(e) => e.key === 'Enter' && handleSearchByName()}
            fullWidth
            sx={{ backgroundColor: '#fff', borderRadius: 1 }}
          />
          <Button
            variant="contained"
            onClick={() => handleSearchByName()}
            sx={{
              backgroundColor: '#ff6f61',
              color: '#fff',
              fontWeight: 600,
              borderRadius: 2,
              px: 3,
              py: 1.5,
              textTransform: 'none',
              boxShadow: '0 4px 15px rgba(0,0,0,0.2)',
              '&:hover': {
                backgroundColor: '#ff856f',
                boxShadow: '0 6px 20px rgba(0,0,0,0.25)',
              },
              transition: 'all 0.3s ease',
            }}
          >
            Search
          </Button>
        </Stack>
        <FormControlLabel
          control={
            <Checkbox
              checked={completeOnly}
              onChange={(e) => {
                const newValue = e.target.checked;
                setCompleteOnly(newValue);
                // if there's already a search result, re-run the search with new value
                if (hasSearchedName && query) {
                  handleSearchByName(newValue);
                }
              }}
              sx={{ color: '#ff6f61', '&.Mui-checked': { color: '#ff6f61' } }}
            />
          }
          label="Complete recipes only (with cost & calorie data)"
          sx={{ mt: 1 }}
        />
        <Box sx={{ mt: 2, mb: 1, maxWidth: 300 }}>
          <Typography variant="body2" gutterBottom>
            Number of Recipes: {nameLimit}
          </Typography>
          <Slider
            value={nameLimit}
            onChange={(e, newValue) => setNameLimit(newValue)}
            min={1}
            max={50}
            step={1}
            valueLabelDisplay="auto"
            sx={{
              color: '#ff6f61',
              '& .MuiSlider-thumb': {
                '&:hover, &.Mui-focusVisible': {
                  boxShadow: '0 0 0 8px rgba(255, 111, 97, 0.16)',
                },
              },
            }}
          />
        </Box>
      </Box>
      {/* Recently viewed */}
      {recentRecipes.length > 0 && (
        <Box sx={{ mb: 3 }}>
          <Typography variant="subtitle1" gutterBottom>
            Recently viewed
          </Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            {recentRecipes.map((r) => (
              <Button
                key={r.recipe_id}
                variant="outlined"
                size="small"
                sx={{ textTransform: 'none' }}
                onClick={() => navigate(`/recipes/${r.recipe_id}`)}
              >
                {r.name}
              </Button>
            ))}
          </Box>
        </Box>
      )}
      {/* name search status & result */}
      {loadingName && (
        <Typography textAlign="center" sx={{ mt: 2, fontWeight: 500, color: '#242424ff' }}>
          Loading...
        </Typography>
      )}
      {!loadingName && query && !hasSearchedName && (
        <Typography textAlign="center" sx={{ mt: 2, color: '#888' }}>
          Press Enter or click Search to find recipes
        </Typography>
      )}
      {!loadingName && hasSearchedName && nameResults.length === 0 && (
        <Typography textAlign="center" sx={{ mt: 2 }}>
          No recipes found for "{query}".
        </Typography>
      )}

      {nameResults.length > 0 && (
        <TableContainer component={Paper} sx={{ mt: 2 }}>
          <Table>
            <TableHead sx={{ backgroundColor: '#ff6f61' }}>
              <TableRow>
                <TableCell sx={{ color: '#fff', fontWeight: 600 }}>#</TableCell>
                <TableCell sx={{ color: '#fff', fontWeight: 600 }}>Name</TableCell>
                <TableCell sx={{ color: '#fff', fontWeight: 600 }}>Cost</TableCell>
                <TableCell sx={{ color: '#fff', fontWeight: 600 }}>Calories per Serving</TableCell>
              </TableRow>
            </TableHead>

            <TableBody>
              {nameResults.map((recipe, index) => (
                <TableRow key={recipe.recipe_id || index}>
                  <TableCell>{index + 1}</TableCell>
                  <TableCell>
                    <Link onClick={() => handleSelectRecipe(recipe)} sx={{ cursor: 'pointer' }}>
                      {recipe.name}
                    </Link>
                  </TableCell>
                  <TableCell>
                    {recipe.total_cost !== null &&
                      recipe.total_cost !== undefined &&
                      !isNaN(Number(recipe.total_cost))
                      ? `$${Number(recipe.total_cost).toFixed(2)}`
                      : '-'}
                  </TableCell>

                  <TableCell>
                    {recipe.calories_per_serving !== null &&
                      recipe.calories_per_serving !== undefined &&
                      !isNaN(Number(recipe.calories_per_serving))
                      ? Number(recipe.calories_per_serving).toFixed(0)
                      : '-'}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}


      <Divider sx={{ my: 3 }} />

      {/* search by constraints*/}
      <Box sx={{ mt: 2 }}>
        <Typography variant="h6" gutterBottom>
          Search by Ingredients
        </Typography>
        <Typography variant="body2" sx={{ mb: 0 }}>
          Leave fields blank to ignore that constraint. Use commas to separate multiple
          ingredients or tags (e.g. <i>chicken,tomato sauce,pasta</i>; <i>easy,60-minutes-or-less</i>).
        </Typography>
        <Typography variant="body2" sx={{ mb: 1 }}>
          Recipes are guaranteed to be complete.
        </Typography>

        <Stack spacing={2}>
          <TextField
            label="Ingredients (comma-separated)"
            value={ingredients}
            onChange={(e) => {
              setIngredients(e.target.value);
              setHasSearchedParams(false);
            }}
            fullWidth
            sx={{ backgroundColor: '#fff', borderRadius: 1 }}
          />
          <TextField
            label="Tags (comma-separated)"
            value={tags}
            onChange={(e) => {
              setTags(e.target.value);
              setHasSearchedParams(false);
            }}
            fullWidth
            sx={{ backgroundColor: '#fff', borderRadius: 1 }}
          />

          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField
              label="Min Price per Serving"
              type="number"
              value={minPrice}
              onChange={(e) => {
                setMinPrice(e.target.value);
                setHasSearchedParams(false);
              }}
              sx={{ backgroundColor: '#fff', borderRadius: 1 }}
            />
            <TextField
              label="Max Price per Serving"
              type="number"
              value={maxPrice}
              onChange={(e) => {
                setMaxPrice(e.target.value);
                setHasSearchedParams(false);
              }}
              sx={{ backgroundColor: '#fff', borderRadius: 1 }}
            />
          </Stack>

          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField
              label="Min Calories per Serving"
              type="number"
              value={minCalories}
              onChange={(e) => {
                setMinCalories(e.target.value);
                setHasSearchedParams(false);
              }}
              sx={{ backgroundColor: '#fff', borderRadius: 1 }}
            />
            <TextField
              label="Max Calories per Serving"
              type="number"
              value={maxCalories}
              onChange={(e) => {
                setMaxCalories(e.target.value);
                setHasSearchedParams(false);
              }}
              sx={{ backgroundColor: '#fff', borderRadius: 1 }}
            />
          </Stack>

          <Box sx={{ mt: 2, mb: 1, maxWidth: 300 }}>
            <Typography variant="body2" gutterBottom>
              Number of Recipes: {paramsLimit}
            </Typography>
            <Slider
              value={paramsLimit}
              onChange={(e, newValue) => setParamsLimit(newValue)}
              min={1}
              max={50}
              step={1}
              valueLabelDisplay="auto"
              sx={{
                color: '#ff6f61',
                '& .MuiSlider-thumb': {
                  '&:hover, &.Mui-focusVisible': {
                    boxShadow: '0 0 0 8px rgba(255, 111, 97, 0.16)',
                  },
                },
              }}
            />
          </Box>

          <Box textAlign="left" sx={{ mt: 1 }}>
            <Button
              variant="contained"
              onClick={() => handleSearchByParams()}
              sx={{
                backgroundColor: '#ff6f61',
                color: '#fff',
                fontWeight: 600,
                borderRadius: 2,
                px: 3,
                py: 1.5,
                textTransform: 'none',
                boxShadow: '0 4px 15px rgba(0,0,0,0.2)',
                '&:hover': {
                  backgroundColor: '#ff856f',
                  boxShadow: '0 6px 20px rgba(0,0,0,0.25)',
                },
                transition: 'all 0.3s ease',
              }}
            >
              Search with Filters
            </Button>
          </Box>
        </Stack>
      </Box>

      {paramResults.length > 0 && (
        <TableContainer component={Paper} sx={{ mt: 2 }}>
          <Table>
            <TableHead sx={{ backgroundColor: '#ff6f61' }}>
              <TableRow>
                <TableCell sx={{ color: '#fff', fontWeight: 600 }}>#</TableCell>
                <TableCell sx={{ color: '#fff', fontWeight: 600 }}>Name</TableCell>
                <TableCell sx={{ color: '#fff', fontWeight: 600 }}>Cost</TableCell>
                <TableCell sx={{ color: '#fff', fontWeight: 600 }}>Calories per Serving</TableCell>
              </TableRow>
            </TableHead>

            <TableBody>
              {paramResults.map((recipe, index) => (
                <TableRow key={recipe.recipe_id || index}>
                  <TableCell>{index + 1}</TableCell>
                  <TableCell>
                    <Link onClick={() => handleSelectRecipe(recipe)} sx={{ cursor: 'pointer' }}>
                      {recipe.name || recipe.recipe_name}
                    </Link>
                  </TableCell>
                  <TableCell>
                    {recipe.total_cost !== null &&
                      recipe.total_cost !== undefined &&
                      !isNaN(Number(recipe.total_cost))
                      ? `$${Number(recipe.total_cost).toFixed(2)}`
                      : '-'}
                  </TableCell>

                  <TableCell>
                    {recipe.calories_per_serving !== null &&
                      recipe.calories_per_serving !== undefined &&
                      !isNaN(Number(recipe.calories_per_serving))
                      ? Number(recipe.calories_per_serving).toFixed(0)
                      : '-'}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      {loadingParams && (
        <Typography textAlign="center" sx={{ mt: 2, fontWeight: 500, color: '#242424ff' }}>
          Loading...
        </Typography>
      )}
      {!loadingParams &&
        (ingredients || tags || minPrice || maxPrice || minCalories || maxCalories) &&
        !hasSearchedParams && (
          <Typography textAlign="center" sx={{ mt: 2, color: '#888' }}>
            Click "Search with Filters" to find recipes
          </Typography>
        )}
      {!loadingParams &&
        hasSearchedParams &&
        paramResults.length === 0 && (
          <Typography textAlign="center" sx={{ mt: 2 }}>
            No recipes found with the given criteria.
          </Typography>
        )}

    </Container>
  );
}
