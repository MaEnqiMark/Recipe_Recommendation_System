import { useEffect, useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Box
} from '@mui/material';
const config = require('../config.json');

export default function IngredientInfo({ ingredient, open, handleClose }) {
  const [nutritionData, setNutritionData] = useState(null);
  const [walmartData, setWalmartData] = useState(null);
  const [loading, setLoading] = useState(true);

  const ingredientName = ingredient?.ingredient_name;

  useEffect(() => {
    if (!ingredient || !open) return;

    const fetchAllData = async () => {
      setLoading(true);
      try {
        // Fetch nutrition info
        const nutriRes = await fetch(
          `http://${config.server_host}:${config.server_port}/ingredient_nutrition/search?q=${encodeURIComponent(ingredientName)}`
        );
        const nutriData = await nutriRes.json();
        setNutritionData(nutriData[0] || null);

        // Fetch Walmart price info
        const priceRes = await fetch(
          `http://${config.server_host}:${config.server_port}/walmart_price/search?q=${encodeURIComponent(ingredientName)}`
        );
        const priceData = await priceRes.json();
        setWalmartData(priceData[0] || null);

      } catch (err) {
        console.error(err);
        setNutritionData(null);
        setWalmartData(null);
      } finally {
        setLoading(false);
      }
    };

    fetchAllData();
  }, [ingredient, open, ingredientName]);

  const formatValue = (val) => {
    if (val == null || val === 0) return 0;
    return Number(val).toPrecision(4);
  };

  const isNutritionAvailable = nutritionData && (
    nutritionData.calories ||
    nutritionData.carbs_g_per_100g ||
    nutritionData.protein_g_per_100g ||
    nutritionData.fat_g_per_100g ||
    nutritionData.saturated_fat_g_per_100g ||
    nutritionData.sugars_g_per_100g
  );

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
      <DialogTitle>
        {ingredientName || 'Ingredient Info'}
      </DialogTitle>

      <DialogContent dividers>

        {loading && (
          <Typography textAlign="center" sx={{ py: 4 }}>Loading...</Typography>
        )}

        {!loading && (
          <Box>
            {/* Nutrition Info */}
            <Typography variant="h6" sx={{ mt: 1, mb: 1 }}>
              Nutrition Information
            </Typography>

            {!isNutritionAvailable && (
              <Typography>No nutrition info available.</Typography>
            )}

            {isNutritionAvailable && (
              <TableContainer component={Paper} sx={{ mb: 3 }}>
                <Table size="small">
                  <TableHead>
                    <TableRow sx={{ backgroundColor: '#f5f5f5' }}>
                      <TableCell>Calories</TableCell>
                      <TableCell>Carbs (g/100g)</TableCell>
                      <TableCell>Protein (g/100g)</TableCell>
                      <TableCell>Fat (g/100g)</TableCell>
                      <TableCell>Saturated Fat (g/100g)</TableCell>
                      <TableCell>Sugars (g/100g)</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    <TableRow>
                      <TableCell>{formatValue(nutritionData.calories)}</TableCell>
                      <TableCell>{formatValue(nutritionData.carbs_g_per_100g)}</TableCell>
                      <TableCell>{formatValue(nutritionData.protein_g_per_100g)}</TableCell>
                      <TableCell>{formatValue(nutritionData.fat_g_per_100g)}</TableCell>
                      <TableCell>{formatValue(nutritionData.saturated_fat_g_per_100g)}</TableCell>
                      <TableCell>{formatValue(nutritionData.sugars_g_per_100g)}</TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </TableContainer>
            )}

            {/* Walmart Price Info */}
            <Typography variant="h6" sx={{ mt: 2, mb: 1 }}>
              Walmart Price
            </Typography>

            {!walmartData && (
              <Typography>No Walmart price info available.</Typography>
            )}

            {walmartData && (
              <TableContainer component={Paper}>
                <Table size="small">
                  <TableHead>
                    <TableRow sx={{ backgroundColor: '#f5f5f5' }}>
                      <TableCell>Product Name</TableCell>
                      <TableCell>Price per Gram ($)</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    <TableRow>
                      <TableCell>{walmartData.product_name}</TableCell>
                      <TableCell>{walmartData.price_per_gram ?? 'N/A'}</TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Box>
        )}
      </DialogContent>

      <DialogActions>
        <Button onClick={handleClose} variant="contained" color="primary">
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
}
