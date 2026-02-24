import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import React from 'react';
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
    Grid,
    Card,
    CardContent,
    CardActions,
} from '@mui/material';
import quickMealImg from '../assets/quick_meal.jpg';
import northAmericanImg from '../assets/north_america.jpg';
import europeanImg from '../assets/european.jpg';
import kidFriendlyImg from '../assets/kid-friendly.jpg';
import spicyImg from '../assets/spicy.png';
import healthyImg from '../assets/healthy.jpg';
import beveragesImg from '../assets/beverages.jpg';
import vegetarianImg from '../assets/vegetarian.jpeg';
import lowCarbsImg from '../assets/low-carbs.jpg';
import gatheringImg from '../assets/gathering.jpg';

const config = require('../config.json');

export default function Occasion() {
    const [collectionResults, setCollectionResults] = useState([]);
    const [gatheringMeals, setGatheringMeals] = useState([]);
    const [currentCollection, setCurrentCollection] = useState(null);
    const [loadingCollection, setLoadingCollection] = useState(null); // Track which collection is loading
    const navigate = useNavigate();

    const handleCollectionSearch = async (tags, collectionName) => {
        setLoadingCollection(collectionName);
        setCollectionResults([]);
        setGatheringMeals([]);
        setCurrentCollection(collectionName);

        try {
            const url = `http://${config.server_host}:${config.server_port}/recipes/quick-meal-ideas?tags=${encodeURIComponent(tags)}&limit=10`;
            const res = await fetch(url);
            const data = await res.json();
            setCollectionResults(data || []);
        } catch (err) {
            console.error('Error fetching collection:', err);
        } finally {
            setLoadingCollection(null);
        }
    };

    const handleGatheringMeals = async () => {
        setLoadingCollection('Good for Gathering');
        setGatheringMeals([]);
        setCollectionResults([]);
        setCurrentCollection(null);

        try {
            const url = `http://${config.server_host}:${config.server_port}/recipes/good-for-gathering`;
            const res = await fetch(url);
            const data = await res.json();
            setGatheringMeals(data || []);
        } catch (err) {
            console.error('Error fetching gathering meals:', err);
        } finally {
            setLoadingCollection(null);
        }
    };

    // define recipe collections
    const collections = [
        { name: 'Quick Meals', tags: '30-minutes-or-less', description: 'Perfect for busy weeknights! Discover delicious recipes that can be prepared in 30 minutes or less.', img: quickMealImg },
        { name: 'North American', tags: 'north-american', description: 'Classic recipes from North America featuring comfort foods and regional favorites.', img: northAmericanImg },
        { name: 'European', tags: 'european', description: 'Explore traditional European cuisine from various countries and cultures.', img: europeanImg },
        { name: 'Kid-Friendly', tags: 'kid-friendly', description: 'Fun and nutritious meals that kids will love to eat!', img: kidFriendlyImg },
        { name: 'Spicy', tags: 'spicy', description: 'Turn up the heat with bold, flavorful recipes for spice lovers.', img: spicyImg },
        { name: 'Healthy', tags: 'healthy', description: 'Nutritious recipes that are good for you without sacrificing taste.', img: healthyImg },
        { name: 'Beverages', tags: 'beverages', description: 'Refreshing drinks and beverages for any occasion.', img: beveragesImg },
        { name: 'Vegetarian', tags: 'vegetarian', description: 'Delicious plant-based recipes without meat.', img: vegetarianImg },
        { name: 'Low Carbs', tags: 'low-carb', description: 'Low-carbohydrate recipes for those watching their carb intake.', img: lowCarbsImg },
    ];

    const handleSelectRecipe = (recipeId) => {
        if (recipeId) {
            navigate(`/recipes/${recipeId}`);
        }
    };

    return (
        <Container sx={{ mt: 6, mb: 6 }}>
            <Typography variant="h3" gutterBottom textAlign="center">
                Recipe Collections
            </Typography>
            <Typography variant="body1" gutterBottom textAlign="center" sx={{ mb: 4 }}>
                Browse curated recipe collections - whether you need something quick or feeding a crowd!
            </Typography>

            {/* Recipe Collections */}
            <Typography variant="h5" gutterBottom sx={{ color: '#ff6f61', fontWeight: 600, mb: 3 }}>
                Browse Collections
            </Typography>
            <Grid container spacing={4}>
                {collections.map((collection) => (
                    <React.Fragment key={collection.name}>
                        <Grid item xs={12} md={6}>
                            <Card
                                elevation={3}
                                sx={{
                                    height: '400px',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    position: 'relative',
                                    overflow: 'hidden',
                                    backgroundImage: `url(${collection.img})`,
                                    backgroundSize: 'cover',
                                    backgroundPosition: 'center',
                                    cursor: 'pointer',
                                    transition: 'transform 0.2s ease-in-out, box-shadow 0.2s ease-in-out',
                                    '&:hover': {
                                        transform: 'translateY(-4px)',
                                        boxShadow: '0 8px 24px rgba(0,0,0,0.15)',
                                    },
                                    '&::before': {
                                        content: '""',
                                        position: 'absolute',
                                        top: 0,
                                        left: 0,
                                        right: 0,
                                        bottom: 0,
                                        backgroundColor: 'rgba(0, 0, 0, 0.42)',
                                        zIndex: 1,
                                    },
                                }}
                                onClick={() => handleCollectionSearch(collection.tags, collection.name)}
                            >
                                <CardContent sx={{ flexGrow: 1, textAlign: 'center', pt: 16, position: 'relative', zIndex: 2 }}>
                                    <Typography variant="h4" gutterBottom sx={{ fontWeight: 600, color: '#fff' }}>
                                        {collection.name}
                                    </Typography>
                                    <Typography variant="body1" sx={{ mb: 2, px: 2, color: '#fff' }}>
                                        {collection.description}
                                    </Typography>
                                </CardContent>
                                <CardActions sx={{ justifyContent: 'center', pb: 3, position: 'relative', zIndex: 2 }}>
                                    <Button
                                        variant="contained"
                                        disabled={loadingCollection === collection.name}
                                        sx={{
                                            backgroundColor: '#fff',
                                            color: '#ff6f61',
                                            fontWeight: 600,
                                            borderRadius: 2,
                                            px: 4,
                                            py: 1.5,
                                            textTransform: 'none',
                                            boxShadow: '0 4px 15px rgba(0,0,0,0.2)',
                                            '&:hover': {
                                                backgroundColor: '#f5f5f5',
                                                boxShadow: '0 6px 20px rgba(0,0,0,0.25)',
                                            },
                                            transition: 'all 0.3s ease',
                                            '&:disabled': {
                                                backgroundColor: '#ccc',
                                                color: '#666',
                                            },
                                        }}
                                    >
                                        {loadingCollection === collection.name ? 'Loading...' : 'Browse'}
                                    </Button>
                                </CardActions>
                            </Card>
                        </Grid>

                        {/* show the result of a clicked card */}
                        {currentCollection === collection.name && collectionResults.length > 0 && (
                            <Grid item xs={12}>
                                <Box sx={{ mb: 2 }}>
                                    <Typography variant="h5" gutterBottom sx={{ color: '#ff6f61', fontWeight: 600 }}>
                                        {currentCollection} Recipes
                                    </Typography>
                                    <TableContainer component={Paper}>
                                        <Table>
                                            <TableHead sx={{ backgroundColor: '#ff6f61' }}>
                                                <TableRow>
                                                    <TableCell sx={{ color: '#fff', fontWeight: 600 }}>#</TableCell>
                                                    <TableCell sx={{ color: '#fff', fontWeight: 600 }}>Recipe Name</TableCell>
                                                    <TableCell sx={{ color: '#fff', fontWeight: 600 }}>Servings</TableCell>
                                                    <TableCell sx={{ color: '#fff', fontWeight: 600 }}>Description</TableCell>
                                                </TableRow>
                                            </TableHead>
                                            <TableBody>
                                                {collectionResults.map((recipe, index) => (
                                                    <TableRow key={index} hover>
                                                        <TableCell>{index + 1}</TableCell>
                                                        <TableCell>
                                                            <Link
                                                                component="button"
                                                                variant="body2"
                                                                onClick={() => handleSelectRecipe(recipe.original_recipe_id)}
                                                                sx={{ cursor: 'pointer', fontWeight: 500, textAlign: 'left' }}
                                                            >
                                                                {recipe.name}
                                                            </Link>
                                                        </TableCell>
                                                        <TableCell>{recipe.servings || '-'}</TableCell>
                                                        <TableCell>
                                                            {recipe.description
                                                                ? recipe.description.substring(0, 100) + (recipe.description.length > 100 ? '...' : '')
                                                                : '-'}
                                                        </TableCell>
                                                    </TableRow>
                                                ))}
                                            </TableBody>
                                        </Table>
                                    </TableContainer>
                                </Box>
                            </Grid>
                        )}
                    </React.Fragment>
                ))}

                {/* Good for Gathering Card */}
                <React.Fragment>
                    <Grid item xs={12} md={6}>
                        <Card
                            elevation={3}
                            sx={{
                                height: '400px',
                                display: 'flex',
                                flexDirection: 'column',
                                position: 'relative',
                                overflow: 'hidden',
                                backgroundImage: `url(${gatheringImg})`,
                                backgroundSize: 'cover',
                                backgroundPosition: 'center',
                                transition: 'transform 0.2s ease-in-out, box-shadow 0.2s ease-in-out',
                                '&:hover': {
                                    transform: 'translateY(-4px)',
                                    boxShadow: '0 8px 24px rgba(0,0,0,0.15)',
                                },
                                '&::before': {
                                    content: '""',
                                    position: 'absolute',
                                    top: 0,
                                    left: 0,
                                    right: 0,
                                    bottom: 0,
                                    backgroundColor: 'rgba(0, 0, 0, 0.28)',
                                    zIndex: 1,
                                },
                            }}
                        >
                            <CardContent sx={{ flexGrow: 1, textAlign: 'center', pt: 16, position: 'relative', zIndex: 2 }}>
                                <Typography variant="h4" gutterBottom sx={{ fontWeight: 600, color: '#fff' }}>
                                    Good for Gathering
                                </Typography>
                                <Typography variant="body1" sx={{ mb: 2, px: 2, color: '#fff' }}>
                                    Hosting a party or family dinner? Browse recipes that serve 6 or more people.
                                </Typography>
                            </CardContent>
                            <CardActions sx={{ justifyContent: 'center', pb: 3, position: 'relative', zIndex: 2 }}>
                                <Button
                                    variant="contained"
                                    onClick={handleGatheringMeals}
                                    disabled={loadingCollection === 'Good for Gathering'}
                                    sx={{
                                        backgroundColor: '#fff',
                                        color: '#ff6f61',
                                        fontWeight: 600,
                                        borderRadius: 2,
                                        px: 4,
                                        py: 1.5,
                                        textTransform: 'none',
                                        boxShadow: '0 4px 15px rgba(0,0,0,0.2)',
                                        '&:hover': {
                                            backgroundColor: '#f5f5f5',
                                            boxShadow: '0 6px 20px rgba(0,0,0,0.25)',
                                        },
                                        transition: 'all 0.3s ease',
                                        '&:disabled': {
                                            backgroundColor: '#ccc',
                                            color: '#666',
                                        },
                                    }}
                                >
                                    {loadingCollection === 'Good for Gathering' ? 'Loading...' : 'Browse'}
                                </Button>
                            </CardActions>
                        </Card>
                    </Grid>

                    {/* good for gathering meals results */}
                    {gatheringMeals.length > 0 && (
                        <Grid item xs={12}>
                            <Box sx={{ mb: 2 }}>
                                <Typography variant="h5" gutterBottom sx={{ color: '#ff6f61', fontWeight: 600 }}>
                                    Good for Gathering (Serves 6+)
                                </Typography>
                                <TableContainer component={Paper}>
                                    <Table>
                                        <TableHead sx={{ backgroundColor: '#ff6f61' }}>
                                            <TableRow>
                                                <TableCell sx={{ color: '#fff', fontWeight: 600 }}>#</TableCell>
                                                <TableCell sx={{ color: '#fff', fontWeight: 600 }}>Recipe Name</TableCell>
                                                <TableCell sx={{ color: '#fff', fontWeight: 600 }}>Servings</TableCell>
                                                <TableCell sx={{ color: '#fff', fontWeight: 600 }}>Serving Size</TableCell>
                                            </TableRow>
                                        </TableHead>
                                        <TableBody>
                                            {gatheringMeals.map((recipe, index) => (
                                                <TableRow key={index} hover>
                                                    <TableCell>{index + 1}</TableCell>
                                                    <TableCell>
                                                        <Link
                                                            component="button"
                                                            variant="body2"
                                                            onClick={() => handleSelectRecipe(recipe.original_recipe_id)}
                                                            sx={{ cursor: 'pointer', fontWeight: 500, textAlign: 'left' }}
                                                        >
                                                            {recipe.name}
                                                        </Link>
                                                    </TableCell>
                                                    <TableCell>{recipe.servings || '-'}</TableCell>
                                                    <TableCell>
                                                        {recipe.serving_size_grams ? `${recipe.serving_size_grams}g` : '-'}
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </TableContainer>
                            </Box>
                        </Grid>
                    )}
                </React.Fragment>
            </Grid>
        </Container>
    );
}
